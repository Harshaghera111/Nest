/**
 * src/app/(tabs)/session/index.tsx
 * Active Session — live wash "mission control".
 *
 * The timer is display-only: reaching zero NEVER frees the machine. The
 * resident must collect their laundry and tap Mark as Complete, which calls
 * complete_wash_session on the server.
 */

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

import { NestWorld as W } from '@/constants/theme';
import { getActiveSession, ActiveSession } from '@/data/mockData';
import {
  endActiveSession,
  refreshActiveSession,
  subscribeInventory,
} from '@/store/inventoryStore';
import {
  DecorativeBubbles,
  LiveDot,
  PressableScale,
  ProgressBar,
  SectionHeader,
  WorldHeader,
  worldStyles,
} from '@/components/ui/NestWorld';

// ─── Stage Tracker ────────────────────────────────────────────────────────────

function StageTracker({ currentStage }: { currentStage: ActiveSession['stage'] }) {
  const stages: ActiveSession['stage'][] = ['Wash', 'Rinse', 'Spin', 'Done'];
  const stageIcons = ['🫧', '💦', '🌀', '✅'];
  const currentIdx = Math.max(0, stages.indexOf(currentStage));

  return (
    <View style={styles.stageRow}>
      {stages.map((stage, i) => {
        const isDone = i < currentIdx || (currentStage === 'Done' && i === currentIdx);
        const isActive = i === currentIdx && currentStage !== 'Done';
        const isFuture = i > currentIdx;
        return (
          <React.Fragment key={stage}>
            <View style={styles.stageItem}>
              <View
                style={[
                  styles.stageCircle,
                  isDone && styles.stageCircleDone,
                  isActive && styles.stageCircleActive,
                  isFuture && styles.stageCircleFuture,
                ]}
              >
                <Text style={styles.stageCircleEmoji}>{stageIcons[i]}</Text>
              </View>
              <Text
                style={[
                  styles.stageLabel,
                  (isActive || isDone) && styles.stageLabelActive,
                  isFuture && styles.stageLabelFuture,
                ]}
              >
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
    <View style={styles.noSessionCard}>
      <View style={styles.noSessionIconWrap}>
        <Text style={styles.noSessionEmoji}>🫧</Text>
      </View>
      <Text style={styles.noSessionTitle}>No active session</Text>
      <Text style={styles.noSessionBody}>
        You don&apos;t have a laundry session running right now. Head to the Laundry Room to pick a
        free machine and start a wash.
      </Text>
      <PressableScale
        style={[worldStyles.primaryBtn, { alignSelf: 'stretch', marginTop: 14 }]}
        onPress={() => router.push({ pathname: '/laundry' } as any)}
      >
        <Text style={worldStyles.primaryBtnText}>Open Laundry Room →</Text>
      </PressableScale>
      <Text style={styles.noSessionDisclaimer}>
        Active wash sessions are recorded on the server when you start a cycle from the Laundry
        Room.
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

    refreshActiveSession().catch(() => {});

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
                result.error ||
                  'Please check your connection and try again. Your session is still active.',
              );
              return;
            }
            Alert.alert(
              'Session Completed',
              'The machine is now marked available for other residents. Thank you for collecting your clothes!',
            );
            router.back();
          },
        },
      ],
    );
  }

  const progress = session
    ? Math.max(0, Math.min(1, session.elapsedMinutes / (session.totalMinutes || 1)))
    : 0;
  const remaining = session
    ? Math.max(session.totalMinutes - session.elapsedMinutes, 0)
    : 0;
  const isDone = Boolean(session && (session.stage === 'Done' || remaining === 0));

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="light" />

      <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}>
        <WorldHeader
          title="Active Session"
          subtitle={session ? `${session.machineName} · ${session.cycleLabel}` : 'No wash running'}
          onBack={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/(tabs)' as any);
            }
          }}
          onBackLabel="Go back"
        >
          {session ? (
            <View style={styles.dialCard}>
              <DecorativeBubbles tone="dark" style={{ opacity: 0.5 }} />
              <View style={styles.dialTopRow}>
                <View style={styles.liveBadge}>
                  <LiveDot color={isDone ? W.gold : W.mint} size={7} />
                  <Text style={styles.liveBadgeText}>
                    {isDone ? 'READY FOR COLLECTION' : 'LIVE SESSION'}
                  </Text>
                </View>
                <Text style={styles.dialPercent}>{Math.round(progress * 100)}%</Text>
              </View>

              <View style={styles.dialCenter}>
                <Text style={styles.dialValue}>{isDone ? 'Done' : remaining}</Text>
                <Text style={styles.dialUnit}>
                  {isDone ? 'collect your clothes' : 'minutes remaining'}
                </Text>
              </View>

              <ProgressBar
                progress={progress}
                color={isDone ? W.gold : W.mint}
                trackColor="rgba(255,255,255,0.18)"
                height={8}
              />
              <View style={styles.dialFooterRow}>
                <Text style={styles.dialFooterText}>
                  {session.elapsedMinutes} min elapsed · {session.totalMinutes} min total
                </Text>
                <Text style={styles.dialFooterText}>{session.cycleLabel}</Text>
              </View>
            </View>
          ) : null}
        </WorldHeader>

        <View style={styles.body}>
          {!session ? (
            <NoSessionView />
          ) : (
            <>
              {isDone && (
                <View style={styles.doneBanner}>
                  <Text style={styles.doneBannerEmoji}>🧺</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.doneBannerTitle}>Cycle complete — collect your clothes</Text>
                    <Text style={styles.doneBannerBody}>
                      The timer has finished, but {session.machineName} stays reserved for you until
                      you mark this session complete. Others cannot see it as available yet.
                    </Text>
                  </View>
                </View>
              )}

              <SectionHeader label="WASH JOURNEY" title="Cycle stages" />
              <View style={styles.stageCard}>
                <StageTracker currentStage={session.stage} />
              </View>

              <SectionHeader label="SESSION DETAILS" title="At a glance" />
              <View style={styles.infoGrid}>
                <View style={styles.infoCard}>
                  <Text style={styles.infoCardLabel}>Machine</Text>
                  <Text style={styles.infoCardValue} numberOfLines={1}>
                    {session.machineName}
                  </Text>
                </View>
                <View style={styles.infoCard}>
                  <Text style={styles.infoCardLabel}>Cycle</Text>
                  <Text style={styles.infoCardValue} numberOfLines={1}>
                    {session.cycleLabel}
                  </Text>
                </View>
                <View style={styles.infoCard}>
                  <Text style={styles.infoCardLabel}>Total time</Text>
                  <Text style={styles.infoCardValue}>{session.totalMinutes} min</Text>
                </View>
                <View style={[styles.infoCard, styles.infoCardHighlight]}>
                  <Text style={styles.infoCardLabel}>Current stage</Text>
                  <Text style={[styles.infoCardValue, { color: W.forest }]}>
                    {session.stage}
                  </Text>
                </View>
              </View>

              <View style={styles.advisoryBox}>
                <Text style={styles.advisoryTitle}>📋 Friendly reminder</Text>
                <Text style={styles.advisoryText}>
                  Collect your clothes promptly when the cycle finishes to keep the machine free for
                  other residents. Nest does not automatically release machines when the timer hits
                  zero.
                </Text>
              </View>

              <Pressable
                style={({ pressed }) => [
                  styles.endBtn,
                  isEnding && { opacity: 0.65 },
                  pressed && { transform: [{ scale: 0.985 }] },
                ]}
                onPress={handleEndSession}
                disabled={isEnding}
                accessibilityRole="button"
                accessibilityLabel="Mark wash session as complete"
              >
                <Text style={styles.endBtnText}>
                  {isEnding ? 'Completing…' : isDone ? 'I Collected My Clothes — Complete' : 'Mark as Complete'}
                </Text>
              </Pressable>
              <Text style={styles.endBtnNote}>
                Tap only when you&apos;ve collected your clothes from the machine.
              </Text>

              <Text style={styles.disclaimer}>
                * This timer tracks your server-recorded session. Please check the physical machine
                and collect your laundry on time.
              </Text>
            </>
          )}
        </View>

        <View style={{ height: 60 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: W.forest },
  scroll: { flex: 1, backgroundColor: W.bg },

  // Dial card
  dialCard: {
    backgroundColor: 'rgba(255,255,255,0.11)',
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  dialTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.18)',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  liveBadgeText: {
    fontSize: 9.5,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 1,
  },
  dialPercent: { fontSize: 13, fontWeight: '800', color: 'rgba(255,255,255,0.75)' },
  dialCenter: { alignItems: 'center', paddingVertical: 10 },
  dialValue: {
    fontSize: 52,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -1.5,
    lineHeight: 58,
  },
  dialUnit: { fontSize: 12, color: 'rgba(255,255,255,0.68)', fontWeight: '600', marginTop: 2 },
  dialFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  dialFooterText: { fontSize: 10.5, color: 'rgba(255,255,255,0.62)', fontWeight: '600' },

  // Body
  body: {
    backgroundColor: W.bg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -18,
    paddingTop: 20,
    paddingHorizontal: 16,
  },

  // Done banner
  doneBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: W.goldSoft,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#F0DEAE',
    padding: 14,
    marginBottom: 18,
  },
  doneBannerEmoji: { fontSize: 22 },
  doneBannerTitle: { fontSize: 13.5, fontWeight: '800', color: '#6B4C0E', marginBottom: 3 },
  doneBannerBody: { fontSize: 11.5, color: '#6B4C0E', lineHeight: 17, opacity: 0.9 },

  // Stage tracker
  stageCard: {
    backgroundColor: W.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: W.border,
    paddingVertical: 18,
    paddingHorizontal: 10,
    marginBottom: 18,
    shadowColor: '#0E3528',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  stageRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  stageItem: { alignItems: 'center', gap: 6 },
  stageCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: W.bgDeep,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  stageCircleDone: {
    backgroundColor: W.mintSoft,
    borderColor: '#B9E2CD',
  },
  stageCircleActive: {
    backgroundColor: W.forest,
    borderColor: W.forest,
    shadowColor: W.forest,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 3,
  },
  stageCircleFuture: { backgroundColor: W.bgDeep, opacity: 0.7 },
  stageCircleEmoji: { fontSize: 18 },
  stageLabel: { fontSize: 11, fontWeight: '700', color: W.faint },
  stageLabelActive: { color: W.forest },
  stageLabelFuture: { color: W.faint },
  stageConnector: {
    height: 3,
    flex: 1,
    backgroundColor: W.border,
    marginBottom: 18,
    marginHorizontal: 2,
    borderRadius: 2,
  },
  stageConnectorDone: { backgroundColor: '#8FD3AF' },

  // Info grid
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 18,
  },
  infoCard: {
    width: '48.3%',
    backgroundColor: W.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: W.border,
    padding: 14,
  },
  infoCardHighlight: { backgroundColor: W.mintSoft, borderColor: '#CDE8DA' },
  infoCardLabel: {
    fontSize: 10,
    color: W.faint,
    marginBottom: 4,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  infoCardValue: { fontSize: 15, fontWeight: '800', color: W.ink },

  // Advisory
  advisoryBox: {
    backgroundColor: W.sageSoft,
    borderRadius: 18,
    padding: 14,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#D5E5D9',
  },
  advisoryTitle: { fontSize: 13, fontWeight: '800', color: W.ink, marginBottom: 5 },
  advisoryText: { fontSize: 12, color: W.muted, lineHeight: 18 },

  // End button
  endBtn: {
    backgroundColor: W.coral,
    borderRadius: 18,
    paddingVertical: 18,
    alignItems: 'center',
    marginBottom: 10,
    elevation: 3,
    shadowColor: W.coral,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  endBtnText: { fontSize: 15.5, fontWeight: '900', color: '#FFFFFF', letterSpacing: 0.1 },
  endBtnNote: {
    fontSize: 11,
    color: W.faint,
    textAlign: 'center',
    fontStyle: 'italic',
    marginBottom: 12,
  },
  disclaimer: {
    fontSize: 10.5,
    color: W.faint,
    textAlign: 'center',
    lineHeight: 15,
    marginBottom: 8,
  },

  // No session
  noSessionCard: {
    backgroundColor: W.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: W.border,
    padding: 24,
    alignItems: 'center',
    marginTop: 8,
    shadowColor: '#0E3528',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 12,
    elevation: 3,
  },
  noSessionIconWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: W.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  noSessionEmoji: { fontSize: 32 },
  noSessionTitle: { fontSize: 20, fontWeight: '800', color: W.ink, marginBottom: 6 },
  noSessionBody: {
    fontSize: 13,
    color: W.muted,
    textAlign: 'center',
    lineHeight: 20,
  },
  noSessionDisclaimer: {
    fontSize: 10.5,
    color: W.faint,
    textAlign: 'center',
    fontStyle: 'italic',
    lineHeight: 15,
    marginTop: 14,
  },
});
