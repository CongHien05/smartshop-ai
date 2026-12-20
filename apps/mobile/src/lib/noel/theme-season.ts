// ============================================================
// SEASONAL THEME ENGINE (Asia/Ho_Chi_Minh Dec 1..26 Auto + Manual Override)
// Pure TypeScript (zero RN/DOM imports) — hydration-safe & unit-testable.
// ============================================================

export type SeasonThemeMode = 'auto' | 'classic' | 'noel';
export type ResolvedTheme = 'classic' | 'noel';

export const SEASON_CONFIG = {
  timeZone: 'Asia/Ho_Chi_Minh',
  utcOffsetHours: 7,
  month: 12,
  fromDay: 1,
  throughDay: 26,
  defaultMode: 'auto' as SeasonThemeMode,
} as const;

/**
 * Deterministic initial SSR/hydration theme constant.
 * Never reads Date/window/localStorage during initial render so Server and Client match 100%.
 * Real preference + Asia/Ho_Chi_Minh clock are synced right after hydration in useEffect.
 */
export const INITIAL_SSR_THEME: ResolvedTheme = 'noel';

/**
 * Resolves active seasonal theme using exact Asia/Ho_Chi_Minh (UTC+7) calendar boundaries:
 * - Dec 1 00:00:00 +07 (= Nov 30 17:00:00Z) through Dec 26 23:59:59 +07 (= Dec 26 16:59:59Z) -> 'noel'
 * - Outside that window -> 'classic'
 * - Manual 'classic' or 'noel' ALWAYS overrides the calendar window.
 */
export function resolveSeasonalTheme(
  mode: SeasonThemeMode,
  nowUtcIso?: string
): ResolvedTheme {
  if (mode === 'classic') return 'classic';
  if (mode === 'noel') return 'noel';

  const ms = nowUtcIso ? Date.parse(nowUtcIso) : Date.now();
  if (!Number.isFinite(ms)) return 'classic';

  // Shift UTC ms by +7h (Vietnam has no DST) and inspect UTC calendar fields
  const vnDate = new Date(ms + SEASON_CONFIG.utcOffsetHours * 3600 * 1000);
  const vnMonth = vnDate.getUTCMonth() + 1; // 1..12
  const vnDay = vnDate.getUTCDate(); // 1..31

  if (
    vnMonth === SEASON_CONFIG.month &&
    vnDay >= SEASON_CONFIG.fromDay &&
    vnDay <= SEASON_CONFIG.throughDay
  ) {
    return 'noel';
  }
  return 'classic';
}

export interface SeasonalPalette {
  id: ResolvedTheme;
  page: string;
  surface: string;
  surfaceTint: string;
  surfaceMuted: string;
  ink: string;
  muted: string;
  line: string;
  primary: string;
  primaryDark: string;
  primaryLight: string;
  onPrimary: string;
  heroSurface: string;
  heroInk: string;
  heroGold: string;
  heroAction: string;
  onHeroAction: string;
  saved: string;
  savedBg: string;
  ai: string;
  aiBg: string;
  focusOnLight: string;
  focusOnDark: string;
  chipInactive: string;
  chipActive: string;
  cardStageBg: string;
  warmBannerBg: string;
  warmBannerBorder: string;
}

export const NOEL_PALETTE: SeasonalPalette = {
  id: 'noel',
  page: '#FCFAF5',
  surface: '#FFFFFF',
  surfaceTint: '#F5F2EB',
  surfaceMuted: '#F2EFE8',
  ink: '#152F28',
  muted: '#52695E',
  line: '#E2DED4',
  primary: '#093E33',
  primaryDark: '#062C24',
  primaryLight: '#E7F1ED',
  onPrimary: '#FFFFFF',
  heroSurface: '#002017',
  heroInk: '#FFFBF2',
  heroGold: '#EDCE93',
  heroAction: '#FFF6DF',
  onHeroAction: '#093E33',
  saved: '#A52638',
  savedBg: '#FBECEE',
  ai: '#5045AE',
  aiBg: '#EFEEFA',
  focusOnLight: '#095A45',
  focusOnDark: '#FFF6DF',
  chipInactive: '#FFFFFF',
  chipActive: '#093E33',
  cardStageBg: '#F3F1EC',
  warmBannerBg: '#F4ECDA',
  warmBannerBorder: '#E5D5B5',
};

export const CLASSIC_PALETTE: SeasonalPalette = {
  id: 'classic',
  page: '#F5F7FB',
  surface: '#FFFFFF',
  surfaceTint: '#F8FAFC',
  surfaceMuted: '#EEF2F7',
  ink: '#0F172A',
  muted: '#526077',
  line: '#E2E8F0',
  primary: '#4F46E5',
  primaryDark: '#3730A3',
  primaryLight: '#EEF2FF',
  onPrimary: '#FFFFFF',
  heroSurface: '#0F172A',
  heroInk: '#F8FAFC',
  heroGold: '#C7D2FE',
  heroAction: '#FFFFFF',
  onHeroAction: '#3730A3',
  saved: '#E11D48',
  savedBg: '#FFF1F2',
  ai: '#5045AE',
  aiBg: '#EEF2FF',
  focusOnLight: '#4F46E5',
  focusOnDark: '#FFFFFF',
  chipInactive: '#FFFFFF',
  chipActive: '#0F172A',
  cardStageBg: '#F1F5F9',
  warmBannerBg: '#EEF2FF',
  warmBannerBorder: '#C7D2FE',
};

export function getSeasonalPalette(theme: ResolvedTheme): SeasonalPalette {
  return theme === 'noel' ? NOEL_PALETTE : CLASSIC_PALETTE;
}

export const NOEL_MOTION_MS = {
  press: 130,
  transition: 210,
  giftOpen: 420,
  heroSparkle: 2400,
  reducedMotion: 0,
} as const;
