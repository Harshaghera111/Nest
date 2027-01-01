import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Alert,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';

import { NestColors } from '@/constants/theme';
import { getActiveSession, ActiveSession } from '@/data/mockData';
import {
  endActiveSession,
  refreshActiveSession,
  subscribeInventory,
} from '@/store/inventoryStore';

// ─── Simpler Linear Progress (fallback visual) ────────────────────────────────

function SessionProgress({ session }: { session: ActiveSession }) {
  const pct = Math.min(session.elapsedMinutes / session.totalMinutes, 1);
  const remaining = Math.max(session.totalMinutes - session.elapsedMinutes, 0);

  return (
    <View style={styles.progressSection}>
      {/* Large percentage display */}
      <View style={styles.progressCenter}>
        <Text style={styles.progressPct}>{Math.round(pct * 100)}%</Text>
        <Text style={styles.progressPctLabel}>Complete</Text>
      </View>

      {/* Linear progress bar */}
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${pct * 100}%` }]} />
      </View>

      <View style={styles.progressTimeRow}>
        <Text style={styles.progressElapsed}>{session.elapsedMinutes} min elapsed</Text>
        <Text style={styles.progressRemaining}>{remaining} min left</Text>
      </View>
    </View>
  );
}

// ─── Stage Tracker ─────────────────────────────────────────────────────────────

function StageTracker({ currentStage }: { currentStage: ActiveSession['stage'] }) {
  const stages: ActiveSession['stage'][] = ['Wash', 'Rinse', 'Spin', 'Done'];
  const stageIcons = ['🫧', '💦', '🌀', '✅'];
  const currentIdx = stages.indexOf(currentStage);

  return (
    <View style={styles.stageTracker}>
      {stages.map((stage, i) => {
        const isDone = i < currentIdx;
        const isActive = i === currentIdx;
        const isFuture = i > currentIdx;
        return (
          <React.Fragment key={stage}>
            <View style={styles.stageItem}>
              <View style={[
                styles.stageCircle,
                isDone && styles.stageCircleDone,
                isActive && styles.stageCircleActive,
                isFuture && styles.stageCircleFuture,
              ]}>
                <Text style={styles.stageCircleEmoji}>{stageIcons[i]}</Text>
              </View>
              <Text style={[
                styles.stageItemLabel,
                isActive && styles.stageItemLabelActive,
                isFuture && styles.stageItemLabelFuture,
              ]}>
                {stage}
              </Text>
            </View>
            {i < stages.length - 1 && (
              <View style={[styles.stageConnector, isDone && styles.stageConnectorDone]} />
            )}
          </React.Fragment>
        );
      })}
    </View>
  );
}

// ─── No Session State ─────────────────────────────────────────────────────────

function NoSessionView() {
  return (
    <View style={styles.noSessionContainer}>
      <Text style={styles.noSessionEmoji}>🫧</Text>
      <Text style={styles.noSessionTitle}>No Active Session</Text>
      <Text style={styles.noSessionBody}>
        You don&apos;t have a laundry session running right now.
        Head to the Laundry Room to start one.
      </Text>
      <Pressable
        style={styles.goToLaundryBtn}
        onPress={() => router.push({ pathname: '/laundry' } as any)}
        android_ripple={{ color: 'rgba(255,255,255,0.15)' }}
      >
        <Text style={styles.goToLaundryText}>View Laundry Room</Text>
      </Pressable>
      <Text style={styles.noSessionDisclaimer}>
        * Active wash sessions are recorded when you start a cycle from the Laundry Room.
      </Text>
    </View>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function SessionScreen() {
  const [session, setSession] = useState<ActiveSession | null>(() => getActiveSession());
  const [isEnding, setIsEnding] = useState(false);

  useEffect(() => {
    const unsub = subscribeInventory(() => {
      setSession(getActiveSession());
    });

    // Reconcile with the server when opening the screen.
    refreshActiveSession().catch(() => {});

    // Update real elapsed time every 15 seconds while viewing active session
    const timer = setInterval(() => {
      setSession(getActiveSession());
    }, 15000);

    return () => {
      unsub();
      clearInterval(timer);
    };
  }, []);

  function handleEndSession() {
    if (!session || isEnding) return;
    Alert.alert(
      'Complete Wash Session?',
      'Have you collected your laundry from the machine? Marking this complete will release the machine in the app for other residents.',
      [
        { text: 'Keep Running', style: 'cancel' },
        {
          text: 'Mark as Complete',
          style: 'default',
          onPress: async () => {
            if (isEnding) return;
            setIsEnding(true);
            const result = await endActiveSession();
            setIsEnding(false);
            if (!result.success) {
              Alert.alert(
                'Unable to Complete Session',
                result.error || 'Please check your connection and try again. Your session is still active.',
              );
              return;
            }
            Alert.alert(
              'Session Completed',
              'The machine is now marked available for other residents. Thank you for collecting your clothes!'
            );
            router.back();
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
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backChevron}>‹</Text>
        </Pressable>
        <Text style={styles.topBarTitle}>Active Session</Text>
        <View style={{ width: 36 }} />
      </View>

      {!session ? (
        <View style={[styles.body, { flex: 1 }]}>
          <NoSessionView />
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false}>
          {/* Green header zone */}
          <View style={styles.headerZone}>
            <Text style={styles.sessionMachine}>{session.machineName}</Text>
            <Text style={styles.sessionCycle}>{session.cycleLabel}</Text>
            <View style={styles.liveBadge}>
              <View style={styles.liveDot} />
              <Text style={styles.liveBadgeText}>LIVE SESSION</Text>
            </View>
            <Text style={styles.mockDisclaimer}>
              * App session timer. Please collect your laundry promptly when your cycle ends.
            </Text>
          </View>

          <View style={styles.body}>
            {/* Session progress */}
            <SessionProgress session={session} />

            {/* Divider */}
            <View style={styles.divider} />

            {/* Stage tracker */}
            <Text style={styles.sectionTitle}>Wash Cycle Stages</Text>
            <StageTracker currentStage={session.stage} />

            {/* Divider */}
            <View style={styles.divider} />

            {/* Info cards */}
            <View style={styles.infoGrid}>
              <View style={styles.infoCard}>
                <Text style={styles.infoCardLabel}>Machine</Text>
                <Text style={styles.infoCardValue}>{session.machineName}</Text>
              </View>
              <View style={styles.infoCard}>
                <Text style={styles.infoCardLabel}>Cycle</Text>
                <Text style={styles.infoCardValue}>{session.cycleLabel}</Text>
              </View>
              <View style={styles.infoCard}>
                <Text style={styles.infoCardLabel}>Total Time</Text>
                <Text style={styles.infoCardValue}>{session.totalMinutes} min</Text>
              </View>
              <View style={styles.infoCard}>
                <Text style={styles.infoCardLabel}>Stage</Text>
                <Text style={[styles.infoCardValue, { color: NestColors.forestGreen }]}>
                  {session.stage}
                </Text>
              </View>
            </View>

            {/* Advisory */}
            <View style={styles.advisoryBox}>
              <Text style={styles.advisoryTitle}>📋 Reminder</Text>
              <Text style={styles.advisoryText}>
                Please collect your clothes promptly when the cycle finishes to keep the machine free for other residents.
              </Text>
            </View>

            {/* End Session button */}
            <Pressable
              style={[styles.endBtn, isEnding && { opacity: 0.65 }]}
              onPress={handleEndSession}
              disabled={isEnding}
              android_ripple={{ color: 'rgba(255,255,255,0.1)' }}
            >
              <Text style={styles.endBtnText}>
                {isEnding ? 'Completing…' : 'Mark as Complete'}
              </Text>
            </Pressable>

            <Text style={styles.endBtnNote}>
              Tap only when you&apos;ve collected your clothes from the machine.
            </Text>
          </View>

          <View style={{ height: 60 }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: NestColors.forestGreen },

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

  headerZone: {
    backgroundColor: NestColors.forestGreen,
    alignItems: 'center',
    paddingBottom: 28,
    paddingTop: 8,
    paddingHorizontal: 24,
    gap: 6,
  },
  sessionMachine: {
    fontSize: 26,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  sessionCycle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.7)',
    fontWeight: '500',
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
    gap: 6,
    marginTop: 4,
  },
  liveDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#6EE7B7' },
  liveBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 1.2,
  },
  mockDisclaimer: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.45)',
    fontStyle: 'italic',
    textAlign: 'center',
    marginTop: 4,
  },

  body: {
    backgroundColor: NestColors.warmOffWhite,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 24,
    paddingHorizontal: 18,
  },

  // Progress
  progressSection: { marginBottom: 22, alignItems: 'center' },
  progressCenter: { alignItems: 'center', marginBottom: 18 },
  progressPct: {
    fontSize: 56,
    fontWeight: '800',
    color: NestColors.darkText,
    lineHeight: 64,
    letterSpacing: -1,
  },
  progressPctLabel: { fontSize: 14, color: NestColors.secondaryText, fontWeight: '500' },
  progressTrack: {
    width: '100%',
    height: 10,
    backgroundColor: NestColors.border,
    borderRadius: 5,
    overflow: 'hidden',
    marginBottom: 10,
  },
  progressFill: {
    height: '100%',
    backgroundColor: NestColors.forestGreen,
    borderRadius: 5,
  },
  progressTimeRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  progressElapsed: { fontSize: 12, color: NestColors.secondaryText },
  progressRemaining: { fontSize: 12, fontWeight: '700', color: NestColors.forestGreen },

  // Unused ring styles kept for reference
  ringContainer: {},
  ringTrack: {},
  ringHalfWrapper: {},
  ringLeft: {},
  ringRight: {},
  ringHalf: {},
  ringCenter: {},
  ringPercent: {},
  ringLabel: {},

  divider: {
    height: 1,
    backgroundColor: NestColors.border,
    marginVertical: 20,
  },

  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: NestColors.darkText,
    marginBottom: 16,
  },

  // Stage Tracker
  stageTracker: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  stageItem: { alignItems: 'center', gap: 6 },
  stageCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: NestColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageCircleDone: { backgroundColor: NestColors.forestGreen + '25' },
  stageCircleActive: { backgroundColor: NestColors.forestGreen },
  stageCircleFuture: { backgroundColor: NestColors.border },
  stageCircleEmoji: { fontSize: 18 },
  stageItemLabel: { fontSize: 11, fontWeight: '600', color: NestColors.secondaryText },
  stageItemLabelActive: { color: NestColors.forestGreen },
  stageItemLabelFuture: { color: NestColors.border },
  stageConnector: {
    height: 2,
    flex: 1,
    backgroundColor: NestColors.border,
    marginBottom: 20,
    marginHorizontal: 4,
  },
  stageConnectorDone: { backgroundColor: NestColors.forestGreen + '50' },

  // Info grid
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  infoCard: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  infoCardLabel: {
    fontSize: 11,
    color: NestColors.secondaryText,
    marginBottom: 4,
    fontWeight: '500',
  },
  infoCardValue: {
    fontSize: 15,
    fontWeight: '700',
    color: NestColors.darkText,
  },

  // Advisory
  advisoryBox: {
    backgroundColor: NestColors.sageGreen + '20',
    borderRadius: 14,
    padding: 14,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: NestColors.sageGreen + '40',
  },
  advisoryTitle: { fontSize: 13, fontWeight: '700', color: NestColors.darkText, marginBottom: 6 },
  advisoryText: { fontSize: 13, color: NestColors.secondaryText, lineHeight: 19 },

  // End button
  endBtn: {
    backgroundColor: NestColors.occupied,
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
    marginBottom: 10,
    elevation: 3,
    shadowColor: NestColors.occupied,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  endBtnText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  endBtnNote: {
    fontSize: 11,
    color: NestColors.secondaryText,
    textAlign: 'center',
    fontStyle: 'italic',
    marginBottom: 24,
  },

  // No session
  noSessionContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 12,
  },
  noSessionEmoji: { fontSize: 60 },
  noSessionTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: NestColors.darkText,
    textAlign: 'center',
  },
  noSessionBody: {
    fontSize: 14,
    color: NestColors.secondaryText,
    textAlign: 'center',
    lineHeight: 21,
  },
  goToLaundryBtn: {
    backgroundColor: NestColors.forestGreen,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 28,
    marginTop: 8,
    elevation: 4,
    shadowColor: NestColors.forestGreen,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  goToLaundryText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  noSessionDisclaimer: {
    fontSize: 11,
    color: NestColors.secondaryText,
    textAlign: 'center',
    fontStyle: 'italic',
    lineHeight: 16,
    marginTop: 8,
  },
});
