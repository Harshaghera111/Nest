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

import { NestColors } from '@/constants/theme';
import { getActiveSession, Machine, WashCycle } from '@/data/mockData';
import { usePropertyInventory, useWorkspace } from '@/hooks/useActiveProperty';
import { startMachineSession, subscribeInventory } from '@/store/inventoryStore';

// ─── Cycle Selector ───────────────────────────────────────────────────────────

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
  const cycleIcons = ['⚡', '🌸', '👕', '🧺'];
  return (
    <View style={styles.cyclesGrid}>
      {cycles.map((cycle, i) => (
        <Pressable
          key={cycle.name}
          style={[
            styles.cycleCard,
            selected === i && styles.cycleCardSelected,
            disabled && styles.cycleCardDisabled,
          ]}
          onPress={() => !disabled && onSelect(i)}
          disabled={disabled}
        >
          <Text style={styles.cycleIcon}>{cycleIcons[i] ?? '🫧'}</Text>
          <Text style={[styles.cycleName, selected === i && styles.cycleNameSelected]}>
            {cycle.name}
          </Text>
          <Text style={[styles.cycleDuration, selected === i && styles.cycleDurationSelected]}>
            {cycle.duration} min
          </Text>
        </Pressable>
      ))}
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
      <View style={[styles.statusBanner, styles.statusBannerAvailable]}>
        <View style={[styles.statusBannerDot, { backgroundColor: NestColors.available }]} />
        <Text style={[styles.statusBannerText, { color: NestColors.available }]}>
          Available — Ready to use
        </Text>
      </View>
    );
  }
  if (machine.status === 'occupied') {
    const isYou = machine.occupiedBy === 'You';
    const occupant = machine.occupiedBy || 'Resident';
    const endsLabel = liveEndsAt ?? machine.endsAt;
    const bannerText =
      isYou && isComplete
        ? 'In use by You · Cycle complete (collect clothes)'
        : endsLabel
          ? `In use by ${occupant} · ends ${endsLabel}`
          : `In use by ${occupant} · in progress`;

    return (
      <View style={[styles.statusBanner, styles.statusBannerOccupied]}>
        <View
          style={[
            styles.statusBannerDot,
            { backgroundColor: isYou && isComplete ? '#F59E0B' : NestColors.occupied },
          ]}
        />
        <Text style={[styles.statusBannerText, { color: NestColors.occupied }]}>
          {bannerText}
        </Text>
      </View>
    );
  }
  return (
    <View style={[styles.statusBanner, styles.statusBannerMaintenance]}>
      <View style={[styles.statusBannerDot, { backgroundColor: NestColors.maintenance }]} />
      <Text style={[styles.statusBannerText, { color: '#666' }]}>
        Currently out of service
      </Text>
    </View>
  );
}

// ─── Machine Illustration ─────────────────────────────────────────────────────

function MachineIllustration({ machine }: { machine: Machine }) {
  const isAvailable = machine.status === 'available';
  const isOccupied = machine.status === 'occupied';
  const accentColor = isAvailable ? NestColors.available : isOccupied ? NestColors.occupied : NestColors.maintenance;

  return (
    <View style={styles.illustrationContainer}>
      {/* Machine body */}
      <View style={[styles.machineOuter, { borderColor: accentColor + '60', shadowColor: accentColor }]}>
        {/* Top panel */}
        <View style={styles.machineTopPanel}>
          <View style={[styles.machineLed, { backgroundColor: accentColor }]} />
          <View style={[styles.machineLed, { backgroundColor: accentColor + '60' }]} />
          <View style={[styles.machineLed, { backgroundColor: NestColors.border }]} />
        </View>
        {/* Drum */}
        <View style={[styles.largeDrum, { borderColor: accentColor }]}>
          <View style={[styles.largeDrumInner, { borderColor: accentColor + '50' }]}>
            <Text style={styles.largeDrumEmoji}>
              {isAvailable ? '✓' : isOccupied ? '💧' : '🔧'}
            </Text>
          </View>
          {/* Drum bolts */}
          {[0, 1, 2, 3].map(i => (
            <View
              key={i}
              style={[
                styles.drumBolt,
                {
                  transform: [
                    { rotate: `${i * 90}deg` },
                    { translateX: 30 },
                  ],
                  backgroundColor: accentColor + '40',
                },
              ]}
            />
          ))}
        </View>
        {/* Bottom controls */}
        <View style={styles.machineBottomPanel}>
          <View style={[styles.controlKnob, { borderColor: NestColors.border }]} />
          <View style={[styles.controlKnob, { borderColor: NestColors.border }]} />
        </View>
      </View>

      {/* Status label below */}
      <Text style={[styles.machineStatusLabel, { color: accentColor }]}>
        {isAvailable ? 'Available' : isOccupied ? 'In Use' : 'Out of Service'}
      </Text>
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

  // Live session for accurate remaining-time calculation
  const [liveSession, setLiveSession] = useState(() =>
    getActiveSession(property?.propertyId),
  );

  const [selectedCycle, setSelectedCycle] = useState(2); // default: Normal
  const [isStarting, setIsStarting] = useState(false);

  useEffect(() => {
    const propertyId = property?.propertyId;
    const unsub = subscribeInventory(() => {
      setLiveSession(getActiveSession(propertyId));
    });
    // Refresh every 15 s so remaining time stays accurate while screen is open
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
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{message}</Text>
          <Pressable onPress={() => router.back()} style={styles.backLinkBtn}>
            <Text style={styles.backLinkText}>Go Back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const isAvailable = machine.status === 'available';
  const cycleLabel = machine.cycles[selectedCycle]?.name ?? 'Normal';
  const cycleDuration = machine.cycles[selectedCycle]?.duration ?? 55;

  /**
   * When the machine is occupied by "You" and a live session exists for this machine,
   * derive remaining time from the session's wall-clock timestamps so it stays accurate
   * across restarts and background periods — ignoring the stale machine.remainingMinutes field.
   */
  const sessionForThisMachine =
    liveSession && liveSession.machineId === machine.id ? liveSession : null;
  const liveRemainingMinutes = sessionForThisMachine
    ? Math.max(sessionForThisMachine.totalMinutes - sessionForThisMachine.elapsedMinutes, 0)
    : machine.remainingMinutes;

  /**
   * Compute a human-readable "Ends at HH:MM AM/PM" from the session's start + duration,
   * falling back to the machine's stored endsAt string.
   */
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
      (sessionForThisMachine.stage === 'Done' || liveRemainingMinutes === 0)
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
                cycleDuration
              );
              if (!res.success) {
                Alert.alert('Unable to Start', res.error || 'Failed to start session.');
                setIsStarting(false);
                return;
              }
              // Navigate to active session screen
              router.replace({ pathname: '/session' } as any);
            } catch (err) {
              console.error('Error starting session:', err);
              setIsStarting(false);
            }
          },
        },
      ]
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="light" />

      {/* Nav bar */}
      <View style={styles.topBar}>
        <Pressable
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/laundry' as any);
            }
          }}
          style={styles.backBtn}
        >
          <Text style={styles.backChevron}>‹</Text>
        </Pressable>
        <Text style={styles.topBarTitle}>{machine.label}</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Green header zone with illustration */}
        <View style={styles.headerZone}>
          <MachineIllustration machine={machine} />
        </View>

        {/* Body */}
        <View style={styles.body}>
          {/* Status banner */}
          <StatusBanner
            machine={machine}
            liveEndsAt={liveEndsAt}
            isComplete={isComplete}
          />

          {/* Info row */}
          <View style={styles.infoRow}>
            <View style={styles.infoCell}>
              <Text style={styles.infoLabel}>Location</Text>
              <Text style={styles.infoValue}>{machine.location}</Text>
            </View>
            <View style={styles.infoSep} />
            <View style={styles.infoCell}>
              <Text style={styles.infoLabel}>Last Serviced</Text>
              <Text style={styles.infoValue}>{machine.lastServiced ?? 'N/A'}</Text>
            </View>
            {liveRemainingMinutes !== undefined && (
              <>
                <View style={styles.infoSep} />
                <View style={styles.infoCell}>
                  <Text style={styles.infoLabel}>Finishes In</Text>
                  <Text style={[styles.infoValue, { color: NestColors.occupied }]}>
                    {liveRemainingMinutes > 0 ? `${liveRemainingMinutes} min` : 'Done'}
                  </Text>
                </View>
              </>
            )}
          </View>

          {/* Wash cycles */}
          <Text style={styles.sectionTitle}>Select Wash Cycle</Text>
          <CycleSelector
            cycles={machine.cycles}
            selected={selectedCycle}
            onSelect={setSelectedCycle}
            disabled={!isAvailable}
          />

          {/* Disclaimer for unavailable machines */}
          {!isAvailable && (
            <View style={styles.unavailableBox}>
              <Text style={styles.unavailableTitle}>
                {machine.status === 'occupied'
                  ? isComplete && machine.occupiedBy === 'You'
                    ? '✅ Your wash cycle is complete'
                    : '⏳ Machine is currently in use'
                  : '🔧 Machine is out of service'}
              </Text>
              <Text style={styles.unavailableBody}>
                {machine.status === 'occupied'
                  ? isComplete && machine.occupiedBy === 'You'
                    ? 'Your laundry is finished and waiting in the drum. Please collect your clothes and tap Mark as Complete in your session.'
                    : `${machine.occupiedBy || 'Another resident'} is using this machine.${
                        liveEndsAt ?? machine.endsAt
                          ? ` It should be free around ${liveEndsAt ?? machine.endsAt}.`
                          : ''
                      } Please check another available machine or come back later.`
                  : 'This machine is currently undergoing maintenance. Our team is working on it. Please use another machine.'}
              </Text>
              <Text style={styles.unavailableDisclaimer}>
                ⚠️ Availability reflects the app&apos;s server records and does not detect the physical
                machine. Please check the laundry room in person.
              </Text>
            </View>
          )}

          {/* Start action */}
          {isAvailable && (
            <View style={styles.actionSection}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Estimated Duration</Text>
                <Text style={styles.summaryValue}>{cycleDuration} minutes</Text>
              </View>
              <Pressable
                style={[styles.startBtn, isStarting && { opacity: 0.7 }]}
                onPress={handleStartLaundry}
                disabled={isStarting}
                android_ripple={{ color: 'rgba(255,255,255,0.15)' }}
              >
                <Text style={styles.startBtnText}>
                  {isStarting ? 'Starting Wash...' : `Start ${cycleLabel} →`}
                </Text>
              </Pressable>
              <Text style={styles.mockNote}>
                * Starting a session reserves this machine for every resident of your property. Please
                operate the physical machine in person.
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
  safeArea: { flex: 1, backgroundColor: NestColors.forestGreen },
  scroll: { flex: 1 },

  errorContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  errorText: { fontSize: 16, color: NestColors.secondaryText },
  backLinkBtn: {
    backgroundColor: NestColors.forestGreen,
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  backLinkText: { color: '#FFFFFF', fontWeight: '700' },

  // Top Bar
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: NestColors.forestGreen,
  },
  backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  backChevron: { fontSize: 28, color: '#FFFFFF', fontWeight: '300', marginTop: -2 },
  topBarTitle: { fontSize: 17, fontWeight: '700', color: '#FFFFFF' },

  // Header zone
  headerZone: {
    backgroundColor: NestColors.forestGreen,
    alignItems: 'center',
    paddingBottom: 32,
    paddingTop: 8,
  },

  // Machine Illustration
  illustrationContainer: { alignItems: 'center', gap: 12 },
  machineOuter: {
    width: 120,
    height: 140,
    borderRadius: 20,
    borderWidth: 2,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    elevation: 8,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
  },
  machineTopPanel: { flexDirection: 'row', gap: 6, paddingTop: 2 },
  machineLed: { width: 8, height: 8, borderRadius: 4 },
  largeDrum: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: NestColors.warmOffWhite,
    position: 'relative',
  },
  largeDrumInner: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  largeDrumEmoji: { fontSize: 18 },
  drumBolt: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  machineBottomPanel: { flexDirection: 'row', gap: 10 },
  controlKnob: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    backgroundColor: NestColors.warmOffWhite,
  },
  machineStatusLabel: { fontSize: 14, fontWeight: '700', letterSpacing: 0.2 },

  // Body
  body: {
    backgroundColor: NestColors.warmOffWhite,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 20,
    paddingHorizontal: 18,
  },

  // Status banner
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    padding: 14,
    marginBottom: 18,
    gap: 10,
  },
  statusBannerAvailable: { backgroundColor: NestColors.available + '15' },
  statusBannerOccupied: { backgroundColor: NestColors.occupied + '12' },
  statusBannerMaintenance: { backgroundColor: '#F0F0F0' },
  statusBannerDot: { width: 10, height: 10, borderRadius: 5 },
  statusBannerText: { fontSize: 14, fontWeight: '600' },

  // Info row
  infoRow: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    marginBottom: 22,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
  },
  infoCell: { flex: 1, alignItems: 'center' },
  infoLabel: { fontSize: 11, color: NestColors.secondaryText, marginBottom: 4, fontWeight: '500' },
  infoValue: { fontSize: 14, fontWeight: '700', color: NestColors.darkText },
  infoSep: { width: 1, backgroundColor: NestColors.border, marginVertical: 4 },

  // Cycles
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: NestColors.darkText,
    marginBottom: 14,
  },
  cyclesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 22,
  },
  cycleCard: {
    width: '47%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1.5,
    borderColor: NestColors.border,
    alignItems: 'flex-start',
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
  },
  cycleCardSelected: {
    borderColor: NestColors.forestGreen,
    backgroundColor: NestColors.forestGreen + '08',
  },
  cycleCardDisabled: { opacity: 0.45 },
  cycleIcon: { fontSize: 20, marginBottom: 6 },
  cycleName: { fontSize: 13, fontWeight: '700', color: NestColors.darkText, marginBottom: 2 },
  cycleNameSelected: { color: NestColors.forestGreen },
  cycleDuration: { fontSize: 11, color: NestColors.secondaryText },
  cycleDurationSelected: { color: NestColors.forestGreen },

  // Unavailable box
  unavailableBox: {
    backgroundColor: '#FFF8F6',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: NestColors.occupied + '30',
    marginBottom: 22,
  },
  unavailableTitle: { fontSize: 14, fontWeight: '700', color: NestColors.darkText, marginBottom: 8 },
  unavailableBody: { fontSize: 13, color: NestColors.secondaryText, lineHeight: 19, marginBottom: 12 },
  unavailableDisclaimer: { fontSize: 11, color: NestColors.secondaryText, fontStyle: 'italic', lineHeight: 16 },

  // Start action
  actionSection: { gap: 12, marginBottom: 24 },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  summaryLabel: { fontSize: 14, color: NestColors.secondaryText, fontWeight: '500' },
  summaryValue: { fontSize: 14, fontWeight: '700', color: NestColors.darkText },
  startBtn: {
    backgroundColor: NestColors.forestGreen,
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
    elevation: 4,
    shadowColor: NestColors.forestGreen,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
  },
  startBtnText: { fontSize: 17, fontWeight: '800', color: '#FFFFFF', letterSpacing: 0.2 },
  mockNote: {
    fontSize: 11,
    color: NestColors.secondaryText,
    textAlign: 'center',
    fontStyle: 'italic',
  },
});
