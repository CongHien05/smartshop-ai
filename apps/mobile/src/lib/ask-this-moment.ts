// ============================================================
// ASK THIS MOMENT (Demo, grounded) — KHÔNG phải suy luận đa phương thức.
// Chỉ truy xuất các tuyên bố TrustLens do con người biên soạn quanh mốc thời
// gian hiện tại + khớp từ khóa. Nếu không có bằng chứng -> trả "insufficient".
// Không sinh nội dung mới, không mô phỏng ASR/OCR/Vision.
// ============================================================

import type { TrustLensClaim } from './types';
import { getClaimsForVideo } from './recommendation-engine';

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
}

const STOPWORDS = new Set([
  'là', 'có', 'không', 'của', 'và', 'này', 'gì', 'như', 'thế', 'nào', 'cho', 'tôi',
  'sản', 'phẩm', 'video', 'đang', 'được', 'bao', 'nhiêu', 'hỏi', 'về',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

export function answerThisMoment(params: {
  videoId: string;
  currentTimeSec: number;
  question: string;
}): MomentAnswer {
  const claims = getClaimsForVideo(params.videoId);
  const tokens = tokenize(params.question);

  if (claims.length === 0) {
    return {
      status: 'insufficient',
      message: 'Video này chưa có chú thích bằng chứng nên chưa thể trả lời dựa trên nội dung video.',
      citations: [],
    };
  }

  const scored: MomentCitation[] = claims.map((claim) => {
    const hay = `${claim.claimText} ${claim.evidenceSummary}`.toLowerCase();
    const keywordHits = tokens.reduce((n, t) => (hay.includes(t) ? n + 1 : n), 0);
    const inWindow = Math.abs(claim.timestampSeconds - params.currentTimeSec) <= MOMENT_WINDOW_SEC;
    return { claim, inWindow, keywordHits };
  });

  const relevant = scored
    .filter((c) => c.keywordHits > 0 || (tokens.length === 0 && c.inWindow))
    .sort(
      (a, b) =>
        Number(b.inWindow) - Number(a.inWindow) ||
        b.keywordHits - a.keywordHits ||
        a.claim.timestampSeconds - b.claim.timestampSeconds
    );

  if (relevant.length === 0) {
    return {
      status: 'insufficient',
      message:
        'Chưa đủ bằng chứng để trả lời câu hỏi này tại khoảnh khắc hiện tại. Hệ thống không suy đoán nội dung ngoài các chú thích đã được biên soạn.',
      citations: [],
    };
  }

  return {
    status: 'grounded',
    message: `Tìm thấy ${relevant.length} chú thích liên quan trong video. Đây là nội dung được biên soạn thủ công (Demo), không phải kết quả nhận dạng hình ảnh/giọng nói.`,
    citations: relevant.slice(0, 3),
  };
}
