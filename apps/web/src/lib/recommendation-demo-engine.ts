'use client';

// ============================================================
// SMARTSHOP AI — DEMO AI RECOMMENDATION ENGINE (IN-MEMORY)
// Deterministic weighted scoring with explicit opt-in consent.
// No device fingerprinting, no hidden tracking, in-memory only.
// ============================================================

import type { ProductCard, Category } from '@/lib/types';
import { MOCK_PRODUCT_CARDS, MOCK_CATEGORIES, MOCK_SELLER_VIDEOS } from '@/lib/mocks';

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

export interface RecommendedProductItem {
  product: ProductCard;
  score: number;
  reason: string;
  matchedCategory?: string;
}

// ---- In-memory singleton state (resets on full reload unless user opts in) ----

let consentGranted = false;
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

export function getPersonalizationConsent(): boolean {
  return consentGranted;
}

export function setPersonalizationConsent(enabled: boolean): void {
  consentGranted = enabled;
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

// ---- Helper: map video -> categoryIds & productIds ----

function getVideoMetadata(videoId: string): { categoryIds: string[]; productIds: string[] } {
  const sellerVid = MOCK_SELLER_VIDEOS.find((v) => v.id === videoId);
  // Fallback map for demo videos not in MOCK_SELLER_VIDEOS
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

// ---- Record Signals (only when consentGranted === true) ----

export function recordVideoSignal(params: {
  videoId: string;
  type: VideoInteractionType;
  watchSeconds?: number;
  durationSeconds?: number;
  productId?: string;
}): void {
  if (!consentGranted) return;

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

// ---- Deterministic Weighted Scoring ----
// Weights:
// - Product click from video: +5.0
// - Like video (linked products): +3.0
// - Video completed: +2.5
// - Watch ratio (watchSeconds / durationSeconds): up to +2.0
// - Same category affinity: +1.5 per category weight
// - Skip penalty: -1.5

export function getRecommendedProducts(limit = 4): RecommendedProductItem[] {
  const categoryScores: Map<string, number> = new Map();
  const productScores: Map<string, number> = new Map();
  const productReasons: Map<string, string> = new Map();

  if (!consentGranted || signalStore.size === 0) {
    // Fallback deterministic popular products (in-stock first) when no consent or no signals yet
    return MOCK_PRODUCT_CARDS.filter((p) => p.in_stock)
      .slice(0, limit)
      .map((product) => {
        const cat = MOCK_CATEGORIES.find((c) => c.id === product.category_id);
        return {
          product,
          score: 0.5,
          reason: consentGranted
            ? 'Hãy xem thêm video hoặc nhấn vào sản phẩm để AI cá nhân hóa gợi ý cho bạn.'
            : 'Gợi ý phổ biến trên SmartShop AI (chưa bật cá nhân hóa theo video).',
          matchedCategory: cat?.name,
        };
      });
  }

  // Accumulate raw weights
  for (const sig of signalStore.values()) {
    const ratio = sig.durationSeconds > 0 ? Math.min(sig.watchSeconds / sig.durationSeconds, 1) : 0;
    let videoInterest = ratio * 2.0;
    if (sig.completed) videoInterest += 2.5;
    if (sig.liked) videoInterest += 3.0;
    if (sig.skipped) videoInterest -= 1.5;

    for (const catId of sig.categoryIds) {
      categoryScores.set(catId, (categoryScores.get(catId) ?? 0) + videoInterest);
    }

    for (const pid of sig.productIds) {
      const prev = productScores.get(pid) ?? 0;
      productScores.set(pid, prev + videoInterest);

      if (sig.liked && !productReasons.has(pid)) {
        productReasons.set(pid, 'Bạn đã thích video giới thiệu sản phẩm này.');
      } else if (sig.completed && !productReasons.has(pid)) {
        productReasons.set(pid, 'Bạn đã xem trọn vẹn video có sản phẩm này.');
      } else if (ratio >= 0.4 && !productReasons.has(pid)) {
        productReasons.set(pid, 'Dựa trên thời gian bạn xem video liên quan.');
      }
    }

    for (const clickedId of sig.productClickedIds) {
      productScores.set(clickedId, (productScores.get(clickedId) ?? 0) + 5.0);
      productReasons.set(clickedId, 'Bạn đã quan tâm và mở xem sản phẩm từ video.');
    }
  }

  // Score all in-stock products
  const scored: RecommendedProductItem[] = [];
  for (const product of MOCK_PRODUCT_CARDS) {
    if (!product.in_stock) continue;

    const directScore = productScores.get(product.id) ?? 0;
    const catScore = (categoryScores.get(product.category_id) ?? 0) * 0.6;
    const totalRaw = directScore + catScore;

    // Threshold: skip negatively-scored or zero-affinity products unless needed
    if (totalRaw <= 0.2) continue;

    const cat: Category | undefined = MOCK_CATEGORIES.find((c) => c.id === product.category_id);
    const normalizedScore = Math.min(Math.round((totalRaw / 10) * 100) / 100, 1);
    const reason =
      productReasons.get(product.id) ??
      (cat
        ? `Cùng danh mục "${cat.name}" với video bạn vừa xem.`
        : 'Phù hợp với sở thích xem video của bạn.');

    scored.push({
      product,
      score: normalizedScore,
      reason,
      matchedCategory: cat?.name,
    });
  }

  // Sort descending by score, then by product id for determinism
  scored.sort((a, b) => b.score - a.score || a.product.id.localeCompare(b.product.id));

  // Deduplicate and fill up to limit if needed
  const result = scored.slice(0, limit);
  if (result.length < limit) {
    const existingIds = new Set(result.map((r) => r.product.id));
    for (const product of MOCK_PRODUCT_CARDS) {
      if (!product.in_stock || existingIds.has(product.id)) continue;
      const cat = MOCK_CATEGORIES.find((c) => c.id === product.category_id);
      result.push({
        product,
        score: 0.3,
        reason: 'Sản phẩm nổi bật khác trên SmartShop AI.',
        matchedCategory: cat?.name,
      });
      if (result.length >= limit) break;
    }
  }

  return result;
}
