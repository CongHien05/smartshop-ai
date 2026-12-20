// ============================================================
// TRUSTLENS EVIDENCE REPOSITORY (Stage 1 + Stage 4 Shared Source)
// Single source of truth used by Video Feed, TrustLens Hub,
// Ask This Moment, Smart Compare & Recommendation Engine.
// Enforces provenance, version/duration match & forbids
// claiming visual support on unrelated technical fixtures/fallbacks.
// ============================================================

import type { ProductDetail, TrustLensClaim, VideoCard } from '../types';
import { MOCK_PRODUCTS, MOCK_TRUSTLENS_CLAIMS, MOCK_VIDEOS } from '../mocks/catalog';
import {
  isTechnicalPlaybackFixture,
  resolveMediaManifest,
  type MediaManifestEntry,
} from '../video/media-manifest';

export interface ResolvedVideoEvidence {
  manifest: MediaManifestEntry;
  isTechnicalFixture: boolean;
  isFallbackActive: boolean;
  evidenceAvailable: boolean;
  noticeText: string;
  claims: TrustLensClaim[];
  supportedVisualCount: number;
  supportedCatalogCount: number;
  contradictedCount: number;
}

/**
 * Checks whether a timestamp fits cleanly inside the current media's verified duration.
 */
export function isClaimTimestampValid(
  claim: TrustLensClaim,
  videoDurationMs: number | null | undefined
): boolean {
  if (!Number.isFinite(claim.timestampSeconds) || claim.timestampSeconds < 0) return false;
  if (!videoDurationMs || videoDurationMs <= 0) return true;
  return claim.timestampSeconds <= videoDurationMs / 1000 + 0.01;
}

/**
 * Resolves TrustLens claims for a video while checking:
 * 1) whether generic technical fallback has replaced main media (if so, main claims MUST NOT be shown),
 * 2) whether current video is a technical placeholder (flower/bunny/jellyfish -> visual support disallowed),
 * 3) whether mediaVersion and timestamps still match.
 */
export function getVideoEvidenceBundle(params: {
  video: VideoCard;
  usingFallback?: boolean;
  claimsCatalog?: TrustLensClaim[];
}): ResolvedVideoEvidence {
  const allClaims = params.claimsCatalog ?? MOCK_TRUSTLENS_CLAIMS;
  const manifest = resolveMediaManifest(params.video);

  if (params.usingFallback) {
    return {
      manifest,
      isTechnicalFixture: true,
      isFallbackActive: true,
      evidenceAvailable: false,
      noticeText:
        'Đang phát Clip dự phòng kỹ thuật (CC0) — không hiển thị hay áp dụng bằng chứng hoặc mốc thời gian từ nguồn chính.',
      claims: [],
      supportedVisualCount: 0,
      supportedCatalogCount: 0,
      contradictedCount: 0,
    };
  }

  const techFixture = isTechnicalPlaybackFixture(manifest.mediaKind);

  const matchingClaims = allClaims
    .filter((c) => {
      if (c.videoId !== params.video.id) return false;
      if (c.mediaVersion && c.mediaVersion !== manifest.mediaVersion) return false;
      return isClaimTimestampValid(c, params.video.duration_ms ?? manifest.actualDurationMs);
    })
    .map((c): TrustLensClaim => {
      // Safeguard: NEVER allow visual_demo to read as 'supported' on unrelated sample animation/flower/jellyfish!
      if (techFixture && c.sourceType === 'visual_demo' && c.verificationStatus === 'supported') {
        return {
          ...c,
          verificationStatus: 'insufficient',
          rationale:
            'Clip kỹ thuật (CC0/CC-BY) chỉ dùng để kiểm thử phát lại — chưa có bằng chứng hình ảnh sản phẩm thực tế.',
        };
      }
      return c;
    })
    .sort((a, b) => a.timestampSeconds - b.timestampSeconds);

  const supportedVisualCount = matchingClaims.filter(
    (c) => c.sourceType === 'visual_demo' && c.verificationStatus === 'supported'
  ).length;
  const supportedCatalogCount = matchingClaims.filter(
    (c) => c.sourceType !== 'visual_demo' && c.verificationStatus === 'supported'
  ).length;
  const contradictedCount = matchingClaims.filter(
    (c) => c.verificationStatus === 'contradicted'
  ).length;

  const noticeText = techFixture
    ? 'Clip hiện tại là nguồn mẫu kỹ thuật (CC0/CC-BY) để kiểm thử trình phát. Chưa có video quay sản phẩm thật nên không chấm điểm xác thực hình ảnh.'
    : 'Mốc kiểm chứng được đối chiếu theo phiên bản video đã gắn nhãn. Thiếu bằng chứng không đồng nghĩa sản phẩm vi phạm.';

  return {
    manifest,
    isTechnicalFixture: techFixture,
    isFallbackActive: false,
    evidenceAvailable: matchingClaims.length > 0,
    noticeText,
    claims: matchingClaims,
    supportedVisualCount,
    supportedCatalogCount,
    contradictedCount,
  };
}

/**
 * Normalizes a single claim against its video fixture type so technical
 * placeholder footage NEVER produces visual 'supported' badges anywhere in UI.
 */
export function normalizeClaimAgainstVideo(
  claim: TrustLensClaim,
  videos: VideoCard[] = MOCK_VIDEOS
): TrustLensClaim {
  const vid = videos.find((v) => v.id === claim.videoId);
  const isTech = vid ? isTechnicalPlaybackFixture(vid) : true;
  if (isTech && claim.sourceType === 'visual_demo' && claim.verificationStatus === 'supported') {
    return {
      ...claim,
      verificationStatus: 'insufficient',
      rationale:
        claim.rationale ||
        'Clip kỹ thuật (CC0/CC-BY) chỉ dùng để kiểm thử phát lại — chưa có bằng chứng hình ảnh sản phẩm thực tế.',
    };
  }
  return claim;
}

export function getNormalizedTrustLensClaims(options?: {
  videos?: VideoCard[];
  claimsCatalog?: TrustLensClaim[];
}): TrustLensClaim[] {
  const videos = options?.videos ?? MOCK_VIDEOS;
  const claimsCatalog = options?.claimsCatalog ?? MOCK_TRUSTLENS_CLAIMS;
  return claimsCatalog.map((c) => normalizeClaimAgainstVideo(c, videos));
}

/**
 * Computes product evidence summary strictly distinguishing:
 * - visual_demo supported on real product media (weight 1.2)
 * - catalog_spec verified metadata completeness (weight 0.6)
 * - contradicted claim penalty (-1.5)
 * Never rewards technical fixture visual claims!
 */
export function getProductEvidenceBreakdown(
  productId: string,
  options?: {
    videos?: VideoCard[];
    claimsCatalog?: TrustLensClaim[];
    products?: ProductDetail[];
  }
): {
  claims: TrustLensClaim[];
  visualSupportedCount: number;
  catalogSupportedCount: number;
  contradictedCount: number;
  evidenceScore: number;
} {
  const videos = options?.videos ?? MOCK_VIDEOS;
  const claimsCatalog = options?.claimsCatalog ?? MOCK_TRUSTLENS_CLAIMS;

  const rawClaims = claimsCatalog
    .filter((c) => c.productId === productId)
    .map((c) => normalizeClaimAgainstVideo(c, videos))
    .sort((a, b) => a.timestampSeconds - b.timestampSeconds);

  const visualSupportedCount = rawClaims.filter(
    (c) => c.sourceType === 'visual_demo' && c.verificationStatus === 'supported'
  ).length;
  const catalogSupportedCount = rawClaims.filter(
    (c) => c.sourceType === 'catalog_spec' && c.verificationStatus === 'supported'
  ).length;
  const contradictedCount = rawClaims.filter(
    (c) => c.verificationStatus === 'contradicted'
  ).length;

  const rawScore = visualSupportedCount * 1.2 + catalogSupportedCount * 0.6 - contradictedCount * 1.5;

  return {
    claims: rawClaims,
    visualSupportedCount,
    catalogSupportedCount,
    contradictedCount,
    evidenceScore: Math.max(0, Math.round(rawScore * 100) / 100),
  };
}

export function getVerifiedProductForClaim(
  claim: TrustLensClaim,
  products: ProductDetail[] = MOCK_PRODUCTS
): ProductDetail | undefined {
  return products.find((p) => p.id === claim.productId);
}
