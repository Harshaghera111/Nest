/**
 * src/app/index.tsx  (root entry point)
 * Reads local state and redirects to the appropriate first screen.
 * This is NOT the Home Dashboard — that lives at (tabs)/index.tsx.
 */

import { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { router } from 'expo-router';

import { getOnboardingDone, getMockSignedIn } from '@/store/appState';

export default function EntryScreen() {
  useEffect(() => {
    async function bootstrap() {
      try {
        const [onboardingDone, signedIn] = await Promise.all([
          getOnboardingDone(),
          getMockSignedIn(),
        ]);

        if (__DEV__) {
          console.log('[EntryScreen] Bootstrapping route state:', { onboardingDone, signedIn });
        }

        if (!onboardingDone) {
          router.replace('/onboarding' as any);
        } else if (!signedIn) {
          router.replace('/(auth)/login' as any);
        } else {
          router.replace('/(tabs)' as any);
        }
      } catch (err) {
        if (__DEV__) {
          console.warn('[EntryScreen] Bootstrap failed, falling back to /onboarding:', err);
        }
        router.replace('/onboarding' as any);
      }
    }
    bootstrap();
  }, []);

  // Render nothing — native splash screen is still visible during bootstrap.
  return <View style={s.blank} />;
}

const s = StyleSheet.create({
  // Forest-green background matches native splash so no flash
  blank: { flex: 1, backgroundColor: '#174D3A' },
});
