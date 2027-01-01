/**
 * src/app/(tabs)/profile/_layout.tsx
 * Stack navigator for the Profile tab (Profile root + Usage History).
 */

import { Stack } from 'expo-router';

export default function ProfileLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="history" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="owner-tools" options={{ animation: 'slide_from_right' }} />
    </Stack>
  );
}

