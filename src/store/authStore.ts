/**
 * src/store/authStore.ts
 * Supabase Auth integration layer — single source of truth for authentication.
 *
 * Wraps supabase.auth operations and synchronises the result into the local
 * profile cache so Dashboard and Profile can read getCachedProfile().
 *
 * Hard rules enforced here:
 * - Only EXPO_PUBLIC_* publishable key is used — never service-role or secret keys.
 * - signOutResident() does NOT delete @nest/active_session — machine stays occupied.
 * - Profile row writes use the authenticated user's own id (RLS: auth.uid() = id).
 */

import type { Session } from '@supabase/supabase-js';

import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  clearLocalAuthState,
  setMockProfile,
  type UserProfile,
} from '@/store/appState';
import { setActiveSession } from '@/data/mockData';
import { clearWorkspace } from '@/store/workspaceStore';

// ─── Types ────────────────────────────────────────────────────────────────────

export type AuthResult =
  | { success: true; needsEmailConfirmation?: boolean }
  | { success: false; message: string };

const CONFIG_ERROR_MESSAGE =
  'Authentication is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY, then rebuild the app.';

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Fetches the profile row from Supabase and stores it in the local cache.
 * Falls back to constructing a minimal profile from the auth user if the
 * profiles row is missing (e.g. mid-registration crash).
 */
async function hydrateProfileCache(
  userId: string,
  email: string,
  fallbackName?: string,
): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('full_name, room_number')
        .eq('id', userId)
        .maybeSingle();

      if (!error && data) {
        await setMockProfile({
          name: data.full_name || fallbackName || deriveNameFromEmail(normalizedEmail),
          room: data.room_number || '',
          email: normalizedEmail,
        });
        return;
      }
    } catch {
      // Network error — fall through to local fallback
    }
  }

  await setMockProfile({
    name: fallbackName || deriveNameFromEmail(normalizedEmail),
    room: '',
    email: normalizedEmail,
  });
}

/**
 * Derives a friendly display name from an email address.
 * "alex.smith@example.com" → "Alex Smith"
 */
function deriveNameFromEmail(email: string): string {
  const usernamePart = email.split('@')[0] || 'Resident';
  return (
    usernamePart
      .replace(/[._-]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase()) || 'Resident'
  );
}

/**
 * Hydrates the local profile cache for an existing Supabase session.
 * Used by root auth-state listener and restoreSession().
 */
export async function syncProfileFromSession(session: Session): Promise<UserProfile | null> {
  const user = session.user;
  if (!user) return null;
  const email = (user.email || '').trim().toLowerCase();
  const metaName = user.user_metadata?.full_name as string | undefined;
  await hydrateProfileCache(user.id, email, metaName);
  return {
    name: metaName || deriveNameFromEmail(email),
    room: '',
    email,
  };
}

/**
 * Returns the email of the currently authenticated Supabase user, or null.
 */
export async function getAuthSessionEmail(): Promise<string | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const { data } = await supabase.auth.getSession();
    const email = data.session?.user?.email;
    return email ? email.trim().toLowerCase() : null;
  } catch {
    return null;
  }
}

// ─── Auth Operations ──────────────────────────────────────────────────────────

/**
 * Sign in with email and password.
 * On success: loads the resident's profile from Supabase into local cache.
 */
export async function signInWithEmail(
  email: string,
  password: string,
): Promise<AuthResult> {
  if (!isSupabaseConfigured) {
    return { success: false, message: CONFIG_ERROR_MESSAGE };
  }

  const normalizedEmail = email.trim().toLowerCase();
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });

    if (error) {
      return { success: false, message: friendlyAuthError(error.message) };
    }

    if (!data.user) {
      return { success: false, message: 'Sign in failed — no user returned.' };
    }

    await hydrateProfileCache(data.user.id, normalizedEmail);
    return { success: true };
  } catch (err: any) {
    return { success: false, message: friendlyAuthError(err?.message || 'Sign in failed.') };
  }
}

/**
 * Register a new resident with email, password and full name.
 * If email confirmation is required, no session is returned and the UI must
 * instruct the resident to confirm their email before signing in.
 */
export async function signUpWithEmail(
  email: string,
  password: string,
  fullName: string,
): Promise<AuthResult> {
  if (!isSupabaseConfigured) {
    return { success: false, message: CONFIG_ERROR_MESSAGE };
  }

  const normalizedEmail = email.trim().toLowerCase();
  const trimmedName = fullName.trim();

  try {
    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: {
        data: { full_name: trimmedName },
      },
    });

    if (error) {
      return { success: false, message: friendlyAuthError(error.message) };
    }

    if (!data.user) {
      return { success: false, message: 'Registration failed — no user returned.' };
    }

    // Email confirmation enabled: no active session yet.
    if (!data.session) {
      return { success: true, needsEmailConfirmation: true };
    }

    await upsertProfileRow(data.user.id, normalizedEmail, trimmedName);
    await setMockProfile({
      name: trimmedName || deriveNameFromEmail(normalizedEmail),
      email: normalizedEmail,
      room: '',
    });

    return { success: true };
  } catch (err: any) {
    return { success: false, message: friendlyAuthError(err?.message || 'Registration failed.') };
  }
}

/**
 * Completes profile setup for the currently authenticated resident.
 * Persists locally immediately and syncs to public.profiles (best effort).
 */
export async function completeProfileSetup(
  fullName: string,
  roomNumber: string,
): Promise<AuthResult> {
  if (!isSupabaseConfigured) {
    return { success: false, message: CONFIG_ERROR_MESSAGE };
  }

  const trimmedName = fullName.trim();
  if (!trimmedName) {
    return { success: false, message: 'Please enter your name.' };
  }

  try {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.user) {
      return { success: false, message: 'Your session has expired. Please sign in again.' };
    }

    const user = data.session.user;
    const email = (user.email || '').trim().toLowerCase();

    await setMockProfile({
      name: trimmedName,
      room: roomNumber.trim(),
      email,
    });

    await upsertProfileRow(user.id, email, trimmedName, roomNumber.trim());
    return { success: true };
  } catch (err: any) {
    return { success: false, message: friendlyAuthError(err?.message || 'Unable to save profile.') };
  }
}

/**
 * Sends a password reset email via Supabase Auth.
 */
export async function sendPasswordResetEmail(email: string): Promise<AuthResult> {
  if (!isSupabaseConfigured) {
    return { success: false, message: CONFIG_ERROR_MESSAGE };
  }

  const normalizedEmail = email.trim().toLowerCase();
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail);
    if (error) {
      return { success: false, message: friendlyAuthError(error.message) };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, message: friendlyAuthError(err?.message || 'Unable to send reset email.') };
  }
}

/**
 * Upserts the resident's profile row in public.profiles.
 */
export async function upsertProfileRow(
  userId: string,
  email: string,
  fullName: string,
  roomNumber?: string,
): Promise<void> {
  if (!isSupabaseConfigured) return;
  try {
    const { error } = await supabase.from('profiles').upsert(
      {
        id: userId,
        email,
        full_name: fullName,
        ...(roomNumber !== undefined ? { room_number: roomNumber } : {}),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    );
    if (error) {
      console.warn('[AuthStore] Profile sync failed:', error.message);
    }
  } catch (err) {
    // Non-fatal — local cache already has the profile
    console.warn('[AuthStore] Profile sync failed unexpectedly:', err);
  }
}

/**
 * Signs the current resident out of Supabase and clears local auth-derived state.
 *
 * IMPORTANT: Does NOT delete @nest/active_session from AsyncStorage.
 * The physical machine stays occupied until the original resident explicitly
 * completes their wash.
 */
export async function signOutResident(): Promise<void> {
  setActiveSession(null);
  await clearWorkspace();

  if (isSupabaseConfigured) {
    try {
      await supabase.auth.signOut();
    } catch {
      // Fallback: clear local Supabase session even if network call fails.
      try {
        await supabase.auth.signOut({ scope: 'local' });
      } catch {
        // ignore
      }
    }
  }

  await clearLocalAuthState();
}

/**
 * Restores the authenticated Supabase session on app restart.
 * Returns true if a valid session exists and hydrates the local profile cache.
 */
export async function restoreSession(): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) return false;
    if (data.session?.user) {
      await syncProfileFromSession(data.session);
      return true;
    }
  } catch {
    // Network/storage error on restore — treat as not signed in
  }
  return false;
}

// ─── Error messages ───────────────────────────────────────────────────────────

function friendlyAuthError(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes('invalid login credentials') || lower.includes('invalid credentials')) {
    return 'Incorrect email or password. Please try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please confirm your email address before signing in.';
  }
  if (lower.includes('user already registered') || lower.includes('already registered')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (lower.includes('password should be') || lower.includes('password is too short')) {
    return 'Password must be at least 6 characters.';
  }
  if (lower.includes('unable to validate email') || lower.includes('invalid email')) {
    return 'Enter a valid email address.';
  }
  if (
    lower.includes('failed to fetch') ||
    lower.includes('fetch failed') ||
    lower.includes('network request failed') ||
    lower.includes('network')
  ) {
    return 'Network error — check your connection and try again.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  return raw;
}
