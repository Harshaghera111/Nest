/**
 * src/app/index.tsx  (root entry point)
 * Root layout (src/app/_layout.tsx) owns bootstrap and redirects based on
 * onboarding + Supabase auth state. This screen only prevents a white flash
 * while that guard runs.
 */

import { View, StyleSheet } from 'react-native';

export default function EntryScreen() {
  return <View style={s.blank} />;
}

const s = StyleSheet.create({
  // Forest-green background matches native splash so there is no flash
  blank: { flex: 1, backgroundColor: '#174D3A' },
});
