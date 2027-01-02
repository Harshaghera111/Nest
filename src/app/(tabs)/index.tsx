/**
 * src/app/(tabs)/index.tsx
 * Resident Home — calm, editorial laundry dashboard.
 *
 * All machine, session, and history data is server-backed via Supabase
 * (inventoryStore, workspaceStore, sessionHistoryStore). Drying spaces remain
 * demo-only and are explicitly labelled.
 */

import React, { useState, useEffect } from 'react';
import {
  ScrollView,
  View,
  Text,
  StyleSheet,
  Platform,
  Pressable,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';

import {
  DRYING_SPACES,
  getActiveSession,
  ActiveSession,
  Machine,
} from '@/data/mockData';
import { usePropertyInventory, useRealtimeState, useWorkspace } from '@/hooks/useActiveProperty';
import { useSessionHistory } from '@/hooks/useSessionHistory';
import { initPropertyInventory, subscribeInventory } from '@/store/inventoryStore';
import {
  getMockProfile,
  getCachedProfile,
  subscribeAppState,
  type MockProfile,
} from '@/store/appState';
import { refreshWorkspace } from '@/store/workspaceStore';
import { NestWorld as W } from '@/constants/theme';
import {
  countOwnWashes,
  countPropertyWashesThisMonth,
  getNextWashBadge,
  getWashBadges,
  getWashLevel,
  getWashStreak,
} from '@/lib/gamification';
import {
  BadgeShelf,
  CozyRoomStage,
  DecorativeBubbles,
  Icons,
  LevelCard,
  LiveDot,
  NestIcon,
  PressableScale,
  ProgressBar,
  QuestCard,
  SectionHeader,
  StatTile,
  StateCard,
  StatusPill,
  machinePodStatus,
  worldShared,
  type SymbolName,
} from '@/components/ui/NestWorld';

const TAB_BAR_HEIGHT = Platform.OS === 'ios' ? 88 : 70;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatDate(): string {
  return new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

const ACTIVITY_ICONS: Record<string, SymbolName> = {
  bubble: Icons.sparkles,
  clock: Icons.clock,
};

// ─── Top bar ──────────────────────────────────────────────────────────────────

function HomeTopBar({
  propertyName,
  location,
  resident,
}: {
  propertyName: string;
  location: string;
  resident?: MockProfile | null;
}) {
  const displayName = resident?.name?.trim() || 'Resident';
  const displayRoom = resident?.room ? ` · Room ${resident.room}` : '';
  const initials = displayName.slice(0, 1).toUpperCase();

  return (
    <View style={s.topBar}>
      <View style={s.identity}>
        <View style={s.avatar}>
          <Text style={s.avatarText}>{initials}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.eyebrow} numberOfLines={1}>
            {propertyName.toUpperCase()} · {location.toUpperCase()}
          </Text>
          <Text style={s.greeting} numberOfLines={1}>
            {getGreeting()}, {displayName}
          </Text>
          <Text style={s.subGreeting} numberOfLines={1}>
            {formatDate()}
            {displayRoom}
          </Text>
        </View>
      </View>

      <Pressable
        style={({ pressed }) => [s.notifBtn, pressed && { opacity: 0.7 }]}
        onPress={() =>
          Alert.alert(
            'Notifications',
            'Wash completion notifications are not connected yet. Nest never sends fake alerts — check your active session for live progress.',
          )
        }
        accessibilityRole="button"
        accessibilityLabel="Notifications"
      >
        <NestIcon name={Icons.bell} size={18} color={W.ink} />
      </Pressable>
    </View>
  );
}

// ─── Laundry status card ──────────────────────────────────────────────────────

function LaundryStatusCard({
  machines,
  location,
}: {
  machines: Machine[];
  location: string;
}) {
  const realtime = useRealtimeState();
  const free = machines.filter((m) => m.status === 'available').length;
  const total = machines.length;
  const preview = machines.slice(0, 4);
  const overflow = Math.max(0, total - preview.length);

  const syncLabel =
    realtime.status === 'connected'
      ? 'Live'
      : realtime.status === 'connecting'
        ? 'Connecting'
        : 'Saved data';
  const syncColor =
    realtime.status === 'connected'
      ? W.mint
      : realtime.status === 'connecting'
        ? W.sky
        : 'rgba(255,255,255,0.55)';

  return (
    <View style={s.statusCard}>
      <DecorativeBubbles tone="dark" />
      <View style={s.statusTop}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.statusKicker}>LAUNDRY ROOM</Text>
          <Text style={s.statusTitle} numberOfLines={1}>
            {total === 0
              ? 'No machines yet'
              : free > 0
                ? `${free} ${free === 1 ? 'machine' : 'machines'} ready`
                : 'All machines busy'}
          </Text>
          <Text style={s.statusSub} numberOfLines={1}>
            {location} · {total} {total === 1 ? 'machine' : 'machines'}
          </Text>
        </View>
        <View style={s.syncPill}>
          <View style={[s.syncDot, { backgroundColor: syncColor }]} />
          <Text style={s.syncText}>{syncLabel}</Text>
        </View>
      </View>

      {total === 0 ? (
        <Pressable
          style={s.statusEmpty}
          onPress={() => router.push({ pathname: '/laundry' } as any)}
        >
          <NestIcon name={Icons.info} size={16} color={W.mint} />
          <Text style={s.statusEmptyText}>
            No washing machines configured yet. Open the laundry room to see details.
          </Text>
        </Pressable>
      ) : (
        <View style={s.machineChipsRow}>
          {preview.map((m) => {
            const podStatus = machinePodStatus(m);
            const podLabel =
              podStatus === 'available'
                ? 'Free'
                : podStatus === 'occupied' && typeof m.remainingMinutes === 'number'
                  ? `${m.remainingMinutes}m`
                  : podStatus === 'occupied'
                    ? 'Busy'
                    : 'Out';
            const dotColor =
              podStatus === 'available'
                ? '#4FC08D'
                : podStatus === 'occupied'
                  ? '#F0A28C'
                  : 'rgba(255,255,255,0.5)';
            return (
              <PressableScale
                key={m.id}
                onPress={() =>
                  router.push({ pathname: '/laundry/machine', params: { id: m.id } } as any)
                }
                style={s.machineChip}
                accessibilityLabel={`${m.label}, ${podLabel}`}
              >
                <View style={[s.machineChipDot, { backgroundColor: dotColor }]} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.machineChipCode} numberOfLines={1}>
                    {m.code || m.slotId || m.label}
                  </Text>
                  <Text style={s.machineChipState} numberOfLines={1}>
                    {podLabel}
                  </Text>
                </View>
              </PressableScale>
            );
          })}
          {overflow > 0 && (
            <PressableScale
              onPress={() => router.push({ pathname: '/laundry' } as any)}
              style={[s.machineChip, s.machineChipMore]}
              accessibilityLabel={`${overflow} more machines`}
            >
              <Text style={s.machineChipMoreText}>+{overflow}</Text>
            </PressableScale>
          )}
        </View>
      )}

      <PressableScale
        onPress={() => router.push({ pathname: '/laundry' } as any)}
        style={s.statusBtn}
        accessibilityLabel="Open laundry room"
      >
        <Text style={s.statusBtnText}>Open laundry room</Text>
        <NestIcon name={Icons.chevronRight} size={15} color={W.forestDeep} />
      </PressableScale>
    </View>
  );
}

// ─── Availability summary ─────────────────────────────────────────────────────

function AvailabilityRow({ machines }: { machines: Machine[] }) {
  const freeMachines = machines.filter((m) => m.status === 'available').length;
  const totalMachines = machines.length;
  const freeDrying = DRYING_SPACES.filter((d) => d.status === 'available').length;
  const totalDrying = DRYING_SPACES.length;

  return (
    <View style={s.availRow}>
      <PressableScale
        style={s.availCard}
        onPress={() => router.push({ pathname: '/laundry' } as any)}
        accessibilityLabel={`Washing machines, ${freeMachines} of ${totalMachines} available`}
      >
        <View style={s.availTop}>
          <View style={[s.availIcon, { backgroundColor: W.mintSoft }]}>
            <NestIcon name={Icons.washer} size={17} color={W.forest} />
          </View>
          <StatusPill
            status={totalMachines === 0 ? 'maintenance' : freeMachines > 0 ? 'available' : 'occupied'}
            label={
              totalMachines === 0 ? 'None' : freeMachines > 0 ? `${freeMachines} free` : 'All busy'
            }
            size="sm"
          />
        </View>
        <View style={s.availCountRow}>
          <Text style={s.availCount}>{freeMachines}</Text>
          <Text style={s.availOf}>/ {totalMachines}</Text>
        </View>
        <Text style={s.availLabel}>Washing machines</Text>
        <ProgressBar
          progress={totalMachines > 0 ? freeMachines / totalMachines : 0}
          color={totalMachines === 0 ? '#B7C2BC' : freeMachines > 0 ? W.forestMid : W.coral}
          trackColor={W.bgDeep}
          height={5}
          style={{ marginTop: 10 }}
        />
        <Text style={s.availSub}>
          {totalMachines === 0 ? 'No machines configured' : `${freeMachines} of ${totalMachines} available`}
        </Text>
      </PressableScale>

      <PressableScale
        style={s.availCard}
        onPress={() => router.push({ pathname: '/drying' } as any)}
        accessibilityLabel={`Drying spaces preview, ${freeDrying} of ${totalDrying} free`}
      >
        <View style={s.availTop}>
          <View style={[s.availIcon, { backgroundColor: W.skySoft }]}>
            <NestIcon name={Icons.wind} size={17} color="#2A7090" />
          </View>
          <View style={s.demoChip}>
            <Text style={s.demoChipText}>DEMO</Text>
          </View>
        </View>
        <View style={s.availCountRow}>
          <Text style={s.availCount}>{freeDrying}</Text>
          <Text style={s.availOf}>/ {totalDrying}</Text>
        </View>
        <Text style={s.availLabel}>Drying spaces</Text>
        <ProgressBar
          progress={totalDrying > 0 ? freeDrying / totalDrying : 0}
          color="#4A9DB8"
          trackColor={W.bgDeep}
          height={5}
          style={{ marginTop: 10 }}
        />
        <Text style={s.availSub}>Preview only · not live yet</Text>
      </PressableScale>
    </View>
  );
}

// ─── Active Session Card ──────────────────────────────────────────────────────

function ActiveSessionCard({ session }: { session: ActiveSession }) {
  const progress = Math.min(session.elapsedMinutes / (session.totalMinutes || 1), 1);
  const remaining = Math.max(session.totalMinutes - session.elapsedMinutes, 0);
  const isDone = session.stage === 'Done' || remaining === 0;
  const stages = ['Wash', 'Rinse', 'Spin'] as const;
  const stageIdx = isDone
    ? stages.length
    : stages.indexOf(session.stage as (typeof stages)[number]);

  return (
    <PressableScale
      style={s.sessionCard}
      onPress={() => router.push({ pathname: '/session' } as any)}
      accessibilityLabel={`Active session on ${session.machineName}, open session details`}
    >
      <View style={s.sessionTop}>
        <View style={[s.sessionMachineIcon, isDone && { backgroundColor: W.goldSoft }]}>
          <NestIcon
            name={isDone ? Icons.check : Icons.washerFill}
            size={20}
            color={isDone ? '#8A6312' : W.forest}
          />
        </View>

        <View style={s.sessionInfo}>
          <View style={s.sessionLiveRow}>
            <LiveDot color={isDone ? W.gold : W.forestMid} size={6} />
            <Text style={s.liveLabel}>
              {isDone ? 'Ready for collection' : 'Active session'}
            </Text>
          </View>
          <Text style={s.sessionMachineName} numberOfLines={1}>
            {session.machineName}
          </Text>
          <Text style={s.sessionCycleName} numberOfLines={1}>
            {session.cycleLabel}
          </Text>
        </View>

        <View style={[s.sessionTimePill, isDone && { backgroundColor: W.goldSoft }]}>
          <Text style={[s.sessionTimeValue, isDone && { fontSize: 16, color: '#8A6312' }]}>
            {isDone ? 'Done' : remaining}
          </Text>
          <Text style={s.sessionTimeUnit}>{isDone ? 'Collect' : 'min left'}</Text>
        </View>
      </View>

      <ProgressBar
        progress={progress}
        color={isDone ? W.gold : W.forestMid}
        trackColor={W.bgDeep}
        height={5}
        style={{ marginBottom: 12 }}
      />

      <View style={s.stageRow}>
        {stages.map((stage, i) => (
          <View key={stage} style={s.stageItem}>
            <View
              style={[
                s.stageDotSmall,
                { backgroundColor: i <= stageIdx ? W.forestMid : W.border },
              ]}
            />
            <Text
              style={[
                s.stageLabel,
                { color: i <= stageIdx ? W.ink : W.faint },
              ]}
            >
              {stage}
            </Text>
          </View>
        ))}
        <Text style={s.sessionTapHint}>Open session →</Text>
      </View>
    </PressableScale>
  );
}

// ─── Quick Actions ────────────────────────────────────────────────────────────

type QAction = {
  icon: SymbolName;
  label: string;
  onPress: () => void;
  iconColor: string;
  iconBg: string;
  demo?: boolean;
};

function QuickActions({ canManage }: { canManage: boolean }) {
  const actions: QAction[] = [
    {
      icon: Icons.washer,
      label: 'Laundry',
      onPress: () => router.push({ pathname: '/laundry' } as any),
      iconColor: W.forest,
      iconBg: W.mintSoft,
    },
    {
      icon: Icons.timer,
      label: 'My Session',
      onPress: () => router.push({ pathname: '/session' } as any),
      iconColor: '#8A6312',
      iconBg: W.goldSoft,
    },
    {
      icon: Icons.history,
      label: 'History',
      onPress: () => router.push('/profile/history' as any),
      iconColor: '#2A7090',
      iconBg: W.skySoft,
    },
    canManage
      ? {
          icon: Icons.settings,
          label: 'Owner Tools',
          onPress: () => router.push('/profile/owner-tools' as any),
          iconColor: '#6B4C0E',
          iconBg: W.goldSoft,
        }
      : {
          icon: Icons.wind,
          label: 'Drying',
          demo: true,
          onPress: () => router.push({ pathname: '/drying' } as any),
          iconColor: '#2A7090',
          iconBg: W.skySoft,
        },
  ];

  return (
    <View style={s.quickRow}>
      {actions.map((a) => (
        <PressableScale key={a.label} style={s.quickCard} onPress={a.onPress} accessibilityLabel={a.label}>
          <View style={[s.quickIconBg, { backgroundColor: a.iconBg }]}>
            <NestIcon name={a.icon} size={19} color={a.iconColor} />
          </View>
          <Text style={s.quickLabel} numberOfLines={1}>
            {a.label}
          </Text>
          {a.demo ? (
            <View style={s.quickDemo}>
              <Text style={s.quickDemoText}>DEMO</Text>
            </View>
          ) : null}
        </PressableScale>
      ))}
    </View>
  );
}

// ─── Machine preview ──────────────────────────────────────────────────────────

function LaundryRoomPreview({
  machines,
  propertyName,
  location,
  canManage,
}: {
  machines: Machine[];
  propertyName: string;
  location: string;
  canManage: boolean;
}) {
  const total = machines.length;

  return (
    <View style={s.roomCard}>
      <View style={s.roomHeader}>
        <View style={s.roomHeaderIcon}>
          <NestIcon name={Icons.washer} size={17} color={W.forest} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.roomCardTitle}>Laundry Room</Text>
          <Text style={s.roomCardSub} numberOfLines={1}>
            {propertyName} · {location}
          </Text>
        </View>
        <Pressable
          style={s.viewAllBtn}
          onPress={() => router.push({ pathname: '/laundry' } as any)}
          hitSlop={6}
        >
          <Text style={s.viewAllText}>View all</Text>
          <NestIcon name={Icons.chevronRight} size={12} color={W.forest} />
        </Pressable>
      </View>

      <CozyRoomStage
        machines={machines}
        maxPods={4}
        onPressMachine={(m) =>
          router.push({ pathname: '/laundry/machine', params: { id: m.id } } as any)
        }
        onMorePress={() => router.push({ pathname: '/laundry' } as any)}
        emptyTitle={canManage ? 'No machines configured' : 'No machines yet'}
        emptyBody={
          canManage
            ? 'Add washing machines for this property so residents can see live availability.'
            : 'Ask your property owner or admin to add washing machines.'
        }
        emptyActionLabel={canManage ? 'Manage inventory →' : undefined}
        onEmptyPress={
          canManage ? () => router.push({ pathname: '/laundry/manage' } as any) : undefined
        }
      />

      {total > 0 && (
        <PressableScale
          style={s.moreMachinesBtn}
          onPress={() => router.push({ pathname: '/laundry' } as any)}
        >
          <Text style={s.moreMachinesText}>
            {total} {total === 1 ? 'machine' : 'machines'} live in this room
          </Text>
          <NestIcon name={Icons.chevronRight} size={13} color={W.forest} />
        </PressableScale>
      )}
    </View>
  );
}

// ─── Recent Activity (server-backed) ──────────────────────────────────────────

function RecentActivity({
  machines,
  propertyId,
  propertyName,
  residentName = 'Resident',
}: {
  machines: Machine[];
  propertyId: string;
  propertyName: string;
  residentName?: string;
}) {
  const { history, error } = useSessionHistory(propertyId);

  const historyItems = history.slice(0, 6).map((h) => {
    const compDate = new Date(h.completedAt);
    const valid = !Number.isNaN(compDate.getTime());
    const isToday = valid && compDate.toDateString() === new Date().toDateString();
    const timeStr = valid
      ? compDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) +
        (isToday
          ? ' today'
          : ' · ' + compDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }))
      : 'Recently';
    const isOwn = Boolean(h.isOwn);
    return {
      id: h.id,
      residentName: isOwn ? residentName : 'Resident',
      action: `${h.machineName} · ${h.cycleLabel} complete`,
      time: timeStr,
      isYou: isOwn,
      icon: 'bubble' as const,
    };
  });

  const activeItems = machines
    .filter((m) => m.status === 'occupied')
    .map((m) => {
      const isYou = m.occupiedBy === 'You';
      return {
        id: `live-${m.id}`,
        residentName: m.occupiedBy || 'Resident',
        action: `${m.label} · Wash in progress`,
        time: m.endsAt ? `Ends ${m.endsAt}` : 'In progress',
        isYou,
        icon: 'clock' as const,
      };
    });

  const activities = [...activeItems, ...historyItems].slice(0, 4);

  return (
    <View style={s.activityCard}>
      {error ? (
        <View style={s.activitySourceNote}>
          <Text style={s.activitySourceNoteText} numberOfLines={2}>
            {error}
          </Text>
        </View>
      ) : null}

      {activities.length === 0 ? (
        <View style={s.activityEmpty}>
          <View style={s.activityEmptyIconWrap}>
            <NestIcon name={Icons.clock} size={20} color={W.faint} />
          </View>
          <Text style={s.activityEmptyTitle}>No activity yet</Text>
          <Text style={s.activityEmptySub}>
            Completed washes for {propertyName} will appear here.
          </Text>
        </View>
      ) : (
        activities.map((item, idx) => (
          <React.Fragment key={item.id}>
            <View style={s.activityRow}>
              <View
                style={[
                  s.activityIconBox,
                  { backgroundColor: item.isYou ? W.mintSoft : W.sageSoft },
                ]}
              >
                <NestIcon
                  name={ACTIVITY_ICONS[item.icon] ?? ACTIVITY_ICONS.clock}
                  size={14}
                  color={item.isYou ? W.forest : '#5C7D6A'}
                />
              </View>

              <View style={s.activityContent}>
                <View style={s.activityNameRow}>
                  <Text style={s.activityName}>{item.residentName}</Text>
                  {item.isYou && (
                    <View style={s.youChip}>
                      <Text style={s.youChipText}>YOU</Text>
                    </View>
                  )}
                </View>
                <Text style={s.activityAction} numberOfLines={1}>
                  {item.action}
                </Text>
              </View>

              <Text style={s.activityTime} numberOfLines={2}>
                {item.time}
              </Text>
            </View>
            {idx < activities.length - 1 && <View style={s.activityDivider} />}
          </React.Fragment>
        ))
      )}
    </View>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function HomeScreen() {
  const workspace = useWorkspace();
  const property = workspace.property;
  const {
    machines,
    status: inventoryStatus,
    error: inventoryError,
  } = usePropertyInventory(property?.propertyId);

  const historySnapshot = useSessionHistory(property?.propertyId);

  const [activeSession, setActiveSession] = useState<ActiveSession | null>(() =>
    getActiveSession(),
  );
  const [profile, setProfile] = useState<MockProfile | null>(() => getCachedProfile());

  useEffect(() => {
    getMockProfile().then((p) => {
      if (p) setProfile(p);
    });

    const unsubApp = subscribeAppState(() => {
      getMockProfile().then((p) => setProfile(p));
    });

    const unsub = subscribeInventory(() => {
      setActiveSession(getActiveSession());
    });

    const timer = setInterval(() => {
      setActiveSession(getActiveSession());
    }, 15000);

    return () => {
      unsub();
      unsubApp();
      clearInterval(timer);
    };
  }, []);

  if (!property) {
    if (workspace.status === 'error') {
      return (
        <SafeAreaView style={worldShared.stateWrap} edges={['top']}>
          <StatusBar style="dark" />
          <StateCard
            icon={Icons.home}
            title="Could not load your property"
            body={workspace.error || 'Please check your connection and try again.'}
            actionLabel="Try Again"
            onAction={() => refreshWorkspace().catch(() => {})}
          />
        </SafeAreaView>
      );
    }

    if (workspace.status === 'no_property') {
      return (
        <SafeAreaView style={worldShared.stateWrap} edges={['top']}>
          <StatusBar style="dark" />
          <StateCard
            icon={Icons.home}
            title="Join or create your PG"
            body="You're signed in, but you haven't joined a property yet. Enter an invitation code from your PG admin, or create a new property as its owner."
            actionLabel="Set Up Your PG →"
            onAction={() => router.push('/(auth)/join-pg' as any)}
            secondaryLabel="Refresh membership"
            onSecondary={() => refreshWorkspace().catch(() => {})}
          />
        </SafeAreaView>
      );
    }

    return (
      <SafeAreaView style={worldShared.stateWrap} edges={['top']}>
        <StatusBar style="dark" />
        <Text style={s.loadingText}>Loading your property…</Text>
      </SafeAreaView>
    );
  }

  if (inventoryStatus === 'error' && machines.length === 0) {
    return (
      <SafeAreaView style={worldShared.stateWrap} edges={['top']}>
        <StatusBar style="dark" />
        <StateCard
          icon={Icons.washer}
          title="Could not load machines"
          body={inventoryError || 'Please check your connection and try again.'}
          actionLabel="Try Again"
          onAction={() => initPropertyInventory(property.propertyId).catch(() => {})}
        />
      </SafeAreaView>
    );
  }

  if ((inventoryStatus === 'idle' || inventoryStatus === 'loading') && machines.length === 0) {
    return (
      <SafeAreaView style={worldShared.stateWrap} edges={['top']}>
        <StatusBar style="dark" />
        <Text style={s.loadingText}>Loading laundry room…</Text>
      </SafeAreaView>
    );
  }

  const ownWashes = countOwnWashes(historySnapshot.history);
  const level = getWashLevel(ownWashes);
  const streak = getWashStreak(historySnapshot.history);
  const badges = getWashBadges(ownWashes);
  const nextBadge = getNextWashBadge(ownWashes);
  const monthlyPropertyWashes = countPropertyWashesThisMonth(historySnapshot.history);
  const canManage = property.role === 'owner' || property.role === 'admin';
  const location = property.location || 'Ground Floor';
  const freeMachines = machines.filter((m) => m.status === 'available').length;

  return (
    <SafeAreaView style={s.safeArea} edges={['top']}>
      <StatusBar style="dark" />
      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <HomeTopBar
          propertyName={property.propertyName}
          location={location}
          resident={profile}
        />

        <View style={s.body}>
          {inventoryStatus === 'error' && (
            <View style={s.cacheBanner}>
              <Text style={s.cacheBannerText}>
                {inventoryError || 'Could not refresh machines.'} Showing saved data.
              </Text>
            </View>
          )}

          <LaundryStatusCard machines={machines} location={location} />

          <LevelCard
            variant="light"
            level={level.level}
            title={level.title}
            ownWashes={level.ownWashes}
            progress={level.progress}
            toNext={level.toNext}
          />

          <AvailabilityRow machines={machines} />

          {activeSession ? (
            <>
              <SectionHeader label="LIVE NOW" title="Your active wash" />
              <ActiveSessionCard session={activeSession} />
            </>
          ) : (
            <>
              <SectionHeader label="NEXT UP" title="Start a wash" />
              <QuestCard
                icon={freeMachines > 0 ? Icons.washer : Icons.clock}
                title={
                  freeMachines > 0
                    ? `${freeMachines} ${freeMachines === 1 ? 'machine' : 'machines'} ready now`
                    : 'All machines are busy'
                }
                body={
                  freeMachines > 0
                    ? 'Pick an available washer and start a fresh cycle.'
                    : 'A machine becomes available when a resident completes their wash.'
                }
                meta={freeMachines > 0 ? 'GO' : 'WAIT'}
                tone={freeMachines > 0 ? 'mint' : 'sky'}
                onPress={() => router.push({ pathname: '/laundry' } as any)}
              />
              {nextBadge ? (
                <QuestCard
                  icon={Icons.sparkles}
                  title={`Next badge: ${nextBadge.title}`}
                  body={nextBadge.description}
                  meta={`${ownWashes}/${nextBadge.threshold}`}
                  progress={nextBadge.progress}
                  tone="gold"
                  onPress={() => router.push('/profile' as any)}
                />
              ) : null}
            </>
          )}

          <SectionHeader title="Quick actions" />
          <QuickActions canManage={canManage} />

          <SectionHeader
            label={`${badges.filter((b) => b.unlocked).length} OF ${badges.length} UNLOCKED`}
            title="Badge shelf"
            actionLabel="Profile"
            onAction={() => router.push('/profile' as any)}
          />
          <View style={s.badgeCard}>
            <BadgeShelf badges={badges} />
          </View>

          <SectionHeader
            label="YOUR PROPERTY"
            title="At a glance"
          />
          <View style={s.statRow}>
            <StatTile
              icon={Icons.flame}
              label="Wash streak"
              value={streak}
              sub={streak > 0 ? 'day streak' : 'Start today'}
              tone="coral"
            />
            <StatTile
              icon={Icons.washer}
              label="Your washes"
              value={ownWashes}
              sub={level.title}
              tone="mint"
            />
            <StatTile
              icon={Icons.calendar}
              label="This month"
              value={monthlyPropertyWashes}
              sub={`${freeMachines} free now`}
              tone="gold"
            />
          </View>

          <SectionHeader
            title="Laundry room"
            actionLabel="View all"
            onAction={() => router.push({ pathname: '/laundry' } as any)}
          />
          <LaundryRoomPreview
            machines={machines}
            propertyName={property.propertyName}
            location={location}
            canManage={canManage}
          />

          <SectionHeader
            title="Recent activity"
            label={
              monthlyPropertyWashes > 0
                ? `${monthlyPropertyWashes} PROPERTY ${monthlyPropertyWashes === 1 ? 'WASH' : 'WASHES'} THIS MONTH`
                : 'SERVER-BACKED'
            }
            actionLabel="History"
            onAction={() => router.push('/profile/history' as any)}
          />
          <RecentActivity
            machines={machines}
            propertyId={property.propertyId}
            propertyName={property.propertyName}
            residentName={profile?.name || 'Resident'}
          />

          <View style={s.footerNote}>
            <Text style={s.footerNoteText}>
              Machines, sessions, and history sync with Supabase. Drying spaces are a demo preview
              and are not connected to the server yet.
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: W.bg },
  loadingText: { fontSize: 14, color: W.muted, fontWeight: '600' },
  scroll: { flex: 1, backgroundColor: W.bg },
  scrollContent: { paddingBottom: TAB_BAR_HEIGHT + 28 },

  // Top bar
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 18,
  },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: W.forest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 17, fontWeight: '800', color: W.mint },
  eyebrow: {
    fontSize: 9.5,
    fontWeight: '800',
    color: W.faint,
    letterSpacing: 1.3,
    marginBottom: 3,
  },
  greeting: { fontSize: 21, fontWeight: '800', color: W.ink, letterSpacing: -0.7 },
  subGreeting: { fontSize: 11.5, color: W.muted, marginTop: 2, fontWeight: '500' },
  notifBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: W.surface,
    borderWidth: 1,
    borderColor: W.border,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Body
  body: {
    paddingHorizontal: 16,
    paddingTop: 2,
  },
  cacheBanner: {
    backgroundColor: W.goldSoft,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#EEDFBE',
  },
  cacheBannerText: { fontSize: 11.5, color: '#6B4C0E', lineHeight: 17 },

  // Status card
  statusCard: {
    backgroundColor: W.forestDeep,
    borderRadius: 20,
    padding: 18,
    marginBottom: 12,
    overflow: 'hidden',
  },
  statusTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusKicker: {
    fontSize: 9.5,
    fontWeight: '800',
    color: W.mint,
    letterSpacing: 1.5,
    marginBottom: 4,
  },
  statusTitle: { fontSize: 23, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.6 },
  statusSub: { fontSize: 11.5, color: 'rgba(255,255,255,0.64)', marginTop: 3, fontWeight: '500' },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  syncDot: { width: 6, height: 6, borderRadius: 3 },
  syncText: { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.88)' },
  statusEmpty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    padding: 12,
    marginTop: 16,
    marginBottom: 14,
  },
  statusEmptyText: { flex: 1, fontSize: 12, color: 'rgba(255,255,255,0.82)', lineHeight: 18 },
  machineChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 16,
    marginBottom: 16,
  },
  machineChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minWidth: 76,
  },
  machineChipMore: { paddingHorizontal: 14, alignItems: 'center' },
  machineChipDot: { width: 7, height: 7, borderRadius: 3.5 },
  machineChipCode: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  machineChipState: { fontSize: 9.5, fontWeight: '600', color: 'rgba(255,255,255,0.58)', marginTop: 1 },
  machineChipMoreText: { fontSize: 13, fontWeight: '800', color: W.mint },
  statusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: W.mint,
    borderRadius: 12,
    paddingVertical: 12,
  },
  statusBtnText: { fontSize: 13.5, fontWeight: '800', color: W.forestDeep, letterSpacing: 0.1 },

  // Availability cards
  availRow: { flexDirection: 'row', gap: 12, marginBottom: 20, marginTop: 12 },
  availCard: {
    flex: 1,
    backgroundColor: W.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: W.border,
  },
  availTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 6,
  },
  availIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoChip: {
    backgroundColor: W.goldSoft,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  demoChipText: { fontSize: 8.5, fontWeight: '900', color: '#7A560B', letterSpacing: 0.8 },
  availCountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  availCount: {
    fontSize: 30,
    fontWeight: '800',
    color: W.ink,
    lineHeight: 34,
    letterSpacing: -1,
  },
  availOf: { fontSize: 13, fontWeight: '700', color: W.faint },
  availLabel: { fontSize: 12, color: W.muted, fontWeight: '600', marginTop: 1 },
  availSub: { fontSize: 10, color: W.faint, marginTop: 7, fontWeight: '500' },

  // Active session card
  sessionCard: {
    backgroundColor: W.surface,
    borderRadius: 18,
    padding: 15,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: W.border,
  },
  sessionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  sessionMachineIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: W.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sessionInfo: { flex: 1, minWidth: 0 },
  sessionLiveRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 2 },
  liveLabel: {
    fontSize: 10,
    color: W.muted,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  sessionMachineName: { fontSize: 16, fontWeight: '800', color: W.ink, letterSpacing: -0.2 },
  sessionCycleName: { fontSize: 11.5, color: W.muted, marginTop: 1 },
  sessionTimePill: {
    backgroundColor: W.mintSoft,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'center',
    minWidth: 58,
  },
  sessionTimeValue: { fontSize: 19, fontWeight: '800', color: W.forest, lineHeight: 23 },
  sessionTimeUnit: { fontSize: 9.5, color: W.muted, textAlign: 'center', marginTop: 1 },
  stageRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stageItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stageDotSmall: { width: 5, height: 5, borderRadius: 2.5 },
  stageLabel: { fontSize: 11, fontWeight: '700' },
  sessionTapHint: {
    marginLeft: 'auto',
    fontSize: 11,
    color: W.forest,
    fontWeight: '700',
  },

  // Quick actions
  quickRow: { flexDirection: 'row', gap: 9, marginBottom: 20 },
  quickCard: {
    flex: 1,
    backgroundColor: W.surface,
    borderRadius: 16,
    paddingVertical: 13,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderColor: W.border,
  },
  quickIconBg: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: { fontSize: 10.5, fontWeight: '700', color: W.ink, textAlign: 'center' },
  quickDemo: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: W.goldSoft,
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1.5,
  },
  quickDemoText: { fontSize: 7, fontWeight: '900', color: '#7A560B', letterSpacing: 0.5 },

  // Stats
  statRow: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  badgeCard: {
    backgroundColor: W.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: W.border,
    padding: 14,
    marginBottom: 20,
  },

  // Laundry room preview
  roomCard: {
    backgroundColor: W.surface,
    borderRadius: 20,
    padding: 14,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: W.border,
  },
  roomHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  roomHeaderIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: W.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roomCardTitle: { fontSize: 15, fontWeight: '800', color: W.ink, letterSpacing: -0.2 },
  roomCardSub: { fontSize: 11.5, color: W.muted, marginTop: 1, fontWeight: '500' },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: W.mintSoft,
    borderRadius: 18,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  viewAllText: { fontSize: 11.5, fontWeight: '700', color: W.forest },

  moreMachinesBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 12,
    backgroundColor: W.mintSoft,
    borderRadius: 11,
    paddingVertical: 10,
  },
  moreMachinesText: { fontSize: 12, fontWeight: '700', color: W.forest },

  // Recent activity
  activityCard: {
    backgroundColor: W.surface,
    borderRadius: 18,
    overflow: 'hidden',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: W.border,
  },
  activitySourceNote: {
    backgroundColor: W.goldSoft,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#EEDFBE',
  },
  activitySourceNoteText: { fontSize: 10.5, color: '#6B4C0E', lineHeight: 15 },
  activityEmpty: {
    alignItems: 'center',
    paddingVertical: 22,
    paddingHorizontal: 16,
  },
  activityEmptyIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: W.bg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  activityEmptyTitle: { fontSize: 13.5, fontWeight: '800', color: W.ink },
  activityEmptySub: {
    fontSize: 11.5,
    color: W.muted,
    textAlign: 'center',
    marginTop: 3,
    lineHeight: 17,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 10,
  },
  activityIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityContent: { flex: 1, minWidth: 0 },
  activityNameRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 1 },
  activityName: { fontSize: 13, fontWeight: '700', color: W.ink },
  youChip: {
    backgroundColor: W.forest,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  youChipText: { fontSize: 7.5, fontWeight: '900', color: W.mint, letterSpacing: 0.6 },
  activityAction: { fontSize: 11.5, color: W.muted, fontWeight: '500' },
  activityTime: {
    fontSize: 10,
    color: W.faint,
    fontWeight: '600',
    textAlign: 'right',
    maxWidth: 88,
  },
  activityDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: W.border,
    marginLeft: 58,
  },

  footerNote: { alignItems: 'center', paddingHorizontal: 10, paddingBottom: 8 },
  footerNoteText: {
    fontSize: 10.5,
    color: W.faint,
    textAlign: 'center',
    lineHeight: 16,
  },
});
