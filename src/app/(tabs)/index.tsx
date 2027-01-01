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
import { SymbolView } from 'expo-symbols';

import {
  DRYING_SPACES,
  getActiveSession,
  getAvailableDryingCount,
  ActiveSession,
  Machine,
} from '@/data/mockData';
import { usePropertyInventory, useWorkspace } from '@/hooks/useActiveProperty';
import {
  initPropertyInventory,
  subscribeInventory,
} from '@/store/inventoryStore';
import {
  getMockProfile,
  getCachedProfile,
  subscribeAppState,
  type MockProfile,
} from '@/store/appState';
import {
  getSessionHistory,
  getCachedSessionHistory,
  subscribeSessionHistory,
  CompletedSession,
} from '@/store/sessionHistoryStore';
import { refreshWorkspace } from '@/store/workspaceStore';

// ─── Design Tokens ────────────────────────────────────────────────────────────

const C = {
  bg:            '#FAF6F0',
  green:         '#174D3A',
  greenLight:    '#EBF2ED',
  sage:          '#A8C5AE',
  sageBg:        '#F0F5F1',
  white:         '#FFFFFF',
  textPrimary:   '#111E18',
  textSecondary: '#6B7F74',
  textMuted:     '#9BB0A5',
  border:        '#E8EDE9',
  available:     '#2E7D5E',
  availableBg:   '#E6F4EE',
  occupied:      '#C0544A',
  occupiedBg:    '#FAE8E6',
  maintenance:   '#8A8E8C',
  maintenanceBg: '#F0F1F0',
} as const;

const TAB_BAR_HEIGHT = Platform.OS === 'ios' ? 88 : 64;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatDate(): string {
  return new Date().toLocaleDateString('en-IN', {
    weekday: 'long', day: 'numeric', month: 'long',
  });
}

// ─── Icon helper (expo-symbols, cross-platform) ───────────────────────────────
// expo-symbols is already in the project — no new dependency.
// We cast `name` to `any` because the SymbolView type expects the full
// SFSymbols7_0 enum; passing a plain string object is valid at runtime.

type SymbolName = { ios: string; android: string; web: string };

function Icon({
  name,
  size = 18,
  color = C.textSecondary,
}: {
  name: SymbolName;
  size?: number;
  color?: string;
}) {
  return <SymbolView name={name as any} size={size} tintColor={color} />;
}

// ─── Header ───────────────────────────────────────────────────────────────────

function Header({
  propertyName,
  resident,
}: {
  propertyName?: string;
  resident?: MockProfile | null;
}) {
  const displayName = resident?.name?.trim() || 'Resident';
  const displayRoom = resident?.room ? ` · ${resident.room}` : '';
  const initials = displayName.slice(0, 1).toUpperCase();
  return (
    <View style={s.header}>
      <View style={s.headerLeft}>
        <View style={s.avatar}>
          <Text style={s.avatarText}>{initials}</Text>
        </View>
        <View>
          <Text style={s.greeting}>
            {getGreeting()}, {displayName}
          </Text>
          <Text style={s.subGreeting}>
            {propertyName || 'Property'}{displayRoom}
          </Text>
        </View>
      </View>

      <Pressable
        style={s.notifBtn}
        onPress={() => Alert.alert('Notifications', 'No new notifications.')}
        android_ripple={{ color: '#00000010', borderless: true }}
      >
        <Icon
          name={{ ios: 'bell', android: 'notifications', web: 'notifications' }}
          size={18}
          color={C.textPrimary}
        />
        <View style={s.notifDot} />
      </Pressable>
    </View>
  );
}

// ─── Availability Summary Cards ───────────────────────────────────────────────

function AvailabilityCards({ machines }: { machines: Machine[] }) {
  const freeMachines = machines.filter((m) => m.status === 'available').length;
  const totalMachines = machines.length;
  const freeDrying = getAvailableDryingCount();
  const totalDrying = DRYING_SPACES.length;

  const machinePercent = totalMachines > 0 ? (freeMachines / totalMachines) * 100 : 0;

  return (
    <View style={s.availRow}>
      {/* Washing machines */}
      <Pressable
        style={s.availCard}
        onPress={() => router.push({ pathname: '/laundry' } as any)}
        android_ripple={{ color: '#00000008' }}
        accessibilityRole="button"
        accessibilityLabel={`Washing machines, ${freeMachines} of ${totalMachines} available`}
      >
        <View style={s.availCardTop}>
          <View style={[s.availIconCircle, { backgroundColor: C.greenLight }]}>
            <Icon
              name={{ ios: 'washer', android: 'local_laundry_service', web: 'local_laundry_service' }}
              size={18}
              color={C.green}
            />
          </View>
          <View style={[s.availBadge, {
            backgroundColor: totalMachines === 0 ? C.maintenanceBg : freeMachines > 0 ? C.availableBg : C.occupiedBg,
          }]}>
            <Text style={[s.availBadgeText, {
              color: totalMachines === 0 ? C.maintenance : freeMachines > 0 ? C.available : C.occupied,
            }]}>
              {totalMachines === 0 ? 'None' : freeMachines > 0 ? `${freeMachines} free` : 'All busy'}
            </Text>
          </View>
        </View>
        <Text style={s.availCount}>{freeMachines}</Text>
        <Text style={s.availLabel}>Washing{'\n'}Machines</Text>
        <View style={s.miniBar}>
          <View style={[s.miniBarFill, {
            width: `${machinePercent}%`,
            backgroundColor: totalMachines === 0 ? C.maintenance : freeMachines > 0 ? C.available : C.occupied,
          }]} />
        </View>
        <Text style={s.availSub}>
          {totalMachines === 0 ? 'No machines configured' : `${freeMachines} of ${totalMachines} available`}
        </Text>
      </Pressable>

      {/* Drying spaces */}
      <Pressable
        style={s.availCard}
        onPress={() => router.push({ pathname: '/drying' } as any)}
        android_ripple={{ color: '#00000008' }}
      >
        <View style={s.availCardTop}>
          <View style={[s.availIconCircle, { backgroundColor: '#E4F0F5' }]}>
            <Icon
              name={{ ios: 'wind', android: 'air', web: 'air' }}
              size={18}
              color="#2A7090"
            />
          </View>
          <View style={[s.availBadge, {
            backgroundColor: freeDrying > 0 ? C.availableBg : C.occupiedBg,
          }]}>
            <Text style={[s.availBadgeText, {
              color: freeDrying > 0 ? C.available : C.occupied,
            }]}>
              {freeDrying > 0 ? `${freeDrying} free` : 'All busy'}
            </Text>
          </View>
        </View>
        <Text style={s.availCount}>{freeDrying}</Text>
        <Text style={s.availLabel}>Drying{'\n'}Spaces</Text>
        <View style={s.miniBar}>
          <View style={[s.miniBarFill, {
            width: `${(freeDrying / totalDrying) * 100}%`,
            backgroundColor: '#3D8EAA',
          }]} />
        </View>
        <Text style={s.availSub}>Demo data · {freeDrying} of {totalDrying} free</Text>
      </Pressable>
    </View>
  );
}

// ─── Active Session Card ──────────────────────────────────────────────────────

function ActiveSessionCard({ session }: { session: ActiveSession }) {
  const progress = Math.min(session.elapsedMinutes / session.totalMinutes, 1);
  const remaining = Math.max(session.totalMinutes - session.elapsedMinutes, 0);
  const isDone = session.stage === 'Done' || remaining === 0;
  const stages = ['Wash', 'Rinse', 'Spin'] as const;
  const stageIdx = isDone ? stages.length : stages.indexOf(session.stage as typeof stages[number]);

  return (
    <Pressable
      style={s.sessionCard}
      onPress={() => router.push({ pathname: '/session' } as any)}
      android_ripple={{ color: 'rgba(255,255,255,0.12)' }}
    >
      {/* Top row: icon | info | time pill */}
      <View style={s.sessionTop}>
        <View style={s.sessionMachineIcon}>
          <Icon
            name={{ ios: 'washer.fill', android: 'local_laundry_service', web: 'local_laundry_service' }}
            size={24}
            color="#FFFFFF"
          />
        </View>

        <View style={s.sessionInfo}>
          <View style={s.sessionLiveRow}>
            <View style={[s.liveDot, isDone && { backgroundColor: '#FCD34D' }]} />
            <Text style={s.liveLabel}>{isDone ? 'Ready for collection' : 'Active session'}</Text>
          </View>
          <Text style={s.sessionMachineName}>{session.machineName}</Text>
          <Text style={s.sessionCycleName}>{session.cycleLabel}</Text>
        </View>

        <View style={s.sessionTimePill}>
          <Text style={[s.sessionTimeValue, isDone && { fontSize: 16 }]}>
            {isDone ? 'Done' : remaining}
          </Text>
          <Text style={s.sessionTimeUnit}>
            {isDone ? 'Collect' : 'min left'}
          </Text>
        </View>
      </View>

      {/* Progress bar */}
      <View style={s.sessionProgressTrack}>
        <View style={[s.sessionProgressFill, { width: `${progress * 100}%` }]} />
      </View>

      {/* Stage chips + tap hint */}
      <View style={s.stageRow}>
        {stages.map((stage, i) => (
          <View key={stage} style={s.stageItem}>
            <View style={[
              s.stageDotSmall,
              { backgroundColor: i <= stageIdx ? '#9FE4C2' : 'rgba(255,255,255,0.22)' },
            ]} />
            <Text style={[
              s.stageLabel,
              { color: i <= stageIdx ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.38)' },
            ]}>
              {stage}
            </Text>
          </View>
        ))}
        <Text style={s.sessionTapHint}>View →</Text>
      </View>
    </Pressable>
  );
}

// ─── Quick Actions ────────────────────────────────────────────────────────────

type QAction = {
  icon: SymbolName;
  label: string;
  onPress: () => void;
  iconColor?: string;
  iconBg?: string;
};

function QuickActions() {
  const actions: QAction[] = [
    {
      icon: { ios: 'qrcode.viewfinder', android: 'qr_code_scanner', web: 'qr_code_scanner' },
      label: 'Scan QR',
      onPress: () => Alert.alert('Scan QR', 'QR scanning requires a development build with camera access.'),
      iconColor: C.green,
      iconBg: C.greenLight,
    },
    {
      icon: { ios: 'washer', android: 'local_laundry_service', web: 'local_laundry_service' },
      label: 'Laundry',
      onPress: () => router.push({ pathname: '/laundry' } as any),
      iconColor: C.green,
      iconBg: C.greenLight,
    },
    {
      icon: { ios: 'wind', android: 'air', web: 'air' },
      label: 'Drying',
      onPress: () => router.push({ pathname: '/drying' } as any),
      iconColor: '#2A7090',
      iconBg: '#E4F0F5',
    },
    {
      icon: { ios: 'timer', android: 'timer', web: 'timer' },
      label: 'My Session',
      onPress: () => router.push({ pathname: '/session' } as any),
      iconColor: '#7A5C1E',
      iconBg: '#F5EDD8',
    },
  ];

  return (
    <View style={s.quickRow}>
      {actions.map(a => (
        <Pressable
          key={a.label}
          style={s.quickCard}
          onPress={a.onPress}
          android_ripple={{ color: '#00000008' }}
        >
          <View style={[s.quickIconBg, { backgroundColor: a.iconBg ?? C.greenLight }]}>
            <Icon name={a.icon} size={20} color={a.iconColor ?? C.green} />
          </View>
          <Text style={s.quickLabel}>{a.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// ─── Laundry Room Preview ─────────────────────────────────────────────────────

function MachineCard({
  id,
  label,
  slotId,
  status,
}: {
  id: string;
  label: string;
  slotId?: string;
  status: 'available' | 'occupied' | 'maintenance';
}) {
  const isAvail = status === 'available';
  const isOcc   = status === 'occupied';

  const dotColor =
    isAvail ? C.available :
    isOcc   ? C.occupied  : C.maintenance;

  const iconName: SymbolName = isAvail
    ? { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' }
    : isOcc
    ? { ios: 'clock.fill', android: 'schedule', web: 'schedule' }
    : { ios: 'wrench.fill', android: 'build', web: 'build' };

  const displayTitle = slotId || label;

  return (
    <Pressable
      style={[
        s.machineCard,
        { borderColor: dotColor + '30', backgroundColor: C.white },
      ]}
      onPress={() =>
        router.push({ pathname: '/laundry/machine', params: { id } } as any)
      }
      android_ripple={{ color: '#00000008' }}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${isAvail ? 'available' : isOcc ? 'in use' : 'out of service'}`}
    >
      {/* Status stripe */}
      <View style={[s.machineStripe, { backgroundColor: dotColor }]} />

      <View style={s.machineCardBody}>
        <View style={[s.machineIconCircle, {
          backgroundColor: isAvail ? C.availableBg : isOcc ? C.occupiedBg : C.maintenanceBg,
        }]}>
          <Icon name={iconName} size={14} color={dotColor} />
        </View>
        <Text style={s.machineCardId} numberOfLines={1} ellipsizeMode="tail">
          {displayTitle}
        </Text>
        <Text style={[s.machineCardStatus, { color: dotColor }]} numberOfLines={1}>
          {isAvail ? 'Free' : isOcc ? 'In use' : 'Service'}
        </Text>
      </View>
    </Pressable>
  );
}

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
  const free = machines.filter(m => m.status === 'available').length;
  const total = machines.length;

  return (
    <View style={s.roomCard}>
      <Pressable
        style={s.roomCardHeader}
        onPress={() => router.push({ pathname: '/laundry' } as any)}
        android_ripple={{ color: '#00000006' }}
      >
        <View style={{ flex: 1, marginRight: 8 }}>
          <Text style={s.roomCardTitle}>Laundry Room</Text>
          <Text style={s.roomCardSub} numberOfLines={1}>
            {propertyName} · {location || 'Ground Floor'}
          </Text>
        </View>
        <Pressable
          style={s.roomViewAllBtn}
          onPress={() => router.push({ pathname: '/laundry' } as any)}
        >
          <Text style={s.roomViewAllText}>View all</Text>
          <Icon
            name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
            size={12}
            color={C.green}
          />
        </Pressable>
      </Pressable>

      {total === 0 ? (
        <View style={s.emptyPreviewContainer}>
          <Text style={s.emptyPreviewEmoji}>🫧</Text>
          <Text style={s.emptyPreviewTitle}>No Machines Configured</Text>
          <Text style={s.emptyPreviewSub}>
            {canManage
              ? 'No washing machines have been added for this property.'
              : 'Ask your property owner or admin to add washing machines.'}
          </Text>
          {canManage && (
            <Pressable
              style={s.emptyPreviewBtn}
              onPress={() => router.push({ pathname: '/laundry/manage' } as any)}
              android_ripple={{ color: '#00000010' }}
            >
              <Text style={s.emptyPreviewBtnText}>+ Manage Inventory</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <>
          {/* 3-column machine grid */}
          <View style={s.machineGrid}>
            {machines.map(m => (
              <MachineCard key={m.id} id={m.id} label={m.label} slotId={m.slotId} status={m.status} />
            ))}
          </View>

          {/* Legend */}
          <View style={s.legendRow}>
            {[
              { color: C.available,   label: 'Available' },
              { color: C.occupied,    label: 'In Use' },
              { color: C.maintenance, label: 'Service' },
            ].map(item => (
              <View key={item.label} style={s.legendItem}>
                <View style={[s.legendDot, { backgroundColor: item.color }]} />
                <Text style={s.legendText}>{item.label}</Text>
              </View>
            ))}
            <Text style={s.legendCount}>{free}/{total} free</Text>
          </View>
        </>
      )}
    </View>
  );
}

// ─── Recent Activity ──────────────────────────────────────────────────────────

const ACTIVITY_ICONS: Record<string, SymbolName> = {
  bubble:   { ios: 'bubbles.and.sparkles', android: 'bubble_chart', web: 'bubble_chart' },
  clock:    { ios: 'clock',               android: 'schedule',      web: 'schedule' },
  calendar: { ios: 'calendar',             android: 'event',         web: 'event' },
};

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
  const [history, setHistory] = useState<CompletedSession[]>(() =>
    getCachedSessionHistory(propertyId)
  );

  useEffect(() => {
    let isMounted = true;
    const unsub = subscribeSessionHistory(() => {
      if (isMounted) setHistory(getCachedSessionHistory(propertyId));
    });
    getSessionHistory(propertyId).then((items) => {
      if (isMounted) setHistory(items);
    });
    return () => {
      isMounted = false;
      unsub();
    };
  }, [propertyId]);

  // 1. Completed washes from server-backed session history
  const historyItems = history.map((h) => {
    const compDate = new Date(h.completedAt);
    const isToday =
      !Number.isNaN(compDate.getTime()) && compDate.toDateString() === new Date().toDateString();
    const timeStr = !Number.isNaN(compDate.getTime())
      ? compDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) +
        (isToday ? ' today' : ' · ' + compDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }))
      : 'Recently';
    const isOwn = Boolean(h.isOwn);

    return {
      id: h.id,
      residentName: isOwn ? residentName : 'Resident',
      action: `${h.machineName} · ${h.cycleLabel} wash completed`,
      time: timeStr,
      isYou: isOwn,
      icon: 'bubble',
    };
  });

  // 2. Active washes strictly from machines currently in this property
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
        icon: 'clock',
      };
    });

  const activities = [...activeItems, ...historyItems].slice(0, 4);

  return (
    <View style={s.activityCard}>
      <View style={s.activityCardHeader}>
        <Text style={s.activityCardTitle}>Recent Activity</Text>
      </View>

      {activities.length === 0 ? (
        <View style={s.activityEmpty}>
          <Text style={s.activityEmptyIcon}>🫧</Text>
          <Text style={s.activityEmptyTitle}>No Recent Activity</Text>
          <Text style={s.activityEmptySub}>
            Washes for {propertyName} will appear here.
          </Text>
        </View>
      ) : (
        activities.map((item, idx) => (
          <React.Fragment key={item.id}>
            <View style={s.activityRow}>
              <View
                style={[
                  s.activityAccent,
                  { backgroundColor: item.isYou ? C.green : C.sage },
                ]}
              />

              <View
                style={[
                  s.activityIconBox,
                  { backgroundColor: item.isYou ? C.greenLight : C.sageBg },
                ]}
              >
                <Icon
                  name={ACTIVITY_ICONS[item.icon] ?? ACTIVITY_ICONS.clock}
                  size={14}
                  color={item.isYou ? C.green : '#5C7D6A'}
                />
              </View>

              <View style={s.activityContent}>
                <View style={s.activityNameRow}>
                  <Text style={s.activityName}>{item.residentName}</Text>
                  {item.isYou && (
                    <View style={s.youChip}>
                      <Text style={s.youChipText}>You</Text>
                    </View>
                  )}
                </View>
                <Text style={s.activityAction} numberOfLines={1}>
                  {item.action}
                </Text>
              </View>

              <Text style={s.activityTime}>{item.time}</Text>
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

  const [activeSession, setActiveSession] = useState<ActiveSession | null>(() =>
    getActiveSession()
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
        <SafeAreaView style={s.safeArea} edges={['top']}>
          <StatusBar style="dark" />
          <View style={s.stateWrap}>
            <View style={s.stateCard}>
              <Text style={s.stateTitle}>Could not load your property</Text>
              <Text style={s.stateBody}>
                {workspace.error || 'Please check your connection and try again.'}
              </Text>
              <Pressable
                style={s.stateBtn}
                onPress={() => refreshWorkspace().catch(() => {})}
                android_ripple={{ color: 'rgba(255,255,255,0.15)' }}
              >
                <Text style={s.stateBtnText}>Try Again</Text>
              </Pressable>
            </View>
          </View>
        </SafeAreaView>
      );
    }

    if (workspace.status === 'no_property') {
      return (
        <SafeAreaView style={s.safeArea} edges={['top']}>
          <StatusBar style="dark" />
          <View style={s.stateWrap}>
            <View style={s.stateCard}>
              <Text style={s.stateEmoji}>🏠</Text>
              <Text style={s.stateTitle}>Join or create your PG</Text>
              <Text style={s.stateBody}>
                You&apos;re signed in, but you haven&apos;t joined a property yet. Enter an invitation
                code from your PG admin, or create a new property as its owner.
              </Text>
              <Pressable
                style={s.stateBtn}
                onPress={() => router.push('/(auth)/join-pg' as any)}
                android_ripple={{ color: 'rgba(255,255,255,0.15)' }}
              >
                <Text style={s.stateBtnText}>Set Up Your PG →</Text>
              </Pressable>
              <Pressable
                style={s.stateBtnSecondary}
                onPress={() => refreshWorkspace().catch(() => {})}
              >
                <Text style={s.stateBtnSecondaryText}>Refresh membership</Text>
              </Pressable>
            </View>
          </View>
        </SafeAreaView>
      );
    }

    return (
      <SafeAreaView style={s.safeArea} edges={['top']}>
        <StatusBar style="dark" />
        <View style={s.stateWrap}>
          <Text style={s.stateBody}>Loading your property…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (inventoryStatus === 'error' && machines.length === 0) {
    return (
      <SafeAreaView style={s.safeArea} edges={['top']}>
        <StatusBar style="dark" />
        <View style={s.stateWrap}>
          <View style={s.stateCard}>
            <Text style={s.stateTitle}>Could not load machines</Text>
            <Text style={s.stateBody}>
              {inventoryError || 'Please check your connection and try again.'}
            </Text>
            <Pressable
              style={s.stateBtn}
              onPress={() => initPropertyInventory(property.propertyId).catch(() => {})}
              android_ripple={{ color: 'rgba(255,255,255,0.15)' }}
            >
              <Text style={s.stateBtnText}>Try Again</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if ((inventoryStatus === 'idle' || inventoryStatus === 'loading') && machines.length === 0) {
    return (
      <SafeAreaView style={s.safeArea} edges={['top']}>
        <StatusBar style="dark" />
        <View style={s.stateWrap}>
          <Text style={s.stateBody}>Loading laundry room…</Text>
        </View>
      </SafeAreaView>
    );
  }

  const hasSession = activeSession !== null;

  return (
    <SafeAreaView style={s.safeArea} edges={['top']}>
      <StatusBar style="dark" />
      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Date bar */}
        <Text style={s.dateText}>{formatDate()}</Text>

        {/* Header */}
        <Header propertyName={property.propertyName} resident={profile} />

        {inventoryStatus === 'error' && (
          <View style={s.cacheBanner}>
            <Text style={s.cacheBannerText}>
              {inventoryError || 'Could not refresh machines'} Showing saved data.
            </Text>
          </View>
        )}

        {/* Availability cards */}
        <AvailabilityCards machines={machines} />

        {/* Active session — rendered only when a session exists */}
        {hasSession && activeSession && (
          <>
            <Text style={s.sectionLabel}>ACTIVE SESSION</Text>
            <ActiveSessionCard session={activeSession} />
          </>
        )}

        {/* Quick actions */}
        <Text style={s.sectionLabel}>QUICK ACTIONS</Text>
        <QuickActions />

        {/* Laundry room preview */}
        <Text style={s.sectionLabel}>LAUNDRY ROOM</Text>
        <LaundryRoomPreview
          machines={machines}
          propertyName={property.propertyName}
          location={property.location || 'Ground Floor'}
          canManage={property.role === 'owner' || property.role === 'admin'}
        />

        {/* Recent activity */}
        <Text style={s.sectionLabel}>RECENT ACTIVITY</Text>
        <RecentActivity
          machines={machines}
          propertyId={property.propertyId}
          propertyName={property.propertyName}
          residentName={profile?.name || 'Resident'}
        />

        {/* Bottom padding clears the tab bar */}
        <View style={s.bottomPad} />
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const CARD_RADIUS = 16;
const CARD_SHADOW = {
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 1 },
  shadowOpacity: 0.06,
  shadowRadius: 6,
  elevation: 2,
} as const;

const s = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: C.bg },
  stateWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  stateCard: {
    width: '100%',
    backgroundColor: C.white,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: C.border,
  },
  stateEmoji: { fontSize: 44, marginBottom: 12 },
  stateTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: C.textPrimary,
    textAlign: 'center',
    marginBottom: 8,
  },
  stateBody: {
    fontSize: 14,
    color: C.textSecondary,
    textAlign: 'center',
    lineHeight: 21,
  },
  stateBtn: {
    marginTop: 18,
    backgroundColor: C.green,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 24,
    alignSelf: 'stretch',
    alignItems: 'center',
  },
  stateBtnText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  stateBtnSecondary: { marginTop: 12, paddingVertical: 8, paddingHorizontal: 12 },
  stateBtnSecondaryText: { fontSize: 13, fontWeight: '600', color: C.green },
  cacheBanner: {
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  cacheBannerText: { fontSize: 12, color: '#92400E', lineHeight: 17 },
  scroll:   { flex: 1 },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'android' ? 8 : 4,
    paddingBottom: TAB_BAR_HEIGHT + 16,   // clears bottom nav on all devices
  },

  // ── Date ──
  dateText: {
    fontSize: 12,
    color: C.textMuted,
    fontWeight: '500',
    letterSpacing: 0.2,
    marginBottom: 12,
  },

  // ── Header ──
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
  greeting: {
    fontSize: 16,
    fontWeight: '700',
    color: C.textPrimary,
    letterSpacing: -0.2,
  },
  subGreeting: { fontSize: 12, color: C.textSecondary, marginTop: 1 },
  notifBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: C.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...CARD_SHADOW,
  },
  notifDot: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: C.occupied,
    borderWidth: 1.5,
    borderColor: C.white,
  },

  // ── Section label ──
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: C.textMuted,
    letterSpacing: 1.4,
    marginBottom: 10,
    marginTop: 4,
  },

  // ── Availability cards ──
  availRow: { flexDirection: 'row', gap: 12, marginBottom: 20 },
  availCard: {
    flex: 1,
    backgroundColor: C.white,
    borderRadius: CARD_RADIUS,
    padding: 14,
    ...CARD_SHADOW,
  },
  availCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  availIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  availBadge: {
    borderRadius: 20,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  availBadgeText: { fontSize: 10, fontWeight: '700' },
  availCount: {
    fontSize: 36,
    fontWeight: '800',
    color: C.textPrimary,
    lineHeight: 40,
    letterSpacing: -1,
  },
  availLabel: {
    fontSize: 12,
    color: C.textSecondary,
    lineHeight: 17,
    marginBottom: 10,
  },
  miniBar: {
    height: 4,
    backgroundColor: C.border,
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: 5,
  },
  miniBarFill: { height: '100%', borderRadius: 2 },
  availSub: { fontSize: 10, color: C.textMuted },

  // ── Active session card ──
  sessionCard: {
    backgroundColor: C.green,
    borderRadius: CARD_RADIUS + 2,
    padding: 16,
    marginBottom: 18,
    elevation: 4,
    shadowColor: C.green,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
  },
  sessionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  sessionMachineIcon: {
    width: 44,
    height: 44,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  sessionInfo: { flex: 1, minWidth: 0 },
  sessionLiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 2,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#9FE4C2',
  },
  liveLabel: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.65)',
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  sessionMachineName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  sessionCycleName: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.6)',
    marginTop: 1,
  },
  sessionTimePill: {
    backgroundColor: 'rgba(255,255,255,0.13)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'center',
    flexShrink: 0,
    minWidth: 56,
  },
  sessionTimeValue: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 24,
  },
  sessionTimeUnit: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'center',
    lineHeight: 13,
    marginTop: 1,
  },
  sessionProgressTrack: {
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: 10,
  },
  sessionProgressFill: {
    height: '100%',
    backgroundColor: '#9FE4C2',
    borderRadius: 2,
  },
  stageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stageItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stageDotSmall: { width: 5, height: 5, borderRadius: 2.5 },
  stageLabel: { fontSize: 11, fontWeight: '600' },
  sessionTapHint: {
    marginLeft: 'auto',
    fontSize: 11,
    color: 'rgba(255,255,255,0.5)',
    fontWeight: '500',
  },

  // ── Quick actions ──
  quickRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 18,
  },
  quickCard: {
    flex: 1,
    backgroundColor: C.white,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 7,
    ...CARD_SHADOW,
  },
  quickIconBg: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: C.textPrimary,
    textAlign: 'center',
    lineHeight: 14,
  },

  // ── Laundry room preview ──
  roomCard: {
    backgroundColor: C.white,
    borderRadius: CARD_RADIUS,
    padding: 14,
    marginBottom: 18,
    ...CARD_SHADOW,
  },
  roomCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  roomCardTitle: { fontSize: 15, fontWeight: '700', color: C.textPrimary },
  roomCardSub: { fontSize: 12, color: C.textSecondary, marginTop: 2 },
  roomViewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.greenLight,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 3,
  },
  roomViewAllText: { fontSize: 12, fontWeight: '600', color: C.green },

  // Machine 3-column grid
  machineGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  // Each card takes ~1/3 width minus gaps
  machineCard: {
    width: '30.5%',
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    ...CARD_SHADOW,
  },
  machineStripe: {
    height: 3,
    width: '100%',
  },
  machineCardBody: {
    paddingVertical: 10,
    paddingHorizontal: 10,
    alignItems: 'flex-start',
    gap: 5,
  },
  machineIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  machineCardId: {
    fontSize: 13,
    fontWeight: '700',
    color: C.textPrimary,
  },
  machineCardStatus: {
    fontSize: 10,
    fontWeight: '600',
  },

  // Legend
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.border,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendDot:  { width: 7, height: 7, borderRadius: 3.5 },
  legendText: { fontSize: 11, color: C.textSecondary },
  legendCount: {
    marginLeft: 'auto',
    fontSize: 11,
    fontWeight: '700',
    color: C.green,
  },

  // ── Empty room preview ──
  emptyPreviewContainer: {
    alignItems: 'center',
    paddingVertical: 20,
    paddingHorizontal: 16,
    backgroundColor: C.sageBg,
    borderRadius: 12,
    marginBottom: 4,
  },
  emptyPreviewEmoji: {
    fontSize: 28,
    marginBottom: 6,
  },
  emptyPreviewTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: C.textPrimary,
    marginBottom: 4,
  },
  emptyPreviewSub: {
    fontSize: 12,
    color: C.textSecondary,
    textAlign: 'center',
    marginBottom: 12,
  },
  emptyPreviewBtn: {
    backgroundColor: C.green,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  emptyPreviewBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: C.white,
  },

  // ── Recent activity ──
  activityCard: {
    backgroundColor: C.white,
    borderRadius: CARD_RADIUS,
    overflow: 'hidden',
    marginBottom: 16,
    ...CARD_SHADOW,
  },
  activityCardHeader: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
  },
  activityCardTitle: { fontSize: 14, fontWeight: '700', color: C.textPrimary },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 10,
  },
  activityAccent: {
    width: 3,
    height: 32,
    borderRadius: 2,
    flexShrink: 0,
  },
  activityIconBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  activityContent: { flex: 1, minWidth: 0 },
  activityNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 1,
  },
  activityName: { fontSize: 13, fontWeight: '700', color: C.textPrimary },
  youChip: {
    backgroundColor: C.green,
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  youChipText: { fontSize: 9, fontWeight: '700', color: '#FFFFFF', letterSpacing: 0.2 },
  activityAction: { fontSize: 12, color: C.textSecondary },
  activityTime: {
    fontSize: 11,
    color: C.textMuted,
    textAlign: 'right',
    maxWidth: 72,
    lineHeight: 15,
    flexShrink: 0,
  },
  activityDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: C.border,
    marginLeft: 59,
  },
  activityEmpty: {
    paddingVertical: 24,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  activityEmptyIcon: { fontSize: 24, marginBottom: 4 },
  activityEmptyTitle: { fontSize: 14, fontWeight: '700', color: C.textPrimary },
  activityEmptySub: { fontSize: 12, color: C.textMuted, textAlign: 'center', lineHeight: 17 },

  bottomPad: { height: 0 }, // actual padding is on scrollContent
});
