/**
 * src/store/appState.ts
 * Local app state helpers: onboarding completion, cached resident profile,
 * and transitional pending-invite storage.
 *
 * Authentication itself is owned by Supabase Auth (see src/store/authStore.ts).
 * This module must not act as a second source of truth for sign-in status.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { setActiveSession } from '@/data/mockData';

const KEYS = {
  onboardingDone: '@nest/onboarding_done',
  // Legacy keys kept only for cleanup when upgrading existing installs.
  legacyMockSignedIn: '@nest/mock_signed_in',
  profile: '@nest/mock_profile',
  profilePrefix: '@nest/profile:',
  pendingInviteCode: '@nest/pending_invite_code',
} as const;

export type UserProfile = {
  name: string;
  room: string;
  email: string;
};

/** @deprecated Use UserProfile. Kept as an alias for existing imports. */
export type MockProfile = UserProfile;

// In-memory cache for synchronous render lookups
let activeProfileCache: UserProfile | null = null;

// ─── Reactive Listeners ───────────────────────────────────────────────────────

type AppStateListener = () => void;
const listeners = new Set<AppStateListener>();

export function subscribeAppState(listener: AppStateListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyAppState(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch (e) {
      console.warn('Error in appState listener:', e);
    }
  });
}

// ─── Onboarding ───────────────────────────────────────────────────────────────

export async function getOnboardingDone(): Promise<boolean> {
  try {
    const v = await AsyncStorage.getItem(KEYS.onboardingDone);
    return v === 'true';
  } catch {
    return false;
  }
}

export async function setOnboardingDone(): Promise<void> {
  await AsyncStorage.setItem(KEYS.onboardingDone, 'true');
  notifyAppState();
}

// ─── Resident Profile Cache ───────────────────────────────────────────────────

/**
 * Returns currently cached profile synchronously, or null.
 */
export function getCachedProfile(): UserProfile | null {
  return activeProfileCache;
}

/**
 * Loads the active profile from AsyncStorage.
 */
export async function getMockProfile(): Promise<UserProfile | null> {
  try {
    const v = await AsyncStorage.getItem(KEYS.profile);
    if (v) {
      const parsed = JSON.parse(v) as UserProfile;
      activeProfileCache = parsed;
      return parsed;
    }
  } catch {
    // ignore
  }
  return activeProfileCache;
}

/**
 * Persists a resident profile both to active profile key
 * and to account-specific indexed key (@nest/profile:<email>).
 */
export async function setMockProfile(profile: UserProfile): Promise<void> {
  activeProfileCache = profile;
  const json = JSON.stringify(profile);
  const writes = [AsyncStorage.setItem(KEYS.profile, json)];
  if (profile.email) {
    const accountKey = `${KEYS.profilePrefix}${profile.email.trim().toLowerCase()}`;
    writes.push(AsyncStorage.setItem(accountKey, json));
  }
  await Promise.all(writes);
  notifyAppState();
}

/**
 * Clears local auth-derived state on sign-out without touching persisted
 * machine/session records (the physical machine must remain occupied until
 * the resident explicitly completes their wash).
 */
export async function clearLocalAuthState(): Promise<void> {
  activeProfileCache = null;
  try {
    await AsyncStorage.multiRemove([
      KEYS.legacyMockSignedIn,
      KEYS.profile,
      KEYS.pendingInviteCode,
    ]);
  } catch {
    // ignore storage cleanup failures
  }
  // Clear in-memory active session without releasing machines.
  setActiveSession(null);
  notifyAppState();
}

/** @deprecated Use clearLocalAuthState() from authStore.signOutResident(). */
export async function signOut(): Promise<void> {
  await clearLocalAuthState();
}

// ─── Pending Invite Code (transitional until property onboarding lands) ──────

export async function setPendingInviteCode(code: string): Promise<void> {
  try {
    await AsyncStorage.setItem(KEYS.pendingInviteCode, code.trim());
  } catch {
    // non-fatal
  }
}

export async function getPendingInviteCode(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(KEYS.pendingInviteCode);
  } catch {
    return null;
  }
}

export async function clearPendingInviteCode(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEYS.pendingInviteCode);
  } catch {
    // non-fatal
  }
}
