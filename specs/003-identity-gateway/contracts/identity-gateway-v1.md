# Hợp đồng giao diện — `003-identity-gateway` (API v1.0 Approved)

**Căn cứ**: [API Design v1.0](../../docs/api/API-DESIGN-v1.0.md) (§2–6) · [router.ts](../../supabase/functions/_shared/router.ts). Không thay đổi hợp đồng API v1.0 đã duyệt.

## 1. Bốn tuyến nghiệp vụ mới trong Sprint 7

| Method & Path | Surface & Quyền | Request | Response thành công | Mã lỗi đặc thù |
|---|---|---|---|---|
| `GET /me` | `api-v1-private` · `U` | — | `200 { data: { id, display_name, roles } }` | `401 UNAUTHENTICATED`, `503 SERVICE_UNAVAILABLE` |
| `PATCH /me` | `api-v1-private` · `U` | `{ display_name: string }` | `200 { data: { id, display_name, roles } }` | `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `503 SERVICE_UNAVAILABLE` |
| `POST /seller-applications` | `api-v1-private` · `C` | — | `201 { data: { id, customer_id, status: "pending", created_at, reviewed_at: null } }` | `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `409 ALREADY_SELLER`, `409 APPLICATION_PENDING`, `503 SERVICE_UNAVAILABLE` |
| `GET /shops/{id}` | `api-v1-public` · `PUB` | `limit? (1..50, default 20)`, `cursor?` | `200 { data: { shop: { id, name }, products: { items: ProductCard[], next_cursor } } }` | `400 VALIDATION_ERROR`, `404 NOT_FOUND`, `503 SERVICE_UNAVAILABLE` |

## 2. Hai điểm vào Edge API v1 (`T019`)

### `supabase/functions/api-v1-public/index.ts`
- **Cấu hình `supabase/config.jsonc`:** `"api-v1-public": { "verify_jwt": false }`.
- **Base path:** `"/api-v1-public"`.
- **Biến môi trường:** `SMARTSHOP_DB_URL` (hoặc `SUPABASE_DB_URL`), `SMARTSHOP_CURSOR_SECRET`, `SMARTSHOP_ALLOWED_ORIGINS` (CSV, tùy chọn).
- **7 tuyến PUB trên bề mặt:**
  - **4 tuyến hoạt động đầy đủ (DB thực dưới Guest):** `GET /categories`, `GET /products`, `GET /products/{id}`, `GET /shops/{id}`.
  - **3 tuyến chưa kích hoạt (fail-closed `503 SERVICE_UNAVAILABLE`):** `GET /videos/feed`, `GET /videos/{id}/playback`, `GET /videos/{id}/products`.
- Mọi tuyến Private gửi tới `api-v1-public` trả `404 NOT_FOUND`.

### `supabase/functions/api-v1-private/index.ts`
- **Cấu hình `supabase/config.jsonc`** dùng `"api-v1-private": { "verify_jwt": true }` theo API §2.1 và 001 BF-SR-02. Sau relay, `_shared/auth.ts` vẫn bắt buộc xác minh JWT người dùng bằng `getClaims()` và kiểm tra claims. Khóa `apikey` không xác lập danh tính. Thiếu JWT hợp lệ phải trả 401 trước khi truy cập DB nghiệp vụ. Quyền lấy từ DB, giữ `app_runtime` và RLS theo giao dịch.
- **Base path:** `"/api-v1-private"`.
- **Biến môi trường:** `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SMARTSHOP_DB_URL` (hoặc `SUPABASE_DB_URL`), `SMARTSHOP_CURSOR_SECRET`, `SMARTSHOP_QUOTE_SECRET`, `SMARTSHOP_ALLOWED_ORIGINS` (CSV, tùy chọn).
- **31 tuyến Private trên bề mặt:**
  - **16 tuyến hoạt động đầy đủ (JWT + DB RLS thực):** `GET /me`, `PATCH /me`, `POST /seller-applications`, `GET /cart`, `PUT /cart`, `GET /addresses`, `POST /addresses`, `PATCH /addresses/{id}`, `POST /checkout/quote`, `POST /checkout`, `GET /orders`, `GET /orders/{id}`, `PATCH /orders/{id}/cancel`, `GET /seller/orders`, `GET /seller/orders/{id}`, `PATCH /seller/orders/{id}`.
  - **15 tuyến chưa kích hoạt (fail-closed `503 SERVICE_UNAVAILABLE` sau xác thực JWT):** Seller Products (4), Seller Videos (5), AI Chat (1), Admin (5).
- Mọi tuyến PUB gửi tới `api-v1-private` trả `404 NOT_FOUND`.
