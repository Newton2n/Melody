import type { TextStyle } from 'react-native';

export const AppConfig = {
  appName: 'Melody',
  maxContentWidth: 560,
} as const;

export const OnlineMusicConfig = {
  providerName: 'Audius',
  apiBaseUrl: 'https://api.audius.co/v1',
  appName: 'Melody',
  pageSize: 25,
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 40,
} as const;

export const Radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  xxl: 28,
  full: 999,
} as const;

export const Typography = {
  brand: {
    fontSize: 22,
    lineHeight: 27,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  display: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  title: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  heading: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
  },
  body: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '500',
  },
  label: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
  micro: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
} satisfies Record<string, TextStyle>;

export const Layout = {
  touchTarget: 44,
  iconStroke: 2,
  songArtworkSize: 58,
  songRowHeight: 74,
  songRowGap: 8,
  miniPlayerArtworkSize: 56,
  miniPlayerRadius: 21,
} as const;
