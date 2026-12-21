import { Platform } from 'react-native';
import { getSecureValue, saveSecureValue } from '@/lib/api/secure-storage';

export type SeasonalThemeMode = 'classic' | 'noel';

export interface MobileVideoBookmark {
  videoId: string;
  timestampSec: number;
  label: string;
  createdAt: string;
}

export interface LocalDevicePrefs {
  wishlistIds: string[];
  recentlyViewedIds: string[];
  likedVideoIds: string[];
  videoBookmarks: MobileVideoBookmark[];
  seasonalTheme: SeasonalThemeMode;
}

export const DEFAULT_LOCAL_DEVICE_PREFS: LocalDevicePrefs = {
  wishlistIds: [],
  recentlyViewedIds: [],
  likedVideoIds: [],
  videoBookmarks: [],
  seasonalTheme: 'classic',
};

const STORAGE_PREFIX = 'smartshop_mobile_prefs_v8_';

function makeKey(ownerScope: string): string {
  const safeScope = ownerScope.replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${STORAGE_PREFIX}${safeScope}`;
}

function sanitizePrefs(raw: unknown): LocalDevicePrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_LOCAL_DEVICE_PREFS };
  const obj = raw as Record<string, unknown>;
  const strArr = (v: unknown, max: number) =>
    Array.isArray(v)
      ? Array.from(new Set(v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0))).slice(0, max)
      : [];

  const bookmarks = Array.isArray(obj.videoBookmarks)
    ? obj.videoBookmarks
        .filter(
          (b): b is MobileVideoBookmark =>
            Boolean(b) &&
            typeof b === 'object' &&
            typeof (b as MobileVideoBookmark).videoId === 'string' &&
            typeof (b as MobileVideoBookmark).timestampSec === 'number'
        )
        .slice(0, 30)
    : [];

  return {
    wishlistIds: strArr(obj.wishlistIds, 50),
    recentlyViewedIds: strArr(obj.recentlyViewedIds, 10),
    likedVideoIds: strArr(obj.likedVideoIds, 100),
    videoBookmarks: bookmarks,
    seasonalTheme: obj.seasonalTheme === 'noel' ? 'noel' : 'classic',
  };
}

export async function loadLocalDevicePrefs(ownerScope: string): Promise<LocalDevicePrefs> {
  const key = makeKey(ownerScope);
  try {
    let raw: string | null = null;
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        raw = window.localStorage.getItem(key);
      }
    } else {
      raw = await getSecureValue(key);
    }
    if (!raw) return { ...DEFAULT_LOCAL_DEVICE_PREFS };
    return sanitizePrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_LOCAL_DEVICE_PREFS };
  }
}

export async function saveLocalDevicePrefs(
  ownerScope: string,
  prefs: LocalDevicePrefs
): Promise<void> {
  const key = makeKey(ownerScope);
  try {
    const serialized = JSON.stringify(prefs);
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, serialized);
      }
      return;
    }
    await saveSecureValue(key, serialized);
  } catch {
    // Non-critical device preference persistence failure
  }
}
