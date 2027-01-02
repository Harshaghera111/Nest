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
 * Phase 6 visual language — "Nest, quietly considered".
 * A refined hospitality palette: warm paper, deep pine, soft sage, ochre
 * accents and clay for attention states. Built for calm, legible utility
 * instead of noisy decoration.
 */
export const NestWorld = {
  bg: '#F4F0E7',
  bgDeep: '#EAE4D7',
  surface: '#FFFFFF',
  surfaceWarm: '#FBF8F1',
  forest: '#123D30',
  forestDeep: '#0B2A20',
  forestMid: '#1A5542',
  mint: '#BCE3CD',
  mintSoft: '#E8F4ED',
  sage: '#A7BFAE',
  sageSoft: '#EDF4EF',
  gold: '#D8A84E',
  goldSoft: '#FBF1DD',
  coral: '#C96F55',
  coralSoft: '#F9EBE6',
  sky: '#7EB6C7',
  skySoft: '#EAF3F6',
  ink: '#17241E',
  muted: '#637268',
  faint: '#8A978E',
  border: '#E3DCD0',
  borderGreen: '#D4E2D8',
  // Refined room scene surfaces
  wall: '#EEE6D7',
  wallShade: '#E2D7C5',
  floor: '#D9CDBB',
  wood: '#B88F63',
  woodDark: '#84603C',
  rug: '#E7C5B5',
  lavender: '#8E7FC9',
  lavenderSoft: '#F0EDFA',
  peach: '#E8B294',
  peachSoft: '#FCEEE5',
} as const;
