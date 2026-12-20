// ============================================================
// CHRISTMAS GIFT ENGINE — PURE DETERMINISTIC LOGIC
// Covers:
// 1. 3-step Gift Finder (recipient, interests, budget validation)
// 2. Gift Box Builder (1-3 distinct SKUs, 2-item same-shop preference, swap + undo, Seller sync)
// 3. Surprise Gift (non-repeating cycle, handles 0/1/N)
// 4. Digital Card (grapheme-safe limits, 3 templates, Vietnamese greeting suggestions)
// 5. Wishlist namespaced persistence helper
// ============================================================

import type { ProductDetail } from '../types';
import { normalizeVietnameseText } from '../commerce/search-filter';
import { parseVndInteger } from '../commerce/cart-logic';

export type GiftRecipientId = 'friends' | 'family' | 'colleague' | 'self';
export type GiftInterestId = 'music' | 'fashion' | 'tech' | 'sport' | 'study' | 'explore';
export type CardTemplateId = 'pine' | 'burgundy' | 'cream' | 'classic_paper';

export interface GiftRecipientOption {
  id: GiftRecipientId;
  label: string;
  shortTag: string;
}

export interface GiftInterestOption {
  id: GiftInterestId;
  label: string;
  boxTitle: string;
}

export const GIFT_RECIPIENTS: GiftRecipientOption[] = [
  { id: 'friends', label: 'Bạn bè', shortTag: 'Thân thiết' },
  { id: 'family', label: 'Người thân', shortTag: 'Ấm áp' },
  { id: 'colleague', label: 'Đồng nghiệp', shortTag: 'Tinh tế' },
  { id: 'self', label: 'Bản thân', shortTag: 'Tự thưởng' },
];

export const GIFT_INTERESTS: GiftInterestOption[] = [
  { id: 'music', label: 'Âm nhạc', boxTitle: 'Cho người mê nhạc' },
  { id: 'fashion', label: 'Thời trang', boxTitle: 'Phong cách mùa đông' },
  { id: 'tech', label: 'Công nghệ', boxTitle: 'Trợ thủ công nghệ' },
  { id: 'sport', label: 'Thể thao', boxTitle: 'Năng lượng mỗi ngày' },
  { id: 'study', label: 'Góc học tập', boxTitle: 'Góc bàn làm việc ấm áp' },
  { id: 'explore', label: 'Khám phá bất kỳ', boxTitle: 'Gợi ý tuyển chọn' },
];

export const GIFT_BUDGET_PRESETS = [
  { label: 'Đến 300k', value: 300_000 },
  { label: 'Đến 500k', value: 500_000 },
  { label: 'Đến 800k', value: 800_000 },
  { label: 'Đến 1 triệu', value: 1_000_000 },
  { label: 'Không giới hạn', value: null as number | null },
] as const;

export const MAX_SAFE_BUDGET_VND = 100_000_000_000;

export function validateBudgetVndInput(raw: string): {
  valid: boolean;
  value: number | null;
  error: string | null;
} {
  const cleaned = raw.trim().replace(/[.\s,_₫đ]/gi, '');
  if (cleaned === '') {
    return { valid: true, value: null, error: null };
  }
  if (!/^\d+$/.test(cleaned)) {
    return {
      valid: false,
      value: null,
      error: 'Chỉ nhập số nguyên dương VND (ví dụ 800000).',
    };
  }
  const num = Number(cleaned);
  if (!Number.isSafeInteger(num) || num <= 0) {
    return {
      valid: false,
      value: null,
      error: 'Ngân sách phải lớn hơn 0 ₫.',
    };
  }
  if (num > MAX_SAFE_BUDGET_VND) {
    return {
      valid: false,
      value: null,
      error: 'Ngân sách vượt giới hạn xử lý hợp lệ.',
    };
  }
  return { valid: true, value: num, error: null };
}

function buildProductSearchHaystack(p: ProductDetail): string {
  const attrText = p.attributes
    ? Object.entries(p.attributes)
        .map(([k, v]) => `${k} ${v}`)
        .join(' ')
    : '';
  return normalizeVietnameseText(`${p.name} ${p.description ?? ''} ${attrText}`);
}

/**
 * Scores how well a real catalog product matches selected interests.
 * Strictly distinguishes "Âm nhạc" (audio: tai nghe, loa, anc, bass, audio) from generic electronics!
 */
export function scoreProductForInterests(
  product: ProductDetail,
  interests: GiftInterestId[]
): { score: number; matchedInterest: GiftInterestId | null; reason: string } {
  const hay = buildProductSearchHaystack(product);
  const active = interests.length === 0 ? (['explore'] as GiftInterestId[]) : interests;

  let bestScore = 0;
  let bestInterest: GiftInterestId | null = null;
  let bestReason = 'Sản phẩm đang còn hàng trong danh mục';

  for (const interest of active) {
    let s = 0;
    let r = '';
    switch (interest) {
      case 'music': {
        if (/\b(tai nghe|loa|audio|bluetooth anc|bluetooth mini|am thanh|chong on|bass)\b/.test(hay)) {
          s = 100;
          r = 'Đúng sở thích Âm nhạc (thiết bị nghe nhạc chuyên dụng)';
        }
        break;
      }
      case 'fashion': {
        if (product.category_id === 'cat-02' || /\b(ao thun|cotton|quan|tui|balo|giay|thoi trang)\b/.test(hay)) {
          s = 90;
          r = 'Phù hợp gu Thời trang & phụ kiện dễ phối';
        }
        break;
      }
      case 'tech': {
        if (
          product.category_id === 'cat-01' ||
          /\b(dong ho|smartband|amoled|ban phim|tai nghe|loa|sac|bluetooth)\b/.test(hay)
        ) {
          s = 88;
          r = 'Thiết bị Công nghệ hữu dụng mỗi ngày';
        }
        break;
      }
      case 'sport': {
        if (
          product.category_id === 'cat-05' ||
          /\b(chay bo|the thao|runner|binh giu nhiet|smartband|5atm|nhip tim|eva)\b/.test(hay)
        ) {
          s = 92;
          r = 'Phù hợp vận động & Thể thao';
        }
        break;
      }
      case 'study': {
        if (
          product.category_id === 'cat-04' ||
          /\b(den ban|led|ban phim|hoc tap|lam viec|chong can|binh giu nhiet|balo)\b/.test(hay)
        ) {
          s = 92;
          r = 'Tiện dụng cho Góc học tập & bàn làm việc';
        }
        break;
      }
      case 'explore': {
        s = 50;
        r = 'Đang có sẵn trong danh mục tuyển chọn';
        break;
      }
    }
    if (s > bestScore) {
      bestScore = s;
      bestInterest = interest;
      bestReason = r;
    }
  }

  return { score: bestScore, matchedInterest: bestInterest, reason: bestReason };
}

export interface GiftRecommendationItem {
  product: ProductDetail;
  priceVnd: number;
  score: number;
  matchedInterest: GiftInterestId | null;
  reason: string;
}

export interface GiftFinderResult {
  items: GiftRecommendationItem[];
  eligiblePool: GiftRecommendationItem[];
  nearestPriceRange: { minVnd: number; maxVnd: number } | null;
  scopeNote: string;
}

export function findGiftRecommendations(params: {
  products: ProductDetail[];
  interests: GiftInterestId[];
  budgetVnd: number | null;
  limit?: number;
}): GiftFinderResult {
  const limit = params.limit ?? 3;
  const inStock = params.products.filter((p) => p.in_stock);
  const scoredAll: GiftRecommendationItem[] = inStock
    .map((p) => {
      const { score, matchedInterest, reason } = scoreProductForInterests(p, params.interests);
      return {
        product: p,
        priceVnd: parseVndInteger(p.price_amount),
        score,
        matchedInterest,
        reason,
      };
    })
    .filter((entry) => entry.score > 0);

  const withinBudget = scoredAll.filter(
    (entry) => params.budgetVnd === null || entry.priceVnd <= params.budgetVnd
  );

  // Deterministic sort: score desc -> lower price asc -> product id asc
  withinBudget.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.priceVnd !== b.priceVnd) return a.priceVnd - b.priceVnd;
    return a.product.id.localeCompare(b.product.id);
  });

  let nearestPriceRange: { minVnd: number; maxVnd: number } | null = null;
  if (withinBudget.length === 0 && scoredAll.length > 0) {
    const prices = scoredAll.map((e) => e.priceVnd);
    nearestPriceRange = {
      minVnd: Math.min(...prices),
      maxVnd: Math.max(...prices),
    };
  }

  return {
    items: withinBudget.slice(0, limit),
    eligiblePool: withinBudget,
    nearestPriceRange,
    scopeNote: `Gợi ý từ ${inStock.length} sản phẩm còn hàng trong danh mục hiện có.`,
  };
}

export interface GiftBoxSuggestion {
  title: string;
  productIds: string[];
  shopIds: string[];
  sameShop: boolean;
  totalVnd: number;
  budgetVnd: number | null;
  balanceVnd: number | null; // >= 0 within budget, < 0 over budget
  note: string;
}

/**
 * Suggests an optimal 2-item same-shop gift box within budget (bounded candidate search <= 12).
 * Falls back cleanly to 1 item if no 2-item pair fits budget. Never exceeds budget on auto-suggest.
 */
export function suggestGiftBox(params: {
  products: ProductDetail[];
  interests: GiftInterestId[];
  budgetVnd: number | null;
}): GiftBoxSuggestion {
  const primaryInterest = params.interests[0] ?? 'explore';
  const interestMeta =
    GIFT_INTERESTS.find((i) => i.id === primaryInterest) ?? GIFT_INTERESTS[GIFT_INTERESTS.length - 1];

  const found = findGiftRecommendations({
    products: params.products,
    interests: params.interests,
    budgetVnd: params.budgetVnd,
    limit: 12,
  });

  const pool = found.eligiblePool.slice(0, 12);
  if (pool.length === 0) {
    return {
      title: interestMeta.boxTitle,
      productIds: [],
      shopIds: [],
      sameShop: true,
      totalVnd: 0,
      budgetVnd: params.budgetVnd,
      balanceVnd: params.budgetVnd,
      note: 'Chưa có sản phẩm còn hàng khớp sở thích và mức ngân sách này.',
    };
  }

  // Search bounded pairs prioritizing: same shop -> highest combined score -> closest within budget -> deterministic IDs
  let bestPair: { a: GiftRecommendationItem; b: GiftRecommendationItem; sameShop: boolean; total: number; score: number } | null = null;

  for (let i = 0; i < pool.length; i++) {
    for (let j = i + 1; j < pool.length; j++) {
      const a = pool[i];
      const b = pool[j];
      const total = a.priceVnd + b.priceVnd;
      if (params.budgetVnd !== null && total > params.budgetVnd) continue;
      const sameShop = a.product.shop_id === b.product.shop_id;
      const score = a.score + b.score;

      if (!bestPair) {
        bestPair = { a, b, sameShop, total, score };
      } else if (sameShop !== bestPair.sameShop) {
        if (sameShop) bestPair = { a, b, sameShop, total, score };
      } else if (score !== bestPair.score) {
        if (score > bestPair.score) bestPair = { a, b, sameShop, total, score };
      } else if (total > bestPair.total) {
        bestPair = { a, b, sameShop, total, score };
      }
    }
  }

  if (bestPair) {
    const ids = [bestPair.a.product.id, bestPair.b.product.id];
    const shopIds = Array.from(new Set([bestPair.a.product.shop_id, bestPair.b.product.shop_id]));
    return {
      title: interestMeta.boxTitle,
      productIds: ids,
      shopIds,
      sameShop: bestPair.sameShop,
      totalVnd: bestPair.total,
      budgetVnd: params.budgetVnd,
      balanceVnd: params.budgetVnd !== null ? params.budgetVnd - bestPair.total : null,
      note: bestPair.sameShop
        ? 'Cùng cửa hàng, có thể đặt chung trong một đơn.'
        : 'Gồm sản phẩm từ nhiều cửa hàng — sẽ nhóm riêng theo từng cửa hàng khi thanh toán.',
    };
  }

  // Fallback to single best item within budget
  const first = pool[0];
  return {
    title: interestMeta.boxTitle,
    productIds: [first.product.id],
    shopIds: [first.product.shop_id],
    sameShop: true,
    totalVnd: first.priceVnd,
    budgetVnd: params.budgetVnd,
    balanceVnd: params.budgetVnd !== null ? params.budgetVnd - first.priceVnd : null,
    note: 'Gợi ý 1 món phù hợp nhất trong mức ngân sách hiện tại.',
  };
}

export function evaluateGiftBoxMetrics(params: {
  productIds: string[];
  products: ProductDetail[];
  budgetVnd: number | null;
  priceSnapshot?: Record<string, number>;
}): {
  items: ProductDetail[];
  unavailableIds: string[];
  priceChangedIds: string[];
  totalVnd: number;
  balanceVnd: number | null;
  isOverBudget: boolean;
  sameShop: boolean;
  shopIds: string[];
} {
  const uniqueIds = Array.from(new Set(params.productIds)).slice(0, 3);
  const items: ProductDetail[] = [];
  const unavailableIds: string[] = [];
  const priceChangedIds: string[] = [];

  for (const id of uniqueIds) {
    const prod = params.products.find((p) => p.id === id);
    if (!prod || !prod.in_stock) {
      unavailableIds.push(id);
      continue;
    }
    items.push(prod);
    if (params.priceSnapshot && typeof params.priceSnapshot[id] === 'number') {
      const livePrice = parseVndInteger(prod.price_amount);
      if (livePrice !== params.priceSnapshot[id]) {
        priceChangedIds.push(id);
      }
    }
  }

  const totalVnd = items.reduce((sum, p) => sum + parseVndInteger(p.price_amount), 0);
  const balanceVnd = params.budgetVnd !== null ? params.budgetVnd - totalVnd : null;
  const shopIds = Array.from(new Set(items.map((p) => p.shop_id)));

  return {
    items,
    unavailableIds,
    priceChangedIds,
    totalVnd,
    balanceVnd,
    isOverBudget: balanceVnd !== null && balanceVnd < 0,
    sameShop: shopIds.length <= 1,
    shopIds,
  };
}

/**
 * Swaps ONE product in a gift box while keeping all other items fixed.
 * Prefers same-shop & within-budget in-stock alternatives not already in the box.
 */
export function swapOneGiftBoxItem(params: {
  currentIds: string[];
  replaceId: string;
  products: ProductDetail[];
  interests: GiftInterestId[];
  budgetVnd: number | null;
  recentlyRejectedIds?: string[];
}): {
  ok: boolean;
  nextIds: string[];
  replacedWith: ProductDetail | null;
  reason: string;
} {
  const idx = params.currentIds.indexOf(params.replaceId);
  if (idx < 0) {
    return { ok: false, nextIds: params.currentIds, replacedWith: null, reason: 'Không tìm thấy món cần đổi trong hộp.' };
  }

  const keptIds = params.currentIds.filter((id) => id !== params.replaceId);
  const keptProducts = keptIds
    .map((id) => params.products.find((p) => p.id === id))
    .filter((p): p is ProductDetail => Boolean(p));
  const keptTotal = keptProducts.reduce((s, p) => s + parseVndInteger(p.price_amount), 0);
  const targetShopId = keptProducts[0]?.shop_id ?? null;
  const remainingBudget = params.budgetVnd !== null ? params.budgetVnd - keptTotal : null;

  const excluded = new Set([...params.currentIds, ...(params.recentlyRejectedIds ?? [])]);
  const allInStock = params.products.filter((p) => p.in_stock && !excluded.has(p.id));

  const candidates = allInStock
    .map((p) => {
      const priceVnd = parseVndInteger(p.price_amount);
      const { score } = scoreProductForInterests(p, params.interests);
      const sameShop = targetShopId ? p.shop_id === targetShopId : true;
      const fitsBudget = remainingBudget === null || priceVnd <= remainingBudget;
      return { p, priceVnd, score, sameShop, fitsBudget };
    })
    .filter((c) => c.fitsBudget);

  if (candidates.length === 0) {
    return {
      ok: false,
      nextIds: params.currentIds,
      replacedWith: null,
      reason:
        remainingBudget !== null
          ? 'Hết lựa chọn khác nằm trong phần ngân sách còn lại. Bạn có thể nới ngân sách hoặc bỏ bớt món.'
          : 'Hiện không còn sản phẩm còn hàng khác để đổi.',
    };
  }

  candidates.sort((a, b) => {
    if (a.sameShop !== b.sameShop) return a.sameShop ? -1 : 1;
    if (b.score !== a.score) return b.score - a.score;
    if (a.priceVnd !== b.priceVnd) return a.priceVnd - b.priceVnd;
    return a.p.id.localeCompare(b.p.id);
  });

  const chosen = candidates[0].p;
  const nextIds = [...params.currentIds];
  nextIds[idx] = chosen.id;

  return {
    ok: true,
    nextIds,
    replacedWith: chosen,
    reason: `Đã đổi sang ${chosen.name}.`,
  };
}

/**
 * Non-repeating Surprise Gift draw from current eligible in-stock candidates.
 * Caller passes deterministic seed (or post-hydration random index on user click).
 */
export function drawSurpriseGift(params: {
  candidates: GiftRecommendationItem[];
  seenIds: string[];
  randomFloat?: number;
}): {
  item: GiftRecommendationItem | null;
  nextSeenIds: string[];
  exhausted: boolean;
} {
  const valid = params.candidates.filter((c) => c.product.in_stock);
  if (valid.length === 0) {
    return { item: null, nextSeenIds: [], exhausted: true };
  }
  const seenSet = new Set(params.seenIds);
  const unseen = valid.filter((c) => !seenSet.has(c.product.id));
  if (unseen.length === 0) {
    return { item: null, nextSeenIds: params.seenIds, exhausted: true };
  }
  const r =
    typeof params.randomFloat === 'number' && Number.isFinite(params.randomFloat)
      ? Math.max(0, Math.min(0.999999, params.randomFloat))
      : 0;
  const pickIdx = Math.floor(r * unseen.length);
  const picked = unseen[pickIdx];
  return {
    item: picked,
    nextSeenIds: [...params.seenIds, picked.product.id],
    exhausted: unseen.length === 1,
  };
}

// ============================================================
// DIGITAL CARD — GRAPHEME-SAFE LIMITS & TEMPLATES
// ============================================================

export const CARD_LIMITS = {
  recipient: 28,
  message: 160,
  signature: 28,
} as const;

export interface CardTemplateSpec {
  id: CardTemplateId;
  label: string;
  swatch: string;
  bg: string;
  border: string;
  headingColor: string;
  bodyColor: string;
  signatureColor: string;
  useNoelArt: boolean;
}

export const CARD_TEMPLATES: CardTemplateSpec[] = [
  {
    id: 'pine',
    label: 'Rừng thông',
    swatch: '#093E33',
    bg: '#002017',
    border: 'rgba(237,206,147,0.38)',
    headingColor: '#EDCE93',
    bodyColor: '#FFFBF2',
    signatureColor: '#FFFBF2',
    useNoelArt: true,
  },
  {
    id: 'burgundy',
    label: 'Đỏ rượu',
    swatch: '#8B1E2F',
    bg: '#4A101B',
    border: 'rgba(243,217,177,0.4)',
    headingColor: '#F6DCA7',
    bodyColor: '#FFF9F0',
    signatureColor: '#FFF9F0',
    useNoelArt: true,
  },
  {
    id: 'cream',
    label: 'Giấy kem',
    swatch: '#E8DEC8',
    bg: '#FBF6EA',
    border: '#D6C7A9',
    headingColor: '#093E33',
    bodyColor: '#152F28',
    signatureColor: '#093E33',
    useNoelArt: false,
  },
  {
    id: 'classic_paper',
    label: 'Giấy tối giản',
    swatch: '#CBD5E1',
    bg: '#FFFFFF',
    border: '#CBD5E1',
    headingColor: '#0F172A',
    bodyColor: '#334155',
    signatureColor: '#0F172A',
    useNoelArt: false,
  },
];

export const CARD_GREETING_SUGGESTIONS: Record<GiftRecipientId, string[]> = {
  friends: [
    'Chúc cậu một mùa Giáng sinh thật ấm, với nhiều bản nhạc hay và những ngày đầy nắng.',
    'Cảm ơn cậu vì một năm đồng hành thật vui. Mong món quà nhỏ mang đến thêm năng lượng mỗi ngày.',
    'Giáng sinh an lành nhé! Chúc năm mới mọi kế hoạch của cậu đều suôn sẻ và trọn vẹn.',
  ],
  family: [
    'Chúc gia đình mình một mùa lễ thật bình an, mạnh khỏe và luôn rộn ràng tiếng cười.',
    'Gửi chút ấm áp cho những ngày cuối năm. Cảm ơn cả nhà luôn là điểm tựa yêu thương.',
    'Mong món quà nhỏ này giúp mỗi ngày ở nhà thêm thoải mái và dễ chịu hơn.',
  ],
  colleague: [
    'Chúc bạn mùa lễ thật thư thái và một năm mới nhiều dự án thành công, nhiều niềm vui.',
    'Cảm ơn bạn đã luôn hỗ trợ nhiệt tình suốt năm qua. Chúc Giáng sinh an lành!',
    'Gửi tặng bạn món quà nhỏ gọn cho góc làm việc thêm cảm hứng mỗi sáng.',
  ],
  self: [
    'Cảm ơn bản thân vì một năm nỗ lực hết mình. Nghỉ ngơi một chút và tận hưởng mùa lễ thật trọn vẹn.',
    'Món quà nhỏ cho chính mình sau những chặng đường đã đi qua — tiếp tục vững vàng nhé!',
    'Giáng sinh bình an, chăm sóc bản thân thật tốt cho một năm mới rực rỡ hơn.',
  ],
};

function splitGraphemes(text: string): string[] {
  try {
    const Seg = (Intl as unknown as { Segmenter?: new (loc: string, opts: { granularity: string }) => { segment: (s: string) => Iterable<{ segment: string }> } }).Segmenter;
    if (Seg) {
      const segmenter = new Seg('vi', { granularity: 'grapheme' });
      return Array.from(segmenter.segment(text), (s) => s.segment);
    }
  } catch {
    // Fallback below
  }
  return Array.from(text);
}

export function countGraphemes(text: string): number {
  return splitGraphemes(text).length;
}

export function sliceGraphemes(text: string, maxGraphemes: number): string {
  const parts = splitGraphemes(text);
  if (parts.length <= maxGraphemes) return text;
  return parts.slice(0, maxGraphemes).join('');
}

// ============================================================
// WISHLIST NAMESPACED STORAGE HELPERS
// ============================================================

export function buildWishlistStorageKey(mode: 'demo' | 'real', userScope: string): string {
  const safeScope = userScope.replace(/[^a-zA-Z0-9_-]/g, '_') || 'guest';
  return `smartshop:wishlist:v1:${mode}:${safeScope}`;
}

export function buildGiftBoxStorageKey(mode: 'demo' | 'real', userScope: string): string {
  const safeScope = userScope.replace(/[^a-zA-Z0-9_-]/g, '_') || 'guest';
  return `smartshop:giftbox:v1:${mode}:${safeScope}`;
}

export function parseStoredIdList(raw: string | null | undefined, maxCount = 50): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const unique = new Set<string>();
    for (const item of parsed) {
      if (typeof item === 'string' && item.trim().length > 0 && unique.size < maxCount) {
        unique.add(item.trim());
      }
    }
    return Array.from(unique);
  } catch {
    return [];
  }
}
