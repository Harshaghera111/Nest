/**
 * src/app/_layout.tsx
 * Root layout — renders a Stack that covers all route groups.
 * Enforces onboarding and authentication guards across route transitions.
 *
 * Authentication is now backed by Supabase Auth.
 * supabase.auth.getSession() is the source of truth for the signed-in state.
 * subscribeAppState() is retained for reactive inventory / profile updates.
 */

import { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';

import { getOnboardingDone, subscribeAppState } from '@/store/appState';
import { restoreSession } from '@/store/authStore';
import { initActiveSession } from '@/store/inventoryStore';
import { supabase } from '@/lib/supabase';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [isReady, setIsReady] = useState(false);
  const [onboardingDone, setOnboardingDone] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    async function loadState() {
      try {
        const [done, authed] = await Promise.all([
          getOnboardingDone(),
          restoreSession(),
          initActiveSession(),
        ]);
        setOnboardingDone(done);
        setSignedIn(authed);
      } catch (err) {
        console.warn('[RootLayout] Error reading appState:', err);
        setOnboardingDone(false);
        setSignedIn(false);
      } finally {
        setIsReady(true);
        SplashScreen.hideAsync().catch(() => {});
      }
    }

    loadState();

    // React to Supabase auth state changes (sign-in, sign-out, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (_event, session) => {
        setSignedIn(!!session);
      },
    );

    // React to local profile / inventory updates (e.g. profile edits)
    const unsubscribeLocal = subscribeAppState(() => {
      loadState();
    });

    return () => {
      subscription.unsubscribe();
      unsubscribeLocal();
    };
  }, []);

  useEffect(() => {
    if (!isReady) return;

    const inAuthGroup = segments[0] === '(auth)';
    const inOnboarding = segments[0] === 'onboarding';

    if (!onboardingDone) {
      if (!inOnboarding) {
        router.replace('/onboarding' as any);
      }
    } else if (!signedIn) {
      if (!inAuthGroup) {
        router.replace('/(auth)/login' as any);
      }
    } else {
      // Authenticated returning resident: if sitting at an auth/onboarding route, go to main tabs
      if (inOnboarding || inAuthGroup) {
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
    </Stack>
  );
}

const styles = StyleSheet.create({
  splashFill: {
    flex: 1,
    backgroundColor: '#174D3A', // Matches native forest-green splash
  },
});
