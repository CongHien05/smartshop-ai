// Logic thuần (không phụ thuộc react-native) để dùng chung và kiểm thử bằng Node.
// Theo API-DESIGN-v1.0 mục 2.1 và mục 4.

export interface ApiErrorBody {
  code: string;
  message: string;
  request_id?: string;
}

/** 7 route PUB theo API Design v1.0 mục 4 (method GET). */
const PUBLIC_ROUTE_PATTERNS: RegExp[] = [
  /^\/categories$/,
  /^\/products$/,
  /^\/products\/[^/]+$/,
  /^\/shops\/[^/]+$/,
  /^\/videos\/feed$/,
  /^\/videos\/[^/]+\/playback$/,
  /^\/videos\/[^/]+\/products$/,
];

export function isPublicRoute(method: string, path: string): boolean {
  if (method.toUpperCase() !== 'GET') return false;
  const pathname = path.split('?')[0];
  return PUBLIC_ROUTE_PATTERNS.some((re) => re.test(pathname));
}

export function getEdgeFunctionName(method: string, path: string): 'api-v1-public' | 'api-v1-private' {
  return isPublicRoute(method, path) ? 'api-v1-public' : 'api-v1-private';
}

/** Thay tiền tố /api/v1 đúng một lần: GET /products -> <url>/functions/v1/api-v1-public/products */
export function buildEdgeUrl(baseUrl: string, method: string, path: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${cleanBase}/functions/v1/${getEdgeFunctionName(method, cleanPath)}${cleanPath}`;
}

/** Thông báo tiếng Việt theo error.code (API Design mục 6). */
export function describeApiError(error: ApiErrorBody): string {
  const map: Record<string, string> = {
    UNAUTHENTICATED: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
    NOT_FOUND: 'Không tìm thấy dữ liệu yêu cầu.',
    VALIDATION_ERROR: 'Dữ liệu gửi lên chưa hợp lệ.',
    MULTIPLE_SELLERS: 'Mỗi lần thanh toán chỉ áp dụng cho sản phẩm của một cửa hàng.',
    INSUFFICIENT_STOCK: 'Một số sản phẩm không còn đủ hàng.',
    PRICE_CHANGED: 'Giá đã thay đổi. Vui lòng xem lại báo giá.',
    QUOTE_EXPIRED: 'Báo giá đã hết hạn. Vui lòng tạo báo giá mới.',
    CHECKOUT_OUTCOME_UNKNOWN: 'Chưa rõ kết quả đặt đơn. Vui lòng thử lại với cùng mã giao dịch.',
    IDEMPOTENCY_CONFLICT: 'Thông tin đơn đã thay đổi so với mã giao dịch cũ.',
    IDEMPOTENCY_KEY_EXPIRED: 'Mã giao dịch đã hết hạn. Vui lòng làm mới báo giá.',
    RATE_LIMITED: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
    MEDIA_UNAVAILABLE: 'Video tạm thời không khả dụng.',
    AI_UNAVAILABLE: 'Trợ lý AI tạm thời không khả dụng.',
    AI_TIMEOUT: 'Trợ lý AI phản hồi quá chậm. Vui lòng thử lại.',
    SERVICE_UNAVAILABLE: error.message,
    TIMEOUT: error.message,
    NETWORK_UNAVAILABLE: error.message,
  };
  return map[error.code] ?? 'Đã có lỗi xảy ra. Vui lòng thử lại.';
}

/** Signed playback URL hết hạn: cần lấy lại trước khi phát (API mục 4.5). */
export function isPlaybackUrlExpired(expiresAtIso: string, skewMs = 15000, now = Date.now()): boolean {
  const t = new Date(expiresAtIso).getTime();
  return !Number.isFinite(t) || t - skewMs <= now;
}

/** Đọc khóa công khai Supabase theo .env.example (PUBLISHABLE_KEY) hoặc tên ANON_KEY cũ. */
export function getSupabasePublishableKey(): string | undefined {
  return (
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
    undefined
  );
}

export function isRealModeConfigured(): boolean {
  return Boolean(process.env.EXPO_PUBLIC_SUPABASE_URL && getSupabasePublishableKey());
}
