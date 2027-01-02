/**
 * src/app/(tabs)/laundry/machine.tsx
 * Machine Detail — gamified control deck for a single washing machine.
 *
 * Starting a wash records a server-backed session (startMachineSession).
 * Availability is never inferred from the physical machine; residents must
 * still operate the machine in person.
 */

import React, { useState, useEffect } from 'react';
import {
  ScrollView,
  View,
  Text,
  StyleSheet,
  Pressable,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router, useLocalSearchParams } from 'expo-router';

import { NestWorld as W } from '@/constants/theme';
import { getActiveSession, Machine, WashCycle } from '@/data/mockData';
import { usePropertyInventory, useWorkspace } from '@/hooks/useActiveProperty';
import { startMachineSession, subscribeInventory } from '@/store/inventoryStore';
import {
  Icons,
  LiveDot,
  MachinePod,
  NestIcon,
  PressableScale,
  SectionHeader,
  StateCard,
  WorldHeader,
  machinePodStatus,
  worldShared,
  type SymbolName,
} from '@/components/ui/NestWorld';

// ─── Cycle Selector ───────────────────────────────────────────────────────────

const CYCLE_ICONS: SymbolName[] = [Icons.bolt, Icons.droplet, Icons.shirt, Icons.washer];

function CycleSelector({
  cycles,
  selected,
  onSelect,
  disabled,
}: {
  cycles: WashCycle[];
  selected: number;
  onSelect: (i: number) => void;
  disabled: boolean;
}) {
  return (
    <View style={styles.cyclesGrid}>
      {cycles.map((cycle, i) => {
        const isSelected = selected === i;
        return (
          <Pressable
            key={cycle.name}
            style={[
              styles.cycleCard,
              isSelected && styles.cycleCardSelected,
              disabled && styles.cycleCardDisabled,
            ]}
            onPress={() => !disabled && onSelect(i)}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected, disabled }}
            accessibilityLabel={`${cycle.name}, ${cycle.duration} minutes`}
          >
            <View style={styles.cycleTopRow}>
              <View style={[styles.cycleIconWrap, isSelected && styles.cycleIconWrapSelected]}>
                <NestIcon
                  name={CYCLE_ICONS[i] ?? Icons.washer}
                  size={18}
                  color={isSelected ? W.forest : W.muted}
                />
              </View>
              {isSelected && (
                <View style={styles.cycleCheck}>
                  <NestIcon name={Icons.check} size={12} color="#FFFFFF" />
                </View>
              )}
            </View>
            <Text style={[styles.cycleName, isSelected && styles.cycleNameSelected]}>
              {cycle.name}
            </Text>
            <Text style={[styles.cycleDuration, isSelected && styles.cycleDurationSelected]}>
              {cycle.duration} min
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ─── Status Banner ────────────────────────────────────────────────────────────

function StatusBanner({
  machine,
  liveEndsAt,
  isComplete,
}: {
  machine: Machine;
  liveEndsAt?: string;
  isComplete?: boolean;
}) {
  if (machine.status === 'available') {
    return (
      <View style={[styles.statusBanner, { backgroundColor: W.mintSoft, borderColor: '#D2E6DA' }]}>
        <View style={[styles.bannerIcon, { backgroundColor: 'rgba(255,255,255,0.7)' }]}>
          <NestIcon name={Icons.check} size={18} color={W.forest} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.statusBannerTitle, { color: W.forest }]}>Ready to use</Text>
          <Text style={styles.statusBannerBody}>Pick a cycle below and reserve this machine.</Text>
        </View>
      </View>
    );
  }

  if (machine.status === 'occupied') {
    const isYou = machine.occupiedBy === 'You';
    const occupant = machine.occupiedBy || 'Resident';
    const endsLabel = liveEndsAt ?? machine.endsAt;
    const completeAndYours = isYou && isComplete;
    const title = completeAndYours
      ? 'Cycle complete — collect your clothes'
      : isYou
        ? 'Your wash is running'
        : `In use by ${occupant}`;
    const body = completeAndYours
      ? 'Your laundry is waiting in the drum. Mark the session complete once you collect it.'
      : endsLabel
        ? isYou
          ? `Cycle ends around ${endsLabel}. Nest will not free the machine until you mark it complete.`
          : `Expected to be free around ${endsLabel}.`
        : 'Wash in progress.';

    return (
      <View style={[styles.statusBanner, { backgroundColor: W.coralSoft, borderColor: '#EED3C9' }]}>
        <View style={[styles.bannerIcon, { backgroundColor: 'rgba(255,255,255,0.65)' }]}>
          <NestIcon
            name={completeAndYours ? Icons.shirt : Icons.timer}
            size={18}
            color="#9A4934"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.statusBannerTitle, { color: '#95412C' }]}>{title}</Text>
          <Text style={styles.statusBannerBody}>{body}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.statusBanner, { backgroundColor: '#F0F2F1', borderColor: '#DEE3E0' }]}>
      <View style={[styles.bannerIcon, { backgroundColor: 'rgba(255,255,255,0.75)' }]}>
        <NestIcon name={Icons.wrench} size={17} color="#5C6862" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.statusBannerTitle, { color: '#4E5A54' }]}>Out of service</Text>
        <Text style={styles.statusBannerBody}>This machine is undergoing maintenance.</Text>
      </View>
    </View>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function MachineDetailScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const machineId = Array.isArray(params.id) ? params.id[0] : params.id;

  const workspace = useWorkspace();
  const property = workspace.property;
  const {
    machines,
    status: inventoryStatus,
    error: inventoryError,
  } = usePropertyInventory(property?.propertyId);

  const [liveSession, setLiveSession] = useState(() =>
    getActiveSession(property?.propertyId),
  );

  const [selectedCycle, setSelectedCycle] = useState(2);
  const [isStarting, setIsStarting] = useState(false);

  useEffect(() => {
    const propertyId = property?.propertyId;
    const unsub = subscribeInventory(() => {
      setLiveSession(getActiveSession(propertyId));
    });
    const timer = setInterval(() => {
      setLiveSession(getActiveSession(propertyId));
    }, 15000);
    return () => {
      unsub();
      clearInterval(timer);
    };
  }, [property?.propertyId]);

  const machine = machines.find((m) => m.id === machineId);

  if (!machine) {
    let message = 'Machine not found.';
    if (!property) {
      if (workspace.status === 'error') {
        message = workspace.error || 'Could not load your property.';
      } else if (workspace.status === 'no_property') {
        message = 'No property joined yet.';
      } else {
        message = 'Loading machine…';
      }
    } else if (inventoryStatus === 'error' && machines.length === 0) {
      message = inventoryError || 'Could not load machines.';
    } else if (
      (inventoryStatus === 'idle' || inventoryStatus === 'loading') &&
      machines.length === 0
    ) {
      message = 'Loading machine…';
    }

    return (
      <SafeAreaView style={worldShared.stateWrap} edges={['top']}>
        <StatusBar style="dark" />
        <StateCard
          icon={Icons.washer}
          title={message}
          body="Head back to the laundry room to see all available machines."
          actionLabel="Go Back"
          onAction={() => (router.canGoBack() ? router.back() : router.replace('/laundry' as any))}
        />
      </SafeAreaView>
    );
  }

  const isAvailable = machine.status === 'available';
  const effectiveCycleIndex = Math.min(
    selectedCycle,
    Math.max(0, machine.cycles.length - 1),
  );
  const cycleLabel = machine.cycles[effectiveCycleIndex]?.name ?? 'Normal';
  const cycleDuration = machine.cycles[effectiveCycleIndex]?.duration ?? 55;

  const sessionForThisMachine =
    liveSession && liveSession.machineId === machine.id ? liveSession : null;
  const liveRemainingMinutes = sessionForThisMachine
    ? Math.max(sessionForThisMachine.totalMinutes - sessionForThisMachine.elapsedMinutes, 0)
    : machine.remainingMinutes;

  const liveEndsAt = sessionForThisMachine
    ? (() => {
        const completionMs =
          new Date(sessionForThisMachine.startedAt).getTime() +
          sessionForThisMachine.totalMinutes * 60_000;
        return new Date(completionMs).toLocaleTimeString([], {
          hour: 'numeric',
          minute: '2-digit',
        });
      })()
    : machine.endsAt;

  const isComplete = Boolean(
    sessionForThisMachine &&
      (sessionForThisMachine.stage === 'Done' || liveRemainingMinutes === 0),
  );

  function handleStartLaundry() {
    if (isStarting || !isAvailable) return;

    Alert.alert(
      'Start Laundry?',
      `You are about to start a ${cycleLabel} wash on ${machine!.label}.\nEstimated duration: ${cycleDuration} minutes.\n\nNest will record your session and reserve ${machine!.label} in the app so other residents know it is in use. Please load and start the physical machine manually.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Start Wash',
          onPress: async () => {
            if (isStarting) return;
            setIsStarting(true);
            try {
              const res = await startMachineSession(
                property!.propertyId,
                machine!.id,
                cycleLabel,
                cycleDuration,
              );
              if (!res.success) {
                Alert.alert('Unable to Start', res.error || 'Failed to start session.');
                setIsStarting(false);
                return;
              }
              router.replace({ pathname: '/session' } as any);
            } catch (err) {
              console.error('Error starting session:', err);
              setIsStarting(false);
            }
          },
        },
      ],
    );
  }

  const podStatus = machinePodStatus(machine);
  const podStatusLabel =
    machine.status === 'available'
      ? 'Available'
      : machine.status === 'occupied'
        ? isComplete && machine.occupiedBy === 'You'
          ? 'Complete'
          : 'In use'
        : 'Out of service';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="dark" />

      <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}>
        <WorldHeader
          variant="light"
          title={machine.label}
          subtitle={`${machine.code ? `${machine.code} · ` : ''}${machine.location}`}
          onBack={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/laundry' as any);
            }
          }}
          onBackLabel="Back to laundry room"
        >
          <View style={styles.podStage}>
            <View style={styles.stageFloor} />
            <MachinePod status={podStatus} size={110} />
            <View style={styles.podStatusPill}>
              {podStatus === 'occupied' && !isComplete ? (
                <LiveDot color={W.coral} size={6} />
              ) : (
                <View
                  style={[
                    styles.podStatusDot,
                    {
                      backgroundColor:
                        podStatus === 'available'
                          ? W.forestMid
                          : podStatus === 'occupied'
                            ? W.gold
                            : W.faint,
                    },
                  ]}
                />
              )}
              <Text style={styles.podStatusText}>{podStatusLabel}</Text>
            </View>
          </View>
        </WorldHeader>

        <View style={styles.body}>
          <StatusBanner machine={machine} liveEndsAt={liveEndsAt} isComplete={isComplete} />

          {/* Info cards */}
          <View style={styles.infoRow}>
            <View style={styles.infoCard}>
              <Text style={styles.infoLabel}>Location</Text>
              <Text style={styles.infoValue} numberOfLines={1}>
                {machine.location}
              </Text>
            </View>
            <View style={styles.infoCard}>
              <Text style={styles.infoLabel}>Last serviced</Text>
              <Text style={styles.infoValue} numberOfLines={1}>
                {machine.lastServiced ?? 'N/A'}
              </Text>
            </View>
            {liveRemainingMinutes !== undefined && (
              <View style={styles.infoCard}>
                <Text style={styles.infoLabel}>Finishes in</Text>
                <Text
                  style={[
                    styles.infoValue,
                    { color: liveRemainingMinutes > 0 ? W.coral : '#8A6312' },
                  ]}
                  numberOfLines={1}
                >
                  {liveRemainingMinutes > 0 ? `${liveRemainingMinutes} min` : 'Done'}
                </Text>
              </View>
            )}
          </View>

          {/* Cycle selector */}
          <SectionHeader
            title="Choose a cycle"
            label={isAvailable ? 'AVAILABLE' : 'LOCKED UNTIL FREE'}
          />
          <CycleSelector
            cycles={machine.cycles}
            selected={effectiveCycleIndex}
            onSelect={setSelectedCycle}
            disabled={!isAvailable}
          />

          {/* Unavailable info */}
          {!isAvailable && (
            <View style={styles.unavailableBox}>
              <Text style={styles.unavailableTitle}>
                {machine.status === 'occupied'
                  ? isComplete && machine.occupiedBy === 'You'
                    ? 'Your wash cycle is complete'
                    : 'Machine is currently in use'
                  : 'Machine is out of service'}
              </Text>
              <Text style={styles.unavailableBody}>
                {machine.status === 'occupied'
                  ? isComplete && machine.occupiedBy === 'You'
                    ? 'Your laundry is finished and waiting in the drum. Please collect your clothes and tap Mark as Complete in your session.'
                    : `${machine.occupiedBy || 'Another resident'} is using this machine.${
                        liveEndsAt ?? machine.endsAt
                          ? ` It should be free around ${liveEndsAt ?? machine.endsAt}.`
                          : ''
                      } Check another available machine or come back later.`
                  : 'This machine is currently undergoing maintenance. Please use another machine.'}
              </Text>
              <Text style={styles.unavailableDisclaimer}>
                Availability reflects the app&apos;s server records and does not detect the
                physical machine. Please check the laundry room in person.
              </Text>

              {isComplete && machine.occupiedBy === 'You' && (
                <PressableScale
                  style={[styles.completeBtn, { marginTop: 12 }]}
                  onPress={() => router.push({ pathname: '/session' } as any)}
                >
                  <Text style={styles.completeBtnText}>Open My Session →</Text>
                </PressableScale>
              )}
            </View>
          )}

          {/* Start action */}
          {isAvailable && (
            <View style={styles.actionSection}>
              <View style={styles.summaryRow}>
                <View>
                  <Text style={styles.summaryLabel}>Selected cycle</Text>
                  <Text style={styles.summaryValue}>
                    {cycleLabel} · {cycleDuration} min
                  </Text>
                </View>
                <View style={styles.summaryChip}>
                  <Text style={styles.summaryChipText}>{cycleDuration} min</Text>
                </View>
              </View>
              <PressableScale
                style={styles.startBtn}
                onPress={handleStartLaundry}
                disabled={isStarting}
                accessibilityLabel={`Start ${cycleLabel} wash on ${machine.label}`}
              >
                <Text style={styles.startBtnText}>
                  {isStarting ? 'Starting Wash…' : `Start ${cycleLabel} Wash →`}
                </Text>
              </PressableScale>
              <Text style={styles.mockNote}>
                Starting a session reserves this machine for every resident of your property. Please
                load and operate the physical machine in person.
              </Text>
            </View>
          )}
        </View>

        <View style={{ height: 60 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: W.bg },
  scroll: { flex: 1, backgroundColor: W.bg },

  // Stage
  podStage: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingTop: 18,
    paddingBottom: 14,
    minHeight: 190,
    position: 'relative',
    backgroundColor: W.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: W.border,
  },
  stageFloor: {
    position: 'absolute',
    left: 40,
    right: 40,
    bottom: 48,
    height: 1,
    backgroundColor: W.border,
    borderRadius: 1,
  },
  podStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: W.bg,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginTop: 12,
  },
  podStatusDot: { width: 7, height: 7, borderRadius: 3.5 },
  podStatusText: { fontSize: 11, fontWeight: '700', color: W.muted, letterSpacing: 0.3 },

  // Body
  body: {
    backgroundColor: W.bg,
    paddingTop: 18,
    paddingHorizontal: 16,
  },

  // Status banner
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
  },
  bannerIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerEmoji: { fontSize: 19 },
  statusBannerTitle: { fontSize: 13.5, fontWeight: '800', marginBottom: 2 },
  statusBannerBody: { fontSize: 11.5, color: W.muted, lineHeight: 16 },

  // Info row
  infoRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 20,
  },
  infoCard: {
    flex: 1,
    backgroundColor: W.surface,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: W.border,
    alignItems: 'center',
  },
  infoLabel: {
    fontSize: 9.5,
    color: W.faint,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  infoValue: { fontSize: 13, fontWeight: '800', color: W.ink, textAlign: 'center' },

  // Cycles
  cyclesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 18,
  },
  cycleCard: {
    width: '48.3%',
    backgroundColor: W.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: W.border,
  },
  cycleCardSelected: {
    borderColor: W.forest,
    backgroundColor: W.mintSoft,
  },
  cycleCardDisabled: { opacity: 0.45 },
  cycleTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  cycleIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: W.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cycleIconWrapSelected: { backgroundColor: 'rgba(255,255,255,0.85)' },
  cycleIcon: { fontSize: 18 },
  cycleCheck: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: W.forest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cycleName: { fontSize: 14, fontWeight: '800', color: W.ink, marginBottom: 2 },
  cycleNameSelected: { color: W.forestDeep },
  cycleDuration: { fontSize: 11.5, color: W.muted, fontWeight: '600' },
  cycleDurationSelected: { color: W.forest },

  // Unavailable box
  unavailableBox: {
    backgroundColor: W.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: W.border,
    marginBottom: 20,
  },
  unavailableTitle: { fontSize: 14, fontWeight: '800', color: W.ink, marginBottom: 8 },
  unavailableBody: { fontSize: 12.5, color: W.muted, lineHeight: 19, marginBottom: 12 },
  unavailableDisclaimer: {
    fontSize: 11,
    color: W.faint,
    fontStyle: 'italic',
    lineHeight: 16,
  },
  completeBtn: {
    backgroundColor: W.forest,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  completeBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },

  // Start action
  actionSection: { gap: 12, marginBottom: 24 },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: W.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: W.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  summaryLabel: { fontSize: 10.5, color: W.faint, fontWeight: '700', marginBottom: 2 },
  summaryValue: { fontSize: 14, fontWeight: '800', color: W.ink },
  summaryChip: {
    backgroundColor: W.mintSoft,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  summaryChipText: { fontSize: 12, fontWeight: '800', color: W.forest },
  startBtn: {
    backgroundColor: W.forest,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  startBtnText: { fontSize: 15.5, fontWeight: '800', color: '#FFFFFF', letterSpacing: 0.1 },
  mockNote: {
    fontSize: 11,
    color: W.faint,
    textAlign: 'center',
    fontStyle: 'italic',
    lineHeight: 16,
  },
});
