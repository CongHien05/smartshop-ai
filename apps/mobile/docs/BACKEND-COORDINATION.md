# SMARTSHOP AI V6.1 / V7 — PHỐI HỢP BACKEND (MEMBER B)

- **Phạm vi tài liệu:** Giao tiếp từ Frontend Mobile (`apps/mobile`, Member A) tới Backend Edge Functions / Supabase (`supabase/`, Member B), tuân thủ nghiêm ngặt `docs/api/API-DESIGN-v1.0.md` và không sửa đổi mã nguồn Backend trong phạm vi V6.1.
- **Ngày cập nhật:** 2026-12-19

---

## 1. Cấu hình Biến môi trường & Khóa kết nối (`.env.example`)

- Mobile đã đồng bộ hàm `getSupabasePublishableKey()` và `isRealModeConfigured()` trong `src/lib/api/routing.ts` (re-export qua `src/lib/api/client.ts`):
  - Hỗ trợ ưu tiên `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (khớp `.env.example` của repo) và fallback `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
  - Khi thiếu `EXPO_PUBLIC_SUPABASE_URL` hoặc thiếu khóa publishable/anon, ứng dụng **tự khóa về Demo Mode cục bộ** (`DEMO_MODE = true`) và hiển thị rõ ràng trạng thái giả lập để không lừa người dùng.
- **Đề xuất kiểm tra phía Backend/DevOps:**
  - Xác nhận giá trị `EXPO_PUBLIC_SUPABASE_URL` và `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` thực tế của staging để QA Real Mode trên Android/iOS thiết bị thật.

---

## 2. Phân tách Route Public vs Private (`api-v1-public` vs `api-v1-private`)

Theo `API-DESIGN-v1.0.md` Mục 2.1 và Mục 4, `src/lib/api/routing.ts` định tuyến tự động không dùng localhost proxy:

| Edge Function | Method & Route khớp chuẩn | Chính sách Auth trên Mobile |
|---|---|---|
| `api-v1-public` | `GET /categories`, `GET /products`, `GET /products/:id`, `GET /shops/:id`, `GET /videos/feed`, `GET /videos/:id/playback`, `GET /videos/:id/products` | Chỉ gửi header `apikey`, **không** gửi `Authorization: Bearer ...` |
| `api-v1-private` | Tất cả `POST / PUT / PATCH / DELETE`, cùng `/cart*`, `/orders*`, `/checkout*`, `/addresses*`, `/seller/*` | Bắt buộc đọc token từ `expo-secure-store`; từ chối ngay mã `401 UNAUTHENTICATED` nếu chưa đăng nhập |

---

## 3. Hợp đồng Phát Video & Signed URL (`GET /videos/:id/playback`)

1. **Metadata kỹ thuật Backend cần trả đủ để Player mobile tối ưu & kiểm chứng:**
   - `playback_url`: Signed URL HTTPS hợp lệ (hỗ trợ HTTP `206 Partial Content` / Byte-Range cho tua nhanh, codec khuyến nghị `H.264 Main/High` + `AAC-LC`, `fastStart` atom `moov` ở đầu file).
   - `expires_at` (ISO-8601): Mobile dùng `isPlaybackUrlExpired(expires_at, skewMs=15000)` để tự động làm mới trước khi phát.
   - **Đề xuất trường bổ trợ (tương thích ngược):** `aspect_ratio` (`"9:16"` vs `"16:9"`), `media_version`, `duration_ms` chính xác để đồng bộ thanh tua & TrustLens markers.
2. **Mã lỗi HTTP Player chuẩn hóa:**
   - Khi trả `403`/`401` từ CDN (URL hết hạn), trình phát Mobile phân loại rõ `http_403_expired` và không giữ nguyên link hết hạn trong backoff retry vô tận.
   - **Tuyệt đối không dùng fallback `demo-cc0-fallback.mp4` để che lỗi Real Backend:** Khi `is_demo_placeholder === false`, lỗi thật phải hiển thị nút `Thử lại` + thông báo chẩn đoán đã lọc query token bảo mật.

---

## 4. Hợp đồng Checkout 1 Seller / 1 Đơn & Idempotency (`POST /checkout`)

`src/lib/commerce/checkout-machine.ts` trên Mobile đã triển khai đúng các mã phản hồi của `API-DESIGN-v1.0.md`:

| HTTP Status | `error.code` | Hành vi Mobile V6.1 đã cài đặt | Yêu cầu Backend đảm bảo |
|---|---|---|---|
| `200` / `201` | `—` | Chuyển `succeeded`, xóa đúng item của Seller vừa thanh toán, xóa pending state lưu cục bộ | Tạo 1 đơn cho đúng 1 `shop_id`, dùng giá/tồn kho chốt tại Backend |
| `202` | `PROCESSING` (`Retry-After`) | Giữ nguyên trạng thái `processing_unknown` + khóa thay đổi giỏ/địa chỉ; retry **giữ nguyên `Idempotency-Key` và canonical payload** | Idempotent với cùng `Idempotency-Key`, trả header `Retry-After` chuẩn số giây |
| `409` | `PRICE_CHANGED` / `QUOTE_EXPIRED` | Chuyển `failed`, yêu cầu người dùng bấm `"Làm mới báo giá"` (tạo key mới) | Trả `PRICE_CHANGED` / `QUOTE_EXPIRED` khi quote > 5 phút hoặc giá thay đổi |
| `409` | `INSUFFICIENT_STOCK` | Chuyển `failed`, điều hướng về Giỏ hàng điều chỉnh số lượng | Không giữ đơn treo khi hết kho |
| `409` | `IDEMPOTENCY_CONFLICT` | Chuyển `failed`, bắt buộc refresh quote + xoay `Idempotency-Key` | Phát hiện payload khác nhau dùng chung key cũ |
| `410` | `IDEMPOTENCY_KEY_EXPIRED` | Xoay `Idempotency-Key` mới ở lượt gửi kế tiếp | Hết TTL idempotency window |
| `503` / `0` (Timeout) | `CHECKOUT_OUTCOME_UNKNOWN` | Giữ `processing_unknown` bền vững trong `SecureStore` theo `(mode, accountId)`; lần thử lại dùng **đúng key cũ** | Đảm bảo server tra cứu kết quả giao dịch theo `Idempotency-Key` trong TTL |

---

## 5. Upload Video Kênh Người Bán & Chú thích TrustLens

- Mobile **không giả lập upload video thành công** từ thiết bị. Trang Seller Mobile (`seller/index.tsx`) chỉ thao tác quản lý đơn/tồn kho/ẩn-hiện/gắn sản phẩm trên phiên Demo và chú thích rõ luồng upload video thật phải gọi `POST /seller/videos/upload-session` do Member B phụ trách.
- Dữ liệu `TrustLensClaim` thực trong tương lai cần kèm `mediaVersion`, `startMs`, `endMs`, `sourceType` (`visual_demo | catalog_spec | seller_claim`), `sourceReference` và `annotationProvenance` để `EvidenceRepository` đối chiếu chính xác với phiên bản video đang phát.
