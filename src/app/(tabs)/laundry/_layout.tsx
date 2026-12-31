import { Stack } from 'expo-router';

export default function LaundryLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="manage" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="machine" options={{ animation: 'slide_from_right' }} />
    </Stack>
  );
}

