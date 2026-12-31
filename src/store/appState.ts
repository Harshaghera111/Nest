/**
 * src/store/appState.ts
 * Lightweight mock auth / onboarding state persisted with AsyncStorage.
 * No real backend is connected. All state is local only.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { setActiveSession } from '@/data/mockData';

const KEYS = {
  onboardingDone: '@nest/onboarding_done',
  mockSignedIn:   '@nest/mock_signed_in',
  mockProfile:    '@nest/mock_profile',
  profilePrefix:  '@nest/profile:',
} as const;

export type MockProfile = {
  name: string;
  room: string;
  email: string;
};

// In-memory cache for synchronous render lookups
let activeProfileCache: MockProfile | null = null;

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

// ─── Mock auth ────────────────────────────────────────────────────────────────

export async function getMockSignedIn(): Promise<boolean> {
  try {
    const v = await AsyncStorage.getItem(KEYS.mockSignedIn);
    return v === 'true';
  } catch {
    return false;
  }
}

/**
 * Returns currently cached profile synchronously, or fallback.
 */
export function getCachedProfile(): MockProfile | null {
  return activeProfileCache;
}

/**
 * Loads the active profile from AsyncStorage or by registered email index.
 */
export async function getMockProfile(): Promise<MockProfile | null> {
  try {
    const v = await AsyncStorage.getItem(KEYS.mockProfile);
    if (v) {
      const parsed = JSON.parse(v) as MockProfile;
      activeProfileCache = parsed;
      return parsed;
    }
  } catch {
    // ignore
  }
  return activeProfileCache;
}

/**
 * Persists a resident profile both to active session profile key
 * and to account-specific indexed key (@nest/profile:<email>).
 */
export async function setMockProfile(profile: MockProfile): Promise<void> {
  activeProfileCache = profile;
  const json = JSON.stringify(profile);
  const writes = [AsyncStorage.setItem(KEYS.mockProfile, json)];
  if (profile.email) {
    const accountKey = `${KEYS.profilePrefix}${profile.email.trim().toLowerCase()}`;
    writes.push(AsyncStorage.setItem(accountKey, json));
  }
  await Promise.all(writes);
  notifyAppState();
}

/**
 * Sets signed-in status and switches active profile to the account registered
 * for the entered email address.
 */
export async function setMockSignedIn(value: boolean, email?: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.mockSignedIn, value ? 'true' : 'false');
  if (value) {
    if (email) {
      const normalizedEmail = email.trim().toLowerCase();
      const accountKey = `${KEYS.profilePrefix}${normalizedEmail}`;
      const savedAccountJson = await AsyncStorage.getItem(accountKey);
      if (savedAccountJson) {
        // Load the previously registered profile for this specific resident
        const profile = JSON.parse(savedAccountJson) as MockProfile;
        activeProfileCache = profile;
        await AsyncStorage.setItem(KEYS.mockProfile, JSON.stringify(profile));
      } else {
        // Derive friendly display name from email (e.g. "alex.smith@example.com" -> "Alex Smith")
        const usernamePart = normalizedEmail.split('@')[0] || 'Resident';
        const derivedName = usernamePart
          .replace(/[._-]+/g, ' ')
          .replace(/\b\w/g, (char) => char.toUpperCase());

        const newProfile: MockProfile = {
          name: derivedName || 'Resident',
          room: 'Room 204',
          email: normalizedEmail,
        };
        await setMockProfile(newProfile);
      }
    }
  } else {
    activeProfileCache = null;
  }
  notifyAppState();
}

export async function signOut(): Promise<void> {
  activeProfileCache = null;
  // Remove auth credentials and active profile from active storage
  await AsyncStorage.multiRemove([KEYS.mockSignedIn, KEYS.mockProfile]);

  // Clear in-memory session so the signed-out state does not surface any private session.
  // CRUCIAL:
  // 1. We do NOT delete the persisted session from AsyncStorage.
  // 2. We do NOT delete any account-specific profile (@nest/profile:<email>).
  // 3. We do NOT call endActiveSession() — the physical machine MUST remain occupied!
  // 4. We do NOT log any completed session history.
  setActiveSession(null);

  notifyAppState();
}
