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

const DEFAULT_GIFT_BOX: WebGiftBoxState = {
  title: 'Cho người mê nhạc',
  recipient: 'friends',
  interests: ['music'],
  budgetVnd: 800_000,
  productIds: ['prod-01', 'prod-09'],
  priceSnapshot: { 'prod-01': 449_000, 'prod-09': 299_000 },
  recentlySwappedOut: [],
};

const DEFAULT_CARD_DRAFT: WebGiftCardDraft = {
  templateId: 'pine',
  recipient: 'Gửi Minh Anh,',
  message:
    'Chúc cậu một mùa Giáng sinh thật ấm, với nhiều bản nhạc hay và những ngày đầy nắng.',
  signature: 'Từ SmartShop & bạn thân',
  recipientCategory: 'friends',
};

interface WebNoelContextValue {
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
    reason?: 'duplicate' | 'full' | 'out_of_stock' | 'not_found';
  };
  removeProductFromGiftBox: (productId: string) => void;
  swapGiftBoxProduct: (replaceId: string) => { ok: boolean; reason: string };
  undoGiftBoxChange: () => void;
  syncGiftBoxPrices: () => void;
  addGiftBoxToCart: () => {
    ok: boolean;
    addedCount: number;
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

export function WebNoelProvider({ children }: { children: React.ReactNode }) {
  const { mode, accountId, addToCart } = useWebCommerce();
  const { success, info, warning } = useToast();

  // Hydration-safe initial values (match SSR identically, sync real clock/storage post-mount)
  const [themeMode, setThemeModeState] = useState<SeasonThemeMode>('auto');
  const [activeTheme, setActiveTheme] = useState<ResolvedTheme>(INITIAL_SSR_THEME);
  const [festiveEffects, setFestiveEffectsState] = useState<boolean>(true);
  const [osReducedMotion, setOsReducedMotion] = useState<boolean>(false);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);

  const [wishlistIds, setWishlistIds] = useState<string[]>(['prod-05']);
  const [lastRemovedWishlistId, setLastRemovedWishlistId] = useState<string | null>(null);

  const [giftBox, setGiftBox] = useState<WebGiftBoxState>(DEFAULT_GIFT_BOX);
  const [giftBoxUndoStack, setGiftBoxUndoStack] = useState<WebGiftBoxState[]>([]);
  const [cardDraft, setCardDraft] = useState<WebGiftCardDraft>(DEFAULT_CARD_DRAFT);

  const prevAccountRef = useRef(accountId);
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

  // Re-hydrate namespaced wishlist & gift box on account/mode scope change; wipe private card draft
  useEffect(() => {
    let active = true;
    const scopeChanged = prevAccountRef.current !== accountId;
    if (scopeChanged) {
      prevAccountRef.current = accountId;
    }

    const wKey = buildWishlistStorageKey(mode, accountId);
    const wStored = readStorage(wKey);
    const nextWishlist =
      wStored.value !== null ? parseStoredIdList(wStored.value) : ['prod-05'];

    const bKey = buildGiftBoxStorageKey(mode, accountId);
    const bStored = readStorage(bKey);
    let nextBox: WebGiftBoxState = DEFAULT_GIFT_BOX;
    if (bStored.value) {
      try {
        const parsed = JSON.parse(bStored.value) as Partial<WebGiftBoxState>;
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
        // corrupt JSON ignored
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
  }, [mode, accountId]);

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
      const ok = writeStorage(buildWishlistStorageKey(mode, accountId), JSON.stringify(nextIds));
      if (!ok) setStorageNotice('Chỉ lưu trong phiên này (bộ nhớ trình duyệt bị hạn chế).');
    },
    [mode, accountId]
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

  // Gift Box
  const persistGiftBox = useCallback(
    (box: WebGiftBoxState) => {
      writeStorage(buildGiftBoxStorageKey(mode, accountId), JSON.stringify(box));
    },
    [mode, accountId]
  );

  const buildSnapshotForIds = useCallback((ids: string[]): Record<string, number> => {
    const snap: Record<string, number> = {};
    for (const id of ids) {
      const prod = MOCK_PRODUCTS.find((p) => p.id === id);
      if (prod) snap[id] = parseVndInteger(prod.price_amount);
    }
    return snap;
  }, []);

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
      const uniqueIds = Array.from(new Set(params.productIds)).slice(0, 3);
      pushGiftBoxState(
        {
          title: params.title,
          recipient: params.recipient,
          interests: params.interests,
          budgetVnd: params.budgetVnd,
          productIds: uniqueIds,
          priceSnapshot: buildSnapshotForIds(uniqueIds),
          recentlySwappedOut: [],
        },
        true
      );
    },
    [pushGiftBoxState, buildSnapshotForIds]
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
    ): { ok: boolean; reason?: 'duplicate' | 'full' | 'out_of_stock' | 'not_found' } => {
      const prod = MOCK_PRODUCTS.find((p) => p.id === productId);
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
      pushGiftBoxState(
        {
          ...giftBox,
          productIds: nextIds,
          priceSnapshot: {
            ...giftBox.priceSnapshot,
            [productId]: parseVndInteger(prod.price_amount),
          },
        },
        true
      );
      success(`Đã thêm "${prod.name}" vào hộp quà (${nextIds.length}/3).`);
      return { ok: true };
    },
    [giftBox, pushGiftBoxState, warning, info, success]
  );

  const removeProductFromGiftBox = useCallback(
    (productId: string) => {
      if (!giftBox.productIds.includes(productId)) return;
      const nextIds = giftBox.productIds.filter((id) => id !== productId);
      pushGiftBoxState({ ...giftBox, productIds: nextIds }, true);
      info('Đã bỏ món khỏi hộp quà.');
    },
    [giftBox, pushGiftBoxState, info]
  );

  const swapGiftBoxProduct = useCallback(
    (replaceId: string): { ok: boolean; reason: string } => {
      const result = swapOneGiftBoxItem({
        currentIds: giftBox.productIds,
        replaceId,
        products: MOCK_PRODUCTS,
        interests: giftBox.interests,
        budgetVnd: giftBox.budgetVnd,
        recentlyRejectedIds: giftBox.recentlySwappedOut,
      });

      if (!result.ok || !result.replacedWith) {
        warning(result.reason);
        return { ok: false, reason: result.reason };
      }

      pushGiftBoxState(
        {
          ...giftBox,
          productIds: result.nextIds,
          priceSnapshot: {
            ...giftBox.priceSnapshot,
            [result.replacedWith.id]: parseVndInteger(result.replacedWith.price_amount),
          },
          recentlySwappedOut: [...giftBox.recentlySwappedOut.slice(-4), replaceId],
        },
        true
      );
      success(result.reason);
      return { ok: true, reason: result.reason };
    },
    [giftBox, pushGiftBoxState, warning, success]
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
      const p = MOCK_PRODUCTS.find((x) => x.id === id);
      return Boolean(p && p.in_stock);
    });
    pushGiftBoxState(
      {
        ...giftBox,
        productIds: validIds,
        priceSnapshot: buildSnapshotForIds(validIds),
      },
      false
    );
    info('Đã cập nhật giá và tồn kho mới nhất cho hộp quà.');
  }, [giftBox, pushGiftBoxState, buildSnapshotForIds, info]);

  const addGiftBoxToCart = useCallback((): {
    ok: boolean;
    addedCount: number;
    blockedReason?: string;
  } => {
    if (addBoxLockRef.current) {
      return { ok: false, addedCount: 0, blockedReason: 'Đang thêm hộp quà vào giỏ...' };
    }
    const metrics = evaluateGiftBoxMetrics({
      productIds: giftBox.productIds,
      products: MOCK_PRODUCTS,
      budgetVnd: giftBox.budgetVnd,
      priceSnapshot: giftBox.priceSnapshot,
    });
    if (metrics.unavailableIds.length > 0) {
      const msg = 'Một số sản phẩm trong hộp đã hết hàng. Vui lòng cập nhật hộp quà trước.';
      warning(msg);
      return { ok: false, addedCount: 0, blockedReason: msg };
    }
    if (metrics.priceChangedIds.length > 0) {
      const msg = 'Giá sản phẩm vừa thay đổi. Vui lòng bấm "Cập nhật giá mới" để xác nhận.';
      warning(msg);
      return { ok: false, addedCount: 0, blockedReason: msg };
    }
    if (metrics.items.length === 0) {
      const msg = 'Hộp quà chưa có sản phẩm nào.';
      warning(msg);
      return { ok: false, addedCount: 0, blockedReason: msg };
    }

    addBoxLockRef.current = true;
    let addedCount = 0;
    for (const item of metrics.items) {
      const res = addToCart(item, 1);
      if (res.ok && res.addedQty > 0) {
        addedCount += 1;
      }
    }
    setTimeout(() => {
      addBoxLockRef.current = false;
    }, 550);

    if (addedCount === 0) {
      warning('Các sản phẩm trong hộp đã đạt giới hạn 10 món/SKU trong giỏ.');
      return { ok: false, addedCount: 0 };
    }

    success(`Đã thêm ${addedCount} món từ hộp quà vào giỏ hàng!`);
    return { ok: true, addedCount };
  }, [giftBox, addToCart, warning, success]);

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
