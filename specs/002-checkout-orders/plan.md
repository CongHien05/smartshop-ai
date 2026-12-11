# Kế hoạch triển khai — `002-checkout-orders` (`ORDER-003`)

**Feature** — `002-checkout-orders` · **Ngày tạo** — 11/12/2026 · **Căn cứ** — [spec.md](spec.md) · [Database Design §8–10](../../docs/database/DATABASE-DESIGN-v1.0.md) · [API Design §4.3–4.4, §7](../../docs/api/API-DESIGN-v1.0.md)

## 1. Chiến lược chia sprint (PR gọn, kiểm thử dứt điểm từng lát cắt)

| Sprint | Nhánh | Phạm vi | Migration & Module |
|---|---|---|---|
| **Sprint 6A** *(DONE local & merged `main` `c8ce591`)* | `feat/backend-cart-mvp` | `GET /cart`, `PUT /cart` | `20261211140000_buyer_cart_rls.sql`, `_shared/cart.ts` |
| **Sprint 6B** *(Đang triển khai)* | `feat/backend-addresses-mvp` | `GET /addresses`, `POST /addresses`, `PATCH /addresses/{id}` | `20261211150000_buyer_addresses_rls.sql`, `_shared/addresses.ts` |
| **Sprint 6C** *(Kế tiếp)* | `feat/backend-checkout-mvp` | `POST /checkout/quote`, `POST /checkout`, ký `quote_token` | `*_buyer_checkout_rls.sql`, `_shared/checkout.ts`, `_shared/quote_token.ts` |
| **Sprint 6D** *(Sau 6C)* | `feat/backend-orders-mvp` | 3 route Buyer Order + 3 route Seller Order | `*_orders_rls.sql`, `_shared/orders.ts` |

## 2. Thiết kế chi tiết Sprint 6B — Address API

### 2.1. CSDL, RLS & Allowlist (`20261211150000_buyer_addresses_rls.sql`)
- **Precondition guard:** Kiểm tra đúng baseline sau migration `20261211140000_buyer_cart_rls.sql` (16 bảng RLS thuộc `app_owner`, 15 barrier `app_runtime`, 9 barrier `app_writer`, `app_writer` có 0 quyền trên `app.addresses`, allowlist `app_runtime` có đúng 3 hàm Cart).
- **Barrier:** `ALTER POLICY t013_pending_verified_context ON app.addresses TO app_runtime;` (giữ nguyên **15** barrier `app_runtime`, giảm barrier `app_writer` còn **8** bảng chưa kích hoạt).
- **Grants cho `app_writer`:**
  - `GRANT SELECT (id, customer_id, recipient_name, recipient_phone, address_text, created_at), INSERT (customer_id, recipient_name, recipient_phone, address_text), UPDATE (recipient_name, recipient_phone, address_text, updated_at) ON app.addresses TO app_writer;`
  - Tuyệt đối không cấp `DELETE` và không cấp `UPDATE (customer_id)` hay `UPDATE (id, created_at)`.
  - `app_runtime` nhận **0 quyền bảng/cột mới**.
- **RLS policies trên `app.addresses` cho `app_writer`:**
  - `writer_addresses_select`, `writer_addresses_insert`, `writer_addresses_update`: cùng yêu cầu `actor_kind = 'authenticated'`, `customer_id::text = actor_id`, và `EXISTS (SELECT 1 FROM app.user_roles r WHERE r.user_id = app.addresses.customer_id AND r.role IN ('customer', 'seller'))`.
- **3 hàm `SECURITY DEFINER` owned by `app_writer` (`search_path = pg_catalog, pg_temp`, `row_security = on`), tái sử dụng helper nội bộ `app.cart_writer_buyer_id()`:**
  1. `app.list_own_addresses(page_limit integer, cursor_created_at timestamptz DEFAULT NULL, cursor_id uuid DEFAULT NULL) RETURNS jsonb`
     - Kiểm tra `buyer := app.cart_writer_buyer_id()` (NULL -> `P0C02`), `page_limit` trong `1..50` (sai -> `22023`), cặp cursor phải cùng NULL hoặc cùng NOT NULL (lệch -> `22023`).
     - Truy vấn `limit + 1` dòng theo `(created_at DESC, id DESC)` dùng index `addresses_customer_created_at_idx`, trả mảng đối tượng `{ id, recipient_name, recipient_phone, address_text, sort_value }` (`sort_value = to_jsonb(created_at) #>> '{}'` để bảo toàn microsecond cho HMAC cursor, không trả `sort_value` hay `customer_id` ra HTTP response).
  2. `app.create_address(p_recipient_name text, p_recipient_phone text, p_address_text text) RETURNS jsonb`
     - Kiểm tra buyer (`P0C02`), validate 3 trường không NULL và khác rỗng sau `btrim` (`22023`), chèn với `customer_id = buyer`, trả `{ id, recipient_name, recipient_phone, address_text }`.
  3. `app.update_address(target_id uuid, patch jsonb) RETURNS jsonb`
     - Kiểm tra buyer (`P0C02`), `target_id IS NOT NULL`, `jsonb_typeof(patch) = 'object'`, có ít nhất 1 key và mọi key nằm trong `('recipient_name', 'recipient_phone', 'address_text')` với kiểu chuỗi khác rỗng (`22023`).
     - `UPDATE app.addresses SET ... , updated_at = statement_timestamp() WHERE id = target_id AND customer_id = buyer RETURNING ...`
     - Nếu `NOT FOUND` -> raise `P0A01` (ánh xạ `404 NOT_FOUND`, ẩn hoàn toàn việc ID không tồn tại hay thuộc Buyer khác).
- **Default privileges & Revoke:** `ALTER DEFAULT PRIVILEGES FOR ROLE app_writer` đã bật từ `20261211140000`; vẫn chạy `REVOKE ALL` tường minh trước khi `GRANT EXECUTE` duy nhất 3 hàm trên cho `app_runtime`.

### 2.2. Edge Handler (`supabase/functions/_shared/addresses.ts`)
- `createAddressRouter({ pool, authenticate, cursor, allowedOrigins, maxBodyBytes, basePath })` bọc `createRouter({ surface: "private", ... })`:
  - `authorize`: kiểm tra `access === "C"` qua `app.cart_has_buyer_access()` (giữ fail-closed trước body validation giống `cart.ts`).
  - `GET /addresses`: đọc cursor HMAC phạm vi `"addresses:v1:created_at-desc,id-desc"` qua [catalog_cursor.ts](file:///c:/Users/ADMIN/Documents/smartshop-ai-clean/supabase/functions/_shared/catalog_cursor.ts), gọi `app.list_own_addresses(...)`, cắt `limit`, phát `next_cursor` nếu dư dòng và chỉ trả `{ items: [{ id, recipient_name, recipient_phone, address_text }], next_cursor }`.
  - `POST /addresses`: gọi `app.create_address(...)`, trả `201 Address`.
  - `PATCH /addresses/{id}`: kiểm tra `Object.keys(body).length > 0` (rỗng -> `400 VALIDATION_ERROR`), gọi `app.update_address(...)`, ánh xạ `P0A01 -> 404 NOT_FOUND`, `P0C02 -> 403 FORBIDDEN`, `22023 -> 400 VALIDATION_ERROR`, `42501/42883 -> 503 SERVICE_UNAVAILABLE`.

## 3. Chiến lược kiểm thử (LOCAL PG 17.12 + Deno 2.9.8)
- Fixture chỉ chứa dữ liệu (`addresses_access_fixture.sql` kế thừa `cart_access_fixture.sql`, **0 role/policy/hàm tạm**).
- `addresses_rls_test.sql` chạy trực tiếp bằng login `app_runtime`: kiểm boundary (15 runtime barriers, 8 writer barriers, 6 allowlisted functions), fail-closed contexts, cấm `DELETE`/`UPDATE customer_id`/leo thang role, Buyer A/B isolation, Seller-as-Buyer, Admin & Roleless denied, pagination tie-breaker, rollback & context cleanup.
- `addresses_access_test.ts` chạy qua `createAddressRouter` + `withActorTransaction`: JWT offline, sealed baseline `503` (trước migration #9), đầy đủ CRUD, phân trang + chống sửa cursor / cross-route cursor, PATCH rỗng `400`, PATCH Buyer B `404`, rollback, và hồi quy `test:foundation` + Cart + Public Catalog.
