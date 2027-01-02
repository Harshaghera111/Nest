/**
 * src/app/(tabs)/_layout.tsx
 * Resident app tab layout.
 *
 * Role guard: owners/admins of the active property are redirected to the
 * management-only Owner Console. Residents see the resident laundry world.
 */

import { DarkTheme, DefaultTheme, Redirect, ThemeProvider } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View, useColorScheme } from 'react-native';

import AppTabs from '@/components/app-tabs';
import { useWorkspace } from '@/hooks/useActiveProperty';
import { NestWorld as W } from '@/constants/theme';

export default function TabsLayout() {
  const colorScheme = useColorScheme();
  const workspace = useWorkspace();
  const property = workspace.property;
  const role = property?.role;
  const isManager = role === 'owner' || role === 'admin';

  if (property && isManager) {
    return <Redirect href={'/owner' as any} />;
  }

  // Wait for the active property to resolve so an owner never sees a flash of
  // the resident dashboard before role routing kicks in.
  if (!property && (workspace.status === 'idle' || workspace.status === 'loading')) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator color={W.forest} size="large" />
        <Text style={styles.loadingText}>Opening Nest…</Text>
      </View>
    );
  }

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AppTabs />
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: W.bg,
  },
  loadingText: { fontSize: 13, fontWeight: '700', color: W.muted },
});
