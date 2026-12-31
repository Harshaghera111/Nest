/**
 * src/store/authStore.ts
 * Supabase Auth integration layer.
 *
 * Wraps supabase.auth operations and synchronises the result into the local
 * appState profile cache so that Dashboard and Profile continue to read from
 * getCachedProfile() without change.
 *
 * Hard rules enforced here:
 * - Only EXPO_PUBLIC_* anon key is used — never service-role or secret keys.
 * - signOut() does NOT delete @nest/active_session — machine stays occupied.
 * - Profile row insert uses the authenticated user's own id (RLS: auth.uid() = id).
 */

import { supabase } from '@/lib/supabase';
import { setMockProfile, notifyAppState, type MockProfile } from '@/store/appState';
import { setActiveSession } from '@/data/mockData';

// ─── Types ────────────────────────────────────────────────────────────────────

export type AuthResult =
  | { success: true }
  | { success: false; message: string };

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
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('full_name, room_number')
      .eq('id', userId)
      .maybeSingle();

    if (!error && data) {
      await setMockProfile({
        name: data.full_name || fallbackName || deriveNameFromEmail(email),
        room: data.room_number || '',
        email,
      });
      return;
    }
  } catch {
    // Network error — fall through to local fallback
  }

  // Fallback: build a minimal profile from auth data only
  await setMockProfile({
    name: fallbackName || deriveNameFromEmail(email),
    room: '',
    email,
  });
}

/**
 * Derives a friendly display name from an email address.
 * "alex.smith@example.com" → "Alex Smith"
 */
function deriveNameFromEmail(email: string): string {
  const usernamePart = email.split('@')[0] || 'Resident';
  return usernamePart
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    || 'Resident';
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
    return { success: false, message: err?.message || 'Sign in failed.' };
  }
}

/**
 * Register a new resident with email, password and full name.
 * On success: inserts a profile row into public.profiles, then stores it locally.
 *
 * The Supabase profiles table has RLS: auth.uid() = id.
 * We use the session returned by signUp() to authenticate the insert.
 */
export async function signUpWithEmail(
  email: string,
  password: string,
  fullName: string,
): Promise<AuthResult> {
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

    // Store minimal profile in local cache immediately so subsequent screens
    // (join-pg, profile-setup) can read it without waiting for a DB round-trip.
    await setMockProfile({
      name: trimmedName,
      email: normalizedEmail,
      room: '',
    });

    // Best-effort insert into public.profiles.
    // This may fail if email confirmation is required — handled gracefully.
    if (data.session) {
      await upsertProfileRow(data.user.id, normalizedEmail, trimmedName);
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Registration failed.' };
  }
}

/**
 * Upserts the resident's profile row in public.profiles.
 * Called after sign-up and after profile-setup completes.
 */
export async function upsertProfileRow(
  userId: string,
  email: string,
  fullName: string,
  roomNumber?: string,
): Promise<void> {
  try {
    await supabase.from('profiles').upsert(
      {
        id: userId,
        email,
        full_name: fullName,
        ...(roomNumber !== undefined ? { room_number: roomNumber } : {}),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    );
  } catch {
    // Non-fatal — local cache already has the profile
  }
}

/**
 * Signs the current resident out.
 *
 * IMPORTANT: Does NOT delete @nest/active_session from AsyncStorage.
 * The physical machine stays occupied until the original resident
 * explicitly completes their wash.
 */
export async function signOutResident(): Promise<void> {
  // Clear in-memory session representation so the signed-out UI takes effect
  setActiveSession(null);

  try {
    await supabase.auth.signOut();
  } catch {
    // Even if the network call fails, local state is already cleared
  }

  // notifyAppState is called by the onAuthStateChange listener in _layout.tsx
  // but we also trigger it here as a belt-and-suspenders measure.
  notifyAppState();
}

/**
 * Restores the authenticated session on app restart.
 * Returns the current Supabase session (or null if not signed in).
 * Side effect: hydrates the local profile cache if a valid session exists.
 */
export async function restoreSession(): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    if (data.session?.user) {
      const user = data.session.user;
      const email = user.email || '';
      const metaName = user.user_metadata?.full_name as string | undefined;
      await hydrateProfileCache(user.id, email, metaName);
      return true;
    }
  } catch {
    // Network error on restore — treat as not signed in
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
  if (lower.includes('password should be')) {
    return 'Password must be at least 6 characters.';
  }
  if (lower.includes('network') || lower.includes('fetch')) {
    return 'Network error — check your connection and try again.';
  }
  return raw;
}

