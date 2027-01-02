/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#000000',
    background: '#ffffff',
    backgroundElement: '#F0F0F3',
    backgroundSelected: '#E0E1E6',
    textSecondary: '#60646C',
  },
  dark: {
    text: '#ffffff',
    background: '#000000',
    backgroundElement: '#212225',
    backgroundSelected: '#2E3135',
    textSecondary: '#B0B4BA',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;

/** Nest app brand palette */
export const NestColors = {
  // Primary
  forestGreen: '#2D6A4F',
  sageGreen: '#95B8A2',
  warmOffWhite: '#F8F4EF',
  lightBlue: '#A8D5E2',
  // Text
  darkText: '#1A2E25',
  secondaryText: '#5C7A6B',
  // Surface
  cardBg: '#FFFFFF',
  border: '#E4DFD8',
  // Status
  available: '#52B788',
  occupied: '#E07A5F',
  maintenance: '#B0BEC5',
  accent: '#74C2E1',
} as const;

export type NestColor = keyof typeof NestColors;

/**
 * Phase 5 visual language — "Nest Laundry World".
 * Warm cream surfaces, deep forest control decks, mint/sage status cues,
 * coral for busy pods, and gold for rewards/coming-soon moments.
 */
export const NestWorld = {
  bg: '#F7F3EC',
  bgDeep: '#EFE9DF',
  surface: '#FFFFFF',
  surfaceWarm: '#FFF9EE',
  forest: '#174D3A',
  forestDeep: '#0E3528',
  forestMid: '#1F6149',
  mint: '#9FE4C2',
  mintSoft: '#E4F4EC',
  sage: '#A8C5AE',
  sageSoft: '#E8F1EB',
  gold: '#F2C14E',
  goldSoft: '#FBF1D6',
  coral: '#E07A5F',
  coralSoft: '#FAE8E6',
  sky: '#8ED1E3',
  skySoft: '#E4F0F5',
  ink: '#111E18',
  muted: '#6B7F74',
  faint: '#93A69B',
  border: '#E8E2D9',
  borderGreen: '#D7E4DB',
  // Cozy room scene surfaces
  wall: '#FBF1DF',
  wallShade: '#F1E1C8',
  floor: '#E9D6BC',
  wood: '#C99A6B',
  woodDark: '#9C6B43',
  rug: '#F3C9B8',
  lavender: '#9C8CD9',
  lavenderSoft: '#EFEBFA',
  peach: '#F6B896',
  peachSoft: '#FDEDE3',
} as const;
