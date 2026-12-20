// ============================================================
// CROSS-PLATFORM NOEL PERSISTENT STORAGE (Web localStorage + Native SecureStore)
// - Sanitizes all keys strictly to [a-zA-Z0-9._-] required by expo-secure-store
// - Handles corrupt JSON, restricted storage, and async hydration races safely
// - Supports Theme, Effects, Wishlist, Gift Box, and Recently Viewed (max 10)
// ============================================================

import type { SeasonThemeMode } from './theme-season';
import type { GiftInterestId, GiftRecipientId } from './gift-engine';

export interface KeyValuePersistenceAdapter {
  getItem: (key: string) => Promise<{ ok: boolean; value: string | null }>;
  setItem: (key: string, value: string) => Promise<boolean>;
  removeItem: (key: string) => Promise<boolean>;
}

/**
 * expo-secure-store only allows alphanumeric characters, '.', '-', and '_'.
 * Never use colons (':') in Native SecureStore keys!
 */
export function sanitizeStorageKey(rawKey: string): string {
  const cleaned = rawKey.replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned.length > 0 ? cleaned : 'smartshop_default';
}

export function buildThemeStorageKey(): string {
  return 'smartshop.noel.theme.v1';
}

export function buildScopedWishlistKey(mode: 'demo' | 'real', userScope: string): string {
  return sanitizeStorageKey(`smartshop.noel.wishlist.v1.${mode}.${userScope || 'guest'}`);
}

export function buildScopedGiftBoxKey(mode: 'demo' | 'real', userScope: string): string {
  return sanitizeStorageKey(`smartshop.noel.giftbox.v1.${mode}.${userScope || 'guest'}`);
}

export function buildScopedRecentlyViewedKey(mode: 'demo' | 'real', userScope: string): string {
  return sanitizeStorageKey(`smartshop.noel.recent.v1.${mode}.${userScope || 'guest'}`);
}

export interface StoredThemePreference {
  mode: SeasonThemeMode;
  festiveEffects: boolean;
}

export function parseStoredThemePreference(raw: string | null | undefined): StoredThemePreference {
  const fallback: StoredThemePreference = { mode: 'auto', festiveEffects: true };
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredThemePreference>;
    const mode: SeasonThemeMode =
      parsed.mode === 'auto' || parsed.mode === 'classic' || parsed.mode === 'noel'
        ? parsed.mode
        : 'auto';
    const festiveEffects =
      typeof parsed.festiveEffects === 'boolean' ? parsed.festiveEffects : true;
    return { mode, festiveEffects };
  } catch {
    return fallback;
  }
}

export interface StoredGiftBoxPayload {
  title: string;
  recipient: GiftRecipientId;
  interests: GiftInterestId[];
  budgetVnd: number | null;
  productIds: string[];
  priceSnapshot: Record<string, number>;
}

const VALID_RECIPIENTS = new Set<string>(['friends', 'family', 'colleague', 'self']);
const VALID_INTERESTS = new Set<string>(['music', 'fashion', 'tech', 'sport', 'study', 'explore']);

export function parseStoredGiftBoxPayload(
  raw: string | null | undefined,
  fallback: StoredGiftBoxPayload
): StoredGiftBoxPayload {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredGiftBoxPayload>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.productIds)) {
      return fallback;
    }
    const productIds = Array.from(
      new Set(
        parsed.productIds
          .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
          .map((id) => id.trim())
      )
    ).slice(0, 3);

    const recipient: GiftRecipientId =
      typeof parsed.recipient === 'string' && VALID_RECIPIENTS.has(parsed.recipient)
        ? (parsed.recipient as GiftRecipientId)
        : fallback.recipient;

    const interests: GiftInterestId[] = Array.isArray(parsed.interests)
      ? (parsed.interests.filter(
          (i): i is GiftInterestId => typeof i === 'string' && VALID_INTERESTS.has(i)
        ) as GiftInterestId[])
      : fallback.interests;

    const budgetVnd =
      parsed.budgetVnd === null
        ? null
        : typeof parsed.budgetVnd === 'number' &&
            Number.isSafeInteger(parsed.budgetVnd) &&
            parsed.budgetVnd > 0
          ? parsed.budgetVnd
          : fallback.budgetVnd;

    const priceSnapshot: Record<string, number> = {};
    if (parsed.priceSnapshot && typeof parsed.priceSnapshot === 'object') {
      for (const [k, v] of Object.entries(parsed.priceSnapshot)) {
        if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
          priceSnapshot[k] = v;
        }
      }
    }

    return {
      title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title : fallback.title,
      recipient,
      interests: interests.length > 0 ? interests : ['explore'],
      budgetVnd,
      productIds,
      priceSnapshot,
    };
  } catch {
    return fallback;
  }
}

export const MAX_RECENTLY_VIEWED = 10;

export function pushRecentlyViewedId(
  currentIds: string[],
  productId: string,
  maxItems = MAX_RECENTLY_VIEWED
): string[] {
  const clean = productId.trim();
  if (!clean) return currentIds;
  const deduped = [clean, ...currentIds.filter((id) => id !== clean)];
  return deduped.slice(0, maxItems);
}

/**
 * In-memory adapter used in unit tests and fallback environments.
 */
export function createMemoryPersistenceAdapter(
  initial: Record<string, string> = {}
): KeyValuePersistenceAdapter & { dump: () => Record<string, string> } {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    async getItem(key: string) {
      const safe = sanitizeStorageKey(key);
      return { ok: true, value: store.has(safe) ? (store.get(safe) ?? null) : null };
    },
    async setItem(key: string, value: string) {
      store.set(sanitizeStorageKey(key), value);
      return true;
    },
    async removeItem(key: string) {
      store.delete(sanitizeStorageKey(key));
      return true;
    },
    dump() {
      return Object.fromEntries(store.entries());
    },
  };
}
