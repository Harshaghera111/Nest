/**
 * src/app/_layout.tsx
 * Root layout — renders a Stack that covers all route groups.
 * Enforces onboarding and authentication guards across route transitions.
 *
 * Authentication is owned by Supabase Auth:
 * supabase.auth.getSession() is the single source of truth for signed-in state.
 */

import { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';

import { getOnboardingDone, getCachedProfile, clearLocalAuthState } from '@/store/appState';
import { restoreSession, syncProfileFromSession } from '@/store/authStore';
import { initActiveSession } from '@/store/inventoryStore';
import { startRealtimeSync, stopRealtimeSync } from '@/store/realtimeStore';
import {
  clearWorkspace,
  getWorkspaceState,
  initializeWorkspace,
  subscribeWorkspace,
} from '@/store/workspaceStore';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [isReady, setIsReady] = useState(false);
  const [onboardingDone, setOnboardingDone] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    let mounted = true;

    async function loadState() {
      try {
        const done = await getOnboardingDone();
        // Restore the Supabase session first so profile/workspace data is
        // hydrated for the authenticated user before screens render.
        const authed = await restoreSession();
        if (authed) {
          // Do not block the splash screen on network data; dashboard/laundry
          // subscribe to workspace + inventory stores and render loading states.
          initializeWorkspace().catch(() => {});
          initActiveSession().catch(() => {});
        }
        if (!mounted) return;
        setOnboardingDone(done);
        setSignedIn(authed);
      } catch (err) {
        console.warn('[RootLayout] Error reading appState:', err);
        if (!mounted) return;
        setOnboardingDone(false);
        setSignedIn(false);
      } finally {
        if (mounted) {
          setIsReady(true);
          SplashScreen.hideAsync().catch(() => {});
        }
      }
    }

    loadState();

    if (!isSupabaseConfigured) {
      return () => {
        mounted = false;
      };
    }

    // React to Supabase auth state changes (sign-in, sign-out, token refresh)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return;

      if (event === 'SIGNED_OUT' || !session) {
        if (event === 'SIGNED_OUT') {
          // Defer work: supabase-js advises against awaiting Supabase calls
          // directly inside the auth callback.
          setTimeout(async () => {
            await clearWorkspace();
            await clearLocalAuthState();
            if (mounted) setSignedIn(false);
          }, 0);
        }
        return;
      }

      const authSession = session;
      setTimeout(async () => {
        if (!mounted || !authSession) return;
        try {
          // Avoid redundant profile fetches when authStore already hydrated this user.
          const cached = getCachedProfile();
          const sessionEmail = (authSession.user.email || '').trim().toLowerCase();
          if (!cached || cached.email.trim().toLowerCase() !== sessionEmail) {
            await syncProfileFromSession(authSession);
          }
          await Promise.all([
            initializeWorkspace({ force: true }).catch(() => {}),
            initActiveSession().catch(() => {}),
          ]);
          if (mounted) setSignedIn(true);
        } catch (err) {
          console.warn('[RootLayout] Auth state sync failed:', err);
        }
      }, 0);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Keep the active-property Realtime channel aligned with sign-in and the
  // selected workspace. Stops on sign-out and cleans up on unmount.
  useEffect(() => {
    if (!signedIn || !isSupabaseConfigured) {
      stopRealtimeSync();
      return;
    }

    let currentPropertyId: string | null = null;
    const syncRealtimeScope = () => {
      const workspace = getWorkspaceState();
      const nextPropertyId =
        workspace.status === 'ready' && workspace.property
          ? workspace.property.propertyId
          : null;
      if (nextPropertyId === currentPropertyId) return;
      currentPropertyId = nextPropertyId;
      startRealtimeSync(nextPropertyId);
    };

    syncRealtimeScope();
    const unsubscribe = subscribeWorkspace(syncRealtimeScope);

    return () => {
      unsubscribe();
      stopRealtimeSync();
    };
  }, [signedIn]);

  useEffect(() => {
    if (!isReady) return;

    const firstSegment = segments[0];
    const inAuthGroup = firstSegment === '(auth)';
    const inOnboarding = firstSegment === 'onboarding';
    const inAppGroup = firstSegment === '(tabs)' || firstSegment === 'owner';

    if (!onboardingDone) {
      if (!inOnboarding) {
        router.replace('/onboarding' as any);
      }
    } else if (!signedIn) {
      if (!inAuthGroup) {
        router.replace('/(auth)/login' as any);
      }
    } else if (!inAppGroup) {
      // Allow post-signup onboarding steps (join-pg, profile-setup) to complete
      // while authenticated; redirect away from login/signup/onboarding/index.
      const authStep = inAuthGroup ? segments[1] : undefined;
      const isPostSignupStep = authStep === 'join-pg' || authStep === 'profile-setup';
      if (!isPostSignupStep) {
        router.replace('/(tabs)' as any);
      }
    }
  }, [isReady, onboardingDone, signedIn, segments, router]);

  if (!isReady) {
    return <View style={styles.splashFill} />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" options={{ animation: 'none' }} />
      <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
      <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
      <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
      <Stack.Screen name="owner" options={{ animation: 'fade' }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  splashFill: {
    flex: 1,
    backgroundColor: '#174D3A', // Matches native forest-green splash
  },
});
