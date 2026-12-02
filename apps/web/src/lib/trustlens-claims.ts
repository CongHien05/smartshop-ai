// ============================================================
// SMARTSHOP AI V4 — TRUSTLENS EVIDENCE & CLAIM VERIFICATION
// Grounded verification fixtures distinguishing seller claims,
// visual demonstrations, catalog specs, and AI interpretations.
// Never classifies missing evidence as fraud.
// ============================================================

export type ClaimSourceType =
  | 'seller_claim'
  | 'visual_demo'
  | 'catalog_spec'
  | 'ai_interpretation';

export type ClaimEvidenceType =
  | 'video_frame'
  | 'spec_sheet'
  | 'missing_evidence';

export type ClaimVerificationStatus =
  | 'supported'
  | 'contradicted'
  | 'insufficient'
  | 'not_evaluated';

export interface TrustLensClaim {
  id: string;
  videoId: string;
  productId: string;
  timestampSeconds: number;
  claimText: string;
  sourceType: ClaimSourceType;
  evidenceType: ClaimEvidenceType;
  verificationStatus: ClaimVerificationStatus;
  evidenceSummary: string;
}

export const CLAIM_SOURCE_LABELS: Record<ClaimSourceType, string> = {
  seller_claim: 'Tuyên bố của Seller',
  visual_demo: 'Hình ảnh trình diễn',
  catalog_spec: 'Thông số Catalog',
  ai_interpretation: 'Diễn giải hỗ trợ AI',
};

export const CLAIM_STATUS_META: Record<
  ClaimVerificationStatus,
  { label: string; badgeClass: string; shortNote: string }
> = {
  supported: {
    label: 'Được chứng minh bởi bằng chứng',
    badgeClass: 'bg-emerald-500/15 text-emerald-600 border-emerald-500/30',
    shortNote: 'Có đối chiếu khớp trong video hoặc thông số catalog.',
  },
  contradicted: {
    label: 'Mâu thuẫn với bằng chứng',
    badgeClass: 'bg-rose-500/15 text-rose-600 border-rose-500/30',
    shortNote: 'Thông tin đối chiếu không khớp với tuyên bố ban đầu.',
  },
  insufficient: {
    label: 'Chưa đủ bằng chứng',
    badgeClass: 'bg-amber-500/15 text-amber-600 border-amber-500/30',
    shortNote: 'Thiếu dữ liệu kiểm chứng; không kết luận sản phẩm sai phạm.',
  },
  not_evaluated: {
    label: 'Chưa đánh giá',
    badgeClass: 'bg-slate-500/15 text-slate-600 border-slate-400/30',
    shortNote: 'Tuyên bố chưa được đưa vào quy trình kiểm tra.',
  },
};

export const MOCK_TRUSTLENS_CLAIMS: TrustLensClaim[] = [
  {
    id: 'tl-01-1',
    videoId: 'vid-01',
    productId: 'prod-01',
    timestampSeconds: 4,
    claimText: 'Đệm tai da protein mềm, khung gọng có thể gập gọn',
    sourceType: 'visual_demo',
    evidenceType: 'video_frame',
    verificationStatus: 'supported',
    evidenceSummary: 'Khung hình tại 00:04 cho thấy trực tiếp cấu trúc gập và bề mặt đệm tai.',
  },
  {
    id: 'tl-01-2',
    videoId: 'vid-01',
    productId: 'prod-01',
    timestampSeconds: 10,
    claimText: 'Hỗ trợ chống ồn chủ động ANC & Bluetooth 5.3',
    sourceType: 'catalog_spec',
    evidenceType: 'spec_sheet',
    verificationStatus: 'supported',
    evidenceSummary: 'Khớp với thông số kỹ thuật đã khai báo trong Catalog (anc: Có, bluetooth: 5.3).',
  },
  {
    id: 'tl-01-3',
    videoId: 'vid-01',
    productId: 'prod-01',
    timestampSeconds: 14,
    claimText: 'Thời lượng pin thực tế đạt 30 giờ liên tục ở mức âm lượng tối đa',
    sourceType: 'seller_claim',
    evidenceType: 'missing_evidence',
    verificationStatus: 'insufficient',
    evidenceSummary: 'Catalog ghi 30 giờ nhưng video ngắn không đo kiểm liên tục 30 giờ; cần thêm dữ liệu đo thực tế.',
  },
  {
    id: 'tl-02-1',
    videoId: 'vid-02',
    productId: 'prod-02',
    timestampSeconds: 3,
    claimText: 'Chất liệu Cotton Organic 100% thoáng mát',
    sourceType: 'visual_demo',
    evidenceType: 'video_frame',
    verificationStatus: 'supported',
    evidenceSummary: 'Cận cảnh bề mặt vải tại 00:03 phù hợp với thuộc tính material trong Catalog.',
  },
  {
    id: 'tl-02-2',
    videoId: 'vid-02',
    productId: 'prod-11',
    timestampSeconds: 9,
    claimText: 'Quần Jogger co giãn 4 chiều kèm 2 túi khóa kéo',
    sourceType: 'catalog_spec',
    evidenceType: 'video_frame',
    verificationStatus: 'supported',
    evidenceSummary: 'Minh họa mặc thử tại 00:09 và khớp thông số Catalog (stretch: 4 chiều, pockets: 2 túi khóa kéo).',
  },
  {
    id: 'tl-03-1',
    videoId: 'vid-03',
    productId: 'prod-03',
    timestampSeconds: 5,
    claimText: 'Màn hình AMOLED 1.4" hiển thị rõ ngoài trời',
    sourceType: 'visual_demo',
    evidenceType: 'video_frame',
    verificationStatus: 'supported',
    evidenceSummary: 'Khung hình 00:05 trình diễn độ sáng màn hình cảm ứng.',
  },
  {
    id: 'tl-03-2',
    videoId: 'vid-03',
    productId: 'prod-03',
    timestampSeconds: 12,
    claimText: 'Chống nước 5ATM, hỗ trợ lặn sâu chuyên nghiệp',
    sourceType: 'seller_claim',
    evidenceType: 'spec_sheet',
    verificationStatus: 'contradicted',
    evidenceSummary: 'Catalog chỉ ghi chuẩn 5ATM (bơi lội/nước nông), không hỗ trợ lặn sâu chuyên nghiệp.',
  },
  {
    id: 'tl-04-1',
    videoId: 'vid-04',
    productId: 'prod-04',
    timestampSeconds: 4,
    claimText: 'Đế EVA + Rubber chống trượt, trọng lượng nhẹ 280g',
    sourceType: 'catalog_spec',
    evidenceType: 'video_frame',
    verificationStatus: 'supported',
    evidenceSummary: 'Kiểm tra độ đàn hồi đế giày ở 00:04, khớp thông số 280g trong Catalog.',
  },
  {
    id: 'tl-05-1',
    videoId: 'vid-05',
    productId: 'prod-06',
    timestampSeconds: 6,
    claimText: 'Đèn LED 3 chế độ sáng, tích hợp cổng sạc USB',
    sourceType: 'visual_demo',
    evidenceType: 'video_frame',
    verificationStatus: 'supported',
    evidenceSummary: 'Thao tác chạm chuyển 3 chế độ sáng tại 00:06 khớp thông số Catalog.',
  },
  {
    id: 'tl-06-1',
    videoId: 'vid-06',
    productId: 'prod-09',
    timestampSeconds: 5,
    claimText: 'Loa mini chuẩn IPX7, pin phát nhạc 12 giờ',
    sourceType: 'catalog_spec',
    evidenceType: 'spec_sheet',
    verificationStatus: 'not_evaluated',
    evidenceSummary: 'Video trình diễn âm thanh tại 00:05; thông số pin 12 giờ chưa được kiểm chứng độc lập.',
  },
];

export function getTrustLensClaimsForVideo(videoId: string): TrustLensClaim[] {
  return MOCK_TRUSTLENS_CLAIMS.filter((c) => c.videoId === videoId).sort(
    (a, b) => a.timestampSeconds - b.timestampSeconds
  );
}

export function getTrustLensClaimsForProduct(productId: string): TrustLensClaim[] {
  return MOCK_TRUSTLENS_CLAIMS.filter((c) => c.productId === productId).sort(
    (a, b) => a.timestampSeconds - b.timestampSeconds
  );
}

export function getProductEvidenceQualityScore(productId: string): number {
  const claims = getTrustLensClaimsForProduct(productId);
  if (claims.length === 0) return 0;
  const supported = claims.filter((c) => c.verificationStatus === 'supported').length;
  const contradicted = claims.filter((c) => c.verificationStatus === 'contradicted').length;
  return Math.max(0, supported * 1.2 - contradicted * 1.5);
}
