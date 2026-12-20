// ============================================================
// SEASONAL THEME ENGINE (Asia/Ho_Chi_Minh Dec 1..26 Auto + Manual Override)
// Pure TypeScript (zero DOM imports) — hydration-safe & unit-testable.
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

export function resolveSeasonalTheme(
  mode: SeasonThemeMode,
  nowUtcIso?: string
): ResolvedTheme {
  if (mode === 'classic') return 'classic';
  if (mode === 'noel') return 'noel';

  const ms = nowUtcIso ? Date.parse(nowUtcIso) : Date.now();
  if (!Number.isFinite(ms)) return 'classic';

  const vnDate = new Date(ms + SEASON_CONFIG.utcOffsetHours * 3600 * 1000);
  const vnMonth = vnDate.getUTCMonth() + 1;
  const vnDay = vnDate.getUTCDate();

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
  ink: string;
  muted: string;
  line: string;
  primary: string;
  primaryDark: string;
  primaryLight: string;
  heroSurface: string;
  heroInk: string;
  heroGold: string;
  heroAction: string;
  onHeroAction: string;
  saved: string;
  savedBg: string;
  ai: string;
  aiBg: string;
  cardStageBg: string;
}

export const NOEL_PALETTE: SeasonalPalette = {
  id: 'noel',
  page: '#FCFAF5',
  surface: '#FFFFFF',
  surfaceTint: '#F5F2EB',
  ink: '#152F28',
  muted: '#52695E',
  line: '#E2DED4',
  primary: '#093E33',
  primaryDark: '#062C24',
  primaryLight: '#E7F1ED',
  heroSurface: '#002017',
  heroInk: '#FFFBF2',
  heroGold: '#EDCE93',
  heroAction: '#FFF6DF',
  onHeroAction: '#093E33',
  saved: '#A52638',
  savedBg: '#FBECEE',
  ai: '#5045AE',
  aiBg: '#EFEEFA',
  cardStageBg: '#F3F1EC',
};

export const CLASSIC_PALETTE: SeasonalPalette = {
  id: 'classic',
  page: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceTint: '#F1F5F9',
  ink: '#0F172A',
  muted: '#64748B',
  line: '#E2E8F0',
  primary: '#4F46E5',
  primaryDark: '#3730A3',
  primaryLight: '#EEF2FF',
  heroSurface: '#1E1B4B',
  heroInk: '#F8FAFC',
  heroGold: '#C7D2FE',
  heroAction: '#FFFFFF',
  onHeroAction: '#3730A3',
  saved: '#E11D48',
  savedBg: '#FFF1F2',
  ai: '#5045AE',
  aiBg: '#EEF2FF',
  cardStageBg: '#F1F5F9',
};

export function getSeasonalPalette(theme: ResolvedTheme): SeasonalPalette {
  return theme === 'noel' ? NOEL_PALETTE : CLASSIC_PALETTE;
}
