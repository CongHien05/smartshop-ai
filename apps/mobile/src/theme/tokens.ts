import { Platform } from 'react-native';

export const Palette = {
  primary: '#4F46E5',
  primaryDark: '#312E81',
  primarySoft: '#6366F1',
  primaryLight: '#EEF2FF',
  accent: '#8B5CF6',
  accentLight: '#F5F3FF',
  obsidian: '#0B1020',
  obsidianSurface: '#131B2E',
  emerald: '#059669',
  emeraldBg: '#ECFDF5',
  rose: '#E11D48',
  roseBg: '#FFF1F2',
  amberGold: '#F59E0B',
  background: '#F6F8FC',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: '#F1F5F9',
  border: '#E2E8F0',
  borderSubtle: '#EFF3F8',
  text: '#0F172A',
  textSecondary: '#475569',
  muted: '#64748B',
  success: '#16A34A',
  successBg: '#DCFCE7',
  warning: '#D97706',
  warningBg: '#FEF3C7',
  error: '#DC2626',
  errorBg: '#FEE2E2',
  // Dark Video Canvas
  videoBg: '#09090B',
  videoSurface: '#18181B',
  videoBorder: 'rgba(255,255,255,0.14)',
  videoOverlay: 'rgba(9,9,11,0.72)',
  white: '#FFFFFF',
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  pill: 9999,
} as const;

export const Typography = {
  display: { fontSize: 26, fontWeight: '800' as const, lineHeight: 33, letterSpacing: -0.4 },
  hero: { fontSize: 24, fontWeight: '800' as const, lineHeight: 31, letterSpacing: -0.3 },
  h1: { fontSize: 20, fontWeight: '800' as const, lineHeight: 27, letterSpacing: -0.2 },
  h2: { fontSize: 17, fontWeight: '700' as const, lineHeight: 24 },
  h3: { fontSize: 15, fontWeight: '700' as const, lineHeight: 21 },
  body: { fontSize: 14, fontWeight: '400' as const, lineHeight: 20 },
  bodyMedium: { fontSize: 14, fontWeight: '600' as const, lineHeight: 20 },
  caption: { fontSize: 12, fontWeight: '500' as const, lineHeight: 17 },
  micro: { fontSize: 11, fontWeight: '600' as const, lineHeight: 15 },
  kicker: { fontSize: 11, fontWeight: '800' as const, lineHeight: 14, letterSpacing: 0.7 },
};

export const Shadows = {
  card: Platform.select({
    ios: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 12,
    },
    android: {
      elevation: 2,
    },
    default: {},
  }),
  primaryGlow: Platform.select({
    ios: {
      shadowColor: '#4F46E5',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.24,
      shadowRadius: 12,
    },
    android: {
      elevation: 4,
    },
    default: {},
  }),
  floating: Platform.select({
    ios: {
      shadowColor: '#0B1020',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.16,
      shadowRadius: 18,
    },
    android: {
      elevation: 7,
    },
    default: {},
  }),
};
