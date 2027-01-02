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

import { NestWorld as W } from '@/constants/theme';
import { useWorkspace } from '@/hooks/useActiveProperty';
import { useSessionHistory } from '@/hooks/useSessionHistory';
import {
  CompletedSession,
  getSessionHistory,
} from '@/store/sessionHistoryStore';
import {
  DecorativeBubbles,
  SectionHeader,
  StateCard,
  WorldHeader,
} from '@/components/ui/NestWorld';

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

function SessionRow({ item }: { item: CompletedSession }) {
  const startDate = formatDate(item.startedAt);
  const startTime = formatTime(item.startedAt);
  const endTime = formatTime(item.completedAt);
  const duration = formatDuration(item.totalMinutes);

  return (
    <View style={styles.sessionCard}>
      <View style={styles.sessionTop}>
        <View style={styles.sessionMeta}>
          <Text style={styles.sessionMachine} numberOfLines={1}>
            {item.machineName}
          </Text>
          <View style={styles.cycleChip}>
            <Text style={styles.cycleChipText}>{item.cycleLabel}</Text>
          </View>
        </View>
        <View style={styles.durationChip}>
          <Text style={styles.sessionDuration}>{duration}</Text>
        </View>
      </View>

      <Text style={styles.sessionDate}>{startDate}</Text>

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

  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace('/profile' as any);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="light" />

      <WorldHeader
        title="Usage History"
        subtitle={property ? property.propertyName : 'Completed washes'}
        onBack={goBack}
        onBackLabel="Back to Profile"
      >
        <View style={styles.heroCard}>
          <DecorativeBubbles tone="dark" style={{ opacity: 0.5 }} />
          <View style={styles.heroIconWrap}>
            <Text style={styles.heroEmoji}>🧺</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>
              {history.length === 0
                ? 'No washes logged yet'
                : `${history.length} completed wash${history.length !== 1 ? 'es' : ''}`}
            </Text>
            <Text style={styles.heroSub}>
              Every completed session for your property is saved here on the server.
            </Text>
          </View>
        </View>
      </WorldHeader>

      {!property ? (
        <View style={styles.centerWrap}>
          <StateCard
            emoji="🏠"
            title={
              workspace.status === 'error'
                ? 'Could not load your property'
                : workspace.status === 'no_property'
                  ? 'Join a property first'
                  : 'Loading property…'
            }
            body={
              workspace.status === 'error'
                ? workspace.error || 'Please check your connection and try again.'
                : workspace.status === 'no_property'
                  ? 'Join or create a PG to see wash history.'
                  : undefined
            }
          />
        </View>
      ) : loading ? (
        <View style={styles.centerWrap}>
          <Text style={styles.loadingText}>Loading wash history…</Text>
        </View>
      ) : (
        <FlatList
          style={styles.list}
          data={history}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <SessionRow item={item} />}
          contentContainerStyle={[
            styles.listContent,
            history.length === 0 && styles.listContentEmpty,
          ]}
          ListHeaderComponent={
            history.length > 0 ? (
              <View style={styles.listHeader}>
                {errorMessage ? (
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
                ) : null}
                <SectionHeader
                  label="RECENT FIRST"
                  title="Completed sessions"
                  actionLabel={errorMessage ? undefined : 'Refresh'}
                  onAction={
                    errorMessage
                      ? undefined
                      : () => {
                          getSessionHistory(propertyId).catch(() => {});
                        }
                  }
                />
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              {errorMessage ? (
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
              ) : null}
              <StateCard
                emoji="🫧"
                title="No Sessions Yet"
                body={`Completed washes for ${property.propertyName} will appear here once you mark a session complete.`}
              />
            </View>
          }
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: W.forest },

  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(255,255,255,0.11)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    padding: 14,
    overflow: 'hidden',
  },
  heroIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroEmoji: { fontSize: 22 },
  heroTitle: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  heroSub: {
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.7)',
    lineHeight: 16,
    marginTop: 2,
  },

  list: { flex: 1, backgroundColor: W.bg },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 48,
  },
  listContentEmpty: { flexGrow: 1, justifyContent: 'center' },
  listHeader: { marginBottom: 12 },
  centerWrap: {
    flex: 1,
    backgroundColor: W.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  loadingText: { fontSize: 14, color: W.muted, fontWeight: '600' },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
    backgroundColor: W.goldSoft,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#F0DEAE',
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    color: '#6B4C0E',
    lineHeight: 17,
    fontWeight: '600',
  },
  retryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  retryBtnText: { fontSize: 12, fontWeight: '800', color: W.forest },

  // Session card
  sessionCard: {
    backgroundColor: W.surface,
    borderRadius: 20,
    padding: 15,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: W.border,
    elevation: 2,
    shadowColor: '#0E3528',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
  },
  sessionTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
    gap: 8,
  },
  sessionMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  sessionMachine: {
    fontSize: 15.5,
    fontWeight: '800',
    color: W.ink,
    flexShrink: 1,
  },
  cycleChip: {
    backgroundColor: W.mintSoft,
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  cycleChipText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: W.forest,
  },
  durationChip: {
    backgroundColor: W.bg,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  sessionDuration: {
    fontSize: 12.5,
    fontWeight: '800',
    color: W.forest,
  },
  sessionDate: {
    fontSize: 11.5,
    color: W.faint,
    fontWeight: '600',
    marginBottom: 10,
  },

  // Time row
  sessionTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: W.bg,
    borderRadius: 14,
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
    fontSize: 9,
    color: W.faint,
    fontWeight: '800',
    marginBottom: 2,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  sessionTimeValue: {
    fontSize: 14.5,
    fontWeight: '800',
    color: W.ink,
  },
  sessionTimeSeparator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  sessionTimeLine: {
    width: 10,
    height: 1.5,
    backgroundColor: W.border,
  },
  sessionTimeArrow: {
    fontSize: 16,
    color: W.faint,
  },

  // Empty
  emptyWrap: { paddingHorizontal: 4 },
});
