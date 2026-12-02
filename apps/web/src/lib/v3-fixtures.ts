// ============================================================
// SMARTSHOP AI V3 — VERIFIED DEMO FIXTURES
// Video evidence markers and attribute tags authored for Demo Mode.
// No AI vision model claims; sources are explicitly labeled.
// ============================================================

export type EvidenceSourceType =
  | 'video_demo'
  | 'seller_info'
  | 'verified_spec'
  | 'ai_interpretation';

export interface VideoEvidenceMarker {
  id: string;
  videoId: string;
  timestampSeconds: number;
  title: string;
  description: string;
  sourceType: EvidenceSourceType;
  productIds: string[];
}

export const EVIDENCE_SOURCE_LABELS: Record<EvidenceSourceType, string> = {
  video_demo: 'Trình diễn trong video',
  seller_info: 'Thông tin từ Seller',
  verified_spec: 'Thông số xác thực',
  ai_interpretation: 'Diễn giải hỗ trợ bởi AI',
};

export const MOCK_VIDEO_EVIDENCE_MARKERS: VideoEvidenceMarker[] = [
  {
    id: 'ev-01-1',
    videoId: 'vid-01',
    timestampSeconds: 4,
    title: 'Chất liệu đệm tai & khung gọng',
    description: 'Cận cảnh lớp đệm tai da protein mềm và phần gọng gập gọn trên tay người giới thiệu.',
    sourceType: 'video_demo',
    productIds: ['prod-01'],
  },
  {
    id: 'ev-01-2',
    videoId: 'vid-01',
    timestampSeconds: 10,
    title: 'Thử nghiệm bật/tắt chống ồn ANC',
    description: 'Minh họa thao tác chuyển chế độ chống ồn chủ động và kiểm tra độ trễ kết nối Bluetooth.',
    sourceType: 'video_demo',
    productIds: ['prod-01'],
  },
  {
    id: 'ev-01-3',
    videoId: 'vid-01',
    timestampSeconds: 14,
    title: 'Phụ kiện cáp sạc & hộp đựng',
    description: 'Mở hộp cho thấy cáp sạc USB-C đi kèm theo thông số Seller công bố.',
    sourceType: 'seller_info',
    productIds: ['prod-01'],
  },
  {
    id: 'ev-02-1',
    videoId: 'vid-02',
    timestampSeconds: 3,
    title: 'Độ co giãn vải Cotton Organic',
    description: 'Kiểm tra độ dày và bề mặt vải áo thun Cotton Organic 100% dưới ánh sáng tự nhiên.',
    sourceType: 'video_demo',
    productIds: ['prod-02'],
  },
  {
    id: 'ev-02-2',
    videoId: 'vid-02',
    timestampSeconds: 9,
    title: 'Phối đồ cùng Quần Jogger 4D',
    description: 'Thử mặc thực tế áo thun kết hợp quần jogger co giãn 4 chiều khi di chuyển.',
    sourceType: 'video_demo',
    productIds: ['prod-02', 'prod-11'],
  },
  {
    id: 'ev-03-1',
    videoId: 'vid-03',
    timestampSeconds: 5,
    title: 'Màn hình AMOLED 1.4" ngoài trời',
    description: 'Hiển thị mặt đồng hồ SmartBand GT5 và kiểm tra độ sáng cảm ứng.',
    sourceType: 'video_demo',
    productIds: ['prod-03'],
  },
  {
    id: 'ev-03-2',
    videoId: 'vid-03',
    timestampSeconds: 12,
    title: 'Đo nhịp tim & chống nước 5ATM',
    description: 'Thử tính năng đo nhịp tim và kiểm tra khả năng kháng nước bề mặt theo mô tả.',
    sourceType: 'verified_spec',
    productIds: ['prod-03'],
  },
  {
    id: 'ev-04-1',
    videoId: 'vid-04',
    timestampSeconds: 4,
    title: 'Đế EVA & độ bám chống trượt',
    description: 'Kiểm tra độ đàn hồi đế giày Urban Runner V2 và rãnh chống trượt.',
    sourceType: 'video_demo',
    productIds: ['prod-04'],
  },
  {
    id: 'ev-04-2',
    videoId: 'vid-04',
    timestampSeconds: 11,
    title: 'Thân lưới Mesh thoáng khí',
    description: 'Cận cảnh lớp lưới thoáng khí và trọng lượng nhẹ 280g khi mang chạy bộ.',
    sourceType: 'seller_info',
    productIds: ['prod-04'],
  },
  {
    id: 'ev-05-1',
    videoId: 'vid-05',
    timestampSeconds: 6,
    title: '3 chế độ sáng Đèn bàn LED',
    description: 'Thử chạm cảm ứng chuyển đổi 3 mức sáng bảo vệ mắt và cổng sạc USB tích hợp.',
    sourceType: 'video_demo',
    productIds: ['prod-06'],
  },
  {
    id: 'ev-06-1',
    videoId: 'vid-06',
    timestampSeconds: 5,
    title: 'Âm thanh 360° & chuẩn IPX7',
    description: 'Thử phát nhạc ngoài trời với loa mini chống nước IPX7 và kích thước cầm tay.',
    sourceType: 'video_demo',
    productIds: ['prod-09'],
  },
];

export function getEvidenceForVideo(videoId: string): VideoEvidenceMarker[] {
  return MOCK_VIDEO_EVIDENCE_MARKERS.filter((m) => m.videoId === videoId).sort(
    (a, b) => a.timestampSeconds - b.timestampSeconds
  );
}

export function getEvidenceForProduct(productId: string): VideoEvidenceMarker[] {
  return MOCK_VIDEO_EVIDENCE_MARKERS.filter((m) =>
    m.productIds.includes(productId)
  ).sort((a, b) => a.timestampSeconds - b.timestampSeconds);
}

export function formatTimestampMmSs(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const min = Math.floor(s / 60);
  const sec = s % 60;
  return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
}
