/**
 * src/app/owner/index.tsx
 * Owner Console — management-only home for owners/admins.
 *
 * Shows property pulse, live resident wash sessions with force-complete,
 * members/team, machine room stage, quick actions, and server-backed history.
 * Owners never get resident wash controls in this area.
 */

import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';

import { NestWorld as W } from '@/constants/theme';
import { usePropertyInventory, useRealtimeState, useWorkspace } from '@/hooks/useActiveProperty';
import { useOwnerTools } from '@/hooks/useOwnerTools';
import { useSessionHistory } from '@/hooks/useSessionHistory';
import {
  getCachedProfile,
  getMockProfile,
  subscribeAppState,
  type MockProfile,
} from '@/store/appState';
import { initActiveSession, initPropertyInventory } from '@/store/inventoryStore';
import { getSessionHistory } from '@/store/sessionHistoryStore';
import { forceCompleteSession, type ActivePropertySession } from '@/store/propertyAdminStore';
import { refreshWorkspace } from '@/store/workspaceStore';
import { countPropertyWashesThisMonth } from '@/lib/gamification';
import {
  Badge,
  CozyRoomStage,
  DecorativeBubbles,
  FloatingBubbles,
  Icons,
  LiveDot,
  NestIcon,
  PressableScale,
  ProgressBar,
  SectionHeader,
  StateCard,
  worldShared,
  type SymbolName,
} from '@/components/ui/NestWorld';

const TAB_BAR_HEIGHT = Platform.OS === 'ios' ? 88 : 70;

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatShortTime(iso?: string | null): string {
  if (!iso) return 'Recently';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Recently';
  const today = new Date();
  const isToday = date.toDateString() === today.toDateString();
  return (
    date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) +
    (isToday
      ? ' today'
      : ' · ' + date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }))
  );
}

function getSessionTiming(session: ActivePropertySession, nowMs: number) {
  const startedMs = new Date(session.startedAt).getTime();
  const endsMs = startedMs + session.totalMinutes * 60_000;
  if (Number.isNaN(startedMs)) {
    return { remainingLabel: '', startedLabel: '' };
  }
  if (nowMs <= 0) {
    return {
      remainingLabel: 'Running now',
      startedLabel: `Started ${formatDateTime(session.startedAt)}`,
    };
  }
  const remainingMinutes = Math.max(0, Math.ceil((endsMs - nowMs) / 60_000));
  return {
    remainingLabel:
      remainingMinutes > 0 ? `${remainingMinutes} min left` : 'Timer elapsed · not auto-released',
    startedLabel: `Started ${formatDateTime(session.startedAt)}`,
  };
}

function isInviteActive(invite: { revokedAt: string | null; expiresAt: string | null; maxUses: number | null; usesCount: number }): boolean {
  if (invite.revokedAt) return false;
  if (invite.expiresAt && new Date(invite.expiresAt).getTime() <= Date.now()) return false;
  if (invite.maxUses !== null && invite.usesCount >= invite.maxUses) return false;
  return true;
}

function HeroMetric({
  emoji,
  value,
  label,
  tone,
}: {
  emoji: string;
  value: string | number;
  label: string;
  tone: 'mint' | 'coral' | 'gold' | 'sky';
}) {
  const color =
    tone === 'mint' ? W.mint : tone === 'coral' ? '#FFB9A8' : tone === 'gold' ? W.gold : W.sky;
  return (
    <View style={styles.heroMetric}>
      <View style={styles.heroMetricTop}>
        <Text style={styles.heroMetricEmoji}>{emoji}</Text>
        <Text style={[styles.heroMetricValue, { color }]} numberOfLines={1}>
          {value}
        </Text>
      </View>
      <Text style={styles.heroMetricLabel} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

type QuickAction = {
  icon: SymbolName;
  emoji: string;
  label: string;
  sub: string;
  iconColor: string;
  iconBg: string;
  onPress: () => void;
};

export default function OwnerConsoleScreen() {
  const workspace = useWorkspace();
  const property = workspace.property;
  const propertyId = property?.propertyId ?? '';
  const role = property?.role;
  const canManage = role === 'owner' || role === 'admin';
  const realtime = useRealtimeState();

  const {
    machines,
    status: inventoryStatus,
    error: inventoryError,
  } = usePropertyInventory(property?.propertyId);
  const historySnapshot = useSessionHistory(property?.propertyId);
  const {
    snapshot,
    error: adminError,
    loading: adminLoading,
    refreshing,
    refresh,
    refreshSilent,
  } = useOwnerTools(propertyId, canManage);

  const [profile, setProfile] = useState<MockProfile | null>(() => getCachedProfile());
  const [busySessionId, setBusySessionId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    getMockProfile().then((p) => {
      if (p) setProfile(p);
    });
    const unsub = subscribeAppState(() => {
      getMockProfile().then((p) => setProfile(p));
    });
    const first = setTimeout(() => setNowMs(Date.now()), 0);
    const timer = setInterval(() => setNowMs(Date.now()), 15000);
    return () => {
      unsub();
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  if (!property) {
    if (workspace.status === 'error') {
      return (
        <SafeAreaView style={worldShared.stateWrap} edges={['top']}>
          <StatusBar style="dark" />
          <StateCard
            emoji="🏠"
            title="Could not load your property"
            body={workspace.error || 'Please check your connection and try again.'}
            actionLabel="Try Again"
            onAction={() => refreshWorkspace().catch(() => {})}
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

  const members = snapshot?.members ?? [];
  const activeSessions = snapshot?.activeSessions ?? [];
  const invites = snapshot?.invites ?? [];
  const activeInvites = invites.filter(isInviteActive).length;
  const history = historySnapshot.history;
  const monthlyWashes = countPropertyWashesThisMonth(history);
  const freeMachines = machines.filter((m) => m.status === 'available').length;
  const busyMachines = machines.filter((m) => m.status === 'occupied').length;
  const serviceMachines = machines.filter((m) => m.status === 'maintenance').length;
  const totalMachines = machines.length;
  const occupancy = totalMachines > 0 ? busyMachines / totalMachines : 0;

  const displayName = profile?.name?.trim() || (role === 'owner' ? 'Owner' : 'Admin');
  const firstName = displayName.split(' ')[0];
  const initials = displayName.slice(0, 1).toUpperCase();

  const memberName = (userId?: string, fallback?: string) => {
    if (!userId) return fallback || 'Resident';
    const member = members.find((m) => m.userId === userId);
    return (
      member?.fullName.trim() ||
      member?.email.trim() ||
      (member?.isSelf ? profile?.name?.trim() : '') ||
      fallback ||
      'Resident'
    );
  };

  const recentHistory = history.slice(0, 5);

  const syncLabel =
    realtime.status === 'connected'
      ? 'Live'
      : realtime.status === 'connecting'
        ? 'Connecting'
        : 'Refresh to update';
  const syncColor =
    realtime.status === 'connected'
      ? W.mint
      : realtime.status === 'connecting'
        ? W.sky
        : 'rgba(255,255,255,0.55)';

  const quickActions: QuickAction[] = [
    {
      icon: Icons.ticket,
      emoji: '🎟️',
      label: 'Invite',
      sub: 'Add resident',
      iconColor: '#8A6312',
      iconBg: W.goldSoft,
      onPress: () => router.push('/owner/residents' as any),
    },
    {
      icon: Icons.washer,
      emoji: '🧺',
      label: 'Machines',
      sub: 'Edit inventory',
      iconColor: W.forest,
      iconBg: W.mintSoft,
      onPress: () => router.push('/owner/machines' as any),
    },
    {
      icon: Icons.history,
      emoji: '📊',
      label: 'Activity',
      sub: 'Wash history',
      iconColor: '#2A7090',
      iconBg: W.skySoft,
      onPress: () => router.push('/owner/activity' as any),
    },
    {
      icon: Icons.people,
      emoji: '👥',
      label: 'Team',
      sub: 'Manage roles',
      iconColor: '#5F4FB0',
      iconBg: W.lavenderSoft,
      onPress: () => router.push('/owner/residents' as any),
    },
  ];

  const handleRefresh = async () => {
    await Promise.allSettled([
      refresh(),
      initPropertyInventory(propertyId),
      getSessionHistory(propertyId),
    ]);
  };

  const handleForceComplete = (session: ActivePropertySession) => {
    const timing = getSessionTiming(session, nowMs);
    Alert.alert(
      'Force Complete Wash?',
      `Mark ${session.residentName}'s ${session.cycleName} on ${session.machineName} as completed and free the machine?\n\n${timing.remainingLabel}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Force Complete',
          style: 'destructive',
          onPress: async () => {
            setBusySessionId(session.sessionId);
            const result = await forceCompleteSession(session.sessionId);
            if (!result.success) {
              Alert.alert('Could Not Complete Session', result.message);
            } else {
              await Promise.allSettled([
                initPropertyInventory(propertyId),
                initActiveSession(),
                getSessionHistory(propertyId),
                refreshSilent(),
              ]);
            }
            setBusySessionId(null);
          },
        },
      ],
    );
  };

  const errorMessage = adminError || (inventoryStatus === 'error' ? inventoryError : null);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="light" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={W.mint}
            colors={[W.forest]}
            progressBackgroundColor={W.surface}
          />
        }
      >
        {/* Hero */}
        <View style={styles.hero}>
          <DecorativeBubbles tone="dark" />
          <FloatingBubbles count={5} tone="dark" />

          <View style={styles.heroTop}>
            <View style={styles.heroUser}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initials}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.greeting} numberOfLines={1}>
                  {getGreeting()}, {firstName}
                </Text>
                <Text style={styles.subGreeting} numberOfLines={1}>
                  {property.propertyName} · {property.location || 'Property'}
                </Text>
              </View>
            </View>
            <Pressable
              style={({ pressed }) => [styles.refreshBtn, pressed && { opacity: 0.75 }]}
              onPress={handleRefresh}
              accessibilityRole="button"
              accessibilityLabel="Refresh owner console"
            >
              <NestIcon name={Icons.refresh} size={18} color="#FFFFFF" />
            </Pressable>
          </View>

          <View style={styles.heroChipsRow}>
            <View style={styles.roleChip}>
              <NestIcon name={Icons.shield} size={12} color={W.mint} />
              <Text style={styles.roleChipText}>
                {role === 'owner' ? 'OWNER CONSOLE' : 'ADMIN CONSOLE'}
              </Text>
            </View>
            <View style={styles.syncPill}>
              <View style={[styles.syncDot, { backgroundColor: syncColor }]} />
              <Text style={styles.syncText}>{syncLabel}</Text>
            </View>
          </View>

          <View style={styles.pulseCard}>
            <View style={styles.pulseTop}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.pulseKicker}>PROPERTY PULSE</Text>
                <Text style={styles.pulseTitle} numberOfLines={1}>
                  {activeSessions.length > 0
                    ? `${activeSessions.length} wash${activeSessions.length === 1 ? '' : 'es'} running now`
                    : totalMachines === 0
                      ? 'Set up your laundry room'
                      : `${freeMachines} of ${totalMachines} machines free`}
                </Text>
                <Text style={styles.pulseSub} numberOfLines={1}>
                  {serviceMachines > 0
                    ? `${serviceMachines} machine${serviceMachines === 1 ? '' : 's'} out of service`
                    : 'All machines accounted for'}
                </Text>
              </View>
              <View style={styles.occupancyBubble}>
                <Text style={styles.occupancyValue}>{Math.round(occupancy * 100)}%</Text>
                <Text style={styles.occupancyLabel}>in use</Text>
              </View>
            </View>

            <ProgressBar
              progress={occupancy}
              color={W.coral}
              trackColor="rgba(255,255,255,0.18)"
              height={7}
              style={{ marginTop: 12, marginBottom: 14 }}
            />

            <View style={styles.metricGrid}>
              <HeroMetric emoji="🫧" value={freeMachines} label="Free machines" tone="mint" />
              <HeroMetric
                emoji="🌀"
                value={activeSessions.length}
                label="Live washes"
                tone="coral"
              />
              <HeroMetric emoji="👥" value={members.length} label="Members" tone="gold" />
              <HeroMetric emoji="📅" value={monthlyWashes} label="Washes this month" tone="sky" />
            </View>
          </View>
        </View>

        {/* Body */}
        <View style={styles.body}>
          {errorMessage ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>⚠️ {errorMessage}</Text>
              <Pressable style={styles.errorRetryBtn} onPress={handleRefresh}>
                <Text style={styles.errorRetryBtnText}>Try Again</Text>
              </Pressable>
            </View>
          ) : null}

          {/* Live resident sessions */}
          <SectionHeader
            label="LIVE NOW"
            title="Who's washing"
            actionLabel="Residents"
            onAction={() => router.push('/owner/residents' as any)}
          />

          {adminLoading ? (
            <View style={styles.loadingCard}>
              <ActivityIndicator color={W.forest} />
              <Text style={styles.loadingText}>Loading live sessions…</Text>
            </View>
          ) : activeSessions.length === 0 ? (
            <View style={styles.calmCard}>
              <View style={styles.calmIconWrap}>
                <Text style={styles.calmEmoji}>🌿</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.calmTitle}>Laundry room is calm</Text>
                <Text style={styles.calmBody}>
                  No resident has an active wash right now. New sessions appear here in realtime.
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.sessionList}>
              {activeSessions.map((session) => {
                const timing = getSessionTiming(session, nowMs);
                const isBusy = busySessionId === session.sessionId;
                const endsMs =
                  new Date(session.startedAt).getTime() + session.totalMinutes * 60_000;
                const remainingMs =
                  nowMs > 0 ? Math.max(0, endsMs - nowMs) : session.totalMinutes * 60_000;
                const progress = Math.max(
                  0,
                  Math.min(
                    1,
                    session.totalMinutes > 0
                      ? 1 - remainingMs / (session.totalMinutes * 60_000)
                      : 0,
                  ),
                );
                return (
                  <View key={session.sessionId} style={styles.sessionCard}>
                    <View style={styles.sessionTop}>
                      <View style={styles.sessionAvatar}>
                        <Text style={styles.sessionAvatarText}>
                          {session.residentName.slice(0, 1).toUpperCase()}
                        </Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.sessionNameRow}>
                          <Text style={styles.sessionResident} numberOfLines={1}>
                            {session.residentName}
                            {session.isOwn ? ' (You)' : ''}
                          </Text>
                          <LiveDot color={W.coral} size={6} />
                        </View>
                        <Text style={styles.sessionMeta} numberOfLines={1}>
                          {session.machineName}
                          {session.machineCode ? ` · ${session.machineCode}` : ''} ·{' '}
                          {session.cycleName}
                        </Text>
                      </View>
                      <View style={styles.timePill}>
                        <Text style={styles.timePillText} numberOfLines={1}>
                          {timing.remainingLabel.replace(' · not auto-released', '')}
                        </Text>
                      </View>
                    </View>

                    <ProgressBar
                      progress={progress}
                      color={W.coral}
                      trackColor="rgba(224,122,95,0.16)"
                      height={5}
                      style={{ marginTop: 10 }}
                    />

                    <View style={styles.sessionFooter}>
                      <Text style={styles.sessionStarted} numberOfLines={1}>
                        {timing.startedLabel}
                      </Text>
                      <Pressable
                        style={({ pressed }) => [
                          styles.forceBtn,
                          isBusy && styles.btnDisabled,
                          pressed && { opacity: 0.8 },
                        ]}
                        onPress={() => handleForceComplete(session)}
                        disabled={isBusy}
                        accessibilityRole="button"
                        accessibilityLabel={`Force complete ${session.residentName}'s wash`}
                      >
                        <Text style={styles.forceBtnText}>
                          {isBusy ? 'Completing…' : 'Force Complete'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* Quick actions */}
          <SectionHeader title="Quick actions" label="MANAGE YOUR PROPERTY" />
          <View style={styles.quickGrid}>
            {quickActions.map((action) => (
              <PressableScale
                key={action.label}
                style={styles.quickCard}
                onPress={action.onPress}
                accessibilityLabel={`${action.label}, ${action.sub}`}
              >
                <View style={[styles.quickIcon, { backgroundColor: action.iconBg }]}>
                  <NestIcon name={action.icon} size={19} color={action.iconColor} />
                </View>
                <Text style={styles.quickLabel}>{action.label}</Text>
                <Text style={styles.quickSub} numberOfLines={1}>
                  {action.sub}
                </Text>
              </PressableScale>
            ))}
          </View>

          {/* Laundry room stage */}
          <SectionHeader
            label="PROPERTY ROOM"
            title="Laundry room live view"
            actionLabel="Manage"
            onAction={() => router.push('/owner/machines' as any)}
          />
          <CozyRoomStage
            machines={machines}
            maxPods={4}
            onPressMachine={() => router.push('/owner/machines' as any)}
            onMorePress={() => router.push('/owner/machines' as any)}
            emptyTitle="No machines configured"
            emptyBody="Add washing machines so residents can see live availability."
            emptyActionLabel="Add machines →"
            onEmptyPress={() => router.push('/owner/machines' as any)}
            style={{ marginBottom: 20 }}
          />

          {/* Recent resident activity */}
          <SectionHeader
            label={`${history.length} COMPLETED ${history.length === 1 ? 'WASH' : 'WASHES'} ON SERVER`}
            title="Resident activity"
            actionLabel="View all"
            onAction={() => router.push('/owner/activity' as any)}
          />
          <View style={styles.activityCard}>
            {recentHistory.length === 0 ? (
              <View style={styles.activityEmpty}>
                <Text style={styles.activityEmptyEmoji}>🫧</Text>
                <Text style={styles.activityEmptyTitle}>No completed washes yet</Text>
                <Text style={styles.activityEmptyBody}>
                  Completed resident washes for {property.propertyName} will show up here.
                </Text>
              </View>
            ) : (
              recentHistory.map((item, index) => (
                <React.Fragment key={item.id}>
                  <View style={styles.activityRow}>
                    <View
                      style={[
                        styles.activityIcon,
                        { backgroundColor: item.isOwn ? W.mintSoft : W.sageSoft },
                      ]}
                    >
                      <NestIcon
                        name={Icons.washer}
                        size={14}
                        color={item.isOwn ? W.forest : '#5C7D6A'}
                      />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.activityName} numberOfLines={1}>
                        {memberName(item.userId, item.isOwn ? 'You' : 'Resident')}
                      </Text>
                      <Text style={styles.activityAction} numberOfLines={1}>
                        {item.machineName} · {item.cycleLabel}
                      </Text>
                    </View>
                    <Text style={styles.activityTime} numberOfLines={2}>
                      {formatShortTime(item.completedAt)}
                    </Text>
                  </View>
                  {index < recentHistory.length - 1 ? <View style={styles.divider} /> : null}
                </React.Fragment>
              ))
            )}
          </View>

          {/* Team preview */}
          <SectionHeader
            label={
              activeInvites > 0
                ? `${activeInvites} ACTIVE INVITE${activeInvites === 1 ? '' : 'S'}`
                : `${members.length} MEMBERS`
            }
            title="Your residents & team"
            actionLabel="Manage"
            onAction={() => router.push('/owner/residents' as any)}
          />
          <View style={styles.teamCard}>
            {members.length === 0 ? (
              <View style={styles.activityEmpty}>
                <Text style={styles.activityEmptyEmoji}>👥</Text>
                <Text style={styles.activityEmptyTitle}>No members loaded</Text>
                <Text style={styles.activityEmptyBody}>
                  {adminLoading
                    ? 'Loading members from the server…'
                    : 'Pull to refresh or add members with an invite code.'}
                </Text>
              </View>
            ) : (
              members.slice(0, 4).map((member, index) => {
                const name =
                  member.fullName.trim() || member.email.trim() || 'Resident';
                const roleLabel =
                  member.role === 'owner' ? 'Owner' : member.role === 'admin' ? 'Admin' : 'Resident';
                return (
                  <React.Fragment key={member.userId}>
                    <View style={styles.memberRow}>
                      <View style={styles.memberAvatar}>
                        <Text style={styles.memberAvatarText}>
                          {name.slice(0, 1).toUpperCase()}
                        </Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.memberName} numberOfLines={1}>
                          {name}
                          {member.isSelf ? ' (You)' : ''}
                        </Text>
                        <Text style={styles.memberMeta} numberOfLines={1}>
                          {member.email || 'No email'}
                          {member.roomNumber ? ` · Room ${member.roomNumber}` : ''}
                        </Text>
                      </View>
                      {member.hasActiveSession ? (
                        <Badge label="WASHING" bg={W.coralSoft} color="#9C4530" />
                      ) : null}
                      <Badge
                        label={roleLabel.toUpperCase()}
                        bg={
                          member.role === 'owner'
                            ? W.goldSoft
                            : member.role === 'admin'
                              ? W.lavenderSoft
                              : W.bgDeep
                        }
                        color={
                          member.role === 'owner'
                            ? '#8A6312'
                            : member.role === 'admin'
                              ? '#5F4FB0'
                              : W.muted
                        }
                      />
                    </View>
                    {index < Math.min(members.length, 4) - 1 ? (
                      <View style={styles.divider} />
                    ) : null}
                  </React.Fragment>
                );
              })
            )}
          </View>

          <View style={styles.footerNote}>
            <Text style={styles.footerNoteText}>
              Machines, live sessions, members, invites, and wash history are synced with Supabase.
              Drying spaces remain a demo preview and are not shown in the owner console.
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: W.forest },
  scroll: { flex: 1, backgroundColor: W.bg },
  scrollContent: { paddingBottom: TAB_BAR_HEIGHT + 28 },

  // Hero
  hero: {
    backgroundColor: W.forest,
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'android' ? 8 : 6,
    paddingBottom: 24,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    overflow: 'hidden',
    gap: 12,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  heroUser: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: W.gold,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.55)',
  },
  avatarText: { fontSize: 17, fontWeight: '900', color: '#5B3E07' },
  greeting: { fontSize: 16, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.2 },
  subGreeting: { fontSize: 11.5, color: 'rgba(255,255,255,0.7)', marginTop: 1, fontWeight: '500' },
  refreshBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroChipsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  roleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(159,228,194,0.16)',
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: 'rgba(159,228,194,0.28)',
  },
  roleChipText: { fontSize: 9, fontWeight: '900', color: W.mint, letterSpacing: 1 },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(0,0,0,0.18)',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginLeft: 'auto',
  },
  syncDot: { width: 6, height: 6, borderRadius: 3 },
  syncText: { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.88)' },

  pulseCard: {
    backgroundColor: 'rgba(255,255,255,0.11)',
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  pulseTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pulseKicker: {
    fontSize: 9,
    fontWeight: '900',
    color: W.mint,
    letterSpacing: 1.4,
    marginBottom: 3,
  },
  pulseTitle: { fontSize: 19, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.35 },
  pulseSub: { fontSize: 11, color: 'rgba(255,255,255,0.66)', marginTop: 2, fontWeight: '500' },
  occupancyBubble: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: 'rgba(0,0,0,0.18)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  occupancyValue: { fontSize: 17, fontWeight: '900', color: '#FFFFFF' },
  occupancyLabel: { fontSize: 8.5, fontWeight: '700', color: 'rgba(255,255,255,0.62)' },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  heroMetric: {
    width: '48.4%',
    backgroundColor: 'rgba(0,0,0,0.16)',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  heroMetricTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroMetricEmoji: { fontSize: 13 },
  heroMetricValue: { fontSize: 21, fontWeight: '900', letterSpacing: -0.5 },
  heroMetricLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.65)',
    marginTop: 2,
    lineHeight: 14,
  },

  // Body
  body: { backgroundColor: W.bg, paddingHorizontal: 16, paddingTop: 18 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
    backgroundColor: W.goldSoft,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#F0DEAE',
  },
  errorBannerText: { flex: 1, fontSize: 12, color: '#6B4C0E', lineHeight: 17, fontWeight: '600' },
  errorRetryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  errorRetryBtnText: { fontSize: 11, fontWeight: '800', color: W.forest },
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: W.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: W.border,
    padding: 16,
    marginBottom: 18,
  },
  loadingText: { fontSize: 12.5, color: W.muted, fontWeight: '600' },

  calmCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: W.mintSoft,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#CDE8DA',
    padding: 14,
    marginBottom: 18,
  },
  calmIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calmEmoji: { fontSize: 21 },
  calmTitle: { fontSize: 13.5, fontWeight: '800', color: W.ink, marginBottom: 2 },
  calmBody: { fontSize: 11.5, color: W.muted, lineHeight: 16 },

  sessionList: { gap: 10, marginBottom: 18 },
  sessionCard: {
    backgroundColor: W.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: W.border,
    padding: 14,
    shadowColor: '#0E3528',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  sessionTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sessionAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: W.coralSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sessionAvatarText: { fontSize: 15, fontWeight: '900', color: '#9C4530' },
  sessionNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sessionResident: { fontSize: 13.5, fontWeight: '800', color: W.ink, flexShrink: 1 },
  sessionMeta: { fontSize: 11, color: W.muted, fontWeight: '600', marginTop: 2 },
  timePill: {
    backgroundColor: W.coralSoft,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    maxWidth: 106,
  },
  timePillText: { fontSize: 9.5, fontWeight: '800', color: '#9C4530' },
  sessionFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 10,
  },
  sessionStarted: { flex: 1, fontSize: 10, color: W.faint, fontWeight: '600' },
  forceBtn: {
    backgroundColor: W.coralSoft,
    borderRadius: 11,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: '#F1D2C8',
  },
  forceBtnText: { fontSize: 10.5, fontWeight: '800', color: '#9C4530' },
  btnDisabled: { opacity: 0.55 },

  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 18,
  },
  quickCard: {
    width: '48.3%',
    backgroundColor: W.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: W.border,
    padding: 13,
    shadowColor: '#0E3528',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  quickIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 9,
  },
  quickLabel: { fontSize: 13.5, fontWeight: '800', color: W.ink },
  quickSub: { fontSize: 10.5, color: W.muted, fontWeight: '600', marginTop: 1 },

  activityCard: {
    backgroundColor: W.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: W.border,
    padding: 6,
    marginBottom: 20,
    shadowColor: '#0E3528',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  activityEmpty: { alignItems: 'center', paddingVertical: 22, paddingHorizontal: 16, gap: 4 },
  activityEmptyEmoji: { fontSize: 28 },
  activityEmptyTitle: { fontSize: 13.5, fontWeight: '800', color: W.ink },
  activityEmptyBody: { fontSize: 11.5, color: W.muted, textAlign: 'center', lineHeight: 17 },
  activityRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 },
  activityIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityName: { fontSize: 12.5, fontWeight: '800', color: W.ink },
  activityAction: { fontSize: 11, color: W.muted, fontWeight: '600', marginTop: 1 },
  activityTime: { fontSize: 10, color: W.faint, fontWeight: '600', textAlign: 'right', maxWidth: 92 },
  divider: { height: 1, backgroundColor: W.border, marginHorizontal: 10 },

  teamCard: {
    backgroundColor: W.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: W.border,
    padding: 6,
    marginBottom: 20,
    shadowColor: '#0E3528',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 10 },
  memberAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: W.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberAvatarText: { fontSize: 13, fontWeight: '900', color: W.forest },
  memberName: { fontSize: 12.5, fontWeight: '800', color: W.ink },
  memberMeta: { fontSize: 10.5, color: W.muted, fontWeight: '600', marginTop: 1 },

  footerNote: { paddingHorizontal: 4, paddingBottom: 12 },
  footerNoteText: {
    fontSize: 10.5,
    color: W.faint,
    lineHeight: 15,
    textAlign: 'center',
    fontWeight: '500',
  },
});
