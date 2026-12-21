// Logic thuần (không phụ thuộc react-native) để dùng chung và kiểm thử bằng Node.
// Theo API-DESIGN-v1.0 mục 2.1, mục 3, mục 4 và mục 6.

export interface ApiErrorBody {
  code: string;
  message: string;
  request_id?: string;
}

/** Các tuyến đọc qua gateway công khai. */
const PUBLIC_ROUTE_PATTERNS: RegExp[] = [
  /^\/categories$/,
  /^\/products$/,
  /^\/products\/[^/]+$/,
  /^\/products\/[^/]+\/reviews$/,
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

/** Chuẩn hóa lỗi khi Kong/Edge Relay không trả vỏ JSON chuẩn { error: { code, message } }. */
export function normalizeMobileRelayError(
  status: number,
  parsedBody: unknown,
  requestId: string | null,
  options?: { isCheckoutConfirm?: boolean; isTimeout?: boolean }
): ApiErrorBody {
  if (
    parsedBody &&
    typeof parsedBody === 'object' &&
    'error' in parsedBody &&
    parsedBody.error &&
    typeof parsedBody.error === 'object'
  ) {
    const errObj = parsedBody.error as Record<string, unknown>;
    if (typeof errObj.code === 'string' && typeof errObj.message === 'string') {
      return {
        code: errObj.code,
        message: errObj.message,
        request_id:
          typeof errObj.request_id === 'string' ? errObj.request_id : requestId ?? undefined,
      };
    }
  }

  if (
    options?.isCheckoutConfirm &&
    (options.isTimeout || status === 502 || status === 503 || status === 504)
  ) {
    return {
      code: 'CHECKOUT_OUTCOME_UNKNOWN',
      message:
        'Chưa xác định kết quả đặt hàng do mất phản hồi máy chủ. Vui lòng giữ phiên để đối soát.',
      request_id: requestId ?? undefined,
    };
  }

  if (status === 401) {
    return {
      code: 'UNAUTHENTICATED',
      message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
      request_id: requestId ?? undefined,
    };
  }
  if (status === 403) {
    return {
      code: 'FORBIDDEN',
      message: 'Bạn không có quyền thực hiện thao tác này.',
      request_id: requestId ?? undefined,
    };
  }
  if (status === 404) {
    return {
      code: 'NOT_FOUND',
      message: 'Không tìm thấy dữ liệu yêu cầu.',
      request_id: requestId ?? undefined,
    };
  }
  if (status === 429) {
    return {
      code: 'RATE_LIMITED',
      message: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
      request_id: requestId ?? undefined,
    };
  }
  if (status >= 500) {
    return {
      code: 'SERVICE_UNAVAILABLE',
      message: 'Máy chủ tạm thời không khả dụng. Vui lòng thử lại sau.',
      request_id: requestId ?? undefined,
    };
  }
  return {
    code: 'INTERNAL_ERROR',
    message: 'Phản hồi từ máy chủ không hợp lệ.',
    request_id: requestId ?? undefined,
  };
}

/** Thông báo tiếng Việt theo error.code (API Design mục 3 & mục 6). */
export function describeApiError(error: ApiErrorBody): string {
  const map: Record<string, string> = {
    AUTH_INVALID_CREDENTIALS: 'Email hoặc mật khẩu không đúng. Vui lòng thử lại.',
    AUTH_INPUT_INVALID: error.message || 'Thông tin xác thực chưa hợp lệ.',
    AUTH_RECOVERY_INVALID: 'Liên kết hoặc mã khôi phục không hợp lệ, đã dùng hoặc đã hết hạn.',
    AUTH_REVOCATION_UNCONFIRMED:
      'Đã kết thúc phiên trên thiết bị, nhưng chưa xác nhận thu hồi phiên trên máy chủ.',
    AUTH_UNAVAILABLE: error.message || 'Dịch vụ xác thực tạm thời không khả dụng.',
    UNAUTHENTICATED: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
    NOT_FOUND: 'Không tìm thấy dữ liệu yêu cầu.',
    VALIDATION_ERROR: 'Dữ liệu gửi lên chưa hợp lệ.',
    APPLICATION_PENDING: 'Bạn đã có đơn đăng ký Seller đang chờ duyệt.',
    ALREADY_SELLER: 'Tài khoản của bạn đã có quyền Người bán.',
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
export function readMobileApiOrigin(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value.trim());
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/') {
      return undefined;
    }
    const loopback = ['localhost', '127.0.0.1', '10.0.2.2'].includes(url.hostname);
    if (url.protocol === 'https:' || (url.protocol === 'http:' && loopback)) return url.origin;
  } catch { /* Cấu hình không hợp lệ. */ }
  return undefined;
}

export function getSupabasePublishableKey(): string | undefined {
  return (
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    undefined
  );
}

export function isRealModeConfigured(): boolean {
  const key = getSupabasePublishableKey();
  return Boolean(readMobileApiOrigin(process.env.EXPO_PUBLIC_SUPABASE_URL) && key && !/^(PLACEHOLDER_|sb_secret_)/i.test(key));
}
