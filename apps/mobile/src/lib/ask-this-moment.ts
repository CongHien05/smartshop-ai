// ============================================================
// ASK THIS MOMENT (Demo, grounded — Stage 1 & Stage 4)
// NOT multimodal ASR/OCR/Vision inference.
// Captures snapshot (videoId, mediaVersion, currentTimeSec),
// distinguishes Catalog/Seller/Video sources, blocks answers
// on generic fallback, and abstains cleanly when evidence missing.
// ============================================================

import type { TrustLensClaim } from './types';
import { MOCK_TRUSTLENS_CLAIMS } from './mocks/catalog';
import { getClaimsForVideo } from './recommendation-engine';
import { isClaimTimestampValid } from './evidence/evidence-repository';

export const MOMENT_WINDOW_SEC = 6;

export interface MomentCitation {
  claim: TrustLensClaim;
  inWindow: boolean;
  keywordHits: number;
}

export interface MomentAnswer {
  status: 'grounded' | 'insufficient';
  message: string;
  citations: MomentCitation[];
  snapshotVideoId?: string;
  snapshotMediaVersion?: string;
  snapshotTimeSec?: number;
}

const STOPWORDS = new Set([
  'là', 'có', 'không', 'của', 'và', 'này', 'gì', 'như', 'thế', 'nào', 'cho', 'tôi',
  'sản', 'phẩm', 'video', 'đang', 'được', 'bao', 'nhiêu', 'hỏi', 'về', 'thêm', 'nó',
  'chưa', 'đúng', 'hay', 'hỗ', 'trợ', 'chống', 'năm', 'cần', 'mấy', 'nên', 'với',
]);

function tokenize(text: string): string[] {
  return text
    .slice(0, 500)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}.\s]/gu, ' ')
    .replace(/(^|\s)\.+|\.+(\s|$)/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^\.+|\.+$/g, ''))
    .filter((t) => t.length >= 1 && !STOPWORDS.has(t) && (t.length >= 2 || /^\d+$/.test(t)));
}

export function answerThisMoment(params: {
  videoId: string;
  currentTimeSec: number;
  question: string;
  mediaVersion?: string;
  videoDurationMs?: number | null;
  isFallbackActive?: boolean;
  isTechnicalFixture?: boolean;
  claimsOverride?: TrustLensClaim[];
}): MomentAnswer {
  const safeQuestion = params.question.trim();

  if (params.isFallbackActive) {
    return {
      status: 'insufficient',
      message:
        'Đang phát Clip dự phòng kỹ thuật (CC0) nên không có dữ liệu bằng chứng gắn với nguồn video chính.',
      citations: [],
      snapshotVideoId: params.videoId,
      snapshotMediaVersion: params.mediaVersion,
      snapshotTimeSec: params.currentTimeSec,
    };
  }

  if (!safeQuestion) {
    return {
      status: 'insufficient',
      message: 'Vui lòng nhập câu hỏi cụ thể về sản phẩm tại khoảnh khắc này.',
      citations: [],
      snapshotVideoId: params.videoId,
      snapshotMediaVersion: params.mediaVersion,
      snapshotTimeSec: params.currentTimeSec,
    };
  }

  if (!Number.isFinite(params.currentTimeSec) || params.currentTimeSec < 0) {
    return {
      status: 'insufficient',
      message: 'Mốc thời gian không hợp lệ nên chưa thể truy xuất bằng chứng.',
      citations: [],
    };
  }

  const rawClaims = params.claimsOverride
    ? params.claimsOverride
        .filter((c) => c.videoId === params.videoId)
        .map((c) =>
          params.isTechnicalFixture && c.sourceType === 'visual_demo' && c.verificationStatus === 'supported'
            ? {
                ...c,
                verificationStatus: 'insufficient' as const,
                rationale:
                  c.rationale ||
                  'Clip kỹ thuật (CC0/CC-BY) — không chứng minh bằng chứng hình ảnh sản phẩm.',
              }
            : c
        )
    : getClaimsForVideo(params.videoId);

  const claims = rawClaims.filter((c) => {
    if (params.mediaVersion && c.mediaVersion && c.mediaVersion !== params.mediaVersion) {
      return false;
    }
    return isClaimTimestampValid(c, params.videoDurationMs);
  });

  if (claims.length === 0) {
    return {
      status: 'insufficient',
      message: 'Video này chưa có chú thích bằng chứng phù hợp phiên bản hiện tại nên chưa thể trả lời.',
      citations: [],
      snapshotVideoId: params.videoId,
      snapshotMediaVersion: params.mediaVersion,
      snapshotTimeSec: params.currentTimeSec,
    };
  }

  const tokens = tokenize(safeQuestion);
  const scored: MomentCitation[] = claims.map((claim) => {
    // Retrieve purely against factual claim text + evidence summary (ignore prompt directives inside strings)
    const hayText = `${claim.claimText} ${claim.evidenceSummary} ${claim.sourceReference ?? ''}`;
    const hayTokenSet = new Set(tokenize(hayText));
    const keywordHits = tokens.reduce(
      (n, t) => (hayTokenSet.has(t) ? n + 1 : n),
      0
    );
    const inWindow = Math.abs(claim.timestampSeconds - params.currentTimeSec) <= MOMENT_WINDOW_SEC;
    return { claim, inWindow, keywordHits };
  });

  const sortedRelevant = scored
    .filter((c) => c.keywordHits > 0 || (tokens.length === 0 && c.inWindow))
    .sort(
      (a, b) =>
        b.keywordHits - a.keywordHits ||
        Number(b.inWindow) - Number(a.inWindow) ||
        a.claim.timestampSeconds - b.claim.timestampSeconds
    );

  // Drop weak single-keyword tail noise when top hit has strong multi-token relevance
  const topHits = sortedRelevant[0]?.keywordHits ?? 0;
  const minAcceptedHits = topHits >= 3 ? Math.max(2, Math.ceil(topHits * 0.4)) : 0;
  const relevant = sortedRelevant.filter((c) => c.keywordHits >= minAcceptedHits);

  if (relevant.length === 0) {
    return {
      status: 'insufficient',
      message:
        'Chưa đủ bằng chứng để trả lời câu hỏi này tại khoảnh khắc hiện tại. Hệ thống không tự suy diễn ngoài dữ liệu đã lưu.',
      citations: [],
      snapshotVideoId: params.videoId,
      snapshotMediaVersion: params.mediaVersion,
      snapshotTimeSec: params.currentTimeSec,
    };
  }

  const sourceHint = params.isTechnicalFixture
    ? 'Đây là dữ liệu đối chiếu Catalog/Seller (Clip kỹ thuật chưa phải video quay sản phẩm thật, không phải nhận dạng hình ảnh/LLM).'
    : 'Đây là chú thích được kiểm tra theo mốc thời gian (Demo quy tắc, không phải suy đoán tự do).';

  return {
    status: 'grounded',
    message: `Tìm thấy ${relevant.length} chú thích liên quan tại mốc này. ${sourceHint}`,
    citations: relevant.slice(0, 3),
    snapshotVideoId: params.videoId,
    snapshotMediaVersion: params.mediaVersion,
    snapshotTimeSec: params.currentTimeSec,
  };
}

export { MOCK_TRUSTLENS_CLAIMS };
