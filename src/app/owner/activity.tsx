/**
 * src/app/owner/activity.tsx
 * Owner/admin completed wash activity across the whole property.
 * Reads server-backed completed history (wash_sessions).
 */

import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';

import { NestWorld as W } from '@/constants/theme';
import { useWorkspace } from '@/hooks/useActiveProperty';
import { useSessionHistory } from '@/hooks/useSessionHistory';
import { useOwnerTools } from '@/hooks/useOwnerTools';
import { getSessionHistory, type CompletedSession } from '@/store/sessionHistoryStore';
import {
  Badge,
  Icons,
  NestIcon,
  PressableScale,
  StateCard,
  WorldHeader,
  worldShared,
} from '@/components/ui/NestWorld';

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '—';
  }
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  } catch {
    return '—';
  }
}

function formatDuration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '—';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export default function OwnerActivityScreen() {
  const workspace = useWorkspace();
  const property = workspace.property;
  const propertyId = property?.propertyId ?? '';
  const role = property?.role;
  const canManage = role === 'owner' || role === 'admin';

  const historySnapshot = useSessionHistory(property?.propertyId);
  const { snapshot, refreshing: adminRefreshing, refresh } = useOwnerTools(propertyId, canManage);
  const [refreshing, setRefreshing] = useState(false);

  const memberName = (userId?: string, fallback?: string) => {
    if (!userId) return fallback || 'Resident';
    const member = snapshot?.members.find((m) => m.userId === userId);
    return member?.fullName.trim() || member?.email.trim() || fallback || 'Resident';
  };

  const history = historySnapshot.history;
  const uniqueResidents = useMemo(
    () => new Set(history.map((h) => h.userId).filter(Boolean)).size,
    [history],
  );

  if (!property) {
    if (workspace.status === 'error') {
      return (
        <SafeAreaView style={worldShared.stateWrap} edges={['top']}>
          <StatusBar style="dark" />
          <StateCard
            icon={Icons.home}
            title="Could not load your property"
            body={workspace.error || 'Please check your connection and try again.'}
            actionLabel="Go Back"
            onAction={() => router.replace('/owner' as any)}
          />
        </SafeAreaView>
      );
    }
    return (
      <SafeAreaView style={worldShared.stateWrap} edges={['top']}>
        <StatusBar style="dark" />
        <ActivityIndicator color={W.forest} />
      </SafeAreaView>
    );
  }

  if (!canManage) {
    return (
      <SafeAreaView style={worldShared.stateWrap} edges={['top']}>
        <StatusBar style="dark" />
        <StateCard
          icon={Icons.lock}
          title="Owner or admin access required"
          body="Only owners and admins can view property activity."
          actionLabel="Go to Home"
          onAction={() => router.replace('/(tabs)' as any)}
        />
      </SafeAreaView>
    );
  }

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.allSettled([getSessionHistory(propertyId), refresh()]);
    setRefreshing(false);
  };

  const loading =
    history.length === 0 &&
    (historySnapshot.status === 'idle' || historySnapshot.status === 'loading');
  const errorMessage =
    historySnapshot.status === 'error'
      ? historySnapshot.error || 'Could not load activity. Please try again.'
      : null;

  const renderItem = ({ item }: { item: CompletedSession }) => {
    const alreadyNamed = !item.isOwn && !item.userId;
    return (
      <View style={styles.rowCard}>
        <View
          style={[
            styles.rowAvatar,
            { backgroundColor: item.isOwn ? W.goldSoft : W.mintSoft },
          ]}
        >
          <Text
            style={[
              styles.rowAvatarText,
              { color: item.isOwn ? '#8A6312' : W.forest },
            ]}
          >
            {(memberName(item.userId, item.isOwn ? 'You' : 'R')).slice(0, 1).toUpperCase()}
          </Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.rowName} numberOfLines={1}>
            {memberName(item.userId, item.isOwn ? 'You' : 'Resident')}
            {item.isOwn ? ' (You)' : ''}
          </Text>
          <Text style={styles.rowMeta} numberOfLines={1}>
            {item.machineName}
            {item.machineCode ? ` · ${item.machineCode}` : ''} · {item.cycleLabel}
          </Text>
          <Text style={styles.rowDate} numberOfLines={1}>
            {alreadyNamed ? '' : ''}
            {formatDate(item.completedAt)} · {formatTime(item.startedAt)} →{' '}
            {formatTime(item.completedAt)} · {formatDuration(item.totalMinutes)}
          </Text>
        </View>
        <Badge label="DONE" bg={W.mintSoft} color={W.forest} />
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="dark" />

      <WorldHeader
        variant="light"
        title="Wash Activity"
        subtitle={`${property.propertyName} · ${history.length} completed`}
        leading={
          <View style={styles.leadingIcon}>
            <NestIcon name={Icons.chart} size={18} color={W.forest} />
          </View>
        }
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/owner' as any))}
        onBackLabel="Back to owner console"
        right={
          <Pressable
            onPress={handleRefresh}
            style={({ pressed }) => [styles.refreshBtn, pressed && { opacity: 0.75 }]}
            accessibilityRole="button"
            accessibilityLabel="Refresh activity"
            disabled={refreshing || adminRefreshing}
          >
            <NestIcon name={Icons.refresh} size={17} color={W.ink} />
          </Pressable>
        }
      >
        <View style={styles.headerCard}>
          <Text style={styles.headerKicker}>PROPERTY HISTORY</Text>
          <View style={styles.headerStats}>
            <View style={styles.headerStat}>
              <Text style={styles.headerStatValue}>
                {history.filter((h) => {
                  const d = new Date(h.completedAt);
                  const now = new Date();
                  return (
                    d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
                  );
                }).length}
              </Text>
              <Text style={styles.headerStatLabel}>This month</Text>
            </View>
            <View style={styles.headerStatDivider} />
            <View style={styles.headerStat}>
              <Text style={styles.headerStatValue}>{history.length}</Text>
              <Text style={styles.headerStatLabel}>All time</Text>
            </View>
            <View style={styles.headerStatDivider} />
            <View style={styles.headerStat}>
              <Text style={styles.headerStatValue}>{uniqueResidents}</Text>
              <Text style={styles.headerStatLabel}>Residents</Text>
            </View>
          </View>
        </View>
      </WorldHeader>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={W.forest} />
          <Text style={styles.centerText}>Loading wash activity…</Text>
        </View>
      ) : errorMessage && history.length === 0 ? (
        <View style={styles.center}>
          <StateCard
            icon={Icons.chart}
            title="Could not load activity"
            body={errorMessage}
            actionLabel="Try Again"
            onAction={handleRefresh}
          />
        </View>
      ) : (
        <FlatList
          data={history}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={W.forest}
              colors={[W.forest]}
            />
          }
          ListHeaderComponent={
            errorMessage ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{errorMessage}</Text>
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconWrap}>
                <NestIcon name={Icons.clock} size={20} color={W.forest} />
              </View>
              <Text style={styles.emptyTitle}>No completed washes yet</Text>
              <Text style={styles.emptyBody}>
                Completed resident washes for {property.propertyName} will show up here. Sessions
                with an active wash appear on the Console tab.
              </Text>
              <PressableScale
                style={styles.emptyBtn}
                onPress={() => router.replace('/owner' as any)}
              >
                <Text style={styles.emptyBtnText}>Back to Console</Text>
              </PressableScale>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: W.bg },
  leadingIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: W.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshBtn: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: W.surface,
    borderWidth: 1,
    borderColor: W.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCard: {
    backgroundColor: W.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: W.border,
    padding: 14,
  },
  headerKicker: {
    fontSize: 9,
    fontWeight: '800',
    color: W.forest,
    letterSpacing: 1.4,
    marginBottom: 8,
  },
  headerStats: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: W.bg,
    borderRadius: 14,
    paddingVertical: 10,
  },
  headerStat: { flex: 1, alignItems: 'center' },
  headerStatValue: { fontSize: 19, fontWeight: '800', color: W.ink },
  headerStatLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: W.muted,
    marginTop: 1,
  },
  headerStatDivider: { width: 1, height: 24, backgroundColor: W.border },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: W.bg,
    padding: 20,
    gap: 10,
  },
  centerText: { fontSize: 12.5, fontWeight: '600', color: W.muted },
  listContent: { padding: 16, paddingBottom: 40, gap: 10, backgroundColor: W.bg, flexGrow: 1 },
  errorBanner: {
    backgroundColor: W.goldSoft,
    borderRadius: 14,
    padding: 10,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: '#F0DEAE',
  },
  errorBannerText: { fontSize: 11.5, color: '#6B4C0E', fontWeight: '600' },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: W.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: W.border,
    padding: 12,
  },
  rowAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowAvatarText: { fontSize: 14, fontWeight: '900' },
  rowName: { fontSize: 13, fontWeight: '800', color: W.ink },
  rowMeta: { fontSize: 11, fontWeight: '700', color: W.forest, marginTop: 1 },
  rowDate: { fontSize: 10, fontWeight: '600', color: W.faint, marginTop: 2 },
  emptyCard: {
    backgroundColor: W.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: W.border,
    padding: 24,
    alignItems: 'center',
    marginTop: 10,
  },
  emptyIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: W.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyEmoji: { fontSize: 32, marginBottom: 8 },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: W.ink, marginBottom: 5 },
  emptyBody: {
    fontSize: 11.5,
    color: W.muted,
    textAlign: 'center',
    lineHeight: 17,
    marginBottom: 14,
  },
  emptyBtn: {
    backgroundColor: W.forest,
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  emptyBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
});
