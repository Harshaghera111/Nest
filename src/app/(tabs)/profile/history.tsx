/**
 * src/app/(tabs)/profile/history.tsx
 * Usage History screen — displays all recorded completed wash sessions
 * for the active property, with machine name, cycle, times, and duration.
 */

import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NestColors } from '@/constants/theme';
import { useWorkspace } from '@/hooks/useActiveProperty';
import { useSessionHistory } from '@/hooks/useSessionHistory';
import {
  CompletedSession,
  getSessionHistory,
} from '@/store/sessionHistoryStore';

// ─── Helpers ──────────────────────────────────────────────────────────────────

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
      day: 'numeric',
      month: 'short',
      year: 'numeric',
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

// ─── Session Row ──────────────────────────────────────────────────────────────

function SessionRow({ item, index }: { item: CompletedSession; index: number }) {
  const startDate = formatDate(item.startedAt);
  const startTime = formatTime(item.startedAt);
  const endTime = formatTime(item.completedAt);
  const duration = formatDuration(item.totalMinutes);

  return (
    <View style={[styles.sessionCard, index === 0 && styles.sessionCardFirst]}>
      {/* Top row: machine name + cycle chip */}
      <View style={styles.sessionTop}>
        <View style={styles.sessionMeta}>
          <Text style={styles.sessionMachine}>{item.machineName}</Text>
          <View style={styles.cycleChip}>
            <Text style={styles.cycleChipText}>{item.cycleLabel}</Text>
          </View>
        </View>
        <Text style={styles.sessionDuration}>{duration}</Text>
      </View>

      {/* Date */}
      <Text style={styles.sessionDate}>{startDate}</Text>

      {/* Time range */}
      <View style={styles.sessionTimeRow}>
        <View style={styles.sessionTimeBlock}>
          <Text style={styles.sessionTimeLabel}>Started</Text>
          <Text style={styles.sessionTimeValue}>{startTime}</Text>
        </View>
        <View style={styles.sessionTimeSeparator}>
          <View style={styles.sessionTimeLine} />
          <Text style={styles.sessionTimeArrow}>›</Text>
          <View style={styles.sessionTimeLine} />
        </View>
        <View style={[styles.sessionTimeBlock, styles.sessionTimeBlockRight]}>
          <Text style={styles.sessionTimeLabel}>Completed</Text>
          <Text style={styles.sessionTimeValue}>{endTime}</Text>
        </View>
      </View>
    </View>
  );
}

// ─── Empty State ──────────────────────────────────────────────────────────────

function EmptyState({ propertyName }: { propertyName: string }) {
  return (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyIcon}>🫧</Text>
      <Text style={styles.emptyTitle}>No Sessions Yet</Text>
      <Text style={styles.emptyBody}>
        Completed washes for {propertyName} will appear here.
      </Text>
    </View>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function UsageHistoryScreen() {
  const workspace = useWorkspace();
  const property = workspace.property;
  const propertyId = property?.propertyId ?? '';
  const { history, status, error } = useSessionHistory(propertyId);

  // Show cached rows instantly; only show the loader when nothing is cached yet.
  const loading = history.length === 0 && (status === 'idle' || status === 'loading');
  const errorMessage =
    status === 'error'
      ? error || 'Could not load session history. Please check your connection and try again.'
      : null;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />

      {/* Header */}
      <View style={styles.header}>
        <Pressable
          style={styles.backBtn}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/profile' as any))}
          hitSlop={12}
        >
          <Text style={styles.backBtnText}>‹</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Usage History</Text>
        {/* Spacer to balance back button */}
        <View style={{ width: 36 }} />
      </View>

      {!property ? (
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>
            {workspace.status === 'error'
              ? workspace.error || 'Could not load your property.'
              : workspace.status === 'no_property'
                ? 'Join a property to see wash history.'
                : 'Loading property…'}
          </Text>
        </View>
      ) : loading ? (
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Loading…</Text>
        </View>
      ) : (
        <>
          {errorMessage && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{errorMessage}</Text>
              <Pressable
                style={styles.retryBtn}
                onPress={() => {
                  getSessionHistory(propertyId).catch(() => {});
                }}
              >
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            </View>
          )}
          <FlatList
            data={history}
            keyExtractor={(item) => item.id}
            renderItem={({ item, index }) => <SessionRow item={item} index={index} />}
            contentContainerStyle={[
              styles.listContent,
              history.length === 0 && styles.listContentEmpty,
            ]}
            ListEmptyComponent={<EmptyState propertyName={property.propertyName} />}
            ListHeaderComponent={
              history.length > 0 ? (
                <Text style={styles.listSubtitle}>
                  {history.length} session{history.length !== 1 ? 's' : ''} ·{' '}
                  {property.propertyName}
                </Text>
              ) : undefined
            }
            showsVerticalScrollIndicator={false}
          />
        </>
      )}
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: NestColors.warmOffWhite },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },
  backBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnText: {
    fontSize: 28,
    color: NestColors.forestGreen,
    fontWeight: '300',
    lineHeight: 32,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: NestColors.darkText,
    letterSpacing: -0.2,
  },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 8,
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    color: '#92400E',
    lineHeight: 17,
  },
  retryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  retryBtnText: { fontSize: 12, fontWeight: '700', color: '#92400E' },

  // List
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  listContentEmpty: {
    flex: 1,
  },
  listSubtitle: {
    fontSize: 12,
    color: NestColors.secondaryText,
    fontWeight: '500',
    marginBottom: 12,
    marginTop: 4,
  },

  // Session card
  sessionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 10,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
  },
  sessionCardFirst: {
    // No special treatment needed; kept for potential future use
  },
  sessionTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 4,
  },
  sessionMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  sessionMachine: {
    fontSize: 16,
    fontWeight: '700',
    color: NestColors.darkText,
  },
  cycleChip: {
    backgroundColor: NestColors.forestGreen + '15',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  cycleChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: NestColors.forestGreen,
  },
  sessionDuration: {
    fontSize: 14,
    fontWeight: '700',
    color: NestColors.sageGreen,
  },
  sessionDate: {
    fontSize: 12,
    color: NestColors.secondaryText,
    marginBottom: 12,
  },

  // Time row
  sessionTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: NestColors.warmOffWhite,
    borderRadius: 10,
    padding: 10,
    gap: 8,
  },
  sessionTimeBlock: {
    flex: 1,
    alignItems: 'flex-start',
  },
  sessionTimeBlockRight: {
    alignItems: 'flex-end',
  },
  sessionTimeLabel: {
    fontSize: 10,
    color: NestColors.secondaryText,
    fontWeight: '600',
    marginBottom: 2,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sessionTimeValue: {
    fontSize: 15,
    fontWeight: '700',
    color: NestColors.darkText,
  },
  sessionTimeSeparator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  sessionTimeLine: {
    width: 12,
    height: 1,
    backgroundColor: NestColors.border,
  },
  sessionTimeArrow: {
    fontSize: 16,
    color: NestColors.secondaryText,
  },

  // Empty
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingTop: 80,
  },
  emptyIcon: { fontSize: 48, marginBottom: 16 },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: NestColors.darkText,
    marginBottom: 8,
  },
  emptyBody: {
    fontSize: 14,
    color: NestColors.secondaryText,
    textAlign: 'center',
    lineHeight: 20,
  },

  // Loading
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: 14,
    color: NestColors.secondaryText,
  },
});

