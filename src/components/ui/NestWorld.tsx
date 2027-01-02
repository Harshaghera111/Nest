/**
 * src/components/ui/NestWorld.tsx
 * Nest shared visual language.
 *
 * A calm, editorial system built from pure React Native views: deep-pine
 * anchors, warm-paper surfaces, crisp typography, restrained status colour and
 * a clean illustrated washer primitive. No extra rendering dependencies.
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
  chevronDown: { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' },
  history: { ios: 'clock.arrow.circlepath', android: 'history', web: 'history' },
  timer: { ios: 'timer', android: 'timer', web: 'timer' },
  clock: { ios: 'clock', android: 'schedule', web: 'schedule' },
  sparkles: { ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' },
  settings: { ios: 'gearshape.fill', android: 'settings', web: 'settings' },
  wrench: { ios: 'wrench.fill', android: 'build', web: 'build' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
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
  leaf: { ios: 'leaf.fill', android: 'eco', web: 'eco' },
  droplet: { ios: 'drop.fill', android: 'water_drop', web: 'water_drop' },
  shirt: { ios: 'tshirt.fill', android: 'checkroom', web: 'checkroom' },
  info: { ios: 'info.circle', android: 'info', web: 'info' },
  lock: { ios: 'lock.fill', android: 'lock', web: 'lock' },
  mail: { ios: 'envelope.fill', android: 'mail', web: 'mail' },
  moon: { ios: 'moon.fill', android: 'dark_mode', web: 'dark_mode' },
  edit: { ios: 'pencil', android: 'edit', web: 'edit' },
  trash: { ios: 'trash', android: 'delete', web: 'delete' },
  arrowUpRight: { ios: 'arrow.up.right', android: 'north_east', web: 'north_east' },
  play: { ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' },
  pause: { ios: 'pause.fill', android: 'pause', web: 'pause' },
  flame: { ios: 'flame.fill', android: 'local_fire_department', web: 'local_fire_department' },
  calendar: { ios: 'calendar', android: 'calendar_today', web: 'calendar_today' },
  door: { ios: 'door.left.hand.open', android: 'meeting_room', web: 'meeting_room' },
} satisfies Record<string, SymbolName>;

// ─── Brand mark ───────────────────────────────────────────────────────────────

export function BrandMark({
  light = false,
  compact = false,
}: {
  light?: boolean;
  compact?: boolean;
}) {
  return (
    <View style={brand.row}>
      <View style={[brand.mark, light && brand.markLight]}>
        <NestIcon name={Icons.leaf} size={compact ? 13 : 15} color={light ? W.forest : W.mint} />
      </View>
      <Text style={[brand.word, compact && { fontSize: 15 }, light && { color: '#FFFFFF' }]}>
        Nest
      </Text>
    </View>
  );
}

const brand = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mark: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: W.forest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markLight: { backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  word: { fontSize: 18, fontWeight: '900', color: W.forest, letterSpacing: -0.7 },
});

// ─── Abstract ambient decoration ──────────────────────────────────────────────

export function DecorativeBubbles({
  tone = 'light',
  style,
}: {
  tone?: 'light' | 'dark';
  style?: StyleProp<ViewStyle>;
}) {
  const line = tone === 'dark' ? 'rgba(255,255,255,0.11)' : 'rgba(18,61,48,0.08)';
  const fill = tone === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(18,61,48,0.04)';
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }, style]}>
      <View style={[arc.big, { borderColor: line, backgroundColor: fill }]} />
      <View style={[arc.small, { borderColor: line }]} />
      <View style={[arc.dot, { backgroundColor: line }]} />
      <View style={[arc.rule, { backgroundColor: line }]} />
    </View>
  );
}

const arc = StyleSheet.create({
  big: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 1,
    top: -76,
    right: -58,
  },
  small: {
    position: 'absolute',
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 1,
    top: 44,
    right: 56,
  },
  dot: { position: 'absolute', width: 8, height: 8, borderRadius: 4, top: 32, right: 26 },
  rule: { position: 'absolute', width: 72, height: 1, bottom: 26, left: 18 },
});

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
    outputRange: [0, tone === 'dark' ? 0.42 : 0.32, tone === 'dark' ? 0.3 : 0.2, 0],
  });
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [0, -seed.rise] });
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
        borderWidth: 1,
        borderColor: tone === 'dark' ? 'rgba(255,255,255,0.5)' : 'rgba(18,61,48,0.2)',
        backgroundColor: tone === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.4)',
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
      size: 5 + ((index * 7) % 9),
      delay: (index * 410) % 2200,
      duration: 3000 + ((index * 431) % 1800),
      rise: 110 + ((index * 29) % 50),
      drift: (index % 2 === 0 ? 1 : -1) * (5 + ((index * 5) % 10)),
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
  variant = 'dark',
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
  variant?: 'dark' | 'light';
}) {
  const light = variant === 'light';
  const iconColor = light ? W.ink : '#FFFFFF';
  return (
    <View style={[hdr.wrap, light ? hdr.wrapLight : hdr.wrapDark, style]}>
      {!light && <DecorativeBubbles tone="dark" />}
      <View style={hdr.topRow}>
        {leading ? (
          leading
        ) : onBack ? (
          <Pressable
            onPress={onBack}
            style={({ pressed }) => [
              hdr.circleBtn,
              light ? hdr.circleBtnLight : hdr.circleBtnDark,
              pressed && { opacity: 0.7 },
            ]}
            accessibilityRole="button"
            accessibilityLabel={onBackLabel || 'Go back'}
            hitSlop={8}
          >
            <NestIcon name={Icons.back} size={19} color={iconColor} />
          </Pressable>
        ) : (
          <View style={{ width: 40 }} />
        )}
        <View style={[hdr.titleWrap, light && { alignItems: 'flex-start' }]}>
          <Text style={[hdr.title, light && hdr.titleLight]} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={[hdr.subtitle, light && hdr.subtitleLight]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right ?? <View style={{ width: 40 }} />}
      </View>
      {!compact && children ? <View style={hdr.children}>{children}</View> : null}
    </View>
  );
}

const hdr = StyleSheet.create({
  wrap: { paddingHorizontal: 18, paddingTop: 8, overflow: 'hidden' },
  wrapDark: { backgroundColor: W.forestDeep, paddingBottom: 24 },
  wrapLight: { backgroundColor: W.bg, paddingBottom: 16 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 8,
  },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleBtnDark: { backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  circleBtnLight: { backgroundColor: W.surface, borderWidth: 1, borderColor: W.border },
  titleWrap: { flex: 1, alignItems: 'center' },
  title: { fontSize: 18, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.4 },
  titleLight: { fontSize: 26, fontWeight: '800', color: W.ink, letterSpacing: -0.9 },
  subtitle: { fontSize: 11.5, fontWeight: '600', color: 'rgba(255,255,255,0.64)', marginTop: 2 },
  subtitleLight: { fontSize: 12, color: W.muted, marginTop: 3 },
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
        pressed && !disabled && { transform: [{ scale: 0.98 }], opacity: 0.92 },
        disabled && { opacity: 0.5 },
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
      ? { bg: W.mintSoft, color: '#175E40', dot: '#2B8A60' }
      : status === 'occupied'
        ? { bg: W.coralSoft, color: '#95412C', dot: W.coral }
        : { bg: '#EEF0EF', color: '#4F5D55', dot: '#8E9C94' };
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
    borderRadius: 16,
    alignSelf: 'flex-start',
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  text: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.1 },
});

export function Badge({
  label,
  bg = W.goldSoft,
  color = '#7A5A14',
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
  wrap: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2.5, alignSelf: 'flex-start' },
  text: { fontSize: 9, fontWeight: '900', letterSpacing: 0.7 },
});

export function ProgressBar({
  progress,
  color = W.forest,
  trackColor = 'rgba(18,61,48,0.10)',
  height = 7,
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
          duration: 900,
          easing: Easing.out(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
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
        duration: 1800,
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
          borderWidth: 1.5,
          borderColor: color,
          opacity: pulse.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.65, 0.2, 0] }),
          transform: [
            {
              scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.35] }),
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
  { ring: string; soft: string; led: string; glass: string; border: string; icon: string }
> = {
  available: {
    ring: W.forest,
    soft: W.mintSoft,
    led: '#31A573',
    glass: '#DCEFE4',
    border: '#D5E2D9',
    icon: W.forest,
  },
  occupied: {
    ring: '#B86048',
    soft: W.coralSoft,
    led: W.coral,
    glass: '#F6E2DA',
    border: '#E8D3CA',
    icon: '#9A4934',
  },
  maintenance: {
    ring: '#7C8982',
    soft: '#EFF1EF',
    led: '#9AA7A0',
    glass: '#E9EDEA',
    border: '#D9DFDB',
    icon: '#5C6862',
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
            duration: 1700,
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
    const loops = [makeLoop(v1, 0), makeLoop(v2, 520), makeLoop(v3, 1040)];
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [v1, v2, v3]);

  const dot = Math.max(2.5, size * 0.09);
  const travel = size * 0.3;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {[
        { v: v1, left: size * 0.22 },
        { v: v2, left: size * 0.42 },
        { v: v3, left: size * 0.6 },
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
            backgroundColor: 'rgba(255,255,255,0.82)',
            opacity: item.v.interpolate({ inputRange: [0, 1], outputRange: [0, 0.9] }),
            transform: [
              { translateY: item.v.interpolate({ inputRange: [0, 1], outputRange: [0, -travel] }) },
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
  const radius = size * 0.2;

  return (
    <View
      style={{
        width: size,
        height: size * 1.1,
        borderRadius: radius,
        backgroundColor: '#FCFCFA',
        borderWidth: 1,
        borderColor: theme.border,
        paddingTop: size * 0.12,
        paddingBottom: size * 0.08,
        alignItems: 'center',
        justifyContent: 'space-between',
        shadowColor: '#0B2A20',
        shadowOffset: { width: 0, height: Math.max(2, size * 0.045) },
        shadowOpacity: 0.13,
        shadowRadius: size * 0.11,
        elevation: 3,
      }}
    >
      {/* Control strip */}
      <View
        style={{
          position: 'absolute',
          top: size * 0.055,
          left: size * 0.13,
          right: size * 0.13,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: Math.max(4, size * 0.075),
        }}
      >
        <View
          style={{
            width: Math.max(4, size * 0.075),
            height: Math.max(4, size * 0.075),
            borderRadius: size * 0.04,
            backgroundColor: theme.led,
          }}
        />
        <View
          style={{
            width: size * 0.22,
            height: Math.max(2.5, size * 0.045),
            borderRadius: 2,
            backgroundColor: '#DCE3DE',
          }}
        />
        <View
          style={{
            width: Math.max(4, size * 0.06),
            height: Math.max(4, size * 0.06),
            borderRadius: size * 0.03,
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
          borderWidth: Math.max(2.5, size * 0.05),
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
            borderWidth: Math.max(1, size * 0.022),
            borderColor: 'rgba(255,255,255,0.72)',
            backgroundColor: showDoorGlow ? 'rgba(255,255,255,0.4)' : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {status === 'available' && (
            <NestIcon name={Icons.check} size={Math.max(10, size * 0.2)} color={theme.icon} />
          )}
          {status === 'maintenance' && (
            <NestIcon name={Icons.wrench} size={Math.max(9, size * 0.18)} color={theme.icon} />
          )}
          {status === 'occupied' && <PodBubbles size={drum * 0.8} />}
        </View>
        {/* Glass highlight */}
        <View
          style={{
            position: 'absolute',
            top: drum * 0.13,
            left: drum * 0.19,
            width: drum * 0.18,
            height: drum * 0.07,
            borderRadius: drum * 0.07,
            backgroundColor: 'rgba(255,255,255,0.68)',
            transform: [{ rotate: '-28deg' }],
          }}
        />
      </View>

      {/* Base strip */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.07 }}>
        <View
          style={{
            width: size * 0.16,
            height: Math.max(2.5, size * 0.045),
            borderRadius: 2,
            backgroundColor: '#D7DFDA',
          }}
        />
        <View
          style={{
            width: Math.max(3.5, size * 0.065),
            height: Math.max(3.5, size * 0.065),
            borderRadius: size * 0.035,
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
 * Full machine pod card used on laundry-room grids.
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
  const podSize = compact ? 46 : 56;
  const title = machine.code || machine.slotId || machine.label;
  const meta = machinePodMeta(machine);

  return (
    <PressableScale
      onPress={onPress}
      accessibilityLabel={`${machine.label}, ${meta}`}
      style={[worldStyles.cardBase, card.wrap, style]}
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

      <Text style={card.meta} numberOfLines={1}>
        {machine.status === 'occupied' ? meta : machine.location || 'Laundry room'}
      </Text>
      <View
        style={[
          card.stripe,
          {
            backgroundColor:
              status === 'available' ? '#2B8A60' : status === 'occupied' ? W.coral : '#A8B3AD',
          },
        ]}
      />
    </PressableScale>
  );
}

const card = StyleSheet.create({
  wrap: {
    padding: 13,
    overflow: 'hidden',
  },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 6,
  },
  code: { fontSize: 14, fontWeight: '800', color: W.ink, letterSpacing: -0.2 },
  name: { fontSize: 10, color: W.faint, fontWeight: '600', marginTop: 2 },
  podWrap: { alignItems: 'center', paddingVertical: 12 },
  meta: { fontSize: 10.5, color: W.muted, fontWeight: '600', textAlign: 'center' },
  stripe: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3 },
});

// ─── Architectural laundry room stage ─────────────────────────────────────────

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
      {/* Room architecture */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={scene.wall} />
        <View style={scene.wainscot} />
        <View style={scene.molding} />

        {/* Slim window */}
        <View style={scene.window}>
          <View style={scene.windowPane} />
          <View style={scene.windowBarV} />
          <View style={scene.windowBarH} />
        </View>

        {/* Pendant light */}
        <View style={scene.lampCord} />
        <View style={scene.lampShade} />
        <View style={scene.lampGlow} />

        {/* Folded towels shelf */}
        <View style={scene.shelf}>
          <View style={scene.towelStack}>
            <View style={[scene.towel, { backgroundColor: W.sage }]} />
            <View style={[scene.towel, { backgroundColor: W.peach }]} />
            <View style={[scene.towel, { backgroundColor: W.mint }]} />
          </View>
          <View style={scene.shelfLine} />
        </View>

        <View style={scene.floor} />
        <View style={scene.rug} />
      </View>

      {machines.length === 0 ? (
        <PressableScale onPress={onEmptyPress} style={scene.empty} accessibilityLabel={emptyTitle}>
          <View style={scene.emptyIcon}>
            <NestIcon name={Icons.washer} size={24} color={W.forest} />
          </View>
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
                <MachinePod status={status} size={48} />
                <View style={scene.podLabelRow}>
                  <View
                    style={[
                      scene.podDot,
                      {
                        backgroundColor:
                          status === 'available'
                            ? '#2B8A60'
                            : status === 'occupied'
                              ? W.coral
                              : '#93A29A',
                      },
                    ]}
                  />
                  <Text style={scene.podCode} numberOfLines={1}>
                    {code}
                  </Text>
                </View>
                <Text style={scene.podStatus} numberOfLines={1}>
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
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#DDD2C0',
    overflow: 'hidden',
    minHeight: 198,
    backgroundColor: W.wall,
  },
  wall: { ...StyleSheet.absoluteFill, backgroundColor: W.wall },
  wallShade: { position: 'absolute', left: 0, right: 0, top: 0, height: 132, backgroundColor: 'rgba(255,255,255,0.18)' },
  wainscot: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 46,
    height: 74,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  molding: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 120,
    height: 2,
    backgroundColor: 'rgba(132,96,60,0.12)',
  },
  window: {
    position: 'absolute',
    top: 18,
    right: 18,
    width: 54,
    height: 46,
    borderRadius: 6,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.88)',
    backgroundColor: '#D5E8EC',
    overflow: 'hidden',
    shadowColor: '#84603C',
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 5,
    elevation: 1,
  },
  windowPane: { ...StyleSheet.absoluteFill, backgroundColor: '#DCEFF2' },
  windowBarV: { position: 'absolute', top: 0, bottom: 0, left: '50%', width: 3, marginLeft: -1.5, backgroundColor: 'rgba(255,255,255,0.9)' },
  windowBarH: { position: 'absolute', left: 0, right: 0, top: '50%', height: 3, marginTop: -1.5, backgroundColor: 'rgba(255,255,255,0.9)' },
  lampCord: { position: 'absolute', top: 0, left: 34, width: 1.5, height: 24, backgroundColor: 'rgba(23,36,30,0.25)' },
  lampShade: {
    position: 'absolute',
    top: 22,
    left: 25,
    width: 20,
    height: 12,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
    backgroundColor: W.gold,
    opacity: 0.9,
  },
  lampGlow: {
    position: 'absolute',
    top: 32,
    left: 20,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(216,168,78,0.1)',
  },
  shelf: { position: 'absolute', top: 46, left: 20, width: 48, alignItems: 'center' },
  towelStack: { gap: 3, alignItems: 'center', marginBottom: 3 },
  towel: { width: 34, height: 5, borderRadius: 2.5 },
  shelfLine: { width: 46, height: 3, borderRadius: 1.5, backgroundColor: 'rgba(132,96,60,0.42)' },
  floor: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 48,
    backgroundColor: W.floor,
    borderTopWidth: 1,
    borderTopColor: '#CFC0AC',
  },
  rug: {
    position: 'absolute',
    bottom: 6,
    left: '16%',
    right: '16%',
    height: 28,
    borderRadius: 14,
    backgroundColor: W.rug,
    opacity: 0.5,
    borderWidth: 1,
    borderColor: 'rgba(184,111,85,0.35)',
  },
  podsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 10,
    paddingTop: 82,
    paddingBottom: 22,
    paddingHorizontal: 12,
    minHeight: 198,
  },
  podItem: { width: 58, alignItems: 'center' },
  podShadow: {
    position: 'absolute',
    bottom: 28,
    width: 42,
    height: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(11,42,32,0.12)',
  },
  podLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 5 },
  podDot: { width: 4.5, height: 4.5, borderRadius: 2.25 },
  podCode: { fontSize: 10.5, fontWeight: '800', color: W.ink, letterSpacing: -0.1 },
  podStatus: { fontSize: 9, fontWeight: '700', color: W.muted, marginTop: 1 },
  moreTile: {
    width: 54,
    height: 59,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(18,61,48,0.32)',
    backgroundColor: 'rgba(255,255,255,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 25,
  },
  moreCount: { fontSize: 15, fontWeight: '900', color: W.forest },
  moreLabel: { fontSize: 8.5, fontWeight: '700', color: W.muted },
  empty: {
    minHeight: 198,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 26,
    paddingBottom: 22,
    paddingHorizontal: 24,
    gap: 5,
  },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.75)',
    borderWidth: 1,
    borderColor: 'rgba(18,61,48,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 14, fontWeight: '800', color: W.ink, textAlign: 'center' },
  emptyBody: {
    fontSize: 11.5,
    color: W.muted,
    textAlign: 'center',
    lineHeight: 17,
    maxWidth: 250,
  },
  emptyAction: {
    marginTop: 8,
    backgroundColor: W.forest,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  emptyActionText: { fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' },
});

// ─── Quest / stat / badge cards ───────────────────────────────────────────────

const QUEST_TONES = {
  mint: { soft: W.mintSoft, accent: W.forest, border: '#D2E6DA', icon: '#175E40' },
  gold: { soft: W.goldSoft, accent: '#7A5A14', border: '#EEDFBE', icon: '#8A6519' },
  sky: { soft: W.skySoft, accent: '#26677B', border: '#CFE3EA', icon: '#26677B' },
  lavender: { soft: W.lavenderSoft, accent: '#5B4CA5', border: '#DFD8F4', icon: '#5B4CA5' },
  coral: { soft: W.coralSoft, accent: '#95412C', border: '#EED3C9', icon: '#95412C' },
} as const;

export type QuestTone = keyof typeof QUEST_TONES;

function TileGlyph({
  emoji,
  icon,
  color,
  size = 38,
}: {
  emoji?: string;
  icon?: SymbolName;
  color: string;
  size?: number;
}) {
  if (icon) {
    return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <NestIcon name={icon} size={Math.round(size * 0.48)} color={color} />
      </View>
    );
  }
  return <Text style={{ fontSize: size * 0.48, lineHeight: size * 0.6 }}>{emoji}</Text>;
}

export function QuestCard({
  emoji,
  icon,
  title,
  body,
  meta,
  progress,
  done,
  tone = 'mint',
  onPress,
  style,
}: {
  emoji?: string;
  icon?: SymbolName;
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
      style={[quest.card, style]}
      accessibilityLabel={`${title}${body ? `, ${body}` : ''}`}
    >
      <View style={quest.topRow}>
        <View style={[quest.iconWrap, { backgroundColor: theme.soft }]}>
          <TileGlyph emoji={emoji} icon={icon} color={theme.icon} size={36} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={quest.title} numberOfLines={1}>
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
          <View style={[quest.metaChip, { backgroundColor: theme.soft }]}>
            <Text style={[quest.meta, { color: theme.accent }]}>{meta}</Text>
          </View>
        ) : null}
      </View>
      {typeof progress === 'number' ? (
        <ProgressBar
          progress={progress}
          color={theme.accent}
          trackColor={W.bgDeep}
          height={5}
          style={{ marginTop: 12 }}
        />
      ) : null}
    </PressableScale>
  );
}

const quest = StyleSheet.create({
  card: {
    backgroundColor: W.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: W.border,
    padding: 13,
    marginBottom: 10,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 13.5, fontWeight: '800', color: W.ink, letterSpacing: -0.1 },
  body: { fontSize: 11.5, color: W.muted, lineHeight: 16, marginTop: 2, fontWeight: '500' },
  metaChip: { borderRadius: 8, paddingHorizontal: 7, paddingVertical: 4 },
  meta: { fontSize: 10, fontWeight: '900', letterSpacing: 0.4 },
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
  icon,
  label,
  value,
  sub,
  tone = 'mint',
  onPress,
  style,
}: {
  emoji?: string;
  icon?: SymbolName;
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
      <View style={stat.labelRow}>
        <View style={[stat.iconWrap, { backgroundColor: theme.soft }]}>
          <TileGlyph emoji={emoji} icon={icon} color={theme.icon} size={22} />
        </View>
        <Text style={stat.label} numberOfLines={2}>
          {label}
        </Text>
      </View>
      <Text style={[stat.value, { color: theme.accent }]} numberOfLines={1}>
        {value}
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
  },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10, minHeight: 24 },
  iconWrap: {
    width: 24,
    height: 24,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { flex: 1, fontSize: 10, color: W.muted, fontWeight: '700', lineHeight: 13 },
  value: { fontSize: 26, fontWeight: '900', letterSpacing: -0.9, lineHeight: 30 },
  sub: { fontSize: 9.5, color: W.faint, fontWeight: '600', marginTop: 3 },
});

const BADGE_ICONS: Record<string, SymbolName> = {
  'first-splash': Icons.droplet,
  'bubble-buddy': Icons.sparkles,
  'spin-star': Icons.refresh,
  'laundry-pro': Icons.washer,
  'nest-legend': Icons.leaf,
};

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
                ? { backgroundColor: W.forest, borderColor: W.forest }
                : { backgroundColor: W.bg, borderColor: W.border },
            ]}
          >
            {badge.unlocked ? (
              <NestIcon
                name={BADGE_ICONS[badge.id] ?? Icons.sparkles}
                size={compact ? 16 : 19}
                color={W.mint}
              />
            ) : (
              <NestIcon
                name={Icons.lock}
                size={compact ? 14 : 16}
                color={W.faint}
              />
            )}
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
  item: { alignItems: 'center', gap: 5 },
  itemCompact: { width: '18%' },
  itemWide: { width: '30%' },
  medal: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medalCompact: { width: 42, height: 42, borderRadius: 21 },
  emoji: { fontSize: 23 },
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
  const subColor = isDark ? 'rgba(255,255,255,0.62)' : W.muted;
  const trackColor = isDark
    ? 'rgba(255,255,255,0.16)'
    : isGold
      ? 'rgba(122,90,20,0.16)'
      : 'rgba(18,61,48,0.10)';
  const fillColor = isDark ? W.mint : isGold ? '#B48427' : W.forest;

  return (
    <View
      style={[
        lvl.card,
        isDark && { backgroundColor: 'rgba(255,255,255,0.07)', borderColor: 'rgba(255,255,255,0.14)' },
        isGold && { backgroundColor: W.goldSoft, borderColor: '#EEDFBE' },
      ]}
    >
      <View
        style={[
          lvl.badge,
          isDark && { backgroundColor: W.mint, borderColor: 'rgba(255,255,255,0.35)' },
        ]}
      >
        <Text style={[lvl.badgeNum, isDark && { color: W.forestDeep }]}>{level}</Text>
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
          height={6}
          style={{ marginTop: 9 }}
        />
        <Text style={[lvl.hint, { color: subColor }]}>
          {toNext === null
            ? 'Highest tier reached — thanks for keeping it tidy.'
            : `Level ${level} · ${toNext} more ${toNext === 1 ? 'wash' : 'washes'} to next tier`}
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
    padding: 13,
    borderWidth: 1,
    borderColor: W.border,
  },
  badge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: W.forest,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: W.forest,
  },
  badgeNum: { fontSize: 17, fontWeight: '900', color: W.mint },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 13.5, fontWeight: '800', flexShrink: 1 },
  count: { fontSize: 11, fontWeight: '700' },
  hint: { fontSize: 10, marginTop: 6, fontWeight: '500' },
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
          <Text style={[sec.label, dark && { color: 'rgba(255,255,255,0.55)' }]}>{label}</Text>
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
    marginBottom: 11,
    marginTop: 6,
    gap: 8,
  },
  label: {
    fontSize: 9.5,
    fontWeight: '800',
    color: W.faint,
    letterSpacing: 1.5,
    marginBottom: 3,
  },
  title: { fontSize: 18, fontWeight: '800', color: W.ink, letterSpacing: -0.45 },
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
    shadowColor: '#0B2A20',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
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
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: W.forestDeep,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 3,
  },
  primaryBtnText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.1,
  },
  secondaryBtn: {
    backgroundColor: W.mintSoft,
    borderRadius: 14,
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
      <View style={demo.tag}>
        <Text style={demo.tagText}>DEMO</Text>
      </View>
      <Text style={demo.text}>{text}</Text>
    </View>
  );
}

const demo = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: W.goldSoft,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EEDFBE',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  tag: {
    backgroundColor: W.gold,
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    borderRadius: 5,
    marginTop: 1,
  },
  tagText: { fontSize: 8.5, fontWeight: '900', color: '#4E3708', letterSpacing: 0.8 },
  text: { flex: 1, fontSize: 11.5, color: '#684B12', lineHeight: 16.5, fontWeight: '500' },
});

// ─── Empty / loading / error state card ───────────────────────────────────────

export function StateCard({
  emoji,
  icon,
  title,
  body,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
}: {
  emoji?: string;
  icon?: SymbolName;
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}) {
  return (
    <View style={styles.stateCard}>
      {icon || emoji ? (
        <View style={styles.stateIconWrap}>
          {icon ? (
            <NestIcon name={icon} size={24} color={W.forest} />
          ) : (
            <Text style={styles.stateEmoji}>{emoji}</Text>
          )}
        </View>
      ) : null}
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
  stateCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: W.surface,
    borderRadius: 24,
    padding: 26,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: W.border,
    shadowColor: '#0B2A20',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
    elevation: 3,
  },
  stateIconWrap: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: W.sageSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  stateEmoji: { fontSize: 28 },
  stateTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: W.ink,
    textAlign: 'center',
    marginBottom: 6,
    letterSpacing: -0.3,
  },
  stateBody: {
    fontSize: 13,
    color: W.muted,
    textAlign: 'center',
    lineHeight: 20,
  },
  stateBtn: { alignSelf: 'stretch', marginTop: 18 },
  stateSecondary: { marginTop: 12, paddingVertical: 6, paddingHorizontal: 12 },
  stateSecondaryText: { fontSize: 13, fontWeight: '700', color: W.forest },
});
