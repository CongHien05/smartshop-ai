export function confirmationResponse(request: Request): Response {
  const headers = {
    "content-type": "text/plain; charset=utf-8",
    "cache-control": "no-store",
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, {
      status: 405,
      headers: { ...headers, allow: "GET, HEAD" },
    });
  }
  const query = new URL(request.url).searchParams;
  const error = query.has("error") || query.has("error_code") ||
    query.has("error_description");
  const message = error
    ? "SmartShop AI — Liên kết xác nhận không hợp lệ hoặc đã hết hạn. Vui lòng mở liên kết mới nhất."
    : "SmartShop AI — Yêu cầu xác nhận email đã được xử lý. Quay lại ứng dụng Expo Go hoặc Web và đăng nhập bằng mật khẩu đã tạo. Nếu chưa xác nhận được, hãy kiểm tra email mới nhất.";
  return new Response(request.method === "HEAD" ? null : message, {
    status: 200,
    headers,
  });
}
