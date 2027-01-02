/**
 * src/components/ui/NestWorld.tsx
 * Phase 5 "Nest Laundry World" visual primitives.
 *
 * Pure React Native views (no extra dependencies): machine pods, animated
 * bubbles, status pills, progress bars, headers, and the wash-level card.
 */

import React, { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SymbolView } from 'expo-symbols';

import { NestWorld as W } from '@/constants/theme';
import type { Machine } from '@/data/mockData';
import type { WashBadge } from '@/lib/gamification';

// ─── Icons ────────────────────────────────────────────────────────────────────

export type SymbolName = { ios: string; android: string; web: string };

export function NestIcon({
  name,
  size = 18,
  color = W.muted,
}: {
  name: SymbolName;
  size?: number;
  color?: string;
}) {
  return <SymbolView name={name as any} size={size} tintColor={color} />;
}

export const Icons = {
  home: { ios: 'house.fill', android: 'home', web: 'home' },
  homeOutline: { ios: 'house', android: 'home', web: 'home' },
  person: { ios: 'person.fill', android: 'person', web: 'person' },
  personOutline: { ios: 'person', android: 'person', web: 'person' },
  washer: { ios: 'washer', android: 'local_laundry_service', web: 'local_laundry_service' },
  washerFill: { ios: 'washer.fill', android: 'local_laundry_service', web: 'local_laundry_service' },
  wind: { ios: 'wind', android: 'air', web: 'air' },
  bell: { ios: 'bell', android: 'notifications', web: 'notifications' },
  back: { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' },
  chevronRight: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  history: { ios: 'clock.arrow.circlepath', android: 'history', web: 'history' },
  timer: { ios: 'timer', android: 'timer', web: 'timer' },
  sparkles: { ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' },
  settings: { ios: 'gearshape.fill', android: 'settings', web: 'settings' },
  wrench: { ios: 'wrench.fill', android: 'build', web: 'build' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  chevronDown: { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' },
  refresh: { ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' },
  grid: { ios: 'square.grid.2x2.fill', android: 'grid_view', web: 'grid_view' },
  people: { ios: 'person.2.fill', android: 'group', web: 'group' },
  bolt: { ios: 'bolt.fill', android: 'bolt', web: 'bolt' },
  plus: { ios: 'plus', android: 'add', web: 'add' },
  ticket: { ios: 'ticket.fill', android: 'confirmation_number', web: 'confirmation_number' },
  logout: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' },
  shield: { ios: 'checkmark.shield.fill', android: 'verified_user', web: 'verified_user' },
  chart: { ios: 'chart.bar.fill', android: 'bar_chart', web: 'bar_chart' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  share: { ios: 'square.and.arrow.up', android: 'share', web: 'share' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
} satisfies Record<string, SymbolName>;

// ─── Decorative bubbles ───────────────────────────────────────────────────────

export function DecorativeBubbles({
  tone = 'light',
  style,
}: {
  tone?: 'light' | 'dark';
  style?: StyleProp<ViewStyle>;
}) {
  const color = tone === 'dark' ? 'rgba(255,255,255,0.18)' : 'rgba(23,77,58,0.10)';
  const ring = tone === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(23,77,58,0.06)';
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <View style={[bub.b1, { backgroundColor: color }]} />
      <View style={[bub.b2, { borderColor: ring, borderWidth: 2 }]} />
      <View style={[bub.b3, { backgroundColor: color }]} />
      <View style={[bub.b4, { borderColor: ring, borderWidth: 2 }]} />
      <View style={[bub.b5, { backgroundColor: color }]} />
    </View>
  );
}

const bub = StyleSheet.create({
  b1: { position: 'absolute', width: 92, height: 92, borderRadius: 46, top: -28, right: -22 },
  b2: { position: 'absolute', width: 46, height: 46, borderRadius: 23, top: 44, right: 74 },
  b3: { position: 'absolute', width: 18, height: 18, borderRadius: 9, top: 112, right: 26 },
  b4: { position: 'absolute', width: 70, height: 70, borderRadius: 35, bottom: -34, left: -18 },
  b5: { position: 'absolute', width: 14, height: 14, borderRadius: 7, bottom: 24, left: 56 },
});

// ─── Animated floating bubbles ────────────────────────────────────────────────

type BubbleSeed = {
  left: number;
  bottom: number;
  size: number;
  delay: number;
  duration: number;
  rise: number;
  drift: number;
};

function FloatingBubble({
  seed,
  tone,
}: {
  seed: BubbleSeed;
  tone: 'light' | 'dark';
}) {
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(seed.delay),
        Animated.timing(progress, {
          toValue: 1,
          duration: seed.duration,
          easing: Easing.linear,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(progress, {
          toValue: 0,
          duration: 0,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [progress, seed]);

  const opacity = progress.interpolate({
    inputRange: [0, 0.15, 0.78, 1],
    outputRange: [0, tone === 'dark' ? 0.55 : 0.42, tone === 'dark' ? 0.4 : 0.28, 0],
  });
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -seed.rise],
  });
  const translateX = progress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, seed.drift, 0],
  });

  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: `${seed.left}%`,
        bottom: seed.bottom,
        width: seed.size,
        height: seed.size,
        borderRadius: seed.size / 2,
        borderWidth: 1.2,
        borderColor: tone === 'dark' ? 'rgba(255,255,255,0.65)' : 'rgba(23,77,58,0.25)',
        backgroundColor: tone === 'dark' ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.5)',
        opacity,
        transform: [{ translateY }, { translateX }],
      }}
    />
  );
}

export function FloatingBubbles({
  count = 6,
  tone = 'light',
  style,
}: {
  count?: number;
  tone?: 'light' | 'dark';
  style?: StyleProp<ViewStyle>;
}) {
  const [seeds] = useState<BubbleSeed[]>(() =>
    Array.from({ length: count }, (_, index) => ({
      left: 4 + ((index * 37) % 88),
      bottom: (index * 13) % 44,
      size: 6 + ((index * 7) % 12),
      delay: (index * 410) % 2200,
      duration: 2800 + ((index * 431) % 1800),
      rise: 120 + ((index * 29) % 60),
      drift: (index % 2 === 0 ? 1 : -1) * (6 + ((index * 5) % 12)),
    })),
  );

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }, style]}>
      {seeds.map((seed, index) => (
        <FloatingBubble key={index} seed={seed} tone={tone} />
      ))}
    </View>
  );
}

// ─── Header ───────────────────────────────────────────────────────────────────

export function WorldHeader({
  title,
  subtitle,
  onBack,
  onBackLabel,
  leading,
  right,
  children,
  style,
  compact,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  onBackLabel?: string;
  leading?: React.ReactNode;
  right?: React.ReactNode;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}) {
  return (
    <View style={[hdr.wrap, style]}>
      <DecorativeBubbles tone="dark" />
      <View style={hdr.topRow}>
        {leading ? (
          leading
        ) : onBack ? (
          <Pressable
            onPress={onBack}
            style={({ pressed }) => [hdr.circleBtn, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel={onBackLabel || 'Go back'}
            hitSlop={8}
          >
            <NestIcon name={Icons.back} size={20} color="#FFFFFF" />
          </Pressable>
        ) : (
          <View style={{ width: 38 }} />
        )}
        <View style={hdr.titleWrap}>
          <Text style={hdr.title} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={hdr.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right ?? <View style={{ width: 38 }} />}
      </View>
      {!compact && children ? <View style={hdr.children}>{children}</View> : null}
    </View>
  );
}

const hdr = StyleSheet.create({
  wrap: {
    backgroundColor: W.forest,
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 26,
    overflow: 'hidden',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 6,
  },
  circleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: { flex: 1, alignItems: 'center' },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 11,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.72)',
    marginTop: 2,
  },
  children: { marginTop: 12 },
});

// ─── Buttons / pills ──────────────────────────────────────────────────────────

export function PressableScale({
  children,
  onPress,
  style,
  disabled,
  accessibilityLabel,
  accessibilityRole = 'button',
}: {
  children: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'tab' | 'link';
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        style,
        pressed && !disabled && { transform: [{ scale: 0.97 }], opacity: 0.92 },
        disabled && { opacity: 0.55 },
      ]}
    >
      {children}
    </Pressable>
  );
}

export function StatusPill({
  status,
  label,
  size = 'md',
}: {
  status: 'available' | 'occupied' | 'maintenance';
  label?: string;
  size?: 'sm' | 'md';
}) {
  const theme =
    status === 'available'
      ? { bg: W.mintSoft, color: '#1B6B4A', dot: '#2E9C70' }
      : status === 'occupied'
        ? { bg: W.coralSoft, color: '#9C4530', dot: W.coral }
        : { bg: '#EEF0EF', color: '#54615A', dot: '#94A39B' };
  const text = label ?? (status === 'available' ? 'Free' : status === 'occupied' ? 'In use' : 'Service');
  return (
    <View
      style={[
        pill.wrap,
        { backgroundColor: theme.bg },
        size === 'sm' && { paddingHorizontal: 7, paddingVertical: 2.5 },
      ]}
    >
      <View style={[pill.dot, { backgroundColor: theme.dot }, size === 'sm' && { width: 5, height: 5 }]} />
      <Text style={[pill.text, { color: theme.color }, size === 'sm' && { fontSize: 10 }]}>
        {text}
      </Text>
    </View>
  );
}

const pill = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 20,
    alignSelf: 'flex-start',
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  text: { fontSize: 11, fontWeight: '800', letterSpacing: 0.1 },
});

export function Badge({
  label,
  bg = W.goldSoft,
  color = '#8A6312',
}: {
  label: string;
  bg?: string;
  color?: string;
}) {
  return (
    <View style={[badge.wrap, { backgroundColor: bg }]}>
      <Text style={[badge.text, { color }]}>{label}</Text>
    </View>
  );
}

const badge = StyleSheet.create({
  wrap: { borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2.5, alignSelf: 'flex-start' },
  text: { fontSize: 9, fontWeight: '800', letterSpacing: 0.7 },
});

export function ProgressBar({
  progress,
  color = W.forest,
  trackColor = 'rgba(23,77,58,0.12)',
  height = 8,
  style,
}: {
  progress: number;
  color?: string;
  trackColor?: string;
  height?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  return (
    <View style={[bar.track, { height, borderRadius: height / 2, backgroundColor: trackColor }, style]}>
      <View
        style={{
          width: `${clamped * 100}%`,
          height: '100%',
          borderRadius: height / 2,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

const bar = StyleSheet.create({
  track: { width: '100%', overflow: 'hidden' },
});

// ─── Animated live dot ────────────────────────────────────────────────────────

export function LiveDot({ color = W.mint, size = 8 }: { color?: string; size?: number }) {
  const [pulse] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.55,
          duration: 850,
          easing: Easing.out(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 850,
          easing: Easing.in(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <View style={{ width: size * 1.6, height: size * 1.6, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={{
          position: 'absolute',
          width: size * 1.5,
          height: size * 1.5,
          borderRadius: (size * 1.5) / 2,
          backgroundColor: color,
          opacity: 0.3,
          transform: [{ scale: pulse }],
        }}
      />
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />
    </View>
  );
}

export function PulseRing({
  color = W.mint,
  size = 30,
  style,
}: {
  color?: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 1700,
        easing: Easing.out(Easing.quad),
        useNativeDriver: Platform.OS !== 'web',
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 2,
          borderColor: color,
          opacity: pulse.interpolate({
            inputRange: [0, 0.7, 1],
            outputRange: [0.75, 0.25, 0],
          }),
          transform: [
            {
              scale: pulse.interpolate({
                inputRange: [0, 1],
                outputRange: [0.55, 1.35],
              }),
            },
          ],
        },
        style,
      ]}
    />
  );
}

// ─── Machine Pod ──────────────────────────────────────────────────────────────

type PodStatus = 'available' | 'occupied' | 'maintenance';

const POD_THEME: Record<
  PodStatus,
  { ring: string; soft: string; led: string; glass: string; border: string }
> = {
  available: {
    ring: '#2E9C70',
    soft: '#DDF3E9',
    led: '#3BC48A',
    glass: '#EAF6F0',
    border: '#CDE4D8',
  },
  occupied: {
    ring: W.coral,
    soft: '#FBE7E2',
    led: '#F0A08A',
    glass: '#FBEDE8',
    border: '#F1D2C8',
  },
  maintenance: {
    ring: '#94A39B',
    soft: '#EDF0EE',
    led: '#B5C0BA',
    glass: '#F1F3F2',
    border: '#DDE3DF',
  },
};

function PodBubbles({ size }: { size: number }) {
  const [v1] = useState(() => new Animated.Value(0));
  const [v2] = useState(() => new Animated.Value(0));
  const [v3] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const makeLoop = (value: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(value, {
            toValue: 1,
            duration: 1600,
            easing: Easing.out(Easing.quad),
            useNativeDriver: Platform.OS !== 'web',
          }),
          Animated.timing(value, {
            toValue: 0,
            duration: 0,
            useNativeDriver: Platform.OS !== 'web',
          }),
        ]),
      );
    const loops = [makeLoop(v1, 0), makeLoop(v2, 500), makeLoop(v3, 1000)];
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [v1, v2, v3]);

  const dot = Math.max(3, size * 0.1);
  const travel = size * 0.34;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {[
        { v: v1, left: size * 0.2 },
        { v: v2, left: size * 0.42 },
        { v: v3, left: size * 0.62 },
      ].map((item, idx) => (
        <Animated.View
          key={idx}
          style={{
            position: 'absolute',
            bottom: size * 0.14,
            left: item.left,
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            backgroundColor: 'rgba(255,255,255,0.85)',
            opacity: item.v.interpolate({ inputRange: [0, 1], outputRange: [0, 0.95] }),
            transform: [
              {
                translateY: item.v.interpolate({ inputRange: [0, 1], outputRange: [0, -travel] }),
              },
            ],
          }}
        />
      ))}
    </View>
  );
}

export function MachinePod({
  status,
  size = 64,
  showDoorGlow = true,
}: {
  status: PodStatus;
  size?: number;
  showDoorGlow?: boolean;
}) {
  const theme = POD_THEME[status];
  const drum = size * 0.62;
  const radius = size * 0.24;

  return (
    <View
      style={{
        width: size,
        height: size * 1.12,
        borderRadius: radius,
        backgroundColor: '#FFFFFF',
        borderWidth: 2,
        borderColor: theme.border,
        paddingTop: size * 0.14,
        paddingBottom: size * 0.1,
        alignItems: 'center',
        justifyContent: 'space-between',
        shadowColor: '#0E3528',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.13,
        shadowRadius: 6,
        elevation: 3,
      }}
    >
      {/* Top control strip */}
      <View
        style={{
          position: 'absolute',
          top: size * 0.05,
          left: size * 0.14,
          right: size * 0.14,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: Math.max(4, size * 0.08),
        }}
      >
        <View
          style={{
            width: Math.max(4, size * 0.08),
            height: Math.max(4, size * 0.08),
            borderRadius: size * 0.04,
            backgroundColor: theme.led,
          }}
        />
        <View
          style={{
            width: size * 0.2,
            height: Math.max(3, size * 0.055),
            borderRadius: 3,
            backgroundColor: '#DDE6DF',
          }}
        />
        <View
          style={{
            width: Math.max(4, size * 0.08),
            height: Math.max(4, size * 0.08),
            borderRadius: size * 0.04,
            backgroundColor: theme.soft,
            borderWidth: 1,
            borderColor: theme.border,
          }}
        />
      </View>

      {/* Drum */}
      <View
        style={{
          width: drum,
          height: drum,
          borderRadius: drum / 2,
          borderWidth: Math.max(2, size * 0.055),
          borderColor: theme.ring,
          backgroundColor: theme.glass,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          marginTop: size * 0.12,
        }}
      >
        <View
          style={{
            width: drum * 0.66,
            height: drum * 0.66,
            borderRadius: drum * 0.33,
            borderWidth: Math.max(1.5, size * 0.03),
            borderColor: 'rgba(255,255,255,0.9)',
            backgroundColor: showDoorGlow ? 'rgba(255,255,255,0.55)' : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {status === 'available' && (
            <Text style={{ fontSize: size * 0.22, lineHeight: size * 0.28 }}>✨</Text>
          )}
          {status === 'maintenance' && (
            <Text style={{ fontSize: size * 0.2, lineHeight: size * 0.26 }}>🔧</Text>
          )}
          {status === 'occupied' && <PodBubbles size={drum * 0.8} />}
        </View>
        {/* Door highlight */}
        <View
          style={{
            position: 'absolute',
            top: drum * 0.12,
            left: drum * 0.18,
            width: drum * 0.16,
            height: drum * 0.08,
            borderRadius: drum * 0.08,
            backgroundColor: 'rgba(255,255,255,0.75)',
            transform: [{ rotate: '-30deg' }],
          }}
        />
      </View>

      {/* Bottom strip */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: size * 0.08,
        }}
      >
        <View
          style={{
            width: size * 0.14,
            height: Math.max(3, size * 0.055),
            borderRadius: 2,
            backgroundColor: '#D8E2DB',
          }}
        />
        <View
          style={{
            width: Math.max(4, size * 0.075),
            height: Math.max(4, size * 0.075),
            borderRadius: size * 0.04,
            backgroundColor: theme.soft,
            borderWidth: 1,
            borderColor: theme.border,
          }}
        />
      </View>
    </View>
  );
}

export function machinePodStatus(machine: Pick<Machine, 'status'>): PodStatus {
  return machine.status === 'available'
    ? 'available'
    : machine.status === 'occupied'
      ? 'occupied'
      : 'maintenance';
}

export function machinePodMeta(machine: Machine): string {
  if (machine.status === 'available') return 'Ready for a wash';
  if (machine.status === 'occupied') {
    if (machine.occupiedBy === 'You' && machine.remainingMinutes === 0) {
      return 'Finished · collect clothes';
    }
    const who = machine.occupiedBy === 'You' ? 'Your wash' : `${machine.occupiedBy || 'Resident'} washing`;
    if (typeof machine.remainingMinutes === 'number') {
      return `${who} · ${machine.remainingMinutes} min left`;
    }
    return who;
  }
  return 'Out of service';
}

/**
 * Full machine pod card used on Home and Laundry Room grids.
 * Handles any inventory size (2-column wrap).
 */
export function MachinePodCard({
  machine,
  onPress,
  compact,
  style,
}: {
  machine: Machine;
  onPress: () => void;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const status = machinePodStatus(machine);
  const podSize = compact ? 48 : 58;
  const title = machine.code || machine.slotId || machine.label;
  const meta = machinePodMeta(machine);

  return (
    <PressableScale
      onPress={onPress}
      accessibilityLabel={`${machine.label}, ${meta}`}
      style={[styles.cardBase, card.wrap, style]}
    >
      <View style={card.top}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={card.code} numberOfLines={1}>
            {title}
          </Text>
          {title !== machine.label ? (
            <Text style={card.name} numberOfLines={1}>
              {machine.label}
            </Text>
          ) : null}
        </View>
        <StatusPill
          status={status}
          size="sm"
          label={
            status === 'available'
              ? 'Free'
              : status === 'occupied' && typeof machine.remainingMinutes === 'number'
                ? `${machine.remainingMinutes}m`
                : status === 'occupied'
                  ? 'Busy'
                  : 'Out'
          }
        />
      </View>

      <View style={card.podWrap}>
        <MachinePod status={status} size={podSize} />
      </View>

      <View style={card.metaRow}>
        <Text style={card.meta} numberOfLines={1}>
          {machine.status === 'occupied' ? meta : machine.location || 'Laundry room'}
        </Text>
      </View>
      <View
        style={[
          card.stripe,
          {
            backgroundColor:
              status === 'available' ? '#3BC48A' : status === 'occupied' ? W.coral : '#B7C2BC',
          },
        ]}
      />
    </PressableScale>
  );
}

const card = StyleSheet.create({
  wrap: {
    padding: 12,
    overflow: 'hidden',
  },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 6,
  },
  code: { fontSize: 13, fontWeight: '800', color: W.ink, letterSpacing: -0.1 },
  name: { fontSize: 10, color: W.faint, fontWeight: '600', marginTop: 1 },
  podWrap: { alignItems: 'center', paddingVertical: 10 },
  metaRow: { alignItems: 'center' },
  meta: { fontSize: 10, color: W.muted, fontWeight: '600', textAlign: 'center' },
  stripe: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 4,
  },
});

// ─── Cozy illustrated room stage ──────────────────────────────────────────────

export function CozyRoomStage({
  machines,
  onPressMachine,
  maxPods = 4,
  onMorePress,
  emptyTitle = 'No machines yet',
  emptyBody,
  onEmptyPress,
  emptyActionLabel,
  style,
}: {
  machines: Machine[];
  onPressMachine: (machine: Machine) => void;
  maxPods?: number;
  onMorePress?: () => void;
  emptyTitle?: string;
  emptyBody?: string;
  onEmptyPress?: () => void;
  emptyActionLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const visible = machines.slice(0, maxPods);
  const overflow = Math.max(0, machines.length - visible.length);

  return (
    <View style={[scene.wrap, style]}>
      {/* Room backdrop */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={scene.wallStripe} />
        <View style={scene.window}>
          <View style={scene.windowRow}>
            <View style={scene.windowPane} />
            <View style={scene.windowPane} />
          </View>
          <View style={scene.windowRow}>
            <View style={scene.windowPane} />
            <View style={scene.windowPane} />
          </View>
        </View>
        <View style={scene.curtainLeft} />
        <View style={scene.curtainRight} />

        <View style={scene.shelf}>
          <Text style={scene.shelfItem}>🪴</Text>
          <Text style={scene.shelfItem}>🧴</Text>
          <Text style={scene.shelfItem}>🧼</Text>
          <View style={scene.shelfBoard} />
        </View>

        <View style={scene.lightsRow}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={scene.lightBulb} />
          ))}
        </View>

        <View style={scene.floor} />
        <View style={scene.rug} />
      </View>

      <FloatingBubbles count={5} tone="light" />

      {machines.length === 0 ? (
        <PressableScale
          onPress={onEmptyPress}
          style={scene.empty}
          accessibilityLabel={emptyTitle}
        >
          <Text style={scene.emptyEmoji}>🫧</Text>
          <Text style={scene.emptyTitle}>{emptyTitle}</Text>
          {emptyBody ? <Text style={scene.emptyBody}>{emptyBody}</Text> : null}
          {onEmptyPress && emptyActionLabel ? (
            <View style={scene.emptyAction}>
              <Text style={scene.emptyActionText}>{emptyActionLabel}</Text>
            </View>
          ) : null}
        </PressableScale>
      ) : (
        <View style={scene.podsRow}>
          {visible.map((machine) => {
            const status = machinePodStatus(machine);
            const code = machine.code || machine.slotId || machine.label;
            const statusLabel =
              status === 'available'
                ? 'Free'
                : status === 'occupied' && typeof machine.remainingMinutes === 'number'
                  ? `${machine.remainingMinutes}m`
                  : status === 'occupied'
                    ? 'Busy'
                    : 'Out';
            return (
              <PressableScale
                key={machine.id}
                onPress={() => onPressMachine(machine)}
                style={scene.podItem}
                accessibilityLabel={`${machine.label}, ${statusLabel}`}
              >
                <View style={scene.podShadow} />
                <MachinePod status={status} size={50} />
                <Text style={scene.podCode} numberOfLines={1}>
                  {code}
                </Text>
                <Text
                  style={[
                    scene.podStatus,
                    {
                      color:
                        status === 'available'
                          ? '#1B6B4A'
                          : status === 'occupied'
                            ? '#9C4530'
                            : W.muted,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {statusLabel}
                </Text>
              </PressableScale>
            );
          })}

          {overflow > 0 && (
            <PressableScale
              onPress={onMorePress}
              style={scene.moreTile}
              accessibilityLabel={`${overflow} more machines`}
            >
              <Text style={scene.moreCount}>+{overflow}</Text>
              <Text style={scene.moreLabel}>more</Text>
            </PressableScale>
          )}
        </View>
      )}
    </View>
  );
}

const scene = StyleSheet.create({
  wrap: {
    backgroundColor: W.wall,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#EADCC5',
    overflow: 'hidden',
    minHeight: 178,
  },
  wallStripe: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 120,
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  window: {
    position: 'absolute',
    top: 14,
    right: 16,
    width: 58,
    height: 50,
    borderRadius: 9,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    backgroundColor: '#BFE6F2',
    padding: 2,
    gap: 2,
    shadowColor: '#0E3528',
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 1,
  },
  windowRow: { flex: 1, flexDirection: 'row', gap: 2 },
  windowPane: { flex: 1, backgroundColor: '#D7F0F8', borderRadius: 3 },
  curtainLeft: {
    position: 'absolute',
    top: 10,
    right: 66,
    width: 8,
    height: 58,
    borderRadius: 4,
    backgroundColor: W.peach,
    opacity: 0.75,
  },
  curtainRight: {
    position: 'absolute',
    top: 10,
    right: 8,
    width: 8,
    height: 58,
    borderRadius: 4,
    backgroundColor: W.peach,
    opacity: 0.75,
  },
  shelf: {
    position: 'absolute',
    top: 16,
    left: 14,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    paddingBottom: 4,
    paddingHorizontal: 5,
  },
  shelfItem: { fontSize: 17, lineHeight: 21 },
  shelfBoard: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 4,
    borderRadius: 2,
    backgroundColor: W.wood,
  },
  lightsRow: {
    position: 'absolute',
    top: 6,
    left: 92,
    right: 86,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  lightBulb: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: W.gold,
    shadowColor: W.gold,
    shadowOpacity: 0.8,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
    elevation: 2,
  },
  floor: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 40,
    backgroundColor: W.floor,
    borderTopWidth: 1.5,
    borderTopColor: '#D7C0A0',
  },
  rug: {
    position: 'absolute',
    bottom: 8,
    left: '22%',
    right: '22%',
    height: 24,
    borderRadius: 12,
    backgroundColor: W.rug,
    opacity: 0.7,
    borderWidth: 1.5,
    borderColor: '#E4AE9A',
    borderStyle: 'dashed',
  },
  podsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingTop: 62,
    paddingBottom: 30,
    paddingHorizontal: 10,
    minHeight: 178,
  },
  podItem: { width: 62, alignItems: 'center' },
  podShadow: {
    position: 'absolute',
    bottom: 22,
    width: 44,
    height: 10,
    borderRadius: 22,
    backgroundColor: 'rgba(14,53,40,0.13)',
  },
  podCode: {
    marginTop: 5,
    fontSize: 10.5,
    fontWeight: '900',
    color: W.ink,
    letterSpacing: -0.1,
  },
  podStatus: { fontSize: 9, fontWeight: '800', marginTop: 1 },
  moreTile: {
    width: 56,
    height: 62,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#BFA98B',
    backgroundColor: 'rgba(255,255,255,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreCount: { fontSize: 16, fontWeight: '900', color: W.forest },
  moreLabel: { fontSize: 9, fontWeight: '700', color: W.muted },
  empty: {
    minHeight: 178,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 40,
    paddingBottom: 22,
    paddingHorizontal: 22,
    gap: 4,
  },
  emptyEmoji: { fontSize: 28 },
  emptyTitle: { fontSize: 14, fontWeight: '800', color: W.ink, textAlign: 'center' },
  emptyBody: {
    fontSize: 11,
    color: W.muted,
    textAlign: 'center',
    lineHeight: 16,
    maxWidth: 240,
  },
  emptyAction: {
    marginTop: 8,
    backgroundColor: W.forest,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  emptyActionText: { fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' },
});

// ─── Quest / stat / badge cards ───────────────────────────────────────────────

const QUEST_TONES = {
  mint: { soft: W.mintSoft, accent: W.forest, border: '#CDE8DA' },
  gold: { soft: W.goldSoft, accent: '#8A6312', border: '#F0DEAE' },
  sky: { soft: W.skySoft, accent: '#2A7090', border: '#CBE3EC' },
  lavender: { soft: W.lavenderSoft, accent: '#5F4FB0', border: '#DDD5F5' },
  coral: { soft: W.coralSoft, accent: '#9C4530', border: '#F1D2C8' },
} as const;

export type QuestTone = keyof typeof QUEST_TONES;

export function QuestCard({
  emoji,
  title,
  body,
  meta,
  progress,
  done,
  tone = 'mint',
  onPress,
  style,
}: {
  emoji: string;
  title: string;
  body?: string;
  meta?: string;
  progress?: number;
  done?: boolean;
  tone?: QuestTone;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = QUEST_TONES[tone];
  return (
    <PressableScale
      onPress={onPress}
      style={[
        quest.card,
        { backgroundColor: theme.soft, borderColor: theme.border },
        style,
      ]}
      accessibilityLabel={`${title}${body ? `, ${body}` : ''}`}
    >
      <View style={quest.topRow}>
        <View style={[quest.emojiWrap, { backgroundColor: 'rgba(255,255,255,0.72)' }]}>
          <Text style={quest.emoji}>{emoji}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[quest.title, { color: theme.accent }]} numberOfLines={1}>
            {title}
          </Text>
          {body ? (
            <Text style={quest.body} numberOfLines={2}>
              {body}
            </Text>
          ) : null}
        </View>
        {done ? (
          <View style={[quest.doneBadge, { backgroundColor: theme.accent }]}>
            <NestIcon name={Icons.check} size={11} color="#FFFFFF" />
          </View>
        ) : meta ? (
          <Text style={[quest.meta, { color: theme.accent }]}>{meta}</Text>
        ) : null}
      </View>
      {typeof progress === 'number' ? (
        <ProgressBar
          progress={progress}
          color={theme.accent}
          trackColor="rgba(255,255,255,0.78)"
          height={6}
          style={{ marginTop: 10 }}
        />
      ) : null}
    </PressableScale>
  );
}

const quest = StyleSheet.create({
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    marginBottom: 10,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  emojiWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 18 },
  title: { fontSize: 13, fontWeight: '800', letterSpacing: -0.1 },
  body: { fontSize: 11, color: W.muted, lineHeight: 15, marginTop: 2, fontWeight: '500' },
  meta: { fontSize: 11, fontWeight: '800' },
  doneBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export function StatTile({
  emoji,
  label,
  value,
  sub,
  tone = 'mint',
  onPress,
  style,
}: {
  emoji?: string;
  label: string;
  value: string | number;
  sub?: string;
  tone?: QuestTone;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = QUEST_TONES[tone];
  return (
    <PressableScale
      onPress={onPress}
      style={[stat.card, style]}
      accessibilityLabel={`${label}: ${value}${sub ? `, ${sub}` : ''}`}
    >
      <View style={stat.topRow}>
        {emoji ? (
          <View style={[stat.emojiWrap, { backgroundColor: theme.soft }]}>
            <Text style={stat.emoji}>{emoji}</Text>
          </View>
        ) : null}
        <Text style={[stat.value, { color: theme.accent }]} numberOfLines={1}>
          {value}
        </Text>
      </View>
      <Text style={stat.label} numberOfLines={2}>
        {label}
      </Text>
      {sub ? (
        <Text style={stat.sub} numberOfLines={1}>
          {sub}
        </Text>
      ) : null}
    </PressableScale>
  );
}

const stat = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: 0,
    backgroundColor: W.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: W.border,
    padding: 12,
    shadowColor: '#0E3528',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  emojiWrap: {
    width: 26,
    height: 26,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 13 },
  value: { fontSize: 23, fontWeight: '900', letterSpacing: -0.7 },
  label: { fontSize: 10.5, color: W.muted, fontWeight: '700', lineHeight: 14 },
  sub: { fontSize: 9.5, color: W.faint, fontWeight: '600', marginTop: 3 },
});

export function BadgeShelf({
  badges,
  compact,
}: {
  badges: WashBadge[];
  compact?: boolean;
}) {
  return (
    <View style={badgeShelf.wrap}>
      {badges.map((badge) => (
        <View
          key={badge.id}
          style={[badgeShelf.item, compact ? badgeShelf.itemCompact : badgeShelf.itemWide]}
        >
          <View
            style={[
              badgeShelf.medal,
              compact && badgeShelf.medalCompact,
              badge.unlocked
                ? { backgroundColor: W.goldSoft, borderColor: W.gold }
                : { backgroundColor: W.bgDeep, borderColor: W.border },
            ]}
          >
            <Text
              style={[
                badgeShelf.emoji,
                compact && { fontSize: 19 },
                !badge.unlocked && { opacity: 0.45 },
              ]}
            >
              {badge.unlocked ? badge.emoji : '🔒'}
            </Text>
          </View>
          <Text style={badgeShelf.title} numberOfLines={1}>
            {badge.title}
          </Text>
          {!compact ? (
            <Text style={badgeShelf.sub} numberOfLines={1}>
              {badge.unlocked ? 'Unlocked' : `${badge.threshold} washes`}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const badgeShelf = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  item: { alignItems: 'center', gap: 4 },
  itemCompact: { width: '18%' },
  itemWide: { width: '30%' },
  medal: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medalCompact: { width: 44, height: 44, borderRadius: 22 },
  emoji: { fontSize: 25 },
  title: { fontSize: 10, fontWeight: '800', color: W.ink, textAlign: 'center' },
  sub: { fontSize: 9, color: W.faint, fontWeight: '600', textAlign: 'center' },
});

// ─── Level card ───────────────────────────────────────────────────────────────

export function LevelCard({
  level,
  title,
  ownWashes,
  progress,
  toNext,
  variant = 'light',
}: {
  level: number;
  title: string;
  ownWashes: number;
  progress: number;
  toNext: number | null;
  variant?: 'light' | 'dark' | 'gold';
}) {
  const isDark = variant === 'dark';
  const isGold = variant === 'gold';
  const textColor = isDark ? '#FFFFFF' : W.ink;
  const subColor = isDark ? 'rgba(255,255,255,0.7)' : W.muted;
  const trackColor = isDark ? 'rgba(255,255,255,0.2)' : isGold ? 'rgba(138,99,18,0.18)' : 'rgba(23,77,58,0.12)';
  const fillColor = isDark ? W.mint : isGold ? '#C9952B' : W.forest;

  return (
    <View
      style={[
        lvl.card,
        isDark && { backgroundColor: 'rgba(255,255,255,0.12)', borderColor: 'rgba(255,255,255,0.18)' },
        isGold && { backgroundColor: W.goldSoft, borderColor: '#F1DFAE' },
      ]}
    >
      <View style={lvl.badge}>
        <Text style={lvl.badgeNum}>{level}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={lvl.titleRow}>
          <Text style={[lvl.title, { color: textColor }]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={[lvl.count, { color: subColor }]}>
            {ownWashes} {ownWashes === 1 ? 'wash' : 'washes'}
          </Text>
        </View>
        <ProgressBar
          progress={progress}
          color={fillColor}
          trackColor={trackColor}
          height={7}
          style={{ marginTop: 7 }}
        />
        <Text style={[lvl.hint, { color: subColor }]}>
          {toNext === null
            ? 'Top tier unlocked — legendary laundry energy!'
            : `${toNext} more ${toNext === 1 ? 'wash' : 'washes'} to level up`}
        </Text>
      </View>
    </View>
  );
}

const lvl = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: W.surface,
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: W.border,
  },
  badge: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: W.gold,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#8A6312',
    shadowOpacity: 0.3,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 3,
  },
  badgeNum: { fontSize: 17, fontWeight: '900', color: '#5B3E07' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 13, fontWeight: '800', flexShrink: 1 },
  count: { fontSize: 11, fontWeight: '700' },
  hint: { fontSize: 10, marginTop: 5, fontWeight: '500' },
});

// ─── Section header ───────────────────────────────────────────────────────────

export function SectionHeader({
  title,
  label,
  actionLabel,
  onAction,
  dark,
}: {
  title: string;
  label?: string;
  actionLabel?: string;
  onAction?: () => void;
  dark?: boolean;
}) {
  return (
    <View style={sec.wrap}>
      <View style={{ flex: 1 }}>
        {label ? (
          <Text style={[sec.label, dark && { color: 'rgba(255,255,255,0.6)' }]}>{label}</Text>
        ) : null}
        <Text style={[sec.title, dark && { color: '#FFFFFF' }]}>{title}</Text>
      </View>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8} style={sec.action}>
          <Text style={[sec.actionText, dark && { color: W.mint }]}>{actionLabel}</Text>
          <NestIcon name={Icons.chevronRight} size={13} color={dark ? W.mint : W.forest} />
        </Pressable>
      ) : null}
    </View>
  );
}

const sec = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginBottom: 10,
    marginTop: 4,
    gap: 8,
  },
  label: {
    fontSize: 10,
    fontWeight: '800',
    color: W.faint,
    letterSpacing: 1.4,
    marginBottom: 2,
  },
  title: { fontSize: 17, fontWeight: '800', color: W.ink, letterSpacing: -0.2 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingBottom: 2 },
  actionText: { fontSize: 12, fontWeight: '700', color: W.forest },
});

// ─── Shared styles / demo banner ──────────────────────────────────────────────

export const worldStyles = StyleSheet.create({
  cardBase: {
    backgroundColor: W.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: W.border,
    shadowColor: '#0E3528',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  safe: {
    flex: 1,
    backgroundColor: W.bg,
  },
  body: {
    paddingHorizontal: 16,
    paddingTop: 18,
  },
  primaryBtn: {
    backgroundColor: W.forest,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: W.forest,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 4,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.1,
  },
  secondaryBtn: {
    backgroundColor: W.mintSoft,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { fontSize: 14, fontWeight: '800', color: W.forest },
});

export function DemoBanner({ text, style }: { text: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[demo.wrap, style]}>
      <Text style={demo.tag}>DEMO</Text>
      <Text style={demo.text}>{text}</Text>
    </View>
  );
}

const demo = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: W.goldSoft,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#F0DEAE',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  tag: {
    fontSize: 9,
    fontWeight: '900',
    color: '#7A560B',
    letterSpacing: 1,
    backgroundColor: W.gold,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  text: { flex: 1, fontSize: 11, color: '#6B4C0E', lineHeight: 16, fontWeight: '500' },
});

// ─── Empty / loading / error state card ───────────────────────────────────────

export function StateCard({
  emoji,
  title,
  body,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
}: {
  emoji?: string;
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}) {
  return (
    <View style={styles.stateCard}>
      {emoji ? <Text style={styles.stateEmoji}>{emoji}</Text> : null}
      <Text style={styles.stateTitle}>{title}</Text>
      {body ? <Text style={styles.stateBody}>{body}</Text> : null}
      {actionLabel && onAction ? (
        <PressableScale onPress={onAction} style={[worldStyles.primaryBtn, styles.stateBtn]}>
          <Text style={worldStyles.primaryBtnText}>{actionLabel}</Text>
        </PressableScale>
      ) : null}
      {secondaryLabel && onSecondary ? (
        <Pressable onPress={onSecondary} style={styles.stateSecondary}>
          <Text style={styles.stateSecondaryText}>{secondaryLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export const worldShared = StyleSheet.create({
  stateWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    backgroundColor: W.bg,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  col2: { width: '48.3%' },
});

const styles = StyleSheet.create({
  cardBase: worldStyles.cardBase,
  stateCard: {
    width: '100%',
    backgroundColor: W.surface,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: W.border,
    shadowColor: '#0E3528',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  stateEmoji: { fontSize: 42, marginBottom: 10 },
  stateTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: W.ink,
    textAlign: 'center',
    marginBottom: 6,
  },
  stateBody: {
    fontSize: 13,
    color: W.muted,
    textAlign: 'center',
    lineHeight: 20,
  },
  stateBtn: { alignSelf: 'stretch', marginTop: 16 },
  stateSecondary: { marginTop: 12, paddingVertical: 6, paddingHorizontal: 12 },
  stateSecondaryText: { fontSize: 13, fontWeight: '700', color: W.forest },
});


