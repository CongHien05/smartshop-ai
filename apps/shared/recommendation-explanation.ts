export interface RecommendationExplanation {
  strategy: 'content' | 'popularity' | 'recent';
  personalized: boolean;
  fallback_reason: string | null;
}

export function explainRecommendation(result: RecommendationExplanation): string {
  const strategy = {
    content: result.personalized ? 'Theo nội dung và lịch sử đơn đã giao' : 'Theo nội dung sản phẩm',
    popularity: 'Theo mức độ phổ biến từ đơn đã giao',
    recent: 'Theo sản phẩm mới còn hàng',
  }[result.strategy];
  const fallback: Record<string, string> = {
    NO_CONTENT_MATCH: 'Không tìm thấy nội dung tương đồng',
    NO_ELIGIBLE_SIGNAL: 'Chưa có tín hiệu phù hợp',
    NO_ELIGIBLE_ITEMS: 'Chưa có sản phẩm đủ điều kiện',
  };
  return [strategy, result.personalized ? 'Cá nhân hóa' : 'Chưa cá nhân hóa',
    result.fallback_reason ? fallback[result.fallback_reason] ?? 'Máy chủ sử dụng phương án dự phòng' : null].filter(Boolean).join(' · ');
}
