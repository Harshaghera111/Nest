/**
 * src/app/onboarding.tsx
 * Three-page swipeable onboarding flow.
 * On completion, marks onboarding done and navigates to auth.
 */

import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Dimensions,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';

import { setOnboardingDone } from '@/store/appState';
import { Icons, NestIcon } from '@/components/ui/NestWorld';
import { NestWorld as W } from '@/constants/theme';

const { width: SW } = Dimensions.get('window');

const C = {
  green: W.forest,
  greenMid: W.forestMid,
  greenLight: W.mintSoft,
  cream: W.bg,
  sage: W.sage,
  white: W.surface,
  text: W.ink,
  muted: W.muted,
  gold: W.gold,
  coral: W.coral,
} as const;

// ─── Illustrations (pure RN, no external images) ──────────────────────────────

function IllustrationSmarter() {
  return (
    <View style={il.container}>
      {/* Room outline */}
      <View style={il.room}>
        {/* Two washing machines */}
        {[0, 1].map(i => (
          <View key={i} style={[il.machine, i === 0 && { marginRight: 16 }]}>
            <View style={il.machineTop}>
              <View style={[il.led, { backgroundColor: i === 0 ? '#9FE4C2' : C.sage }]} />
            </View>
            <View style={[il.drum, { borderColor: i === 0 ? '#9FE4C2' : C.sage }]}>
              <View style={[il.drumInner, { borderColor: i === 0 ? '#9FE4C2' : C.sage + '80' }]}>
                <NestIcon
                  name={i === 0 ? Icons.check : Icons.droplet}
                  size={18}
                  color={i === 0 ? '#2E7D5E' : C.green}
                />
              </View>
            </View>
            <View style={il.machineBase} />
          </View>
        ))}
      </View>
      {/* Status chips */}
      <View style={il.chipRow}>
        <View style={[il.chip, { backgroundColor: '#E6F4EE' }]}>
          <View style={[il.chipDot, { backgroundColor: '#2E7D5E' }]} />
          <Text style={[il.chipText, { color: '#2E7D5E' }]}>Machine 1 · Free</Text>
        </View>
        <View style={[il.chip, { backgroundColor: '#FAE8E6' }]}>
          <View style={[il.chipDot, { backgroundColor: '#C0544A' }]} />
          <Text style={[il.chipText, { color: '#C0544A' }]}>Machine 2 · In Use</Text>
        </View>
      </View>
    </View>
  );
}

function IllustrationNoWaiting() {
  return (
    <View style={il.container}>
      {/* Phone mockup */}
      <View style={il.phone}>
        <View style={il.phoneNotch} />
        <View style={il.phoneScreen}>
          {/* Timer display */}
          <View style={il.timerCard}>
            <Text style={il.timerValue}>23</Text>
            <Text style={il.timerUnit}>min left</Text>
          </View>
          {/* Progress bar */}
          <View style={il.progressTrack}>
            <View style={[il.progressFill, { width: '60%' }]} />
          </View>
          <Text style={il.progressLabel}>Wash · Rinse · Spin</Text>
        </View>
      </View>
      {/* Status pill */}
      <View style={il.notifPill}>
        <NestIcon name={Icons.bell} size={14} color={W.forest} />
        <Text style={il.notifText}>Your laundry is almost done!</Text>
      </View>
    </View>
  );
}

function IllustrationDrying() {
  return (
    <View style={il.container}>
      {/* Drying line */}
      <View style={il.dryLine} />
      {/* Hanging clothes */}
      {[
        { color: '#A8C5AE', label: 'A1 · You' },
        { color: '#FBE7E2', label: 'A2 · Priya' },
        { color: '#E4F4EC', label: 'A3 · Free' },
      ].map((item, i) => (
        <View key={i} style={[il.hangItem, { left: 28 + i * 72 }]}>
          <View style={[il.clipPin, { backgroundColor: C.green }]} />
          <View style={[il.cloth, { backgroundColor: item.color, borderColor: C.green + '30' }]}>
            <Text style={il.clothLabel}>{item.label}</Text>
          </View>
        </View>
      ))}
      <View style={il.demoPill}>
        <Text style={il.demoPillText}>DEMO PREVIEW</Text>
      </View>
    </View>
  );
}

// ─── Page data ────────────────────────────────────────────────────────────────

const PAGES = [
  {
    title: 'Smarter laundry\nfor your PG.',
    body: 'See which machines are free before you even leave your room. No more wasted trips.',
    Illustration: IllustrationSmarter,
  },
  {
    title: 'Track every\nwash cycle.',
    body: 'Follow your wash stages and remaining time live. Machines stay reserved until you collect your clothes.',
    Illustration: IllustrationNoWaiting,
  },
  {
    title: 'Preview drying\nspaces.',
    body: 'Explore a demo of terrace drying spots. Real drying reservations are coming soon.',
    Illustration: IllustrationDrying,
  },
];

// ─── Main ─────────────────────────────────────────────────────────────────────

async function finish() {
  await setOnboardingDone();
  router.replace('/(auth)/login' as any);
}

export default function OnboardingScreen() {
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [page, setPage] = useState(0);
  const isLast = page === PAGES.length - 1;

  function goNext() {
    if (isLast) { finish(); return; }
    const next = page + 1;
    scrollRef.current?.scrollTo({ x: next * SW, animated: true });
    setPage(next);
  }

  function skip() { finish(); }

  function onScroll(e: { nativeEvent: { contentOffset: { x: number } } }) {
    const idx = Math.round(e.nativeEvent.contentOffset.x / SW);
    if (idx !== page) setPage(idx);
  }

  return (
    <SafeAreaView style={s.safeArea}>
      <StatusBar style="dark" />

      {/* Skip */}
      <View style={s.topBar}>
        <View />
        {!isLast && (
          <Pressable onPress={skip} hitSlop={8}>
            <Text style={s.skipText}>Skip</Text>
          </Pressable>
        )}
      </View>

      {/* Pages */}
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onMomentumScrollEnd={onScroll}
        style={s.pager}
      >
        {PAGES.map((pg, i) => (
          <View key={i} style={[s.page, { width: SW }]}>
            <View style={s.illustrationBox}>
              <pg.Illustration />
            </View>
            <Text style={s.pageTitle}>{pg.title}</Text>
            <Text style={s.pageBody}>{pg.body}</Text>
          </View>
        ))}
      </ScrollView>

      {/* Bottom controls */}
      <View style={s.bottomBar}>
        {/* Dots */}
        <View style={s.dots}>
          {PAGES.map((_, i) => (
            <View key={i} style={[s.dot, i === page && s.dotActive]} />
          ))}
        </View>

        {/* Button */}
        <Pressable
          style={s.nextBtn}
          onPress={goNext}
          android_ripple={{ color: 'rgba(255,255,255,0.15)' }}
        >
          <Text style={s.nextBtnText}>
            {isLast ? 'Get Started' : 'Next →'}
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

// ─── Illustration sub-styles ──────────────────────────────────────────────────

const il = StyleSheet.create({
  container: {
    width: '100%',
    height: 240,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  // Smarter
  room: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: C.greenLight,
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
  },
  machine: {
    width: 72,
    height: 96,
    backgroundColor: C.white,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 8,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  machineTop: { flexDirection: 'row', gap: 4 },
  led: { width: 8, height: 8, borderRadius: 4 },
  drum: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8F8F8',
  },
  drumInner: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  machineBase: {
    width: 30,
    height: 6,
    backgroundColor: '#E0E5E2',
    borderRadius: 3,
  },
  chipRow: { flexDirection: 'row', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 5,
  },
  chipDot: { width: 7, height: 7, borderRadius: 3.5 },
  chipText: { fontSize: 11, fontWeight: '600' },
  // No waiting
  phone: {
    width: 130,
    height: 200,
    backgroundColor: C.green,
    borderRadius: 22,
    alignItems: 'center',
    overflow: 'hidden',
    elevation: 6,
    shadowColor: C.green,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
  },
  phoneNotch: {
    width: 40,
    height: 5,
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderRadius: 3,
    marginTop: 10,
    marginBottom: 12,
  },
  phoneScreen: { flex: 1, width: '100%', alignItems: 'center', paddingHorizontal: 12 },
  timerCard: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
    marginBottom: 12,
  },
  timerValue: { fontSize: 36, fontWeight: '800', color: C.white, lineHeight: 42 },
  timerUnit: { fontSize: 11, color: 'rgba(255,255,255,0.6)' },
  progressTrack: {
    width: '100%',
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressFill: { height: '100%', backgroundColor: '#9FE4C2', borderRadius: 2 },
  progressLabel: { fontSize: 10, color: 'rgba(255,255,255,0.5)', textAlign: 'center' },
  notifPill: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.white,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 6,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  notifEmoji: { fontSize: 14 },
  notifText: { fontSize: 11, fontWeight: '600', color: C.text, maxWidth: 140 },
  // Drying
  dryLine: {
    position: 'absolute',
    top: 60,
    left: 16,
    right: 16,
    height: 3,
    backgroundColor: C.green + '60',
    borderRadius: 2,
  },
  hangItem: {
    position: 'absolute',
    top: 48,
    alignItems: 'center',
  },
  demoPill: {
    position: 'absolute',
    bottom: 12,
    backgroundColor: C.gold,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  demoPillText: {
    fontSize: 9,
    fontWeight: '900',
    color: '#5B3E07',
    letterSpacing: 1,
  },
  clipPin: { width: 6, height: 14, borderRadius: 3 },
  cloth: {
    width: 54,
    height: 72,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -2,
    padding: 4,
  },
  clothLabel: { fontSize: 9, fontWeight: '600', color: C.text, textAlign: 'center' },
});

// ─── Main styles ──────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: C.cream },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: Platform.OS === 'android' ? 4 : 0,
    paddingBottom: 8,
  },
  skipText: { fontSize: 14, fontWeight: '600', color: C.muted },
  pager: { flex: 1 },
  page: {
    flex: 1,
    paddingHorizontal: 28,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 0,
  },
  illustrationBox: {
    width: '100%',
    marginBottom: 32,
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: C.text,
    letterSpacing: -0.5,
    textAlign: 'center',
    lineHeight: 36,
    marginBottom: 14,
  },
  pageBody: {
    fontSize: 15,
    color: C.muted,
    textAlign: 'center',
    lineHeight: 23,
    maxWidth: 300,
  },
  bottomBar: {
    paddingHorizontal: 24,
    paddingBottom: Platform.OS === 'ios' ? 32 : 24,
    paddingTop: 16,
    gap: 20,
    alignItems: 'center',
  },
  dots: { flexDirection: 'row', gap: 8 },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: C.sage + '60',
  },
  dotActive: {
    width: 24,
    backgroundColor: C.green,
    borderRadius: 4,
  },
  nextBtn: {
    width: '100%',
    height: 52,
    backgroundColor: C.green,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextBtnText: { fontSize: 15.5, fontWeight: '800', color: C.white },
});
