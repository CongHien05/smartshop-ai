# Hướng dẫn kiểm chứng cục bộ — `003-identity-gateway` (Quickstart)

## Điều kiện tiên quyết (Local)
- PostgreSQL `17.12` (`%TEMP%\smartshop-t006-tools\pgsql\bin`)
- Deno `2.9.8` (WinGet `DenoLand.Deno`)
- Node `24.14.1`

## Kịch bản kiểm chứng bắt buộc (LOCAL — Hosted NOT VERIFIED)

1. **Kiểm tra tĩnh & Offline Foundation (Deno 2.9.8):**
   - `deno fmt --check` & `deno lint` trên mọi tệp TypeScript mới/sửa.
   - `deno task --config supabase/functions/deno.json test:foundation` → 100% PASS (bao gồm unit/JWT offline mới cho Identity và Gateway).
2. **Sealed Baseline (11 migration, trước migration `#12`):**
   - Chạy `identity_gateway_access_test.ts --filter "sealed baseline"` bằng login `app_runtime` → `GET /me`, `PATCH /me`, `POST /seller-applications`, `GET /shops/{id}` đều fail-closed `503 SERVICE_UNAVAILABLE`.
3. **Production RLS & Boundary SQL (12 migration):**
   - `schema_test.sql` → `PASS|16|16|0|[]`.
   - `identity_shop_rls_test.sql` chạy bằng `app_runtime`: kiểm chứng 15 barrier `app_runtime`, 3 barrier `app_writer`, đúng **20** hàm allowlist, `app.public_catalog_shops` thuộc `app_catalog_reader`, cấm leo thang `role = 'seller'/'admin'` và cấm đọc/ghi trực tiếp `app.profiles`/`app.seller_applications`/`app.shops`.
4. **Kiểm thử tích hợp & Cạnh tranh 2 kết nối (`identity_gateway_access_test.ts` trên 12 migration):**
   - `GET /me` (khởi tạo mới đồng thời 2 kết nối, lặp idempotent, Admin-only giữ nguyên `["admin"]`).
   - `PATCH /me` (cập nhật tên, từ chối rỗng/khoảng trắng/trường lạ, cô lập user A/B).
   - `POST /seller-applications` (đua 2 kết nối đồng thời → 1 `201` + 1 `409 APPLICATION_PENDING`, nộp lại sau `rejected`, Seller nhận `409 ALREADY_SELLER`, Admin/Roleless nhận `403`).
   - `GET /shops/{id}` (shop hợp lệ + phân trang + lọc draft/hidden/moderated, shop rỗng sản phẩm, shop không hợp lệ `404`, con trỏ chéo shop `400`).
   - Hai điểm vào hợp nhất `createPublicGateway` & `createPrivateGateway`: luồng end-to-end (Guest xem shop → Buyer đọc `/me` → sửa giỏ → tạo địa chỉ → quote & checkout → xem/hủy đơn; Seller xem/tiến đơn), tách bề mặt PUB/Private (`404`), tuyến chưa mở fail-closed (`503`), luân phiên ngữ cảnh trên pool.
5. **Hồi quy đầy đủ trên DB 12 migration:**
   - `public_catalog_access_test.ts`, `cart_access_test.ts`, `addresses_access_test.ts`, `checkout_access_test.ts`, `orders_access_test.ts` đều 100% PASS.
   - Secret scan sạch (`0` hit) và `0` tiến trình `postgres` tạm còn sót.
