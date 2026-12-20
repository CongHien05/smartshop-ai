// ============================================================
// NOEL SEASONAL THEME, WISHLIST, GIFT BOX & PRIVATE CARD STORE
// - Strictly decoupled from high-frequency video playback ticks
// - Hydration-safe SSR: never reads window/localStorage/Date during render
// - Namespaced local persistence with automatic logout/account-switch hygiene
// - Card draft kept strictly in memory (never logged or sent to API/URL)
// ============================================================

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { useAppStore } from '@/features/store/app-store';
import { parseVndInteger } from '@/lib/commerce/cart-logic';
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
  buildGiftBoxStorageKey,
  buildWishlistStorageKey,
  parseStoredIdList,
  sliceGraphemes,
  suggestGiftBox,
  swapOneGiftBoxItem,
  type CardTemplateId,
  type GiftInterestId,
  type GiftRecipientId,
} from './gift-engine';

const THEME_STORAGE_KEY = 'smartshop:season_theme:v1';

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

const DEFAULT_GIFT_BOX: GiftBoxState = {
  title: 'Cho người mê nhạc',
  recipient: 'friends',
  interests: ['music'],
  budgetVnd: 800_000,
  productIds: ['prod-01', 'prod-09'],
  priceSnapshot: { 'prod-01': 449_000, 'prod-09': 299_000 },
  recentlySwappedOut: [],
};

function readLocalPref(key: string): { ok: boolean; value: string | null } {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      return { ok: true, value: window.localStorage.getItem(key) };
    } catch {
      return { ok: false, value: null };
    }
  }
  return { ok: false, value: null };
}

function writeLocalPref(key: string, value: string): boolean {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

interface NoelStoreValue {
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

  // Private In-Memory Digital Card Draft
  cardDraft: GiftCardDraft;
  updateCardDraft: (patch: Partial<GiftCardDraft>) => void;
  applyCardSuggestion: (text: string) => void;
  resetCardDraft: () => void;
}

const NoelContext = createContext<NoelStoreValue | null>(null);

export function NoelProvider({ children }: { children: React.ReactNode }) {
  const { profile, catalogProducts, showToast } = useAppStore();
  const userScope = profile?.id ?? 'guest';
  const appMode: 'demo' | 'real' = 'demo';

  // Hydration-safe initial state (identical on SSR & Client initial hydration!)
  const [themeMode, setThemeModeState] = useState<SeasonThemeMode>('auto');
  const [activeTheme, setActiveTheme] = useState<ResolvedTheme>(INITIAL_SSR_THEME);
  const [festiveEffects, setFestiveEffectsState] = useState<boolean>(true);
  const [osReducedMotion, setOsReducedMotion] = useState<boolean>(false);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);

  const [wishlistIds, setWishlistIds] = useState<string[]>(['prod-05']);
  const [lastRemovedWishlistId, setLastRemovedWishlistId] = useState<string | null>(null);

  const [giftBox, setGiftBox] = useState<GiftBoxState>(DEFAULT_GIFT_BOX);
  const [giftBoxUndoStack, setGiftBoxUndoStack] = useState<GiftBoxState[]>([]);

  // Card draft stays strictly in memory, wiped on account change
  const [cardDraft, setCardDraft] = useState<GiftCardDraft>(DEFAULT_CARD_DRAFT);
  const prevScopeRef = useRef(userScope);

  // Sync theme preference & OS reduced motion strictly AFTER hydration
  useEffect(() => {
    let active = true;
    const stored = readLocalPref(THEME_STORAGE_KEY);
    let nextMode: SeasonThemeMode = 'auto';
    let nextEffects = true;
    if (stored.value) {
      try {
        const parsed = JSON.parse(stored.value) as {
          mode?: SeasonThemeMode;
          festiveEffects?: boolean;
        };
        if (parsed.mode === 'auto' || parsed.mode === 'classic' || parsed.mode === 'noel') {
          nextMode = parsed.mode;
        }
        if (typeof parsed.festiveEffects === 'boolean') {
          nextEffects = parsed.festiveEffects;
        }
      } catch {
        // Corrupt storage fallback
      }
    }

    const webMatchesReduce =
      Platform.OS === 'web' && typeof window !== 'undefined' && Boolean(window.matchMedia)
        ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
        : null;

    queueMicrotask(() => {
      if (!active) return;
      if (!stored.ok && Platform.OS === 'web') {
        setStorageNotice('Chỉ lưu trong phiên này (bộ nhớ trình duyệt bị hạn chế).');
      }
      setThemeModeState(nextMode);
      setFestiveEffectsState(nextEffects);
      setActiveTheme(resolveSeasonalTheme(nextMode, new Date().toISOString()));
      if (webMatchesReduce !== null) {
        setOsReducedMotion(webMatchesReduce);
      }
    });

    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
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

  // Re-hydrate namespaced wishlist & gift box whenever userScope changes; wipe private card draft on account switch
  useEffect(() => {
    let active = true;
    const scopeChanged = prevScopeRef.current !== userScope;
    if (scopeChanged) {
      prevScopeRef.current = userScope;
    }

    const wKey = buildWishlistStorageKey(appMode, userScope);
    const wStored = readLocalPref(wKey);
    const nextWishlist =
      wStored.value !== null
        ? parseStoredIdList(wStored.value)
        : userScope === 'guest'
        ? ['prod-05']
        : [];

    const bKey = buildGiftBoxStorageKey(appMode, userScope);
    const bStored = readLocalPref(bKey);
    let nextBox: GiftBoxState = DEFAULT_GIFT_BOX;
    if (bStored.value) {
      try {
        const parsed = JSON.parse(bStored.value) as Partial<GiftBoxState>;
        if (Array.isArray(parsed.productIds)) {
          nextBox = {
            ...DEFAULT_GIFT_BOX,
            ...parsed,
            productIds: parsed.productIds
              .filter((id): id is string => typeof id === 'string')
              .slice(0, 3),
            priceSnapshot: parsed.priceSnapshot ?? {},
            recentlySwappedOut: [],
          };
        }
      } catch {
        // Corrupt gift box JSON ignored safely
      }
    }

    queueMicrotask(() => {
      if (!active) return;
      if (scopeChanged) {
        setCardDraft(DEFAULT_CARD_DRAFT);
        setLastRemovedWishlistId(null);
        setGiftBoxUndoStack([]);
      }
      setWishlistIds(nextWishlist);
      setGiftBox(nextBox);
    });

    return () => {
      active = false;
    };
  }, [appMode, userScope]);

  const persistTheme = useCallback((mode: SeasonThemeMode, effects: boolean) => {
    const ok = writeLocalPref(THEME_STORAGE_KEY, JSON.stringify({ mode, festiveEffects: effects }));
    if (!ok && Platform.OS === 'web') {
      setStorageNotice('Chỉ lưu trong phiên này.');
    }
  }, []);

  const setThemeMode = useCallback(
    (mode: SeasonThemeMode) => {
      setThemeModeState(mode);
      const resolved = resolveSeasonalTheme(mode, new Date().toISOString());
      setActiveTheme(resolved);
      persistTheme(mode, festiveEffects);
      const label =
        mode === 'noel' ? 'Giáng sinh' : mode === 'classic' ? 'Giao diện thường' : 'Tự động theo mùa';
      showToast(`Đã chuyển giao diện: ${label}`, 'info');
    },
    [festiveEffects, persistTheme, showToast]
  );

  const setFestiveEffects = useCallback(
    (enabled: boolean) => {
      setFestiveEffectsState(enabled);
      persistTheme(themeMode, enabled);
      showToast(enabled ? 'Đã bật hiệu ứng lễ hội nhẹ' : 'Đã tắt hiệu ứng lễ hội', 'info');
    },
    [persistTheme, showToast, themeMode]
  );

  const persistWishlist = useCallback(
    (ids: string[]) => {
      const ok = writeLocalPref(buildWishlistStorageKey(appMode, userScope), JSON.stringify(ids));
      if (!ok && Platform.OS === 'web') {
        setStorageNotice('Danh sách đã lưu chỉ giữ trong phiên này.');
      }
    },
    [appMode, userScope]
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
      showToast(
        added
          ? `Đã lưu ${productName ?? 'sản phẩm'} vào Đã lưu`
          : `Đã bỏ lưu ${productName ?? 'sản phẩm'} (có thể hoàn tác)`,
        added ? 'success' : 'info'
      );
      return added;
    },
    [persistWishlist, showToast]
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
    showToast('Đã hoàn tác lưu sản phẩm', 'success');
  }, [lastRemovedWishlistId, persistWishlist, showToast]);

  const buildPriceSnapshot = useCallback(
    (ids: string[]) => {
      const snap: Record<string, number> = {};
      for (const id of ids) {
        const p = catalogProducts.find((x) => x.id === id);
        if (p) snap[id] = parseVndInteger(p.price_amount);
      }
      return snap;
    },
    [catalogProducts]
  );

  const updateGiftBoxWithUndo = useCallback(
    (updater: (prev: GiftBoxState) => GiftBoxState) => {
      setGiftBox((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        setGiftBoxUndoStack((stack) => [prev, ...stack].slice(0, 8));
        writeLocalPref(buildGiftBoxStorageKey(appMode, userScope), JSON.stringify(next));
        return next;
      });
    },
    [appMode, userScope]
  );

  const applyGiftFinderSelection = useCallback(
    (params: {
      recipient: GiftRecipientId;
      interests: GiftInterestId[];
      budgetVnd: number | null;
      productIds?: string[];
    }) => {
      const suggestion = suggestGiftBox({
        products: catalogProducts,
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
        priceSnapshot: buildPriceSnapshot(chosenIds),
        recentlySwappedOut: [],
      }));
    },
    [buildPriceSnapshot, catalogProducts, updateGiftBoxWithUndo]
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
      const prod = catalogProducts.find((p) => p.id === productId);
      if (!prod || !prod.in_stock) {
        showToast('Sản phẩm tạm hết hàng hoặc không khả dụng.', 'warning');
        return { ok: false, message: 'Sản phẩm tạm hết hàng.' };
      }
      if (giftBox.productIds.includes(productId)) {
        showToast('Món này đã có sẵn trong Hộp quà.', 'info');
        return { ok: true, message: 'Đã có trong Hộp quà.' };
      }
      if (giftBox.productIds.length >= 3) {
        showToast('Hộp quà chứa tối đa 3 món khác nhau. Hãy đổi hoặc bỏ bớt 1 món.', 'warning');
        return { ok: false, message: 'Hộp quà tối đa 3 món.' };
      }
      updateGiftBoxWithUndo((prev) => {
        const nextIds = [...prev.productIds, productId];
        return {
          ...prev,
          productIds: nextIds,
          priceSnapshot: buildPriceSnapshot(nextIds),
        };
      });
      showToast(`Đã thêm ${prod.name} vào Hộp quà`, 'success');
      return { ok: true, message: `Đã thêm ${prod.name} vào Hộp quà.` };
    },
    [buildPriceSnapshot, catalogProducts, giftBox.productIds, showToast, updateGiftBoxWithUndo]
  );

  const removeFromGiftBox = useCallback(
    (productId: string) => {
      updateGiftBoxWithUndo((prev) => {
        const nextIds = prev.productIds.filter((id) => id !== productId);
        return {
          ...prev,
          productIds: nextIds,
          priceSnapshot: buildPriceSnapshot(nextIds),
        };
      });
      showToast('Đã bỏ 1 món khỏi Hộp quà (bấm Hoàn tác nếu cần)', 'info');
    },
    [buildPriceSnapshot, showToast, updateGiftBoxWithUndo]
  );

  const swapGiftBoxItem = useCallback(
    (productId: string) => {
      const res = swapOneGiftBoxItem({
        currentIds: giftBox.productIds,
        replaceId: productId,
        products: catalogProducts,
        interests: giftBox.interests,
        budgetVnd: giftBox.budgetVnd,
        recentlyRejectedIds: giftBox.recentlySwappedOut,
      });
      if (!res.ok) {
        showToast(res.reason, 'warning');
        return { ok: false, message: res.reason };
      }
      updateGiftBoxWithUndo((prev) => ({
        ...prev,
        productIds: res.nextIds,
        priceSnapshot: buildPriceSnapshot(res.nextIds),
        recentlySwappedOut: [...prev.recentlySwappedOut, productId].slice(-6),
      }));
      showToast(res.reason, 'success');
      return { ok: true, message: res.reason };
    },
    [buildPriceSnapshot, catalogProducts, giftBox, showToast, updateGiftBoxWithUndo]
  );

  const undoGiftBox = useCallback(() => {
    setGiftBoxUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const [latest, ...rest] = stack;
      setGiftBox(latest);
      writeLocalPref(buildGiftBoxStorageKey(appMode, userScope), JSON.stringify(latest));
      showToast('Đã hoàn tác thay đổi Hộp quà', 'info');
      return rest;
    });
  }, [appMode, showToast, userScope]);

  const acknowledgeGiftBoxPriceSync = useCallback(() => {
    setGiftBox((prev) => {
      const next = {
        ...prev,
        priceSnapshot: buildPriceSnapshot(prev.productIds),
      };
      writeLocalPref(buildGiftBoxStorageKey(appMode, userScope), JSON.stringify(next));
      return next;
    });
  }, [appMode, buildPriceSnapshot, userScope]);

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
  const effectiveReducedMotion = osReducedMotion || !festiveEffects;

  const value = useMemo<NoelStoreValue>(
    () => ({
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
      giftBox,
      canUndoGiftBox: giftBoxUndoStack.length > 0,
      applyGiftFinderSelection,
      setGiftBoxBudget,
      addProductToGiftBox,
      removeFromGiftBox,
      swapGiftBoxItem,
      undoGiftBox,
      acknowledgeGiftBoxPriceSync,
      cardDraft,
      updateCardDraft,
      applyCardSuggestion,
      resetCardDraft,
    }),
    [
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
      giftBox,
      giftBoxUndoStack.length,
      applyGiftFinderSelection,
      setGiftBoxBudget,
      addProductToGiftBox,
      removeFromGiftBox,
      swapGiftBoxItem,
      undoGiftBox,
      acknowledgeGiftBoxPriceSync,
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
