/**
 * src/app/owner/_layout.tsx
 * Owner / admin management area.
 *
 * Role guard: only users whose active property role is owner/admin can enter.
 * Resident accounts are redirected back to the resident tabs. Owners never get
 * resident wash controls — their app is management-only.
 */

import { DarkTheme, DefaultTheme, Redirect, ThemeProvider } from 'expo-router';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';

import OwnerTabs from '@/components/owner-tabs';
import { useWorkspace } from '@/hooks/useActiveProperty';
import { NestWorld as W } from '@/constants/theme';
import { Icons, StateCard, worldShared } from '@/components/ui/NestWorld';
import { refreshWorkspace } from '@/store/workspaceStore';

export default function OwnerLayout() {
  const colorScheme = useColorScheme();
  const workspace = useWorkspace();
  const property = workspace.property;
  const role = property?.role;
  const isManager = role === 'owner' || role === 'admin';

  if (property && !isManager) {
    return <Redirect href={'/(tabs)' as any} />;
  }

  if (workspace.status === 'no_property') {
    return <Redirect href={'/(tabs)' as any} />;
  }

  if (!property) {
    if (workspace.status === 'error') {
      return (
        <View style={worldShared.stateWrap}>
          <StateCard
            icon={Icons.home}
            title="Could not load your property"
            body={workspace.error || 'Please check your connection and try again.'}
            actionLabel="Try Again"
            onAction={() => refreshWorkspace().catch(() => {})}
          />
        </View>
      );
    }
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator color={W.forest} size="large" />
        <Text style={styles.loadingText}>Opening owner console…</Text>
      </View>
    );
  }

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <OwnerTabs />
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
