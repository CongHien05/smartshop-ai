import { Platform } from 'react-native';
import {
  PrismPalette,
  TOUCH_TARGET_CONSTANTS,
  Motion,
  relativeLuminance,
  contrastRatio,
} from './prism-palette';

/**
 * SmartShop Prism Design Tokens (V6.1 / V7 Standard)
 * Light commerce surface (#F5F7FB / #FFFFFF), Midnight Video/Hero (#0B101C),
 * Brand Indigo (#5146E5), Evidence-only Teal (#0D9488),
 * Missing-info Amber (#B45309), Error Crimson (#B91C1C).
 */
export const Palette = PrismPalette;
export { Motion, relativeLuminance, contrastRatio };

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

export const TouchTarget = {
  ...TOUCH_TARGET_CONSTANTS,
  minHitArea: Platform.OS === 'android' ? TOUCH_TARGET_CONSTANTS.minAndroidDp : TOUCH_TARGET_CONSTANTS.minApplePt,
} as const;

export const Typography = {
  display: { fontSize: 28, fontWeight: '800' as const, lineHeight: 35, letterSpacing: -0.4 },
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
      shadowColor: '#5146E5',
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
      shadowColor: '#0B101C',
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
