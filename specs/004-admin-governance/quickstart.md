# Hướng dẫn kiểm chứng cục bộ — `004-admin-governance` (Quickstart)

## Điều kiện tiên quyết (Local)
- PostgreSQL `17.12` (`%TEMP%\smartshop-t006-tools\pgsql\bin`)
- Deno `2.9.8` · Node `24.14.1`

## Kịch bản kiểm chứng bắt buộc (LOCAL — Hosted NOT VERIFIED)

1. **Tĩnh & Offline (Deno 2.9.8):**
   - `deno fmt --check`, `deno lint`, `deno check api-v1-public/index.ts api-v1-private/index.ts`.
   - `deno task --config supabase/functions/deno.json test:foundation` → 100% PASS (thêm ca JWT offline cho 5 tuyến Admin).
2. **Sealed Baseline (12 migration, trước migration `#13`):**
   - Chạy `admin_governance_access_test.ts --filter "sealed baseline"` bằng `app_runtime` → cả 5 tuyến Admin fail-closed `503 SERVICE_UNAVAILABLE`.
3. **Production RLS & Boundary SQL (13 migration):**
   - `schema_test.sql` → `PASS|16|16|0|[]`.
   - `admin_governance_rls_test.sql` (`A1–A3`): 15 barrier `app_runtime`, 1 barrier `app_writer` (`video_products`), đúng **26** hàm allowlist, đúng 15 cột `SELECT` của `app_runtime`, `app_role_reader` là `NOBYPASSRLS`, cấm `app_writer` chèn `role = 'admin'` hoặc đọc/sửa/xóa `audit_logs` hoặc unhide sản phẩm/video.
4. **Tích hợp & Cạnh tranh 2 kết nối (`admin_governance_access_test.ts` trên 13 migration):**
   - `TC-ADMIN-02`: duyệt đơn `pending` (cấp `seller` + tạo đúng 1 shop + đúng 1 `audit_logs` `approve_seller` + Customer trở thành Seller mở được `GET /seller/orders` & `GET /shops/{shopId}`!), từ chối đơn `pending` (`reject_seller`), lặp quyết định (`200`, 0 audit thừa), quyết định ngược (`409 APPLICATION_STATE_CONFLICT`), đua 2 kết nối `approved` vs `rejected` trên cùng đơn `pending`.
   - `TC-ADMIN-01`: ẩn sản phẩm đang bán (đúng 1 `audit_logs` `hide_content`, lặp 0 audit thừa, lập tức mất khỏi `GET /products`, `GET /products/{id}`, `GET /shops/{id}` và thành `unavailable` trong `GET /cart`), ẩn video (đúng 1 audit), ẩn ID không tồn tại (`404`).
   - `R08` & Giám sát đơn: `GET /admin/users` phân trang trả đúng `{ id, display_name, roles, created_at }` (0 email/Auth); `GET /admin/orders` lọc `status` & `shop_id`, trả đúng `OrderSummary` (0 `shipping`/`buyer_id`); con trỏ chéo bộ lọc (`400`); non-Admin (`403`), Guest (`401`).
5. **Hồi quy toàn phần 6 bộ test hiện có trên DB 13 migration:**
   - `identity_gateway_access_test.ts`, `public_catalog_access_test.ts` (`ALLOW|DENY`), `orders_access_test.ts`, `checkout_access_test.ts`, `addresses_access_test.ts`, `cart_access_test.ts` → 100% PASS + secret scan CLEAN + 0 tiến trình `postgres` sót.
