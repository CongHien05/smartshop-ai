// Account-scoped local device preferences: Wishlist, Recently Viewed, Pulse Video Likes/Pins/Positions, and dormant Seasonal Theme.
// Strictly client-side local storage (never claims cloud sync) and isolated per account scope.

const STORAGE_PREFIX = 'smartshop.v8.local.';
export const LOCAL_PREFS_EVENT = 'smartshop:local-prefs-updated';

export type SeasonalThemeMode = 'classic' | 'noel';

export interface VideoBookmark {
  videoId: string;
  seconds: number;
  label: string;
  createdAt: string;
}

export interface ScopedLocalState {
  wishlistIds: string[];
  recentlyViewedIds: string[];
  comparisonIds: string[];
  likedVideoIds: string[];
  videoBookmarks: VideoBookmark[];
  videoPositions: Record<string, number>;
  seasonalTheme: SeasonalThemeMode;
}

const DEFAULT_STATE: ScopedLocalState = {
  wishlistIds: [],
  recentlyViewedIds: [],
  comparisonIds: [],
  likedVideoIds: [],
  videoBookmarks: [],
  videoPositions: {},
  seasonalTheme: 'classic',
};

function storageKey(scope: string): string {
  const safeScope = (scope || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${STORAGE_PREFIX}${safeScope}`;
}

function notifyChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LOCAL_PREFS_EVENT));
  }
}

export function readScopedLocalState(scope: string): ScopedLocalState {
  if (typeof window === 'undefined') return { ...DEFAULT_STATE };
  try {
    const raw = window.localStorage.getItem(storageKey(scope));
    if (!raw) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(raw) as Partial<ScopedLocalState>;
    return {
      wishlistIds: Array.isArray(parsed.wishlistIds) ? parsed.wishlistIds.filter((x): x is string => typeof x === 'string') : [],
      recentlyViewedIds: Array.isArray(parsed.recentlyViewedIds) ? parsed.recentlyViewedIds.filter((x): x is string => typeof x === 'string').slice(0, 10) : [],
      comparisonIds: Array.isArray(parsed.comparisonIds) ? parsed.comparisonIds.filter((x): x is string => typeof x === 'string').slice(0, 4) : [],
      likedVideoIds: Array.isArray(parsed.likedVideoIds) ? parsed.likedVideoIds.filter((x): x is string => typeof x === 'string') : [],
      videoBookmarks: Array.isArray(parsed.videoBookmarks) ? parsed.videoBookmarks.slice(0, 30) : [],
      videoPositions: parsed.videoPositions && typeof parsed.videoPositions === 'object' ? parsed.videoPositions : {},
      seasonalTheme: parsed.seasonalTheme === 'noel' ? 'noel' : 'classic',
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

function writeScopedLocalState(scope: string, state: ScopedLocalState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(scope), JSON.stringify(state));
    notifyChange();
  } catch {
    // Ignore storage quota errors safely
  }
}

export function toggleWishlistItem(scope: string, productId: string): { saved: boolean; ids: string[] } {
  const state = readScopedLocalState(scope);
  const exists = state.wishlistIds.includes(productId);
  const nextIds = exists
    ? state.wishlistIds.filter((id) => id !== productId)
    : [productId, ...state.wishlistIds].slice(0, 50);
  writeScopedLocalState(scope, { ...state, wishlistIds: nextIds });
  return { saved: !exists, ids: nextIds };
}

export function recordRecentlyViewed(scope: string, productId: string): string[] {
  if (!productId) return [];
  const state = readScopedLocalState(scope);
  const nextIds = [productId, ...state.recentlyViewedIds.filter((id) => id !== productId)].slice(0, 10);
  writeScopedLocalState(scope, { ...state, recentlyViewedIds: nextIds });
  return nextIds;
}

export function clearRecentlyViewed(scope: string): void {
  const state = readScopedLocalState(scope);
  writeScopedLocalState(scope, { ...state, recentlyViewedIds: [] });
}

export function toggleLikedVideo(scope: string, videoId: string, forceLike?: boolean): boolean {
  const state = readScopedLocalState(scope);
  const exists = state.likedVideoIds.includes(videoId);
  const nextLiked = forceLike !== undefined ? forceLike : !exists;
  if (nextLiked === exists) return nextLiked;
  const nextIds = nextLiked
    ? [videoId, ...state.likedVideoIds].slice(0, 100)
    : state.likedVideoIds.filter((id) => id !== videoId);
  writeScopedLocalState(scope, { ...state, likedVideoIds: nextIds });
  return nextLiked;
}

export function addVideoBookmark(scope: string, videoId: string, seconds: number, label: string): VideoBookmark[] {
  const state = readScopedLocalState(scope);
  const rounded = Math.max(0, Math.floor(seconds));
  const next: VideoBookmark = {
    videoId,
    seconds: rounded,
    label: label.trim() || `Khoảnh khắc ${rounded}s`,
    createdAt: new Date().toISOString(),
  };
  const filtered = state.videoBookmarks.filter(
    (b) => !(b.videoId === videoId && Math.abs(b.seconds - rounded) <= 1)
  );
  const updated = [next, ...filtered].slice(0, 30);
  writeScopedLocalState(scope, { ...state, videoBookmarks: updated });
  return updated;
}

export function removeVideoBookmark(scope: string, videoId: string, seconds: number): VideoBookmark[] {
  const state = readScopedLocalState(scope);
  const updated = state.videoBookmarks.filter(
    (b) => !(b.videoId === videoId && b.seconds === seconds)
  );
  writeScopedLocalState(scope, { ...state, videoBookmarks: updated });
  return updated;
}

export function saveVideoPosition(scope: string, videoId: string, seconds: number): void {
  if (!videoId || !Number.isFinite(seconds) || seconds < 0) return;
  const state = readScopedLocalState(scope);
  const nextPositions = { ...state.videoPositions, [videoId]: Math.floor(seconds * 10) / 10 };
  writeScopedLocalState(scope, { ...state, videoPositions: nextPositions });
}

export function getSavedVideoPosition(scope: string, videoId: string): number {
  const state = readScopedLocalState(scope);
  const pos = state.videoPositions[videoId];
  return typeof pos === 'number' && Number.isFinite(pos) && pos > 0 ? pos : 0;
}

export function toggleScopedComparison(
  scope: string,
  productId: string
): { added: boolean; limitReached: boolean; ids: string[] } {
  const state = readScopedLocalState(scope);
  if (state.comparisonIds.includes(productId)) {
    const nextIds = state.comparisonIds.filter((id) => id !== productId);
    writeScopedLocalState(scope, { ...state, comparisonIds: nextIds });
    return { added: false, limitReached: false, ids: nextIds };
  }
  if (state.comparisonIds.length >= 4) {
    return { added: false, limitReached: true, ids: state.comparisonIds };
  }
  const nextIds = [...state.comparisonIds, productId];
  writeScopedLocalState(scope, { ...state, comparisonIds: nextIds });
  return { added: true, limitReached: false, ids: nextIds };
}

export function setScopedComparisonIds(scope: string, ids: string[]): string[] {
  const state = readScopedLocalState(scope);
  const nextIds = Array.from(new Set(ids)).slice(0, 4);
  writeScopedLocalState(scope, { ...state, comparisonIds: nextIds });
  return nextIds;
}

export function setSeasonalTheme(scope: string, mode: SeasonalThemeMode): void {
  const state = readScopedLocalState(scope);
  writeScopedLocalState(scope, { ...state, seasonalTheme: mode });
}
