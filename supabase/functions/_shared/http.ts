const errors = {
  VALIDATION_ERROR: [400, "Dữ liệu yêu cầu không hợp lệ."],
  IDEMPOTENCY_KEY_INVALID: [400, "Khóa xác nhận đơn hàng không hợp lệ."],
  UNAUTHENTICATED: [401, "Vui lòng đăng nhập."],
  FORBIDDEN: [403, "Bạn không có quyền thực hiện thao tác này."],
  NOT_FOUND: [404, "Không tìm thấy tài nguyên."],
  APPLICATION_PENDING: [409, "Đã có yêu cầu đang chờ duyệt."],
  ALREADY_SELLER: [409, "Tài khoản đã có quyền bán hàng."],
  CATEGORY_ALREADY_EXISTS: [409, "Danh mục này đã tồn tại."],
  APPLICATION_STATE_CONFLICT: [409, "Trạng thái yêu cầu đã thay đổi."],
  ORDER_STATE_CONFLICT: [409, "Trạng thái đơn hàng đã thay đổi."],
  STOCK_CHANGED: [409, "Tồn kho đã thay đổi."],
  STOCK_LIMIT_EXCEEDED: [409, "Số lượng vượt giới hạn tồn kho."],
  PRODUCT_NOT_READY: [409, "Sản phẩm chưa sẵn sàng."],
  PRODUCT_UNAVAILABLE: [409, "Sản phẩm hiện không thể mua."],
  INSUFFICIENT_STOCK: [409, "Tồn kho không đủ."],
  PRICE_CHANGED: [409, "Giá đã thay đổi. Vui lòng kiểm tra lại."],
  CART_CHANGED: [409, "Giỏ hàng đã thay đổi."],
  QUOTE_EXPIRED: [409, "Báo giá đã hết hạn."],
  IDEMPOTENCY_CONFLICT: [409, "Khóa xác nhận đã được dùng với nội dung khác."],
  UPLOAD_INCOMPLETE: [409, "Tệp chưa được tải lên hoàn tất."],
  REVIEW_ALREADY_EXISTS: [409, "Bạn đã đánh giá sản phẩm này."],
  REVIEW_NOT_ELIGIBLE: [422, "Sản phẩm phải thuộc đơn hàng đã giao của bạn."],
  VIDEO_NOT_READY: [409, "Video chưa sẵn sàng."],
  IDEMPOTENCY_KEY_EXPIRED: [410, "Khóa xác nhận đơn hàng đã hết hạn."],
  UPLOAD_EXPIRED: [410, "Phiên tải lên đã hết hạn."],
  PAYLOAD_TOO_LARGE: [413, "Dữ liệu gửi lên vượt giới hạn."],
  CART_SELECTION_INVALID: [422, "Các dòng đã chọn trong giỏ không hợp lệ."],
  MULTIPLE_SELLERS: [422, "Các sản phẩm phải thuộc cùng một cửa hàng."],
  QUOTE_INVALID: [422, "Dữ liệu báo giá không hợp lệ."],
  ORDER_TOTAL_OUT_OF_RANGE: [422, "Tổng tiền đơn hàng vượt giới hạn."],
  MEDIA_INVALID: [422, "Tệp không hợp lệ."],
  PRODUCT_LINK_INVALID: [422, "Sản phẩm liên kết không hợp lệ."],
  RATE_LIMITED: [429, "Bạn đã gửi quá nhiều yêu cầu."],
  SERVICE_UNAVAILABLE: [503, "Dịch vụ tạm thời chưa sẵn sàng."],
  MEDIA_UNAVAILABLE: [503, "Dịch vụ nội dung tạm thời chưa sẵn sàng."],
  AI_UNAVAILABLE: [503, "Trợ lý tạm thời chưa sẵn sàng."],
  CHECKOUT_OUTCOME_UNKNOWN: [503, "Chưa xác định được kết quả đặt hàng."],
  AI_TIMEOUT: [504, "Trợ lý phản hồi quá thời gian chờ."],
  INTERNAL_ERROR: [500, "Có lỗi xảy ra. Vui lòng thử lại."],
} as const;

export type ErrorCode = keyof typeof errors;

export class ApiError extends Error {
  constructor(readonly code: ErrorCode, readonly retryAfter?: number) {
    super(code);
    this.name = "ApiError";
  }
}

export function responseHeaders(allowedOrigin?: string): Headers {
  const headers = new Headers({
    "X-Request-Id": crypto.randomUUID(),
    "Cache-Control": "no-store",
    Vary: "Origin",
  });
  if (allowedOrigin) {
    headers.set("Access-Control-Allow-Origin", allowedOrigin);
    headers.set("Access-Control-Expose-Headers", "X-Request-Id, Retry-After");
  }
  return headers;
}

function json(headers: Headers, status: number, body: unknown): Response {
  const outputHeaders = new Headers(headers);
  outputHeaders.set("Content-Type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(body), { status, headers: outputHeaders });
}

function validRetryAfter(seconds: number | undefined): seconds is number {
  return typeof seconds === "number" && Number.isSafeInteger(seconds) &&
    seconds >= 0;
}

export function successResponse(
  headers: Headers,
  status: 200 | 201 | 202 | 204,
  data: unknown,
  retryAfter?: number,
): Response {
  if (status === 204) return new Response(null, { status, headers });
  if (
    data === undefined || typeof data === "function" || typeof data === "symbol"
  ) {
    throw new ApiError("INTERNAL_ERROR");
  }
  const outputHeaders = new Headers(headers);
  if (status === 202) {
    if (!validRetryAfter(retryAfter)) throw new ApiError("INTERNAL_ERROR");
    outputHeaders.set("Retry-After", String(retryAfter));
  }
  return json(outputHeaders, status, { data });
}

export function errorResponse(headers: Headers, error: unknown): Response {
  const known = error instanceof ApiError && Object.hasOwn(errors, error.code);
  const code = known &&
      (error.code !== "RATE_LIMITED" || validRetryAfter(error.retryAfter))
    ? error.code
    : "INTERNAL_ERROR";
  const [status, message] = errors[code];
  const outputHeaders = new Headers(headers);
  if (
    known && (status === 429 || status === 503) &&
    validRetryAfter(error.retryAfter)
  ) {
    outputHeaders.set("Retry-After", String(error.retryAfter));
  }
  return json(outputHeaders, status, {
    error: { code, message, request_id: headers.get("X-Request-Id") },
  });
}

export type JsonObject = Record<string, unknown>;
export type FieldCheck = (value: unknown) => boolean;
export type Fields = Record<string, FieldCheck>;

export function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null &&
    Object.getPrototypeOf(value) === Object.prototype;
}

export function matchesFields(
  value: unknown,
  required: Fields,
  optional: Fields = {},
): value is JsonObject {
  return isObject(value) &&
    Object.entries(required).every(([key, check]) =>
      Object.hasOwn(value, key) && check(value[key])
    ) &&
    Object.entries(value).every(([key, field]) =>
      Object.hasOwn(required, key) ||
      (Object.hasOwn(optional, key) && optional[key](field))
    );
}

async function readBody(request: Request, limit: number): Promise<string> {
  const length = request.headers.get("Content-Length");
  if (length !== null && !/^\d+$/.test(length)) {
    throw new ApiError("VALIDATION_ERROR");
  }
  if (length !== null && Number(length) > limit) {
    throw new ApiError("PAYLOAD_TOO_LARGE");
  }
  if (!request.body) return "";

  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  let size = 0;
  let result = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return result + decoder.decode();
      size += value.byteLength;
      if (size > limit) throw new ApiError("PAYLOAD_TOO_LARGE");
      result += decoder.decode(value, { stream: true });
    }
  } catch (error) {
    void reader.cancel().catch(() => {});
    if (error instanceof ApiError) throw error;
    throw new ApiError("VALIDATION_ERROR");
  } finally {
    reader.releaseLock();
  }
}

export async function parseBody(
  request: Request,
  limit: number,
  shape?: { required: Fields; optional?: Fields },
): Promise<JsonObject | undefined> {
  const raw = await readBody(request, limit);
  if (!shape) {
    if (raw !== "") throw new ApiError("VALIDATION_ERROR");
    return undefined;
  }
  if (
    request.headers.get("Content-Type")?.split(";", 1)[0].trim()
      .toLowerCase() !== "application/json"
  ) {
    throw new ApiError("VALIDATION_ERROR");
  }
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new ApiError("VALIDATION_ERROR");
  }
  if (!matchesFields(value, shape.required, shape.optional)) {
    throw new ApiError("VALIDATION_ERROR");
  }
  return value;
}
