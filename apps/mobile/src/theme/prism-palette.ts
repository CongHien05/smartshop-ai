/**
 * SmartShop Prism Design Tokens — Pure Palette, Touch & Contrast Math (Zero RN runtime deps).
 * Re-exported by `@/theme/tokens` for both native UI and pure Node unit tests.
 */
export const PrismPalette = {
  // Brand Indigo
  primary: '#5146E5',
  primaryDark: '#3730A3',
  primarySoft: '#6366F1',
  primaryLight: '#EEF2FF',
  accent: '#8B5CF6',
  accentLight: '#F5F3FF',

  // Midnight Canvas (Hero & Video)
  obsidian: '#0B101C',
  obsidianSurface: '#131A2C',

  // Evidence Teal (Strictly reserved for verified Evidence / TrustLens)
  evidence: '#0D9488',
  evidenceText: '#0F766E',
  evidenceBg: '#F0FDFA',
  evidenceBorder: '#99F6E4',
  emerald: '#0F766E',
  emeraldBg: '#F0FDFA',

  // Error / Danger (>= 4.5:1 on white)
  error: '#B91C1C',
  errorBg: '#FEE2E2',
  rose: '#B91C1C',
  roseBg: '#FEE2E2',

  // Warning / Missing / Insufficient Data (>= 4.5:1 on white)
  amberGold: '#D97706',
  warning: '#B45309',
  warningBg: '#FEF3C7',

  // Neutral Surfaces & Typography
  background: '#F5F7FB',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: '#F1F5F9',
  border: '#E2E8F0',
  borderSubtle: '#EAEEF5',
  text: '#0F172A',
  textSecondary: '#475569',
  muted: '#64748B',

  // Success (Stock / Order Completed)
  success: '#15803D',
  successBg: '#DCFCE7',

  // Dark Video Canvas
  videoBg: '#0B101C',
  videoSurface: '#131A2C',
  videoBorder: 'rgba(255,255,255,0.16)',
  videoOverlay: 'rgba(11,16,28,0.78)',
  white: '#FFFFFF',
} as const;

export const TOUCH_TARGET_CONSTANTS = {
  minAndroidDp: 48,
  minApplePt: 44,
} as const;

export const Motion = {
  fastMs: 140,
  normalMs: 220,
} as const;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = relativeLuminance(foregroundHex);
  const l2 = relativeLuminance(backgroundHex);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}
