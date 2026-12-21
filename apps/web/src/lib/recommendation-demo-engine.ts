// ============================================================
// SMARTSHOP AI V3 — EXPLAINABLE RECOMMENDATION ENGINE
// Deterministic, configurable weighted hybrid scoring with
// explicit opt-in consent, budget awareness, diversity control,
// and transparent feature-by-feature explanations.
// NOTE: Heuristic scoring model (NOT a trained neural network).
// ============================================================

import type { ProductCard, ProductDetail, Category, AiAnswer } from './types';
import {
  MOCK_PRODUCT_CARDS,
  MOCK_PRODUCTS,
  MOCK_CATEGORIES,
  MOCK_SELLER_VIDEOS,
} from './mocks/index';
import { getProductEvidenceQualityScore } from './trustlens-claims';

export interface FairFeedControls {
  personalRelevance: number; // 0..2
  priceSuitability: number; // 0..2
  discoveryDiversity: number; // 0..2
  evidenceQuality: number; // 0..2
  repetitionAvoidance: number; // 0..2
}

export const DEFAULT_FAIRFEED_CONTROLS: FairFeedControls = {
  personalRelevance: 1.0,
  priceSuitability: 1.0,
  discoveryDiversity: 1.0,
  evidenceQuality: 1.0,
  repetitionAvoidance: 1.0,
};

export type VideoInteractionType =
  | 'watch_progress'
  | 'watch_complete'
  | 'skip'
  | 'like'
  | 'product_click';

export interface VideoSignal {
  videoId: string;
  categoryIds: string[];
  productIds: string[];
  watchSeconds: number;
  durationSeconds: number;
  completed: boolean;
  skipped: boolean;
  liked: boolean;
  productClickedIds: string[];
  updatedAt: number;
}

export interface RankingWeights {
  productClick: number;
  likeVideo: number;
  watchComplete: number;
  watchRatioMax: number;
  explicitCategoryPref: number;
  categoryAffinityFactor: number;
  budgetWithinBonus: number;
  budgetSlightlyOverPenalty: number;
  budgetOverPenalty: number;
  requirementMatchBonus: number;
  diversityRepeatPenalty: number;
  skipPenalty: number;
}

export const DEFAULT_RANKING_WEIGHTS: RankingWeights = {
  productClick: 5.0,
  likeVideo: 3.0,
  watchComplete: 2.5,
  watchRatioMax: 2.0,
  explicitCategoryPref: 3.5,
  categoryAffinityFactor: 0.6,
  budgetWithinBonus: 2.0,
  budgetSlightlyOverPenalty: -1.0,
  budgetOverPenalty: -3.5,
  requirementMatchBonus: 1.5,
  diversityRepeatPenalty: -0.8,
  skipPenalty: -1.5,
};

export interface FeatureContribution {
  key: string;
  label: string;
  points: number;
  detail: string;
}

export type BudgetFitStatus = 'within' | 'slightly_over' | 'over' | 'unset';

export interface RecommendedProductItem {
  product: ProductCard;
  rawScore: number;
  score: number; // Normalized 0..1
  reason: string;
  matchedCategory?: string;
  contributions: FeatureContribution[];
  budgetStatus: BudgetFitStatus;
  missingInfo: string[];
}

export interface UserPreferenceProfile {
  consentGranted: boolean;
  preferredCategoryIds: string[];
  budgetLimitVnd: number | null;
  mustHaveRequirements: string[];
  optionalRequirements: string[];
  savedComparisonIds: string[];
  fairFeed: FairFeedControls;
}

export const REQUIREMENT_OPTIONS: Array<{ id: string; label: string; keywords: string[] }> = [
  { id: 'waterproof', label: 'Chống nước / Kháng nước', keywords: ['chống nước', 'ipx7', '5atm', 'chống thấm'] },
  { id: 'long_battery', label: 'Pin lâu / Thời lượng cao', keywords: ['pin', 'giờ', 'ngày', 'usb'] },
  { id: 'lightweight', label: 'Nhẹ, dễ mang theo', keywords: ['nhẹ', 'mini', '280g', '150g', 'compact'] },
  { id: 'sports_ready', label: 'Phù hợp thể thao / vận động', keywords: ['thể thao', 'chạy bộ', 'gym', 'hiit', 'cardio', 'jogger'] },
  { id: 'work_study', label: 'Phù hợp làm việc / học tập', keywords: ['làm việc', 'laptop', 'bảo vệ mắt', 'công sở', 'học'] },
];

// ---- In-memory session state (Demo Mode) ----

let state: UserPreferenceProfile = {
  consentGranted: false,
  preferredCategoryIds: [],
  budgetLimitVnd: null,
  mustHaveRequirements: [],
  optionalRequirements: [],
  savedComparisonIds: [],
  fairFeed: { ...DEFAULT_FAIRFEED_CONTROLS },
};

const signalStore: Map<string, VideoSignal> = new Map();
const listeners: Set<() => void> = new Set();

function notify() {
  for (const fn of listeners) {
    fn();
  }
}

export function subscribeRecommendationState(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// ---- Getters & Mutators ----

export function getPersonalizationConsent(): boolean {
  return state.consentGranted;
}

export function setPersonalizationConsent(enabled: boolean): void {
  state = { ...state, consentGranted: enabled };
  if (!enabled) {
    signalStore.clear();
  }
  notify();
}

export function clearRecommendationSignals(): void {
  signalStore.clear();
  notify();
}

export function getTrackedSignalCount(): number {
  return signalStore.size;
}

export function getTrackedSignals(): VideoSignal[] {
  return Array.from(signalStore.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function removeVideoSignal(videoId: string): void {
  if (signalStore.delete(videoId)) {
    notify();
  }
}

export function getUserPreferences(): UserPreferenceProfile {
  return {
    ...state,
    preferredCategoryIds: [...state.preferredCategoryIds],
    mustHaveRequirements: [...state.mustHaveRequirements],
    optionalRequirements: [...state.optionalRequirements],
    savedComparisonIds: [...state.savedComparisonIds],
    fairFeed: { ...state.fairFeed },
  };
}

export function setFairFeedControls(partial: Partial<FairFeedControls>): void {
  state = {
    ...state,
    fairFeed: { ...state.fairFeed, ...partial },
  };
  notify();
}

export function resetFairFeedControls(): void {
  state = {
    ...state,
    fairFeed: { ...DEFAULT_FAIRFEED_CONTROLS },
  };
  notify();
}

export function setPreferredCategories(categoryIds: string[]): void {
  state = { ...state, preferredCategoryIds: Array.from(new Set(categoryIds)) };
  notify();
}

export function togglePreferredCategory(categoryId: string): void {
  const exists = state.preferredCategoryIds.includes(categoryId);
  const next = exists
    ? state.preferredCategoryIds.filter((id) => id !== categoryId)
    : [...state.preferredCategoryIds, categoryId];
  state = { ...state, preferredCategoryIds: next };
  notify();
}

export function removePreferredCategory(categoryId: string): void {
  state = {
    ...state,
    preferredCategoryIds: state.preferredCategoryIds.filter((id) => id !== categoryId),
  };
  notify();
}

export function setBudgetConfig(params: {
  budgetLimitVnd: number | null;
  mustHaveRequirements?: string[];
  optionalRequirements?: string[];
}): void {
  state = {
    ...state,
    budgetLimitVnd: params.budgetLimitVnd,
    mustHaveRequirements: params.mustHaveRequirements ?? state.mustHaveRequirements,
    optionalRequirements: params.optionalRequirements ?? state.optionalRequirements,
  };
  notify();
}

export function toggleComparisonProduct(productId: string): { added: boolean; limitReached: boolean } {
  if (state.savedComparisonIds.includes(productId)) {
    state = {
      ...state,
      savedComparisonIds: state.savedComparisonIds.filter((id) => id !== productId),
    };
    notify();
    return { added: false, limitReached: false };
  }
  if (state.savedComparisonIds.length >= 4) {
    return { added: false, limitReached: true };
  }
  state = {
    ...state,
    savedComparisonIds: [...state.savedComparisonIds, productId],
  };
  notify();
  return { added: true, limitReached: false };
}

export function setComparisonProductIds(ids: string[]): void {
  state = { ...state, savedComparisonIds: Array.from(new Set(ids)).slice(0, 4) };
  notify();
}

// ---- Helper: map video -> categoryIds & productIds ----

export function getVideoMetadata(videoId: string): { categoryIds: string[]; productIds: string[] } {
  const sellerVid = MOCK_SELLER_VIDEOS.find((v) => v.id === videoId);
  const fallbackMap: Record<string, string[]> = {
    'vid-01': ['prod-01'],
    'vid-02': ['prod-02', 'prod-11'],
    'vid-03': ['prod-03'],
    'vid-04': ['prod-04'],
    'vid-05': ['prod-06'],
    'vid-06': ['prod-09'],
  };
  const productIds = sellerVid?.product_ids?.length
    ? sellerVid.product_ids
    : (fallbackMap[videoId] ?? []);

  const categoryIds = Array.from(
    new Set(
      MOCK_PRODUCT_CARDS.filter((p) => productIds.includes(p.id)).map((p) => p.category_id)
    )
  );

  return { categoryIds, productIds };
}

export function recordVideoSignal(params: {
  videoId: string;
  type: VideoInteractionType;
  watchSeconds?: number;
  durationSeconds?: number;
  productId?: string;
}): void {
  if (!state.consentGranted) return;

  const meta = getVideoMetadata(params.videoId);
  const existing: VideoSignal = signalStore.get(params.videoId) ?? {
    videoId: params.videoId,
    categoryIds: meta.categoryIds,
    productIds: meta.productIds,
    watchSeconds: 0,
    durationSeconds: params.durationSeconds ?? 30,
    completed: false,
    skipped: false,
    liked: false,
    productClickedIds: [],
    updatedAt: Date.now(),
  };

  if (typeof params.watchSeconds === 'number' && params.watchSeconds > existing.watchSeconds) {
    existing.watchSeconds = params.watchSeconds;
  }
  if (typeof params.durationSeconds === 'number' && params.durationSeconds > 0) {
    existing.durationSeconds = params.durationSeconds;
  }

  switch (params.type) {
    case 'watch_complete':
      existing.completed = true;
      existing.skipped = false;
      break;
    case 'skip':
      if (!existing.completed && existing.watchSeconds < 3) {
        existing.skipped = true;
      }
      break;
    case 'like':
      existing.liked = !existing.liked;
      break;
    case 'product_click':
      if (params.productId && !existing.productClickedIds.includes(params.productId)) {
        existing.productClickedIds.push(params.productId);
      }
      break;
    case 'watch_progress':
      if (existing.watchSeconds >= 3) {
        existing.skipped = false;
      }
      break;
  }

  existing.updatedAt = Date.now();
  signalStore.set(params.videoId, existing);
  notify();
}

// ---- Pure Explainable Scoring Function (Testable & Reproducible) ----

export interface ScoringContext {
  catalog?: ProductDetail[];
  categories?: Category[];
  signals: VideoSignal[];
  consentGranted: boolean;
  preferredCategoryIds: string[];
  budgetLimitVnd: number | null;
  mustHaveRequirements?: string[];
  optionalRequirements?: string[];
  weights?: RankingWeights;
  fairFeed?: FairFeedControls;
  limit?: number;
}

function getProductSearchText(p: ProductDetail): string {
  const attrText = Object.values(p.attributes ?? {})
    .map((v) => (Array.isArray(v) ? v.join(' ') : String(v)))
    .join(' ');
  return `${p.name} ${p.description ?? ''} ${attrText}`.toLowerCase();
}

function collectMissingProductInfo(p: ProductDetail): string[] {
  const missing: string[] = [];
  if (!p.description) missing.push('Mô tả chi tiết');
  if (!p.attributes || Object.keys(p.attributes).length === 0) missing.push('Thông số kỹ thuật');
  if (!p.attributes || !('brand' in p.attributes)) missing.push('Thương hiệu');
  if (!p.thumbnail_url && (!p.images || p.images.every((img) => !img.url))) {
    missing.push('Ảnh thực tế từ backend');
  }
  return missing;
}

export function computeExplainableRecommendations(ctx: ScoringContext): RecommendedProductItem[] {
  const catalog = ctx.catalog ?? MOCK_PRODUCTS;
  const categories = ctx.categories ?? MOCK_CATEGORIES;
  const weights = ctx.weights ?? DEFAULT_RANKING_WEIGHTS;
  const fairFeed = ctx.fairFeed ?? DEFAULT_FAIRFEED_CONTROLS;
  const limit = ctx.limit ?? 4;

  const inStockCatalog = catalog.filter((p) => p.in_stock);
  if (inStockCatalog.length === 0) return [];

  const activeSignals = ctx.consentGranted ? ctx.signals : [];
  const categoryVideoAffinity: Map<string, number> = new Map();
  const directVideoScore: Map<string, number> = new Map();
  const productContribsMap: Map<string, FeatureContribution[]> = new Map();

  for (const sig of activeSignals) {
    const ratio = sig.durationSeconds > 0 ? Math.min(sig.watchSeconds / sig.durationSeconds, 1) : 0;
    let videoInterest = 0;

    if (ratio > 0) {
      videoInterest += Math.round(ratio * weights.watchRatioMax * 100) / 100;
    }
    if (sig.completed) videoInterest += weights.watchComplete;
    if (sig.liked) videoInterest += weights.likeVideo;
    if (sig.skipped) videoInterest += weights.skipPenalty;

    for (const catId of sig.categoryIds) {
      categoryVideoAffinity.set(catId, (categoryVideoAffinity.get(catId) ?? 0) + videoInterest);
    }

    for (const pid of sig.productIds) {
      directVideoScore.set(pid, (directVideoScore.get(pid) ?? 0) + videoInterest);
      const list = productContribsMap.get(pid) ?? [];

      if (sig.liked) {
        list.push({
          key: `like-${sig.videoId}`,
          label: 'Thích video giới thiệu',
          points: weights.likeVideo,
          detail: `Bạn đã thích video ${sig.videoId} gắn sản phẩm này.`,
        });
      }
      if (sig.completed) {
        list.push({
          key: `complete-${sig.videoId}`,
          label: 'Xem trọn vẹn video',
          points: weights.watchComplete,
          detail: `Bạn đã xem hết video ${sig.videoId}.`,
        });
      } else if (ratio >= 0.25) {
        const pts = Math.round(ratio * weights.watchRatioMax * 100) / 100;
        list.push({
          key: `watch-${sig.videoId}`,
          label: 'Thời lượng xem video',
          points: pts,
          detail: `Đã xem ${Math.round(ratio * 100)}% video ${sig.videoId}.`,
        });
      }
      if (sig.skipped) {
        list.push({
          key: `skip-${sig.videoId}`,
          label: 'Lướt bỏ qua nhanh',
          points: weights.skipPenalty,
          detail: `Video ${sig.videoId} được lướt qua dưới 3 giây.`,
        });
      }
      productContribsMap.set(pid, list);
    }

    for (const clickedId of sig.productClickedIds) {
      directVideoScore.set(clickedId, (directVideoScore.get(clickedId) ?? 0) + weights.productClick);
      const list = productContribsMap.get(clickedId) ?? [];
      list.push({
        key: `click-${sig.videoId}`,
        label: 'Nhấn xem sản phẩm từ video',
        points: weights.productClick,
        detail: `Bạn đã mở xem sản phẩm từ video ${sig.videoId}.`,
      });
      productContribsMap.set(clickedId, list);
    }
  }

  const mustReqs = ctx.mustHaveRequirements ?? [];
  const optReqs = ctx.optionalRequirements ?? [];

  const preliminary: RecommendedProductItem[] = inStockCatalog.map((product) => {
    const baseContribs = (productContribsMap.get(product.id) ?? []).map((c) => ({
      ...c,
      points: Math.round(c.points * fairFeed.personalRelevance * 100) / 100,
    }));
    const contributions: FeatureContribution[] = [...baseContribs];
    let rawScore = Math.round((directVideoScore.get(product.id) ?? 0) * fairFeed.personalRelevance * 100) / 100;

    const cat = categories.find((c) => c.id === product.category_id);

    if (ctx.preferredCategoryIds.includes(product.category_id)) {
      const pts = Math.round(weights.explicitCategoryPref * fairFeed.personalRelevance * 100) / 100;
      rawScore += pts;
      contributions.push({
        key: 'explicit-category',
        label: 'Danh mục bạn đã chọn',
        points: pts,
        detail: `Thuộc danh mục "${cat?.name ?? product.category_id}" bạn quan tâm.`,
      });
    }

    const catAff = (categoryVideoAffinity.get(product.category_id) ?? 0) * weights.categoryAffinityFactor * fairFeed.personalRelevance;
    if (catAff > 0.1 && !directVideoScore.has(product.id)) {
      const roundedCatAff = Math.round(catAff * 100) / 100;
      rawScore += roundedCatAff;
      contributions.push({
        key: 'video-category-affinity',
        label: 'Cùng danh mục video đã xem',
        points: roundedCatAff,
        detail: `Cùng danh mục "${cat?.name ?? product.category_id}" với video bạn đã xem.`,
      });
    }

    // TrustLens Evidence Quality contribution (FairFeed)
    const evScore = Math.round(getProductEvidenceQualityScore(product.id) * fairFeed.evidenceQuality * 100) / 100;
    if (evScore > 0 && fairFeed.evidenceQuality > 0) {
      rawScore += evScore;
      contributions.push({
        key: 'trustlens-evidence',
        label: 'Chất lượng bằng chứng TrustLens',
        points: evScore,
        detail: 'Sản phẩm có tuyên bố được chứng minh bằng khung hình video / thông số.',
      });
    }

    let budgetStatus: BudgetFitStatus = 'unset';
    if (ctx.budgetLimitVnd !== null && ctx.budgetLimitVnd > 0) {
      const price = Number(product.price_amount);
      if (price <= ctx.budgetLimitVnd) {
        budgetStatus = 'within';
        const pts = Math.round(weights.budgetWithinBonus * fairFeed.priceSuitability * 100) / 100;
        rawScore += pts;
        contributions.push({
          key: 'budget-fit',
          label: 'Phù hợp ngân sách',
          points: pts,
          detail: 'Giá nằm trong giới hạn ngân sách bạn đặt.',
        });
      } else if (price <= ctx.budgetLimitVnd * 1.2) {
        budgetStatus = 'slightly_over';
        const pts = Math.round(weights.budgetSlightlyOverPenalty * fairFeed.priceSuitability * 100) / 100;
        rawScore += pts;
        contributions.push({
          key: 'budget-slightly-over',
          label: 'Vượt nhẹ ngân sách',
          points: pts,
          detail: 'Cao hơn ngân sách tối đa không quá 20%.',
        });
      } else {
        budgetStatus = 'over';
        const pts = Math.round(weights.budgetOverPenalty * fairFeed.priceSuitability * 100) / 100;
        rawScore += pts;
        contributions.push({
          key: 'budget-over',
          label: 'Vượt ngân sách',
          points: pts,
          detail: 'Vượt quá 20% mức ngân sách đã đặt.',
        });
      }
    }

    const searchText = getProductSearchText(product);
    for (const reqId of [...mustReqs, ...optReqs]) {
      const opt = REQUIREMENT_OPTIONS.find((o) => o.id === reqId);
      if (opt && opt.keywords.some((kw) => searchText.includes(kw))) {
        const pts = mustReqs.includes(reqId) ? weights.requirementMatchBonus : weights.requirementMatchBonus * 0.6;
        rawScore += pts;
        contributions.push({
          key: `req-${reqId}`,
          label: `Đáp ứng: ${opt.label}`,
          points: Math.round(pts * 100) / 100,
          detail: `Thông số sản phẩm khớp tiêu chí "${opt.label}".`,
        });
      }
    }

    if (contributions.length === 0) {
      rawScore += 0.5;
      contributions.push({
        key: 'cold-start-base',
        label: 'Sản phẩm nổi bật (Cold-start)',
        points: 0.5,
        detail: ctx.consentGranted
          ? 'Chưa có đủ tín hiệu xem video hoặc sở thích; hiển thị sản phẩm phổ biến đang còn hàng.'
          : 'Chưa bật cá nhân hóa hành vi; hiển thị gợi ý phổ biến mặc định.',
      });
    }

    const normalized = Math.max(0, Math.min(Math.round((rawScore / 12) * 100) / 100, 1));
    const missingInfo = collectMissingProductInfo(product);

    const positiveContribs = contributions.filter((c) => c.points > 0);
    const reason =
      positiveContribs.length > 0
        ? `Sản phẩm này được gợi ý vì: ${positiveContribs
            .slice(0, 2)
            .map((c) => c.detail.replace(/\.$/, ''))
            .join('; ')}.`
        : 'Sản phẩm không khớp hoàn toàn bộ lọc hiện tại nhưng là lựa chọn khả dụng trong danh mục.';

    return {
      product: {
        id: product.id,
        shop_id: product.shop_id,
        category_id: product.category_id,
        name: product.name,
        price_amount: product.price_amount,
        thumbnail_url: product.thumbnail_url,
        in_stock: product.in_stock,
      },
      rawScore: Math.round(rawScore * 100) / 100,
      score: normalized,
      reason,
      matchedCategory: cat?.name,
      contributions,
      budgetStatus,
      missingInfo,
    };
  });

  preliminary.sort((a, b) => b.rawScore - a.rawScore || a.product.id.localeCompare(b.product.id));

  const categorySeenCount: Map<string, number> = new Map();
  const diversified = preliminary.map((item) => {
    const count = categorySeenCount.get(item.product.category_id) ?? 0;
    categorySeenCount.set(item.product.category_id, count + 1);
    let adjustedRaw = item.rawScore;
    const extraContribs = [...item.contributions];

    // Discovery/diversity boost for less-seen categories
    if (count === 0 && fairFeed.discoveryDiversity > 1.0) {
      const bonus = Math.round((fairFeed.discoveryDiversity - 1.0) * 1.2 * 100) / 100;
      adjustedRaw = Math.round((adjustedRaw + bonus) * 100) / 100;
      extraContribs.push({
        key: 'fairfeed-discovery',
        label: 'Khám phá danh mục mới (FairFeed)',
        points: bonus,
        detail: 'Tăng ưu tiên cho danh mục đa dạng theo điều chỉnh FairFeed.',
      });
    }

    if (count >= 2 && adjustedRaw > 0.5) {
      const penalty = Math.round(weights.diversityRepeatPenalty * fairFeed.repetitionAvoidance * 100) / 100;
      adjustedRaw = Math.round((adjustedRaw + penalty) * 100) / 100;
      extraContribs.push({
        key: 'diversity-control',
        label: 'Tránh lặp danh mục (FairFeed)',
        points: penalty,
        detail: 'Giảm nhẹ điểm để tránh lặp lại quá nhiều cùng 1 danh mục.',
      });
    }

    return {
      ...item,
      rawScore: adjustedRaw,
      score: Math.max(0, Math.min(Math.round((adjustedRaw / 12) * 100) / 100, 1)),
      contributions: extraContribs,
    };
  });

  diversified.sort((a, b) => b.rawScore - a.rawScore || a.product.id.localeCompare(b.product.id));
  return diversified.slice(0, limit);
}

export function getRecommendedProducts(limit = 4): RecommendedProductItem[] {
  return computeExplainableRecommendations({
    signals: Array.from(signalStore.values()),
    consentGranted: state.consentGranted,
    preferredCategoryIds: state.preferredCategoryIds,
    budgetLimitVnd: state.budgetLimitVnd,
    mustHaveRequirements: state.mustHaveRequirements,
    optionalRequirements: state.optionalRequirements,
    fairFeed: state.fairFeed,
    limit,
  });
}

// ---- Smart Contextual Demo AI Chat Builder ----
// Parses Vietnamese query keywords + active Budget Guardian constraints
// to return relevant, truthful catalog matches (never invents products).

export function buildSmartDemoAiAnswer(question: string): AiAnswer {
  const q = question.toLowerCase().trim();
  const activeBudget = state.budgetLimitVnd;

  // Parse simple Vietnamese price bounds: e.g. "dưới 500k", "dưới 1 triệu"
  let parsedMaxPrice: number | null = activeBudget;
  const kMatch = q.match(/dưới\s+(\d+)\s*k/);
  const trMatch = q.match(/dưới\s+(\d+(?:[.,]\d+)?)\s*(?:tr|triệu)/);
  if (kMatch) {
    parsedMaxPrice = Number(kMatch[1]) * 1000;
  } else if (trMatch) {
    parsedMaxPrice = Math.round(Number(trMatch[1].replace(',', '.')) * 1_000_000);
  }

  const tokens = q
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !['dưới', 'trên', 'cho', 'tôi', 'cần', 'tìm', 'mua', 'sản', 'phẩm', 'giá', 'triệu'].includes(t));

  const scored = MOCK_PRODUCTS.filter((p) => p.in_stock)
    .map((p) => {
      const text = getProductSearchText(p);
      let hits = 0;
      for (const tk of tokens) {
        if (text.includes(tk)) hits += 1;
      }
      const priceOk = parsedMaxPrice === null || Number(p.price_amount) <= parsedMaxPrice;
      return { product: p, hits, priceOk };
    })
    .filter((item) => (tokens.length > 0 ? item.hits > 0 : true) && item.priceOk)
    .sort((a, b) => b.hits - a.hits || Number(a.product.price_amount) - Number(b.product.price_amount));

  if (scored.length === 0) {
    return {
      status: 'no_match',
      message:
        parsedMaxPrice !== null
          ? `Hiện không có sản phẩm còn hàng khớp yêu cầu "${question}" trong mức giá tối đa ${parsedMaxPrice.toLocaleString('vi-VN')} ₫.`
          : `Hiện không tìm thấy sản phẩm còn hàng khớp yêu cầu "${question}" trong danh mục Demo.`,
      products: [],
    };
  }

  const top = scored.slice(0, 4).map((s) => s.product);
  const budgetNote =
    parsedMaxPrice !== null
      ? ` trong ngân sách ≤ ${parsedMaxPrice.toLocaleString('vi-VN')} ₫`
      : '';

  return {
    status: 'answered',
    message: `Tôi đã lọc ${top.length} sản phẩm còn hàng phù hợp nhất với "${question}"${budgetNote} (dữ liệu Demo). Bạn có thể bấm "+ So sánh" hoặc xem bằng chứng video bên dưới.`,
    products: top.map((p) => ({
      id: p.id,
      name: p.name,
      price_amount: p.price_amount,
      currency: 'VND',
      in_stock: p.in_stock,
      product_path: `/san-pham/${p.id}`,
    })),
  };
}
