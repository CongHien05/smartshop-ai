// ============================================================
// SMARTSHOP AI MOBILE — RECOMMENDATION, TRUSTLENS, COMPARE,
// INTENTPILOT & EVALUATION ENGINE (DETERMINISTIC DEMO)
// ============================================================

import type {
  ProductDetail,
  TrustLensClaim,
  FairFeedControls,
  AiAnswer,
} from './types';
import {
  MOCK_PRODUCTS,
  MOCK_CATEGORIES,
  MOCK_SHOPS,
  MOCK_VIDEOS,
  MOCK_TRUSTLENS_CLAIMS,
} from './mocks/catalog';
import {
  getProductEvidenceBreakdown,
  normalizeClaimAgainstVideo,
} from './evidence/evidence-repository';
import { parseVndInteger } from './commerce/cart-logic';
import { normalizeVietnameseText } from './commerce/search-filter';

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
}

export const DEFAULT_FAIRFEED: FairFeedControls = {
  personalRelevance: 1.0,
  priceSuitability: 1.0,
  discoveryDiversity: 1.0,
  evidenceQuality: 1.0,
  repetitionAvoidance: 1.0,
};

export const REQUIREMENT_OPTIONS: { id: string; label: string; keywords: string[] }[] = [
  { id: 'waterproof', label: 'Chống nước / Kháng nước', keywords: ['chống nước', 'kháng nước', 'ipx7', '5atm', 'chống thấm'] },
  { id: 'long_battery', label: 'Pin lâu / Thời lượng cao', keywords: ['pin', 'giờ', 'ngày', 'usb'] },
  { id: 'lightweight', label: 'Nhẹ, dễ mang theo', keywords: ['nhẹ', 'mini', '280g', '150g', 'compact'] },
  { id: 'sports_ready', label: 'Thể thao / Chạy bộ', keywords: ['thể thao', 'chạy bộ', 'gym', 'hiit', 'cardio', 'jogger'] },
  { id: 'work_study', label: 'Học online / Làm việc', keywords: ['làm việc', 'laptop', 'bảo vệ mắt', 'học', 'usb'] },
];

export interface FeatureContribution {
  key: string;
  label: string;
  points: number;
  detail: string;
}

export interface RecommendedProductItem {
  product: ProductDetail;
  rawScore: number;
  score: number; // 0..1
  reason: string;
  matchedCategory: string;
  contributions: FeatureContribution[];
  budgetStatus: 'within' | 'slightly_over' | 'over' | 'unset';
  missingInfo: string[];
}

function clampFairFeedWeight(val: number): number {
  if (!Number.isFinite(val)) return 1.0;
  return Math.max(0, Math.min(2.0, val));
}

export function computeNormalizedFairFeedWeights(ff: FairFeedControls): FairFeedControls {
  const safe: FairFeedControls = {
    personalRelevance: clampFairFeedWeight(ff.personalRelevance),
    priceSuitability: clampFairFeedWeight(ff.priceSuitability),
    discoveryDiversity: clampFairFeedWeight(ff.discoveryDiversity),
    evidenceQuality: clampFairFeedWeight(ff.evidenceQuality),
    repetitionAvoidance: clampFairFeedWeight(ff.repetitionAvoidance),
  };
  const sum =
    safe.personalRelevance +
    safe.priceSuitability +
    safe.discoveryDiversity +
    safe.evidenceQuality +
    safe.repetitionAvoidance;
  if (sum <= 0) {
    return {
      personalRelevance: 0.2,
      priceSuitability: 0.2,
      discoveryDiversity: 0.2,
      evidenceQuality: 0.2,
      repetitionAvoidance: 0.2,
    };
  }
  return {
    personalRelevance: Math.round((safe.personalRelevance / sum) * 1000) / 1000,
    priceSuitability: Math.round((safe.priceSuitability / sum) * 1000) / 1000,
    discoveryDiversity: Math.round((safe.discoveryDiversity / sum) * 1000) / 1000,
    evidenceQuality: Math.round((safe.evidenceQuality / sum) * 1000) / 1000,
    repetitionAvoidance: Math.round((safe.repetitionAvoidance / sum) * 1000) / 1000,
  };
}

export function getClaimsForVideo(videoId: string): TrustLensClaim[] {
  return MOCK_TRUSTLENS_CLAIMS.filter((c) => c.videoId === videoId)
    .map((c) => normalizeClaimAgainstVideo(c, MOCK_VIDEOS))
    .sort((a, b) => a.timestampSeconds - b.timestampSeconds);
}

export function getClaimsForProduct(productId: string): TrustLensClaim[] {
  return getProductEvidenceBreakdown(productId).claims;
}

export function getEvidenceQualityScore(productId: string): number {
  return getProductEvidenceBreakdown(productId).evidenceScore;
}

function searchText(p: ProductDetail): string {
  const attrs = Object.values(p.attributes ?? {})
    .map((v) => (Array.isArray(v) ? v.join(' ') : String(v)))
    .join(' ');
  return `${p.name} ${p.description ?? ''} ${attrs}`.toLowerCase();
}

export function computeRecommendations(params: {
  catalog?: ProductDetail[];
  signals: VideoSignal[];
  consentGranted: boolean;
  preferredCategoryIds: string[];
  budgetLimitVnd: number | null;
  strictBudgetFilter?: boolean;
  mustHaveRequirements?: string[];
  fairFeed?: FairFeedControls;
  limit?: number;
}): RecommendedProductItem[] {
  const budgetCap = params.budgetLimitVnd !== null && params.budgetLimitVnd > 0 ? params.budgetLimitVnd : null;
  const catalog = (params.catalog ?? MOCK_PRODUCTS).filter((p) => {
    if (!p.in_stock) return false;
    if (params.strictBudgetFilter && budgetCap !== null && Number(p.price_amount) > budgetCap) {
      return false;
    }
    return true;
  });
  if (catalog.length === 0) return [];

  const rawFf = params.fairFeed ?? DEFAULT_FAIRFEED;
  const ff: FairFeedControls = {
    personalRelevance: clampFairFeedWeight(rawFf.personalRelevance),
    priceSuitability: clampFairFeedWeight(rawFf.priceSuitability),
    discoveryDiversity: clampFairFeedWeight(rawFf.discoveryDiversity),
    evidenceQuality: clampFairFeedWeight(rawFf.evidenceQuality),
    repetitionAvoidance: clampFairFeedWeight(rawFf.repetitionAvoidance),
  };
  const limit = params.limit ?? 5;

  // Dedupe repeated videoId entries cleanly (anti-gaming guard)
  const dedupedSignalsMap = new Map<string, VideoSignal>();
  if (params.consentGranted) {
    for (const sig of params.signals) {
      dedupedSignalsMap.set(sig.videoId, sig);
    }
  }
  const activeSignals = Array.from(dedupedSignalsMap.values());

  const catAffinity = new Map<string, number>();
  const directScore = new Map<string, number>();
  const contribsMap = new Map<string, FeatureContribution[]>();

  for (const sig of activeSignals) {
    const ratio =
      sig.durationSeconds > 0
        ? Math.min(Math.max(sig.watchSeconds, 0) / sig.durationSeconds, 1)
        : 0;
    const watchPts = Math.round(ratio * 2.0 * 100) / 100;
    const compPts = sig.completed ? 2.5 : 0;
    const likePts = sig.liked ? 3.0 : 0;
    const skipPts = sig.skipped ? -1.5 : 0;
    const vidPts = Math.round((watchPts + compPts + likePts + skipPts) * 100) / 100;

    for (const cId of sig.categoryIds) {
      catAffinity.set(cId, (catAffinity.get(cId) ?? 0) + vidPts);
    }

    for (const pid of sig.productIds) {
      directScore.set(pid, (directScore.get(pid) ?? 0) + vidPts);
      const list = contribsMap.get(pid) ?? [];
      if (watchPts > 0) {
        list.push({
          key: `watch-${sig.videoId}`,
          label: 'Thời lượng xem video',
          points: watchPts,
          detail: `Xem ${Math.round(ratio * 100)}% video ${sig.videoId}`,
        });
      }
      if (sig.liked) {
        list.push({ key: `like-${sig.videoId}`, label: 'Thích video', points: likePts, detail: `Thích video ${sig.videoId}` });
      }
      if (sig.completed) {
        list.push({ key: `comp-${sig.videoId}`, label: 'Xem hết video', points: compPts, detail: `Xem trọn vẹn video ${sig.videoId}` });
      }
      if (sig.skipped) {
        list.push({ key: `skip-${sig.videoId}`, label: 'Lướt bỏ nhanh', points: skipPts, detail: `Lướt qua video ${sig.videoId} < 3s` });
      }
      contribsMap.set(pid, list);
    }

    for (const cid of sig.productClickedIds) {
      directScore.set(cid, (directScore.get(cid) ?? 0) + 5.0);
      const list = contribsMap.get(cid) ?? [];
      list.push({ key: `click-${sig.videoId}`, label: 'Mở sản phẩm từ video', points: 5.0, detail: `Mở xem sản phẩm từ video ${sig.videoId}` });
      contribsMap.set(cid, list);
    }
  }

  const prelim: RecommendedProductItem[] = catalog.map((product) => {
    const contributions: FeatureContribution[] = (contribsMap.get(product.id) ?? []).map((c) => ({
      ...c,
      points: Math.round(c.points * ff.personalRelevance * 100) / 100,
    }));

    const cat = MOCK_CATEGORIES.find((c) => c.id === product.category_id);

    if (params.preferredCategoryIds.includes(product.category_id)) {
      const pts = Math.round(3.5 * ff.personalRelevance * 100) / 100;
      if (pts !== 0) {
        contributions.push({
          key: 'pref-cat',
          label: 'Danh mục quan tâm',
          points: pts,
          detail: `Thuộc danh mục "${cat?.name ?? ''}" bạn đã chọn`,
        });
      }
    }

    const aff = (catAffinity.get(product.category_id) ?? 0) * 0.6 * ff.personalRelevance;
    if (aff > 0.1 && !directScore.has(product.id)) {
      const pts = Math.round(aff * 100) / 100;
      if (pts !== 0) {
        contributions.push({
          key: 'cat-aff',
          label: 'Cùng danh mục video đã xem',
          points: pts,
          detail: `Liên quan đến danh mục "${cat?.name ?? ''}"`,
        });
      }
    }

    const evBreakdown = getProductEvidenceBreakdown(product.id);
    const evPts = Math.round(evBreakdown.evidenceScore * ff.evidenceQuality * 100) / 100;
    if (evPts > 0 && ff.evidenceQuality > 0) {
      contributions.push({
        key: 'trustlens-ev',
        label: 'Chất lượng bằng chứng TrustLens',
        points: evPts,
        detail:
          evBreakdown.visualSupportedCount > 0
            ? `Có ${evBreakdown.visualSupportedCount} bằng chứng hình ảnh + ${evBreakdown.catalogSupportedCount} thông số Catalog`
            : `Khớp ${evBreakdown.catalogSupportedCount} thông số Catalog (chưa có video sản phẩm thật)`,
      });
    }

    let budgetStatus: RecommendedProductItem['budgetStatus'] = 'unset';
    if (budgetCap !== null) {
      const price = Number(product.price_amount);
      if (price <= budgetCap) {
        budgetStatus = 'within';
        const pts = Math.round(2.0 * ff.priceSuitability * 100) / 100;
        if (pts !== 0) {
          contributions.push({ key: 'budget-ok', label: 'Phù hợp ngân sách', points: pts, detail: 'Nằm trong giới hạn ngân sách' });
        }
      } else if (price <= budgetCap * 1.2) {
        budgetStatus = 'slightly_over';
        const pts = Math.round(-1.0 * ff.priceSuitability * 100) / 100;
        if (pts !== 0) {
          contributions.push({ key: 'budget-near', label: 'Vượt nhẹ ngân sách', points: pts, detail: 'Cao hơn ngân sách tối đa <= 20%' });
        }
      } else {
        budgetStatus = 'over';
        const pts = Math.round(-3.5 * ff.priceSuitability * 100) / 100;
        if (pts !== 0) {
          contributions.push({ key: 'budget-over', label: 'Vượt ngân sách', points: pts, detail: 'Vượt quá 20% ngân sách đặt ra' });
        }
      }
    }

    const txt = searchText(product);
    for (const reqId of params.mustHaveRequirements ?? []) {
      const opt = REQUIREMENT_OPTIONS.find((o) => o.id === reqId);
      if (opt && opt.keywords.some((kw) => txt.includes(kw))) {
        contributions.push({ key: `req-${reqId}`, label: `Khớp: ${opt.label}`, points: 1.5, detail: `Thông số khớp "${opt.label}"` });
      }
    }

    if (contributions.length === 0) {
      contributions.push({
        key: 'cold-start',
        label: 'Gợi ý Catalog (Cold-start)',
        points: 0.5,
        detail: params.consentGranted ? 'Chưa đủ tín hiệu xem video' : 'Cá nhân hóa đang tắt (mặc định)',
      });
    }

    // Mathematical invariant: rawScore is ALWAYS exact rounded sum of contributions
    const rawScore = Math.round(contributions.reduce((s, c) => s + c.points, 0) * 100) / 100;

    const missingInfo: string[] = [];
    if (!product.attributes || !('brand' in product.attributes)) missingInfo.push('Thương hiệu');
    if (evBreakdown.visualSupportedCount === 0) {
      missingInfo.push('Chưa có video quay sản phẩm thật');
    }
    if (evBreakdown.contradictedCount > 0) {
      missingInfo.push('Có tuyên bố Seller mâu thuẫn Catalog');
    }

    const pos = contributions.filter((c) => c.points > 0);
    const reason =
      pos.length > 0
        ? `Gợi ý vì: ${pos.slice(0, 2).map((c) => c.detail).join('; ')}.`
        : 'Sản phẩm còn hàng trong danh mục.';

    return {
      product,
      rawScore,
      score: Math.max(0, Math.min(Math.round((rawScore / 12) * 100) / 100, 1)),
      reason,
      matchedCategory: cat?.name ?? 'Khác',
      contributions,
      budgetStatus,
      missingInfo,
    };
  });

  prelim.sort((a, b) => b.rawScore - a.rawScore || a.product.id.localeCompare(b.product.id));

  const seenCats = new Map<string, number>();
  const diversified = prelim.map((item) => {
    const cnt = seenCats.get(item.product.category_id) ?? 0;
    seenCats.set(item.product.category_id, cnt + 1);
    const extras = [...item.contributions];

    if (cnt === 0 && ff.discoveryDiversity > 1.0) {
      const b = Math.round((ff.discoveryDiversity - 1.0) * 1.2 * 100) / 100;
      if (b !== 0) {
        extras.push({ key: 'ff-div', label: 'Khám phá đa dạng (FairFeed)', points: b, detail: 'Ưu tiên danh mục mới' });
      }
    }
    if (cnt >= 2 && item.rawScore > 0.5) {
      const p = Math.round(-0.8 * ff.repetitionAvoidance * 100) / 100;
      if (p !== 0) {
        extras.push({ key: 'ff-rep', label: 'Tránh lặp danh mục (FairFeed)', points: p, detail: 'Giảm lặp cùng danh mục' });
      }
    }

    const adj = Math.round(extras.reduce((s, c) => s + c.points, 0) * 100) / 100;

    return {
      ...item,
      rawScore: adj,
      score: Math.max(0, Math.min(Math.round((adj / 12) * 100) / 100, 1)),
      contributions: extras,
    };
  });

  diversified.sort((a, b) => b.rawScore - a.rawScore || a.product.id.localeCompare(b.product.id));
  return diversified.slice(0, limit);
}

// ---- Contextual Demo AI Chat ----

export function buildDemoAiAnswer(
  question: string,
  budgetLimitVnd: number | null,
  catalog: ProductDetail[] = MOCK_PRODUCTS
): AiAnswer {
  const qNorm = normalizeVietnameseText(question);
  let maxPrice = budgetLimitVnd;
  const kMatch = qNorm.match(/(?:duoi|<=?)\s*(\d+)\s*k/);
  const trMatch = qNorm.match(/(?:duoi|<=?)\s*(\d+(?:[.,]\d+)?)\s*(?:tr|trieu)/);
  if (kMatch) maxPrice = Number(kMatch[1]) * 1000;
  else if (trMatch) maxPrice = Math.round(Number(trMatch[1].replace(',', '.')) * 1_000_000);

  const stopWords = new Set([
    'duoi', 'cho', 'toi', 'can', 'tim', 'mua', 'san', 'pham', 'gia', 'trieu', 're', 'hon', 'tuong', 'tu', 'trong', 'ngan', 'sach',
  ]);
  const tokens = qNorm
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !stopWords.has(t) && !/^\d+k?$/.test(t));

  const hits = catalog
    .filter((p) => p.in_stock)
    .map((p) => {
      const txt = normalizeVietnameseText(searchText(p));
      const count = tokens.reduce((s, tk) => (txt.includes(tk) ? s + 1 : s), 0);
      const okPrice = maxPrice === null || parseVndInteger(p.price_amount) <= maxPrice;
      return { p, count, okPrice };
    })
    .filter((x) => (tokens.length > 0 ? x.count > 0 : true) && x.okPrice)
    .sort(
      (a, b) =>
        b.count - a.count || parseVndInteger(a.p.price_amount) - parseVndInteger(b.p.price_amount)
    );

  if (hits.length === 0) {
    return {
      status: 'no_match',
      message: `Không tìm thấy sản phẩm còn hàng khớp "${question}" trong danh mục Demo.`,
      products: [],
    };
  }

  return {
    status: 'answered',
    message: `Tìm thấy ${Math.min(4, hits.length)} sản phẩm còn hàng phù hợp với "${question}"${maxPrice ? ` (ngân sách ≤ ${maxPrice.toLocaleString('vi-VN')} ₫)` : ''}.`,
    products: hits.slice(0, 4).map(({ p }) => ({
      id: p.id,
      name: p.name,
      price_amount: p.price_amount,
      currency: 'VND',
      in_stock: p.in_stock,
      product_path: `/product/${p.id}`,
    })),
  };
}

// ---- IntentPilot Mission Planner ----

export interface MissionPlanResult {
  budgetVnd: number | null;
  selected: ProductDetail[];
  totalVnd: number;
  withinBudget: boolean | null;
  unfulfilledNeeds: string[];
  tradeOffs: string[];
  withinBudgetOption: { products: ProductDetail[]; totalVnd: number } | null;
  sellerGroups: { shopId: string; shopName: string; products: ProductDetail[]; subtotalVnd: number }[];
}

export function planMobileShoppingMission(params: {
  missionText: string;
  budgetVnd: number | null;
  mustHaveRequirements: string[];
  catalog?: ProductDetail[];
}): MissionPlanResult {
  const m = params.missionText.toLowerCase();
  let budget = params.budgetVnd !== null ? Math.round(params.budgetVnd) : null;
  if (!budget) {
    const tr = m.match(/(\d+(?:[.,]\d+)?)\s*(?:tr|triệu)/);
    const k = m.match(/(\d+)\s*k/);
    if (tr) budget = Math.round(Number(tr[1].replace(',', '.')) * 1_000_000);
    else if (k) budget = Math.round(Number(k[1]) * 1000);
  }

  const reqKeywords = (params.mustHaveRequirements ?? []).flatMap(
    (rid) => REQUIREMENT_OPTIONS.find((o) => o.id === rid)?.keywords ?? []
  );

  const inStock = (params.catalog ?? MOCK_PRODUCTS).filter((p) => p.in_stock);
  const slots = ['tai nghe', 'webcam', 'đèn', 'loa', 'áo', 'quần', 'giày', 'balo', 'đồng hồ', 'dây nhảy'];
  const requested = slots.filter((s) => m.includes(s));

  const selected: ProductDetail[] = [];
  const used = new Set<string>();
  const unfulfilledNeeds: string[] = [];

  for (const slot of requested) {
    const match = inStock
      .filter((p) => !used.has(p.id) && searchText(p).includes(slot))
      .sort((a, b) => {
        const aReqHits = reqKeywords.filter((kw) => searchText(a).includes(kw)).length;
        const bReqHits = reqKeywords.filter((kw) => searchText(b).includes(kw)).length;
        return (
          bReqHits - aReqHits ||
          Math.round(Number(a.price_amount)) - Math.round(Number(b.price_amount))
        );
      })[0];
    if (!match) {
      unfulfilledNeeds.push(`Không có "${slot}" còn hàng trong dữ liệu Demo hiện tại.`);
    } else {
      selected.push(match);
      used.add(match.id);
    }
  }

  if (selected.length === 0 && requested.length === 0) {
    const candidates =
      budget !== null
        ? inStock.filter((p) => Math.round(Number(p.price_amount)) <= budget)
        : inStock;
    selected.push(...(candidates.length > 0 ? candidates : inStock).slice(0, 2));
  }

  const totalVnd = selected.reduce((s, p) => s + Math.round(Number(p.price_amount)), 0);
  const withinBudget = budget !== null ? totalVnd <= budget : null;

  let withinBudgetOption: MissionPlanResult['withinBudgetOption'] = null;
  if (withinBudget === false && budget !== null && selected.length > 0) {
    const sortedCheap = [...selected].sort(
      (a, b) => Math.round(Number(a.price_amount)) - Math.round(Number(b.price_amount))
    );
    const trimmed: ProductDetail[] = [];
    let running = 0;
    for (const item of sortedCheap) {
      const pInt = Math.round(Number(item.price_amount));
      if (running + pInt <= budget) {
        trimmed.push(item);
        running += pInt;
      }
    }
    withinBudgetOption = { products: trimmed, totalVnd: running };
  }

  const groupMap = new Map<string, { shopId: string; shopName: string; products: ProductDetail[]; subtotalVnd: number }>();
  for (const p of selected) {
    const shop = MOCK_SHOPS.find((s) => s.id === p.shop_id);
    const cur = groupMap.get(p.shop_id) ?? { shopId: p.shop_id, shopName: shop?.name ?? p.shop_id, products: [], subtotalVnd: 0 };
    cur.products.push(p);
    cur.subtotalVnd += Math.round(Number(p.price_amount));
    groupMap.set(p.shop_id, cur);
  }
  const sellerGroups = Array.from(groupMap.values());

  const tradeOffs: string[] = [];
  if (withinBudget === false && budget !== null) {
    tradeOffs.push(`Tổng ước tính ${totalVnd.toLocaleString('vi-VN')} ₫ vượt ngân sách ${budget.toLocaleString('vi-VN')} ₫.`);
    if (withinBudgetOption && withinBudgetOption.products.length > 0) {
      tradeOffs.push(
        `Phương án vừa ngân sách (≤ ${budget.toLocaleString('vi-VN')} ₫): giữ ${withinBudgetOption.products.map((p) => p.name).join(' + ')} (${withinBudgetOption.totalVnd.toLocaleString('vi-VN')} ₫).`
      );
    } else if (budget > 0) {
      tradeOffs.push('Không đủ ngân sách để giữ dù chỉ 1 món trong các nhu cầu vừa chọn.');
    }
  }
  if (sellerGroups.length > 1) {
    tradeOffs.push(`Kế hoạch gồm ${sellerGroups.length} Seller khác nhau — khi checkout cần tạo từng đơn riêng theo quy tắc 1 Seller / 1 đơn.`);
  }
  if (tradeOffs.length === 0) {
    tradeOffs.push('Các sản phẩm phù hợp ngân sách và còn hàng trong Demo.');
  }

  return {
    budgetVnd: budget,
    selected,
    totalVnd,
    withinBudget,
    unfulfilledNeeds,
    tradeOffs,
    withinBudgetOption,
    sellerGroups,
  };
}

// ---- Smart Compare (2-4 Products, T02 Truthful VND Delta & Diff-Only Support) ----

const COMPARE_SPEC_LABELS: Record<string, string> = {
  brand: 'Thương hiệu',
  anc: 'Chống ồn ANC',
  bluetooth: 'Bluetooth',
  battery: 'Thời lượng pin',
  material: 'Chất liệu',
  fit: 'Kiểu dáng',
  sizes: 'Kích cỡ',
  display: 'Màn hình',
  waterproof: 'Kháng nước',
  sole: 'Đế giày',
  weight: 'Trọng lượng',
  capacity: 'Dung tích',
  laptop: 'Ngăn laptop',
  power: 'Công suất',
  modes: 'Chế độ sáng',
  usb: 'Cổng USB',
  rotation: 'Góc xoay',
  megapixels: 'Độ phân giải',
  zoom: 'Thu phóng',
  video: 'Quay video',
  adjustable: 'Điều chỉnh',
  stretch: 'Độ co giãn',
  pockets: 'Túi chứa',
};

export interface AlignedCompareAttributeRow {
  key: string;
  label: string;
  values: string[];
  differs: boolean;
}

export function analyzeMobileComparison(
  productIds: string[],
  budgetLimitVnd: number | null,
  catalog: ProductDetail[] = MOCK_PRODUCTS
) {
  const products = Array.from(new Set(productIds))
    .slice(0, 4)
    .map((id) => catalog.find((p) => p.id === id))
    .filter((p): p is ProductDetail => Boolean(p));

  const items = products.map((p) => {
    const cat = MOCK_CATEGORIES.find((c) => c.id === p.category_id)?.name ?? 'Chưa có thông tin';
    const shop = MOCK_SHOPS.find((s) => s.id === p.shop_id)?.name ?? 'Chưa có thông tin';
    const brand = typeof p.attributes?.brand === 'string' ? p.attributes.brand : 'Chưa có thông tin';
    const breakdown = getProductEvidenceBreakdown(p.id);
    const claims = breakdown.claims;
    const priceVnd = parseVndInteger(p.price_amount);
    const hasBudget = budgetLimitVnd !== null && budgetLimitVnd > 0;
    const withinBudget = hasBudget ? priceVnd <= budgetLimitVnd : null;
    const budgetDeltaVnd = hasBudget ? budgetLimitVnd - priceVnd : null;
    const budgetDeltaLabel = !hasBudget
      ? 'Chưa đặt ngân sách'
      : budgetDeltaVnd! >= 0
      ? `Còn ${budgetDeltaVnd!.toLocaleString('vi-VN')} ₫`
      : `Vượt ${Math.abs(budgetDeltaVnd!).toLocaleString('vi-VN')} ₫`;

    const missing: string[] = [];
    if (brand === 'Chưa có thông tin') missing.push('Thương hiệu');
    if (breakdown.visualSupportedCount === 0) missing.push('Chưa có video xác thực hình ảnh thực tế');
    if (breakdown.contradictedCount > 0) missing.push(`${breakdown.contradictedCount} điểm mâu thuẫn Seller vs Catalog`);

    return {
      product: p,
      cat,
      shop,
      brand,
      claims,
      breakdown,
      withinBudget,
      budgetDeltaVnd,
      budgetDeltaLabel,
      missing,
    };
  });

  const distinctCategories = new Set(items.map((i) => i.product.category_id));
  const isCrossCategory = distinctCategories.size > 1;

  const alignedAttributeRows: AlignedCompareAttributeRow[] = [];
  if (items.length >= 2 && !isCrossCategory) {
    const allKeys = Array.from(
      new Set(items.flatMap((i) => Object.keys(i.product.attributes ?? {})))
    );
    for (const key of allKeys) {
      const values = items.map((i) => {
        const raw = i.product.attributes?.[key];
        if (raw === undefined || raw === null || raw === '') return 'Chưa có thông tin';
        return Array.isArray(raw) ? raw.join(', ') : String(raw);
      });
      const differs = new Set(values).size > 1;
      alignedAttributeRows.push({
        key,
        label: COMPARE_SPEC_LABELS[key] ?? key,
        values,
        differs,
      });
    }
  }

  if (items.length < 2) {
    return {
      items,
      bestBudget: null,
      bestEvidence: null,
      isCrossCategory: false,
      alignedAttributeRows: [],
      note: 'Chọn ít nhất 2 sản phẩm từ Shop hoặc Video để bắt đầu đối chiếu.',
    };
  }

  const inStock = items.filter((i) => i.product.in_stock);
  const pool = inStock.length > 0 ? inStock : items;
  const bestBudget = [...pool].sort(
    (a, b) => parseVndInteger(a.product.price_amount) - parseVndInteger(b.product.price_amount)
  )[0];
  const bestEvidence = [...pool].sort(
    (a, b) => b.breakdown.evidenceScore - a.breakdown.evidenceScore
  )[0];

  if (isCrossCategory) {
    return {
      items,
      bestBudget: bestBudget.product,
      bestEvidence: bestEvidence.product,
      isCrossCategory: true,
      alignedAttributeRows: [],
      note: `Bạn đang so sánh sản phẩm khác danh mục (${Array.from(new Set(items.map((i) => i.cat))).join(' vs ')}). Chỉ đối chiếu giá, tồn kho, chênh lệch ngân sách và nguồn bằng chứng — không kết luận một món tốt hơn toàn diện.`,
    };
  }

  const evidenceTag =
    bestEvidence.breakdown.visualSupportedCount > 0
      ? 'có nhiều bằng chứng video xác thực hơn'
      : 'có nhiều thông số Catalog đối chiếu hơn (chưa có clip quay sản phẩm thật)';

  return {
    items,
    bestBudget: bestBudget.product,
    bestEvidence: bestEvidence.product,
    isCrossCategory: false,
    alignedAttributeRows,
    note:
      bestBudget.product.id === bestEvidence.product.id
        ? `${bestBudget.product.name} vừa tiết kiệm chi phí nhất vừa ${evidenceTag}.`
        : `${bestEvidence.product.name} ${evidenceTag}, trong khi ${bestBudget.product.name} tiết kiệm chi phí hơn.`,
  };
}

// ---- Reproducible Evaluation Harness (4 Models) ----

export interface MobileModelMetric {
  id: 'baseline_a' | 'baseline_b' | 'model_c' | 'model_d_v4';
  name: string;
  precisionAt4: number;
  ndcgAt4: number;
  budgetViolationRate: number;
  unsupportedRate: number;
}

function calcNdcgAtK(recIds: string[], relIds: string[], k: number): number {
  const top = recIds.slice(0, k);
  const relSet = new Set(relIds);
  let dcg = 0;
  for (let i = 0; i < top.length; i++) {
    if (relSet.has(top[i])) dcg += 1 / Math.log2(i + 2);
  }
  let idcg = 0;
  for (let i = 0; i < Math.min(k, relIds.length); i++) {
    idcg += 1 / Math.log2(i + 2);
  }
  return idcg > 0 ? dcg / idcg : 0;
}

export function runMobileEvaluationSummary() {
  const scenarios = [
    {
      id: 'sc-1',
      name: '1. Người dùng mới (Cold-start)',
      consent: false,
      cats: [] as string[],
      budget: null as number | null,
      signals: [] as VideoSignal[],
      relevant: ['prod-01', 'prod-02', 'prod-03', 'prod-04'],
    },
    {
      id: 'sc-2',
      name: '2. Yêu thích Điện tử + Video',
      consent: true,
      cats: ['cat-01'],
      budget: null,
      signals: [
        {
          videoId: 'vid-01',
          categoryIds: ['cat-01'],
          productIds: ['prod-01'],
          watchSeconds: 15,
          durationSeconds: 15,
          completed: true,
          skipped: false,
          liked: true,
          productClickedIds: ['prod-01'],
        },
      ],
      relevant: ['prod-01', 'prod-03', 'prod-09'],
    },
    {
      id: 'sc-3',
      name: '3. Giới hạn ngân sách ≤ 300k',
      consent: true,
      cats: [],
      budget: 300000,
      signals: [],
      relevant: ['prod-02', 'prod-06', 'prod-09', 'prod-10', 'prod-11'],
    },
    {
      id: 'sc-4',
      name: '4. Thích Thời trang & Chạy bộ',
      consent: true,
      cats: ['cat-02'],
      budget: 700000,
      signals: [
        {
          videoId: 'vid-04',
          categoryIds: ['cat-02'],
          productIds: ['prod-04'],
          watchSeconds: 15,
          durationSeconds: 15,
          completed: true,
          skipped: false,
          liked: true,
          productClickedIds: ['prod-04'],
        },
      ],
      relevant: ['prod-04', 'prod-02', 'prod-11'],
    },
  ];

  const k = 4;
  const inStock = MOCK_PRODUCTS.filter((p) => p.in_stock);
  const popOrder = inStock.map((p) => p.id);

  const evaluateLists = (
    id: MobileModelMetric['id'],
    name: string,
    lists: string[][]
  ): MobileModelMetric => {
    let sumP = 0;
    let sumNdcg = 0;
    let violations = 0;
    let constrained = 0;
    let unsupported = 0;
    let totalItems = 0;

    scenarios.forEach((sc, idx) => {
      const top = lists[idx] ?? [];
      const relSet = new Set(sc.relevant);
      const hits = top.filter((pid) => relSet.has(pid)).length;
      sumP += hits / k;
      sumNdcg += calcNdcgAtK(top, sc.relevant, k);

      for (const pid of top) {
        totalItems += 1;
        const claims = getClaimsForProduct(pid);
        if (!claims.some((c) => c.verificationStatus === 'supported')) {
          unsupported += 1;
        }
        if (sc.budget !== null) {
          const prod = MOCK_PRODUCTS.find((p) => p.id === pid);
          if (prod) {
            constrained += 1;
            if (Number(prod.price_amount) > sc.budget) violations += 1;
          }
        }
      }
    });

    return {
      id,
      name,
      precisionAt4: Math.round((sumP / scenarios.length) * 1000) / 1000,
      ndcgAt4: Math.round((sumNdcg / scenarios.length) * 1000) / 1000,
      budgetViolationRate:
        constrained > 0 ? Math.round((violations / constrained) * 1000) / 1000 : 0,
      unsupportedRate:
        totalItems > 0 ? Math.round((unsupported / totalItems) * 1000) / 1000 : 0,
    };
  };

  const aLists = scenarios.map(() => popOrder.slice(0, k));
  const bLists = scenarios.map((sc) => {
    if (sc.cats.length === 0) return popOrder.slice(0, k);
    const pref = inStock.filter((p) => sc.cats.includes(p.category_id)).map((p) => p.id);
    const rest = popOrder.filter((id) => !pref.includes(id));
    return [...pref, ...rest].slice(0, k);
  });
  const cRuns = scenarios.map((sc) =>
    computeRecommendations({
      signals: sc.signals,
      consentGranted: sc.consent,
      preferredCategoryIds: sc.cats,
      budgetLimitVnd: sc.budget,
      limit: k,
    })
  );
  const dRuns = scenarios.map((sc) =>
    computeRecommendations({
      signals: sc.signals,
      consentGranted: sc.consent,
      preferredCategoryIds: sc.cats,
      budgetLimitVnd: sc.budget,
      fairFeed: { ...DEFAULT_FAIRFEED, evidenceQuality: 1.5, priceSuitability: 1.4 },
      limit: k,
    })
  );

  const models: MobileModelMetric[] = [
    evaluateLists('baseline_a', 'Baseline A: Thứ tự Catalog', aLists),
    evaluateLists('baseline_b', 'Baseline B: Khớp Danh mục', bLists),
    evaluateLists('model_c', 'Model C: Hybrid V3', cRuns.map((r) => r.map((i) => i.product.id))),
    evaluateLists('model_d_v4', 'Model D: TrustLens + FairFeed V4', dRuns.map((r) => r.map((i) => i.product.id))),
  ];

  const modelD = models[3];

  return {
    catalogSize: MOCK_PRODUCTS.length,
    videoCount: MOCK_VIDEOS.length,
    claimCount: MOCK_TRUSTLENS_CLAIMS.length,
    avgPrecisionAt4: modelD.precisionAt4,
    budgetViolationRate: modelD.budgetViolationRate,
    models,
    scenarioRuns: scenarios.map((sc, idx) => ({
      id: sc.id,
      name: sc.name,
      relevant: sc.relevant,
      topResults: dRuns[idx],
    })),
  };
}
