// ============================================================
// NOEL SEASONAL THEME, WISHLIST, GIFT BOX, RECENTLY VIEWED & PRIVATE CARD STORE
// - Strictly decoupled from high-frequency video playback ticks
// - Hydration-safe SSR: never reads window/localStorage/SecureStore/Date during render
// - Native persistent storage via expo-secure-store (sanitized keys) + Web localStorage
// - Hydration gate prevents overwriting saved preferences before async restore completes
// - Strict Demo vs Real mode separation via isRealModeConfigured() (no hardcoded 'demo')
// - Price snapshot discipline: changing product B never confirms a pending price change on A
// - Card draft kept strictly in memory (never logged, persisted, or uploaded)
// ============================================================

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { useAppStore } from '@/features/store/app-store';
import { isRealModeConfigured } from '@/lib/api/routing';
import { parseVndInteger } from '@/lib/commerce/cart-logic';
import type { ProductDetail } from '@/lib/types';
import {
  INITIAL_SSR_THEME,
  getSeasonalPalette,
  resolveSeasonalTheme,
  type ResolvedTheme,
  type SeasonThemeMode,
  type SeasonalPalette,
} from './theme-season';
import {
  CARD_GREETING_SUGGESTIONS,
  CARD_LIMITS,
  parseStoredIdList,
  sliceGraphemes,
  suggestGiftBox,
  swapOneGiftBoxItem,
  type CardTemplateId,
  type GiftInterestId,
  type GiftRecipientId,
} from './gift-engine';
import {
  buildScopedGiftBoxKey,
  buildScopedRecentlyViewedKey,
  buildScopedWishlistKey,
  buildThemeStorageKey,
  parseStoredGiftBoxPayload,
  parseStoredThemePreference,
  pushRecentlyViewedId,
  type StoredGiftBoxPayload,
} from './noel-storage';
import {
  crossPlatformPersistence,
  triggerLightHaptic,
  triggerWarningHaptic,
} from './native-persistence';
import {
  executeGiftBoxBatchAdd,
  updatePriceSnapshotPreservingExisting,
  type GiftBoxBatchAddResult,
} from './gift-batch-add';

export interface GiftBoxState {
  title: string;
  recipient: GiftRecipientId;
  interests: GiftInterestId[];
  budgetVnd: number | null;
  productIds: string[];
  priceSnapshot: Record<string, number>;
  recentlySwappedOut: string[];
}

export interface GiftCardDraft {
  templateId: CardTemplateId;
  recipient: string;
  message: string;
  signature: string;
  userEditedMessage: boolean;
}

const DEFAULT_CARD_DRAFT: GiftCardDraft = {
  templateId: 'pine',
  recipient: 'An',
  message: CARD_GREETING_SUGGESTIONS.friends[0],
  signature: 'Khánh',
  userEditedMessage: false,
};

const DEMO_DEFAULT_GIFT_BOX: GiftBoxState = {
  title: 'Cho người mê nhạc',
  recipient: 'friends',
  interests: ['music'],
  budgetVnd: 800_000,
  productIds: ['prod-01', 'prod-09'],
  priceSnapshot: { 'prod-01': 449_000, 'prod-09': 299_000 },
  recentlySwappedOut: [],
};

const EMPTY_REAL_GIFT_BOX: GiftBoxState = {
  title: 'Hộp quà của bạn',
  recipient: 'friends',
  interests: ['explore'],
  budgetVnd: null,
  productIds: [],
  priceSnapshot: {},
  recentlySwappedOut: [],
};

function defaultGiftBoxForMode(mode: 'demo' | 'real'): GiftBoxState {
  return mode === 'demo' ? DEMO_DEFAULT_GIFT_BOX : EMPTY_REAL_GIFT_BOX;
}

interface NoelStoreValue {
  appMode: 'demo' | 'real';
  isDemoMode: boolean;
  hydrated: boolean;
  activeGiftCatalog: ProductDetail[];

  themeMode: SeasonThemeMode;
  activeTheme: ResolvedTheme;
  isNoel: boolean;
  palette: SeasonalPalette;
  festiveEffects: boolean;
  osReducedMotion: boolean;
  effectiveReducedMotion: boolean;
  storageNotice: string | null;

  setThemeMode: (mode: SeasonThemeMode) => void;
  setFestiveEffects: (enabled: boolean) => void;

  // Wishlist (separate from Compare!)
  wishlistIds: string[];
  isWishlisted: (productId: string) => boolean;
  toggleWishlist: (productId: string, productName?: string) => boolean;
  undoLastWishlistRemoval: () => void;
  lastRemovedWishlistId: string | null;

  // Recently Viewed (max 10, unique, clearable, scoped by mode + account)
  recentlyViewedIds: string[];
  recordRecentlyViewed: (productId: string) => void;
  clearRecentlyViewed: () => void;

  // Gift Box Builder (separate from Cart!)
  giftBox: GiftBoxState;
  canUndoGiftBox: boolean;
  applyGiftFinderSelection: (params: {
    recipient: GiftRecipientId;
    interests: GiftInterestId[];
    budgetVnd: number | null;
    productIds?: string[];
  }) => void;
  setGiftBoxBudget: (budgetVnd: number | null) => void;
  addProductToGiftBox: (productId: string) => { ok: boolean; message: string };
  removeFromGiftBox: (productId: string) => void;
  swapGiftBoxItem: (productId: string) => { ok: boolean; message: string };
  undoGiftBox: () => void;
  acknowledgeGiftBoxPriceSync: () => void;
  addGiftBoxItemsToCart: (onlyProductIds?: string[]) => GiftBoxBatchAddResult;

  // Private In-Memory Digital Card Draft
  cardDraft: GiftCardDraft;
  updateCardDraft: (patch: Partial<GiftCardDraft>) => void;
  applyCardSuggestion: (text: string) => void;
  resetCardDraft: () => void;
}

const NoelContext = createContext<NoelStoreValue | null>(null);

export function NoelProvider({ children }: { children: React.ReactNode }) {
  const { profile, catalogProducts, addToCart, showToast } = useAppStore();
  const userScope = profile?.id ?? 'guest';
  // True source of app mode — NEVER hardcoded 'demo'
  const appMode: 'demo' | 'real' = isRealModeConfigured() ? 'real' : 'demo';
  const isDemoMode = appMode === 'demo';
  // Real Mode NEVER silently falls back to Demo MOCK_PRODUCTS for Gift Finder / Gift Box!
  const activeGiftCatalog = useMemo<ProductDetail[]>(
    () => (isDemoMode ? catalogProducts : []),
    [isDemoMode, catalogProducts]
  );

  // Hydration-safe initial state (identical on SSR & Client initial render!)
  const [hydrated, setHydrated] = useState(false);
  const [themeMode, setThemeModeState] = useState<SeasonThemeMode>('auto');
  const [activeTheme, setActiveTheme] = useState<ResolvedTheme>(INITIAL_SSR_THEME);
  const [festiveEffects, setFestiveEffectsState] = useState<boolean>(true);
  const [osReducedMotion, setOsReducedMotion] = useState<boolean>(false);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);

  const [wishlistIds, setWishlistIds] = useState<string[]>(() => (isDemoMode ? ['prod-05'] : []));
  const [lastRemovedWishlistId, setLastRemovedWishlistId] = useState<string | null>(null);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>([]);

  const [giftBox, setGiftBox] = useState<GiftBoxState>(() => defaultGiftBoxForMode(appMode));
  const [giftBoxUndoStack, setGiftBoxUndoStack] = useState<GiftBoxState[]>([]);

  // Card draft stays strictly in memory, wiped on account/mode change
  const [cardDraft, setCardDraft] = useState<GiftCardDraft>(DEFAULT_CARD_DRAFT);

  const scopeKey = `${appMode}:${userScope}`;
  const prevScopeRef = useRef(scopeKey);
  const hydratedThemeRef = useRef(false);
  const hydratedScopeRef = useRef<string | null>(null);
  const scopeLoadSeqRef = useRef(0);
  const addBoxLockRef = useRef(false);

  const effectiveReducedMotion = osReducedMotion || !festiveEffects;

  // 1. Hydrate theme preference & OS reduced motion asynchronously AFTER mount
  useEffect(() => {
    let active = true;

    void crossPlatformPersistence.getItem(buildThemeStorageKey()).then((stored) => {
      if (!active) return;
      hydratedThemeRef.current = true;
      if (!stored.ok) {
        setStorageNotice('Chỉ lưu trong phiên này (bộ nhớ cục bộ bị hạn chế).');
      }
      const parsed = parseStoredThemePreference(stored.value);
      setThemeModeState(parsed.mode);
      setFestiveEffectsState(parsed.festiveEffects);
      setActiveTheme(resolveSeasonalTheme(parsed.mode, new Date().toISOString()));
    });

    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      queueMicrotask(() => {
        if (active) setOsReducedMotion(mq.matches);
      });
      const listener = (e: MediaQueryListEvent) => setOsReducedMotion(e.matches);
      mq.addEventListener?.('change', listener);
      return () => {
        active = false;
        mq.removeEventListener?.('change', listener);
      };
    }

    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setOsReducedMotion(Boolean(enabled));
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      setOsReducedMotion(Boolean(enabled));
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  // 2. Async scoped hydration for Wishlist, Gift Box & Recently Viewed with stale-read protection
  useEffect(() => {
    let active = true;
    const reqSeq = ++scopeLoadSeqRef.current;
    const scopeChanged = prevScopeRef.current !== scopeKey;
    if (scopeChanged) {
      prevScopeRef.current = scopeKey;
      hydratedScopeRef.current = null;
    }

    const wKey = buildScopedWishlistKey(appMode, userScope);
    const bKey = buildScopedGiftBoxKey(appMode, userScope);
    const rKey = buildScopedRecentlyViewedKey(appMode, userScope);
    const fallbackBox = defaultGiftBoxForMode(appMode);

    void Promise.all([
      crossPlatformPersistence.getItem(wKey),
      crossPlatformPersistence.getItem(bKey),
      crossPlatformPersistence.getItem(rKey),
    ]).then(([wStored, bStored, rStored]) => {
      if (!active || scopeLoadSeqRef.current !== reqSeq) return;

      if (!wStored.ok || !bStored.ok || !rStored.ok) {
        setStorageNotice('Một phần bộ nhớ cục bộ bị hạn chế — dữ liệu chỉ lưu trong phiên này.');
      }

      const nextWishlist =
        wStored.value !== null
          ? parseStoredIdList(wStored.value)
          : isDemoMode && userScope === 'guest'
            ? ['prod-05']
            : [];

      const parsedBoxPayload = parseStoredGiftBoxPayload(bStored.value, {
        title: fallbackBox.title,
        recipient: fallbackBox.recipient,
        interests: fallbackBox.interests,
        budgetVnd: fallbackBox.budgetVnd,
        productIds: fallbackBox.productIds,
        priceSnapshot: fallbackBox.priceSnapshot,
      });

      // Real Mode safety: never hydrate leftover Demo product IDs in Real Mode
      const nextBox: GiftBoxState = isDemoMode
        ? { ...parsedBoxPayload, recentlySwappedOut: [] }
        : {
            ...parsedBoxPayload,
            productIds: parsedBoxPayload.productIds.filter((id) => !id.startsWith('prod-')),
            recentlySwappedOut: [],
          };

      const nextRecent =
        rStored.value !== null ? parseStoredIdList(rStored.value, 10) : [];

      if (scopeChanged) {
        setCardDraft(DEFAULT_CARD_DRAFT);
        setLastRemovedWishlistId(null);
        setGiftBoxUndoStack([]);
      }
      setWishlistIds(nextWishlist);
      setGiftBox(nextBox);
      setRecentlyViewedIds((prev) => {
        const merged = scopeChanged
          ? nextRecent
          : Array.from(new Set([...prev, ...nextRecent])).slice(0, 10);
        if (!scopeChanged && prev.length > 0) {
          void crossPlatformPersistence.setItem(rKey, JSON.stringify(merged));
        }
        return merged;
      });
      hydratedScopeRef.current = scopeKey;
      setHydrated(true);
    });

    return () => {
      active = false;
    };
  }, [appMode, isDemoMode, scopeKey, userScope]);

  const persistTheme = useCallback((mode: SeasonThemeMode, effects: boolean) => {
    if (!hydratedThemeRef.current) return;
    void crossPlatformPersistence
      .setItem(buildThemeStorageKey(), JSON.stringify({ mode, festiveEffects: effects }))
      .then((ok) => {
        if (!ok) setStorageNotice('Chỉ lưu giao diện trong phiên này.');
      });
  }, []);

  const persistGiftBox = useCallback(
    (box: GiftBoxState) => {
      if (hydratedScopeRef.current !== scopeKey) return;
      const payload: StoredGiftBoxPayload = {
        title: box.title,
        recipient: box.recipient,
        interests: box.interests,
        budgetVnd: box.budgetVnd,
        productIds: box.productIds,
        priceSnapshot: box.priceSnapshot,
      };
      void crossPlatformPersistence.setItem(
        buildScopedGiftBoxKey(appMode, userScope),
        JSON.stringify(payload)
      );
    },
    [appMode, scopeKey, userScope]
  );

  const persistWishlist = useCallback(
    (ids: string[]) => {
      if (hydratedScopeRef.current !== scopeKey) return;
      void crossPlatformPersistence
        .setItem(buildScopedWishlistKey(appMode, userScope), JSON.stringify(ids))
        .then((ok) => {
          if (!ok) setStorageNotice('Danh sách đã lưu chỉ giữ trong phiên này.');
        });
    },
    [appMode, scopeKey, userScope]
  );

  const persistRecentlyViewed = useCallback(
    (ids: string[]) => {
      if (hydratedScopeRef.current !== scopeKey) return;
      void crossPlatformPersistence.setItem(
        buildScopedRecentlyViewedKey(appMode, userScope),
        JSON.stringify(ids)
      );
    },
    [appMode, scopeKey, userScope]
  );

  const setThemeMode = useCallback(
    (mode: SeasonThemeMode) => {
      hydratedThemeRef.current = true;
      setThemeModeState(mode);
      const resolved = resolveSeasonalTheme(mode, new Date().toISOString());
      setActiveTheme(resolved);
      persistTheme(mode, festiveEffects);
      triggerLightHaptic(effectiveReducedMotion);
      const label =
        mode === 'noel' ? 'Giáng sinh' : mode === 'classic' ? 'Giao diện thường' : 'Tự động theo mùa';
      showToast(`Đã chuyển giao diện: ${label}`, 'info');
    },
    [effectiveReducedMotion, festiveEffects, persistTheme, showToast]
  );

  const setFestiveEffects = useCallback(
    (enabled: boolean) => {
      hydratedThemeRef.current = true;
      setFestiveEffectsState(enabled);
      persistTheme(themeMode, enabled);
      showToast(enabled ? 'Đã bật hiệu ứng lễ hội nhẹ' : 'Đã tắt hiệu ứng lễ hội', 'info');
    },
    [persistTheme, showToast, themeMode]
  );

  const isWishlisted = useCallback(
    (productId: string) => wishlistIds.includes(productId),
    [wishlistIds]
  );

  const toggleWishlist = useCallback(
    (productId: string, productName?: string) => {
      let added = false;
      setWishlistIds((prev) => {
        const exists = prev.includes(productId);
        let next: string[];
        if (exists) {
          added = false;
          next = prev.filter((id) => id !== productId);
          setLastRemovedWishlistId(productId);
        } else {
          added = true;
          next = [productId, ...prev].slice(0, 50);
          setLastRemovedWishlistId(null);
        }
        persistWishlist(next);
        return next;
      });
      triggerLightHaptic(effectiveReducedMotion);
      showToast(
        added
          ? `Đã lưu ${productName ?? 'sản phẩm'} vào Đã lưu`
          : `Đã bỏ lưu ${productName ?? 'sản phẩm'} (có thể hoàn tác)`,
        added ? 'success' : 'info'
      );
      return added;
    },
    [effectiveReducedMotion, persistWishlist, showToast]
  );

  const undoLastWishlistRemoval = useCallback(() => {
    if (!lastRemovedWishlistId) return;
    const restoreId = lastRemovedWishlistId;
    setWishlistIds((prev) => {
      if (prev.includes(restoreId)) return prev;
      const next = [restoreId, ...prev].slice(0, 50);
      persistWishlist(next);
      return next;
    });
    setLastRemovedWishlistId(null);
    triggerLightHaptic(effectiveReducedMotion);
    showToast('Đã hoàn tác lưu sản phẩm', 'success');
  }, [effectiveReducedMotion, lastRemovedWishlistId, persistWishlist, showToast]);

  const recordRecentlyViewed = useCallback(
    (productId: string) => {
      if (!productId || !productId.trim()) return;
      setRecentlyViewedIds((prev) => {
        const next = pushRecentlyViewedId(prev, productId, 10);
        if (next.length === prev.length && next[0] === prev[0]) return prev;
        persistRecentlyViewed(next);
        return next;
      });
    },
    [persistRecentlyViewed]
  );

  const clearRecentlyViewed = useCallback(() => {
    setRecentlyViewedIds([]);
    if (hydratedScopeRef.current === scopeKey) {
      void crossPlatformPersistence.removeItem(buildScopedRecentlyViewedKey(appMode, userScope));
    }
    showToast('Đã xóa lịch sử sản phẩm vừa xem', 'info');
  }, [appMode, scopeKey, showToast, userScope]);

  const buildFreshPriceSnapshot = useCallback(
    (ids: string[]) => {
      const snap: Record<string, number> = {};
      for (const id of ids) {
        const p = activeGiftCatalog.find((x) => x.id === id);
        if (p) snap[id] = parseVndInteger(p.price_amount);
      }
      return snap;
    },
    [activeGiftCatalog]
  );

  const updateGiftBoxWithUndo = useCallback(
    (updater: (prev: GiftBoxState) => GiftBoxState) => {
      setGiftBox((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        setGiftBoxUndoStack((stack) => [prev, ...stack].slice(0, 8));
        persistGiftBox(next);
        return next;
      });
    },
    [persistGiftBox]
  );

  const applyGiftFinderSelection = useCallback(
    (params: {
      recipient: GiftRecipientId;
      interests: GiftInterestId[];
      budgetVnd: number | null;
      productIds?: string[];
    }) => {
      if (!isDemoMode && activeGiftCatalog.length === 0) {
        showToast('Chế độ Real API chưa có danh mục thật cho tính năng ghép hộp quà.', 'warning');
        return;
      }
      const suggestion = suggestGiftBox({
        products: activeGiftCatalog,
        interests: params.interests,
        budgetVnd: params.budgetVnd,
      });
      const chosenIds =
        params.productIds && params.productIds.length > 0
          ? Array.from(new Set(params.productIds)).slice(0, 3)
          : suggestion.productIds;
      updateGiftBoxWithUndo(() => ({
        title: suggestion.title,
        recipient: params.recipient,
        interests: params.interests.length > 0 ? params.interests : ['explore'],
        budgetVnd: params.budgetVnd,
        productIds: chosenIds,
        priceSnapshot: buildFreshPriceSnapshot(chosenIds),
        recentlySwappedOut: [],
      }));
    },
    [activeGiftCatalog, buildFreshPriceSnapshot, isDemoMode, showToast, updateGiftBoxWithUndo]
  );

  const setGiftBoxBudget = useCallback(
    (budgetVnd: number | null) => {
      updateGiftBoxWithUndo((prev) => ({
        ...prev,
        budgetVnd,
      }));
    },
    [updateGiftBoxWithUndo]
  );

  const addProductToGiftBox = useCallback(
    (productId: string) => {
      if (!isDemoMode && activeGiftCatalog.length === 0) {
        showToast('Chế độ Real API chưa hỗ trợ thêm sản phẩm Demo vào Hộp quà.', 'warning');
        return { ok: false, message: 'Chưa có danh mục Real API.' };
      }
      const prod = activeGiftCatalog.find((p) => p.id === productId);
      if (!prod || !prod.in_stock) {
        triggerWarningHaptic(effectiveReducedMotion);
        showToast('Sản phẩm tạm hết hàng hoặc không khả dụng.', 'warning');
        return { ok: false, message: 'Sản phẩm tạm hết hàng.' };
      }
      if (giftBox.productIds.includes(productId)) {
        showToast('Món này đã có sẵn trong Hộp quà.', 'info');
        return { ok: true, message: 'Đã có trong Hộp quà.' };
      }
      if (giftBox.productIds.length >= 3) {
        triggerWarningHaptic(effectiveReducedMotion);
        showToast('Hộp quà chứa tối đa 3 món khác nhau. Hãy đổi hoặc bỏ bớt 1 món.', 'warning');
        return { ok: false, message: 'Hộp quà tối đa 3 món.' };
      }
      // Preserve existing price snapshots for untouched items in the box!
      updateGiftBoxWithUndo((prev) => {
        const nextIds = [...prev.productIds, productId];
        return {
          ...prev,
          productIds: nextIds,
          priceSnapshot: updatePriceSnapshotPreservingExisting({
            prevSnapshot: prev.priceSnapshot,
            nextProductIds: nextIds,
            catalogProducts: activeGiftCatalog,
          }),
        };
      });
      triggerLightHaptic(effectiveReducedMotion);
      showToast(`Đã thêm ${prod.name} vào Hộp quà`, 'success');
      return { ok: true, message: `Đã thêm ${prod.name} vào Hộp quà.` };
    },
    [
      activeGiftCatalog,
      effectiveReducedMotion,
      giftBox.productIds,
      isDemoMode,
      showToast,
      updateGiftBoxWithUndo,
    ]
  );

  const removeFromGiftBox = useCallback(
    (productId: string) => {
      // Preserve existing price snapshots for remaining items!
      updateGiftBoxWithUndo((prev) => {
        const nextIds = prev.productIds.filter((id) => id !== productId);
        return {
          ...prev,
          productIds: nextIds,
          priceSnapshot: updatePriceSnapshotPreservingExisting({
            prevSnapshot: prev.priceSnapshot,
            nextProductIds: nextIds,
            catalogProducts: activeGiftCatalog,
          }),
        };
      });
      triggerLightHaptic(effectiveReducedMotion);
      showToast('Đã bỏ 1 món khỏi Hộp quà (bấm Hoàn tác nếu cần)', 'info');
    },
    [activeGiftCatalog, effectiveReducedMotion, showToast, updateGiftBoxWithUndo]
  );

  const swapGiftBoxItem = useCallback(
    (productId: string) => {
      const res = swapOneGiftBoxItem({
        currentIds: giftBox.productIds,
        replaceId: productId,
        products: activeGiftCatalog,
        interests: giftBox.interests,
        budgetVnd: giftBox.budgetVnd,
        recentlyRejectedIds: giftBox.recentlySwappedOut,
      });
      if (!res.ok) {
        triggerWarningHaptic(effectiveReducedMotion);
        showToast(res.reason, 'warning');
        return { ok: false, message: res.reason };
      }
      // CRITICAL: Preserve existing price snapshots for UNCHANGED items in the box!
      updateGiftBoxWithUndo((prev) => ({
        ...prev,
        productIds: res.nextIds,
        priceSnapshot: updatePriceSnapshotPreservingExisting({
          prevSnapshot: prev.priceSnapshot,
          nextProductIds: res.nextIds,
          catalogProducts: activeGiftCatalog,
        }),
        recentlySwappedOut: [...prev.recentlySwappedOut, productId].slice(-6),
      }));
      triggerLightHaptic(effectiveReducedMotion);
      showToast(res.reason, 'success');
      return { ok: true, message: res.reason };
    },
    [activeGiftCatalog, effectiveReducedMotion, giftBox, showToast, updateGiftBoxWithUndo]
  );

  const undoGiftBox = useCallback(() => {
    setGiftBoxUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const [latest, ...rest] = stack;
      setGiftBox(latest);
      persistGiftBox(latest);
      triggerLightHaptic(effectiveReducedMotion);
      showToast('Đã hoàn tác thay đổi Hộp quà', 'info');
      return rest;
    });
  }, [effectiveReducedMotion, persistGiftBox, showToast]);

  const acknowledgeGiftBoxPriceSync = useCallback(() => {
    setGiftBox((prev) => {
      const next = {
        ...prev,
        priceSnapshot: buildFreshPriceSnapshot(prev.productIds),
      };
      persistGiftBox(next);
      return next;
    });
  }, [buildFreshPriceSnapshot, persistGiftBox]);

  const addGiftBoxItemsToCart = useCallback(
    (onlyProductIds?: string[]): GiftBoxBatchAddResult => {
      if (addBoxLockRef.current) {
        return { status: 'empty', succeeded: [], failed: [] };
      }
      const boxProducts = giftBox.productIds
        .map((id) => activeGiftCatalog.find((p) => p.id === id))
        .filter((p): p is ProductDetail => Boolean(p));

      addBoxLockRef.current = true;
      const batch = executeGiftBoxBatchAdd({
        items: boxProducts,
        onlyProductIds,
        addItemFn: (prod, qty) => addToCart(prod, qty),
      });
      setTimeout(() => {
        addBoxLockRef.current = false;
      }, 350);

      if (batch.status === 'all_succeeded') {
        triggerLightHaptic(effectiveReducedMotion);
      } else if (batch.failed.length > 0) {
        triggerWarningHaptic(effectiveReducedMotion);
      }
      return batch;
    },
    [activeGiftCatalog, addToCart, effectiveReducedMotion, giftBox.productIds]
  );

  const updateCardDraft = useCallback((patch: Partial<GiftCardDraft>) => {
    setCardDraft((prev) => ({
      ...prev,
      ...patch,
      recipient:
        patch.recipient !== undefined
          ? sliceGraphemes(patch.recipient, CARD_LIMITS.recipient)
          : prev.recipient,
      message:
        patch.message !== undefined
          ? sliceGraphemes(patch.message, CARD_LIMITS.message)
          : prev.message,
      signature:
        patch.signature !== undefined
          ? sliceGraphemes(patch.signature, CARD_LIMITS.signature)
          : prev.signature,
    }));
  }, []);

  const applyCardSuggestion = useCallback((text: string) => {
    setCardDraft((prev) => ({
      ...prev,
      message: sliceGraphemes(text, CARD_LIMITS.message),
      userEditedMessage: false,
    }));
  }, []);

  const resetCardDraft = useCallback(() => {
    setCardDraft(DEFAULT_CARD_DRAFT);
  }, []);

  const palette = useMemo(() => getSeasonalPalette(activeTheme), [activeTheme]);

  const value = useMemo<NoelStoreValue>(
    () => ({
      appMode,
      isDemoMode,
      hydrated,
      activeGiftCatalog,
      themeMode,
      activeTheme,
      isNoel: activeTheme === 'noel',
      palette,
      festiveEffects,
      osReducedMotion,
      effectiveReducedMotion,
      storageNotice,
      setThemeMode,
      setFestiveEffects,
      wishlistIds,
      isWishlisted,
      toggleWishlist,
      undoLastWishlistRemoval,
      lastRemovedWishlistId,
      recentlyViewedIds,
      recordRecentlyViewed,
      clearRecentlyViewed,
      giftBox,
      canUndoGiftBox: giftBoxUndoStack.length > 0,
      applyGiftFinderSelection,
      setGiftBoxBudget,
      addProductToGiftBox,
      removeFromGiftBox,
      swapGiftBoxItem,
      undoGiftBox,
      acknowledgeGiftBoxPriceSync,
      addGiftBoxItemsToCart,
      cardDraft,
      updateCardDraft,
      applyCardSuggestion,
      resetCardDraft,
    }),
    [
      appMode,
      isDemoMode,
      hydrated,
      activeGiftCatalog,
      themeMode,
      activeTheme,
      palette,
      festiveEffects,
      osReducedMotion,
      effectiveReducedMotion,
      storageNotice,
      setThemeMode,
      setFestiveEffects,
      wishlistIds,
      isWishlisted,
      toggleWishlist,
      undoLastWishlistRemoval,
      lastRemovedWishlistId,
      recentlyViewedIds,
      recordRecentlyViewed,
      clearRecentlyViewed,
      giftBox,
      giftBoxUndoStack.length,
      applyGiftFinderSelection,
      setGiftBoxBudget,
      addProductToGiftBox,
      removeFromGiftBox,
      swapGiftBoxItem,
      undoGiftBox,
      acknowledgeGiftBoxPriceSync,
      addGiftBoxItemsToCart,
      cardDraft,
      updateCardDraft,
      applyCardSuggestion,
      resetCardDraft,
    ]
  );

  return <NoelContext.Provider value={value}>{children}</NoelContext.Provider>;
}

export function useNoel(): NoelStoreValue {
  const ctx = useContext(NoelContext);
  if (!ctx) throw new Error('useNoel must be used inside NoelProvider');
  return ctx;
}
