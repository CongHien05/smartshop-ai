// ============================================================
// EXPERIMENTAL / OPTIONAL FRAME2SHOP ADAPTER (Stage 4 — GATED OFF)
// Proposal & offline curated lookup boundary for future real product clips.
// NEVER enabled on V6.1 production paths until real 9:16 product footage
// and verified frame-annotation indices exist.
// ============================================================

export const ENABLE_EXPERIMENTAL_FRAME2SHOP = false;

export interface Frame2ShopProposalRequest {
  videoId: string;
  mediaKind: 'technical_fixture' | 'product_demo' | 'generic_cc0_fallback';
  frameTimestampSec: number;
  productIds: string[];
  enableExperimentalOverride?: boolean;
}

export interface Frame2ShopCandidateRegion {
  productId: string;
  confidenceLabel: 'curated_annotation_mock';
  frameRangeSec: [number, number];
  note: string;
}

export interface Frame2ShopProposalResult {
  status: 'disabled' | 'blocked_technical_fixture' | 'experimental_mock_annotation_only';
  proposals: Frame2ShopCandidateRegion[];
  disclaimer: string;
}

export function resolveFrame2ShopProposals(
  req: Frame2ShopProposalRequest
): Frame2ShopProposalResult {
  const enabled = req.enableExperimentalOverride ?? ENABLE_EXPERIMENTAL_FRAME2SHOP;
  if (!enabled) {
    return {
      status: 'disabled',
      proposals: [],
      disclaimer:
        'Frame2Shop đang tắt mặc định (Experimental Gate OFF) cho tới khi có clip sản phẩm thật và dữ liệu khung hình đối chiếu.',
    };
  }

  if (req.mediaKind !== 'product_demo') {
    return {
      status: 'blocked_technical_fixture',
      proposals: [],
      disclaimer:
        'Không chạy truy xuất vùng khung hình sản phẩm trên clip mẫu kỹ thuật hoặc nguồn dự phòng CC0.',
    };
  }

  const proposals: Frame2ShopCandidateRegion[] = req.productIds.slice(0, 2).map((productId) => ({
    productId,
    confidenceLabel: 'curated_annotation_mock',
    frameRangeSec: [Math.max(0, Math.floor(req.frameTimestampSec)), Math.floor(req.frameTimestampSec) + 2],
    note: 'Đề xuất ánh xạ khung hình dựa trên annotation giả lập trong Lab (không phải model ML thị giác trực tiếp).',
  }));

  return {
    status: 'experimental_mock_annotation_only',
    proposals,
    disclaimer:
      'Kết quả thử nghiệm từ annotation tĩnh (chưa kết nối pipeline trích xuất đặc trưng trực tiếp).',
  };
}
