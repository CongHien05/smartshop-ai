'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { MOCK_PRODUCTS } from '@/lib/mocks';
import type { ProductDetail } from '@/lib/types';
import { parseVndInteger } from '@/lib/commerce-store';
import { useWebCommerce } from '@/components/providers/WebCommerceProvider';
import { useToast } from '@/components/ui/Toast';
import {
  INITIAL_SSR_THEME,
  getSeasonalPalette,
  resolveSeasonalTheme,
  type ResolvedTheme,
  type SeasonThemeMode,
  type SeasonalPalette,
} from '@/lib/noel/theme-season';
import {
  CARD_LIMITS,
  buildGiftBoxStorageKey,
  buildWishlistStorageKey,
  evaluateGiftBoxMetrics,
  parseStoredIdList,
  sliceGraphemes,
  swapOneGiftBoxItem,
  type CardTemplateId,
  type GiftInterestId,
  type GiftRecipientId,
} from '@/lib/noel/gift-engine';
import {
  buildRecentlyViewedStorageKey,
  executeGiftBoxBatchAdd,
  pushRecentlyViewedId,
  updatePriceSnapshotPreservingExisting,
  type GiftBoxBatchAddResult,
} from '@/lib/noel/gift-batch-add';

const THEME_STORAGE_KEY = 'smartshop:theme:v1';

export interface WebGiftBoxState {
  title: string;
  recipient: GiftRecipientId;
  interests: GiftInterestId[];
  budgetVnd: number | null;
  productIds: string[];
  priceSnapshot: Record<string, number>;
  recentlySwappedOut: string[];
}

export interface WebGiftCardDraft {
  templateId: CardTemplateId;
  recipient: string;
  message: string;
  signature: string;
  recipientCategory: GiftRecipientId;
}

const DEMO_DEFAULT_GIFT_BOX: WebGiftBoxState = {
  title: 'Cho người mê nhạc',
  recipient: 'friends',
  interests: ['music'],
  budgetVnd: 800_000,
  productIds: ['prod-01', 'prod-09'],
  priceSnapshot: { 'prod-01': 449_000, 'prod-09': 299_000 },
  recentlySwappedOut: [],
};

const EMPTY_REAL_GIFT_BOX: WebGiftBoxState = {
  title: 'Hộp quà của bạn',
  recipient: 'friends',
  interests: ['explore'],
  budgetVnd: null,
  productIds: [],
  priceSnapshot: {},
  recentlySwappedOut: [],
};

function defaultBoxForMode(mode: 'demo' | 'real'): WebGiftBoxState {
  return mode === 'demo' ? DEMO_DEFAULT_GIFT_BOX : EMPTY_REAL_GIFT_BOX;
}

const DEFAULT_CARD_DRAFT: WebGiftCardDraft = {
  templateId: 'pine',
  recipient: 'Gửi Minh Anh,',
  message:
    'Chúc cậu một mùa Giáng sinh thật ấm, với nhiều bản nhạc hay và những ngày đầy nắng.',
  signature: 'Từ SmartShop & bạn thân',
  recipientCategory: 'friends',
};

interface WebNoelContextValue {
  appMode: 'demo' | 'real';
  isDemoMode: boolean;
  noelHydrated: boolean;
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

  wishlistIds: string[];
  lastRemovedWishlistId: string | null;
  isWishlisted: (productId: string) => boolean;
  toggleWishlist: (productId: string, productName?: string) => boolean;
  undoLastWishlistRemoval: () => void;

  recentlyViewedIds: string[];
  recordRecentlyViewed: (productId: string) => void;
  clearRecentlyViewed: () => void;

  giftBox: WebGiftBoxState;
  giftBoxCanUndo: boolean;
  setGiftBoxFromFinder: (params: {
    title: string;
    recipient: GiftRecipientId;
    interests: GiftInterestId[];
    budgetVnd: number | null;
    productIds: string[];
  }) => void;
  setGiftBoxBudget: (budgetVnd: number | null) => void;
  addProductToGiftBox: (productId: string) => {
    ok: boolean;
    reason?: 'duplicate' | 'full' | 'out_of_stock' | 'not_found' | 'real_mode_unavailable';
  };
  removeProductFromGiftBox: (productId: string) => void;
  swapGiftBoxProduct: (replaceId: string) => { ok: boolean; reason: string };
  undoGiftBoxChange: () => void;
  syncGiftBoxPrices: () => void;
  addGiftBoxToCart: (onlyProductIds?: string[]) => GiftBoxBatchAddResult & {
    blockedReason?: string;
  };

  cardDraft: WebGiftCardDraft;
  updateCardDraft: (patch: Partial<WebGiftCardDraft>) => void;
  resetCardDraft: () => void;
}

const WebNoelContext = createContext<WebNoelContextValue | null>(null);

function readStorage(key: string): { ok: boolean; value: string | null } {
  if (typeof window === 'undefined') return { ok: true, value: null };
  try {
    return { ok: true, value: window.localStorage.getItem(key) };
  } catch {
    return { ok: false, value: null };
  }
}

function writeStorage(key: string, value: string): boolean {
  if (typeof window === 'undefined') return true;
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function removeStorage(key: string): boolean {
  if (typeof window === 'undefined') return true;
  try {
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function WebNoelProvider({ children }: { children: React.ReactNode }) {
  const { mode, accountId, addToCart } = useWebCommerce();
  const { success, info, warning } = useToast();
  const isDemoMode = mode === 'demo';

  // Strict Demo vs Real separation: Real mode NEVER falls back to MOCK_PRODUCTS!
  const activeGiftCatalog = useMemo<ProductDetail[]>(
    () => (isDemoMode ? MOCK_PRODUCTS : []),
    [isDemoMode]
  );

  // Hydration-safe initial values (match SSR identically, sync real clock/storage post-mount)
  const [noelHydrated, setNoelHydrated] = useState(false);
  const [themeMode, setThemeModeState] = useState<SeasonThemeMode>('auto');
  const [activeTheme, setActiveTheme] = useState<ResolvedTheme>(INITIAL_SSR_THEME);
  const [festiveEffects, setFestiveEffectsState] = useState<boolean>(true);
  const [osReducedMotion, setOsReducedMotion] = useState<boolean>(false);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);

  const [wishlistIds, setWishlistIds] = useState<string[]>(() => (isDemoMode ? ['prod-05'] : []));
  const [lastRemovedWishlistId, setLastRemovedWishlistId] = useState<string | null>(null);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>([]);

  const [giftBox, setGiftBox] = useState<WebGiftBoxState>(() => defaultBoxForMode(mode));
  const [giftBoxUndoStack, setGiftBoxUndoStack] = useState<WebGiftBoxState[]>([]);
  const [cardDraft, setCardDraft] = useState<WebGiftCardDraft>(DEFAULT_CARD_DRAFT);

  const scopeKey = `${mode}:${accountId}`;
  const prevScopeRef = useRef(scopeKey);
  const hydratedScopeRef = useRef<string | null>(null);
  const addBoxLockRef = useRef(false);

  // Post-hydration sync of seasonal theme & OS reduced motion
  useEffect(() => {
    let active = true;
    const stored = readStorage(THEME_STORAGE_KEY);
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
        // corrupt JSON ignored safely
      }
    }

    const mq =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    queueMicrotask(() => {
      if (!active) return;
      if (!stored.ok) {
        setStorageNotice('Chỉ lưu trong phiên này (bộ nhớ trình duyệt bị hạn chế).');
      }
      setThemeModeState(nextMode);
      setFestiveEffectsState(nextEffects);
      setActiveTheme(resolveSeasonalTheme(nextMode, new Date().toISOString()));
      if (mq) {
        setOsReducedMotion(mq.matches);
      }
    });

    if (mq) {
      const listener = (e: MediaQueryListEvent) => setOsReducedMotion(e.matches);
      mq.addEventListener?.('change', listener);
      return () => {
        active = false;
        mq.removeEventListener?.('change', listener);
      };
    }

    return () => {
      active = false;
    };
  }, []);

  // Apply data-theme & data-reduced-motion to <html> safely AFTER mount
  const effectiveReducedMotion = osReducedMotion || !festiveEffects;
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-theme', activeTheme);
    document.documentElement.setAttribute(
      'data-reduced-motion',
      effectiveReducedMotion ? 'true' : 'false'
    );
  }, [activeTheme, effectiveReducedMotion]);

  // Re-hydrate namespaced wishlist, gift box & recently viewed on scope change; wipe private card draft
  useEffect(() => {
    let active = true;
    const scopeChanged = prevScopeRef.current !== scopeKey;
    if (scopeChanged) {
      prevScopeRef.current = scopeKey;
      hydratedScopeRef.current = null;
    }

    const wKey = buildWishlistStorageKey(mode, accountId);
    const wStored = readStorage(wKey);
    const nextWishlist =
      wStored.value !== null
        ? parseStoredIdList(wStored.value)
        : isDemoMode
          ? ['prod-05']
          : [];

    const bKey = buildGiftBoxStorageKey(mode, accountId);
    const bStored = readStorage(bKey);
    const fallbackBox = defaultBoxForMode(mode);
    let nextBox: WebGiftBoxState = fallbackBox;
    if (bStored.value) {
      try {
        const parsed = JSON.parse(bStored.value) as Partial<WebGiftBoxState>;
        if (Array.isArray(parsed.productIds)) {
          const filteredIds = parsed.productIds
            .filter((id): id is string => typeof id === 'string')
            .filter((id) => (isDemoMode ? true : !id.startsWith('prod-')))
            .slice(0, 3);
          nextBox = {
            ...fallbackBox,
            ...parsed,
            productIds: filteredIds,
            priceSnapshot: parsed.priceSnapshot ?? {},
            recentlySwappedOut: [],
          };
        }
      } catch {
        // corrupt JSON ignored
      }
    }

    const rKey = buildRecentlyViewedStorageKey(mode, accountId);
    const rStored = readStorage(rKey);
    const nextRecent = rStored.value !== null ? parseStoredIdList(rStored.value, 10) : [];

    queueMicrotask(() => {
      if (!active) return;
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
          writeStorage(rKey, JSON.stringify(merged));
        }
        return merged;
      });
      hydratedScopeRef.current = scopeKey;
      setNoelHydrated(true);
    });

    return () => {
      active = false;
    };
  }, [mode, isDemoMode, accountId, scopeKey]);

  const setThemeMode = useCallback(
    (nextMode: SeasonThemeMode) => {
      setThemeModeState(nextMode);
      const resolved = resolveSeasonalTheme(nextMode, new Date().toISOString());
      setActiveTheme(resolved);
      const ok = writeStorage(
        THEME_STORAGE_KEY,
        JSON.stringify({ mode: nextMode, festiveEffects })
      );
      if (!ok) {
        setStorageNotice('Chỉ lưu trong phiên này (bộ nhớ trình duyệt bị hạn chế).');
      }
      info(
        nextMode === 'noel'
          ? 'Đã bật giao diện Giáng sinh.'
          : nextMode === 'classic'
            ? 'Đã chuyển về giao diện thường.'
            : `Chế độ tự động (${resolved === 'noel' ? 'Giáng sinh' : 'Thường'}).`
      );
    },
    [festiveEffects, info]
  );

  const setFestiveEffects = useCallback(
    (enabled: boolean) => {
      setFestiveEffectsState(enabled);
      writeStorage(THEME_STORAGE_KEY, JSON.stringify({ mode: themeMode, festiveEffects: enabled }));
      info(enabled ? 'Đã bật hiệu ứng lễ hội tinh tế.' : 'Đã giảm hiệu ứng chuyển động.');
    },
    [themeMode, info]
  );

  // Wishlist
  const persistWishlist = useCallback(
    (nextIds: string[]) => {
      if (hydratedScopeRef.current !== scopeKey) return;
      const ok = writeStorage(buildWishlistStorageKey(mode, accountId), JSON.stringify(nextIds));
      if (!ok) setStorageNotice('Chỉ lưu trong phiên này (bộ nhớ trình duyệt bị hạn chế).');
    },
    [mode, accountId, scopeKey]
  );

  const isWishlisted = useCallback(
    (productId: string) => wishlistIds.includes(productId),
    [wishlistIds]
  );

  const toggleWishlist = useCallback(
    (productId: string, productName?: string) => {
      const exists = wishlistIds.includes(productId);
      const next = exists
        ? wishlistIds.filter((id) => id !== productId)
        : [productId, ...wishlistIds.filter((id) => id !== productId)];
      setWishlistIds(next);
      persistWishlist(next);
      if (exists) {
        setLastRemovedWishlistId(productId);
        info(productName ? `Đã bỏ lưu "${productName}".` : 'Đã bỏ khỏi danh sách đã lưu.');
        return false;
      }
      setLastRemovedWishlistId(null);
      success(productName ? `Đã lưu "${productName}" vào Yêu thích.` : 'Đã lưu sản phẩm.');
      return true;
    },
    [wishlistIds, persistWishlist, info, success]
  );

  const undoLastWishlistRemoval = useCallback(() => {
    if (!lastRemovedWishlistId) return;
    const restoredId = lastRemovedWishlistId;
    const next = [restoredId, ...wishlistIds.filter((id) => id !== restoredId)];
    setWishlistIds(next);
    setLastRemovedWishlistId(null);
    persistWishlist(next);
    success('Đã hoàn tác lưu sản phẩm.');
  }, [lastRemovedWishlistId, wishlistIds, persistWishlist, success]);

  // Recently Viewed (max 10, unique, clearable, scoped)
  const recordRecentlyViewed = useCallback(
    (productId: string) => {
      if (!productId.trim()) return;
      setRecentlyViewedIds((prev) => {
        const next = pushRecentlyViewedId(prev, productId, 10);
        if (next.length === prev.length && next[0] === prev[0]) return prev;
        if (hydratedScopeRef.current === scopeKey) {
          writeStorage(buildRecentlyViewedStorageKey(mode, accountId), JSON.stringify(next));
        }
        return next;
      });
    },
    [accountId, mode, scopeKey]
  );

  const clearRecentlyViewed = useCallback(() => {
    setRecentlyViewedIds([]);
    if (hydratedScopeRef.current === scopeKey) {
      removeStorage(buildRecentlyViewedStorageKey(mode, accountId));
    }
    info('Đã xóa lịch sử sản phẩm vừa xem.');
  }, [accountId, info, mode, scopeKey]);

  // Gift Box
  const persistGiftBox = useCallback(
    (box: WebGiftBoxState) => {
      if (hydratedScopeRef.current !== scopeKey) return;
      writeStorage(buildGiftBoxStorageKey(mode, accountId), JSON.stringify(box));
    },
    [mode, accountId, scopeKey]
  );

  const buildFreshSnapshot = useCallback(
    (ids: string[]): Record<string, number> => {
      const snap: Record<string, number> = {};
      for (const id of ids) {
        const prod = activeGiftCatalog.find((p) => p.id === id);
        if (prod) snap[id] = parseVndInteger(prod.price_amount);
      }
      return snap;
    },
    [activeGiftCatalog]
  );

  const pushGiftBoxState = useCallback(
    (next: WebGiftBoxState, recordUndo = true) => {
      if (recordUndo) {
        setGiftBoxUndoStack((stack) => [...stack.slice(-9), giftBox]);
      }
      setGiftBox(next);
      persistGiftBox(next);
    },
    [giftBox, persistGiftBox]
  );

  const setGiftBoxFromFinder = useCallback(
    (params: {
      title: string;
      recipient: GiftRecipientId;
      interests: GiftInterestId[];
      budgetVnd: number | null;
      productIds: string[];
    }) => {
      if (!isDemoMode && activeGiftCatalog.length === 0) {
        warning('Chế độ Real API chưa có danh mục sản phẩm thật cho Hộp quà.');
        return;
      }
      const uniqueIds = Array.from(new Set(params.productIds)).slice(0, 3);
      pushGiftBoxState(
        {
          title: params.title,
          recipient: params.recipient,
          interests: params.interests,
          budgetVnd: params.budgetVnd,
          productIds: uniqueIds,
          priceSnapshot: buildFreshSnapshot(uniqueIds),
          recentlySwappedOut: [],
        },
        true
      );
    },
    [activeGiftCatalog.length, buildFreshSnapshot, isDemoMode, pushGiftBoxState, warning]
  );

  const setGiftBoxBudget = useCallback(
    (budgetVnd: number | null) => {
      pushGiftBoxState({ ...giftBox, budgetVnd }, true);
    },
    [giftBox, pushGiftBoxState]
  );

  const addProductToGiftBox = useCallback(
    (
      productId: string
    ): {
      ok: boolean;
      reason?: 'duplicate' | 'full' | 'out_of_stock' | 'not_found' | 'real_mode_unavailable';
    } => {
      if (!isDemoMode && activeGiftCatalog.length === 0) {
        warning('Chế độ Real API chưa hỗ trợ thêm sản phẩm Demo vào Hộp quà.');
        return { ok: false, reason: 'real_mode_unavailable' };
      }
      const prod = activeGiftCatalog.find((p) => p.id === productId);
      if (!prod) return { ok: false, reason: 'not_found' };
      if (!prod.in_stock) {
        warning('Sản phẩm đang hết hàng, chưa thể thêm vào hộp quà.');
        return { ok: false, reason: 'out_of_stock' };
      }
      if (giftBox.productIds.includes(productId)) {
        info('Sản phẩm này đã có trong hộp quà.');
        return { ok: false, reason: 'duplicate' };
      }
      if (giftBox.productIds.length >= 3) {
        warning('Hộp quà tối đa 3 sản phẩm. Hãy đổi hoặc bỏ bớt 1 món.');
        return { ok: false, reason: 'full' };
      }
      const nextIds = [...giftBox.productIds, productId];
      // Preserve existing price snapshots for untouched items!
      pushGiftBoxState(
        {
          ...giftBox,
          productIds: nextIds,
          priceSnapshot: updatePriceSnapshotPreservingExisting({
            prevSnapshot: giftBox.priceSnapshot,
            nextProductIds: nextIds,
            catalogProducts: activeGiftCatalog,
          }),
        },
        true
      );
      success(`Đã thêm "${prod.name}" vào hộp quà (${nextIds.length}/3).`);
      return { ok: true };
    },
    [activeGiftCatalog, giftBox, info, isDemoMode, pushGiftBoxState, success, warning]
  );

  const removeProductFromGiftBox = useCallback(
    (productId: string) => {
      if (!giftBox.productIds.includes(productId)) return;
      const nextIds = giftBox.productIds.filter((id) => id !== productId);
      pushGiftBoxState(
        {
          ...giftBox,
          productIds: nextIds,
          priceSnapshot: updatePriceSnapshotPreservingExisting({
            prevSnapshot: giftBox.priceSnapshot,
            nextProductIds: nextIds,
            catalogProducts: activeGiftCatalog,
          }),
        },
        true
      );
      info('Đã bỏ món khỏi hộp quà.');
    },
    [activeGiftCatalog, giftBox, info, pushGiftBoxState]
  );

  const swapGiftBoxProduct = useCallback(
    (replaceId: string): { ok: boolean; reason: string } => {
      const result = swapOneGiftBoxItem({
        currentIds: giftBox.productIds,
        replaceId,
        products: activeGiftCatalog,
        interests: giftBox.interests,
        budgetVnd: giftBox.budgetVnd,
        recentlyRejectedIds: giftBox.recentlySwappedOut,
      });

      if (!result.ok || !result.replacedWith) {
        warning(result.reason);
        return { ok: false, reason: result.reason };
      }

      // Preserve existing price snapshots for unchanged items!
      pushGiftBoxState(
        {
          ...giftBox,
          productIds: result.nextIds,
          priceSnapshot: updatePriceSnapshotPreservingExisting({
            prevSnapshot: giftBox.priceSnapshot,
            nextProductIds: result.nextIds,
            catalogProducts: activeGiftCatalog,
          }),
          recentlySwappedOut: [...giftBox.recentlySwappedOut.slice(-4), replaceId],
        },
        true
      );
      success(result.reason);
      return { ok: true, reason: result.reason };
    },
    [activeGiftCatalog, giftBox, pushGiftBoxState, success, warning]
  );

  const undoGiftBoxChange = useCallback(() => {
    if (giftBoxUndoStack.length === 0) return;
    const prev = giftBoxUndoStack[giftBoxUndoStack.length - 1];
    setGiftBoxUndoStack((s) => s.slice(0, -1));
    setGiftBox(prev);
    persistGiftBox(prev);
    info('Đã hoàn tác hộp quà.');
  }, [giftBoxUndoStack, persistGiftBox, info]);

  const syncGiftBoxPrices = useCallback(() => {
    const validIds = giftBox.productIds.filter((id) => {
      const p = activeGiftCatalog.find((x) => x.id === id);
      return Boolean(p && p.in_stock);
    });
    pushGiftBoxState(
      {
        ...giftBox,
        productIds: validIds,
        priceSnapshot: buildFreshSnapshot(validIds),
      },
      false
    );
    info('Đã cập nhật giá và tồn kho mới nhất cho hộp quà.');
  }, [activeGiftCatalog, buildFreshSnapshot, giftBox, info, pushGiftBoxState]);

  const addGiftBoxToCart = useCallback(
    (
      onlyProductIds?: string[]
    ): GiftBoxBatchAddResult & { blockedReason?: string } => {
      if (addBoxLockRef.current) {
        return {
          status: 'empty',
          succeeded: [],
          failed: [],
          blockedReason: 'Đang thêm hộp quà vào giỏ...',
        };
      }
      if (!isDemoMode && activeGiftCatalog.length === 0) {
        const msg = 'Chế độ Real API chưa có danh mục thật để thêm hộp quà vào giỏ.';
        warning(msg);
        return { status: 'empty', succeeded: [], failed: [], blockedReason: msg };
      }

      const metrics = evaluateGiftBoxMetrics({
        productIds: giftBox.productIds,
        products: activeGiftCatalog,
        budgetVnd: giftBox.budgetVnd,
        priceSnapshot: giftBox.priceSnapshot,
      });

      if (!onlyProductIds && metrics.unavailableIds.length > 0) {
        const msg = 'Một số sản phẩm trong hộp đã hết hàng. Vui lòng cập nhật hộp quà trước.';
        warning(msg);
        return { status: 'empty', succeeded: [], failed: [], blockedReason: msg };
      }
      if (!onlyProductIds && metrics.priceChangedIds.length > 0) {
        const msg = 'Giá sản phẩm vừa thay đổi. Vui lòng bấm "Cập nhật giá mới" để xác nhận.';
        warning(msg);
        return { status: 'empty', succeeded: [], failed: [], blockedReason: msg };
      }

      addBoxLockRef.current = true;
      const batch = executeGiftBoxBatchAdd({
        items: metrics.items,
        onlyProductIds,
        addItemFn: (prod, qty) => addToCart(prod, qty),
      });
      setTimeout(() => {
        addBoxLockRef.current = false;
      }, 450);

      if (batch.status === 'all_succeeded') {
        success(`Đã thêm ${batch.succeeded.length} món từ hộp quà vào giỏ hàng!`);
      } else if (batch.status === 'partial') {
        warning(
          `Đã thêm ${batch.succeeded.length} món, còn ${batch.failed.length} món chưa thêm được. Xem chi tiết bên dưới.`
        );
      } else if (batch.status === 'all_failed') {
        warning(
          `Không thể thêm ${batch.failed.length} món vào giỏ (${batch.failed[0]?.reasonMessage ?? 'giới hạn giỏ hàng'}).`
        );
      }

      return batch;
    },
    [activeGiftCatalog, addToCart, giftBox, isDemoMode, success, warning]
  );

  // Digital Card (private in-memory only)
  const updateCardDraft = useCallback((patch: Partial<WebGiftCardDraft>) => {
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

  const resetCardDraft = useCallback(() => {
    setCardDraft(DEFAULT_CARD_DRAFT);
  }, []);

  const palette = useMemo(() => getSeasonalPalette(activeTheme), [activeTheme]);

  const value = useMemo<WebNoelContextValue>(
    () => ({
      appMode: mode,
      isDemoMode,
      noelHydrated,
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
      lastRemovedWishlistId,
      isWishlisted,
      toggleWishlist,
      undoLastWishlistRemoval,
      recentlyViewedIds,
      recordRecentlyViewed,
      clearRecentlyViewed,
      giftBox,
      giftBoxCanUndo: giftBoxUndoStack.length > 0,
      setGiftBoxFromFinder,
      setGiftBoxBudget,
      addProductToGiftBox,
      removeProductFromGiftBox,
      swapGiftBoxProduct,
      undoGiftBoxChange,
      syncGiftBoxPrices,
      addGiftBoxToCart,
      cardDraft,
      updateCardDraft,
      resetCardDraft,
    }),
    [
      mode,
      isDemoMode,
      noelHydrated,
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
      lastRemovedWishlistId,
      isWishlisted,
      toggleWishlist,
      undoLastWishlistRemoval,
      recentlyViewedIds,
      recordRecentlyViewed,
      clearRecentlyViewed,
      giftBox,
      giftBoxUndoStack.length,
      setGiftBoxFromFinder,
      setGiftBoxBudget,
      addProductToGiftBox,
      removeProductFromGiftBox,
      swapGiftBoxProduct,
      undoGiftBoxChange,
      syncGiftBoxPrices,
      addGiftBoxToCart,
      cardDraft,
      updateCardDraft,
      resetCardDraft,
    ]
  );

  return <WebNoelContext.Provider value={value}>{children}</WebNoelContext.Provider>;
}

export function useWebNoel(): WebNoelContextValue {
  const ctx = useContext(WebNoelContext);
  if (!ctx) {
    throw new Error('useWebNoel must be used inside WebNoelProvider');
  }
  return ctx;
}
