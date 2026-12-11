# Mô hình dữ liệu & Phạm vi RLS — `003-identity-gateway` (Phase 1)

**Căn cứ**: [Database Design v1.0](../../docs/database/DATABASE-DESIGN-v1.0.md) (§4.1–4.4, §8) · [20261129150817_foundation_identity.sql](../../supabase/migrations/20261129150817_foundation_identity.sql) · [20261204150000_public_catalog_read.sql](../../supabase/migrations/20261204150000_public_catalog_read.sql)

## 1. Các thực thể và ràng buộc trường chuẩn (Canonical Constrained Fields)

Không tạo bảng mới; sử dụng đúng 4 bảng đã có trong schema `app` cùng 1 view công khai mới `app.public_catalog_shops`.

| Thực thể (`Entity.field`) | Kiểu & Ràng buộc chuẩn | Ghi chú nghiệp vụ & quyền |
|---|---|---|
| `profiles.id` | `uuid PRIMARY KEY`, FK → `auth.users(id)` `ON UPDATE/DELETE RESTRICT` | Lấy tuyệt đối từ `app.actor_id` đã xác minh; cấm `UPDATE`. |
| `profiles.display_name` | `text NULL`, `CHECK (display_name ~ '[^[:space:]]')` | `GET /me` trả `null` ban đầu; `PATCH /me` yêu cầu chuỗi khác rỗng sau trim. |
| `profiles.updated_at` | `timestamptz NOT NULL DEFAULT now()` | Server tự cập nhật khi `PATCH /me`. |
| `user_roles.user_id` | `uuid NOT NULL`, FK → `app.profiles(id)` | Chỉ chèn tự động cho chính `actor_id` khi khởi tạo hồ sơ mới. |
| `user_roles.role` | `text NOT NULL`, `CHECK (role IN ('customer', 'seller', 'admin'))` | RLS `INSERT` cho `app_writer` khóa cứng `role = 'customer'`; cấm tự cấp `seller`/`admin`. |
| `seller_applications.id` | `uuid PRIMARY KEY DEFAULT gen_random_uuid()` | Trả về cho Customer khi `201 Created`. |
| `seller_applications.customer_id` | `uuid NOT NULL`, FK → `app.profiles(id)` | Gán từ `actor_id`; cấm `UPDATE`/`DELETE`. |
| `seller_applications.status` | `text NOT NULL DEFAULT 'pending'`, `CHECK (status IN ('pending','approved','rejected'))`; partial `UNIQUE (customer_id) WHERE status = 'pending'` | `POST /seller-applications` chỉ chèn `'pending'`; trùng `pending` trả `409 APPLICATION_PENDING`. |
| `seller_applications.reviewed_by` | `uuid NULL`, FK → `app.profiles(id)` | Phải `NULL` khi `pending`; **không** cấp `SELECT` cho nhánh Customer và không trả ra API. |
| `seller_applications.reviewed_at` | `timestamptz NULL` | `NULL` khi `pending`, trả `null` trong `SellerApplication`. |
| `shops.id` | `uuid PRIMARY KEY` | Chiếu qua view `app.public_catalog_shops`. |
| `shops.name` | `text NOT NULL`, `CHECK (name ~ '[^[:space:]]')` | Chiếu qua view `app.public_catalog_shops`. |
| `shops.owner_id` | `uuid NOT NULL UNIQUE` | Dùng nội bộ trong view để kiểm tra role `'seller'`; **không** lộ ra `app_runtime`. |

## 2. Chuyển đổi trạng thái (State Transitions)

- **`profiles`:** `(chưa có)` → `(created, display_name=NULL, roles=['customer'])` qua `ensure_profile()` → `(updated display_name)` qua `update_profile(text)`.
- **`seller_applications` (phía Customer trong Sprint 7):** `(chưa có pending & chưa có role seller)` → `pending` qua `submit_seller_application()`. Các chuyển đổi `pending → approved/rejected` thuộc sprint Admin.

## 3. Thay đổi RLS, Grants & Allowlist trong migration `20261211180000_identity_shop_rls.sql`

- **Barriers sau migration #12:**
  - `app_runtime`: giữ nguyên **15** restrictive barriers (0 thay đổi quyền bảng cơ sở).
  - `app_writer`: gỡ barrier chỉ trên `app.profiles` và `app.seller_applications` → còn đúng **3** restrictive barriers (`audit_logs`, `video_products`, `videos`).
- **View công khai mới (chủ sở hữu `app_catalog_reader`):**
  - `GRANT SELECT (name) ON app.shops TO app_catalog_reader;`
  - `app.public_catalog_shops (id, name)` (`security_barrier = true, security_invoker = false`), chỉ đọc khi Guest (`actor_kind = 'guest'`, `actor_id = ''`) và chủ shop có role `'seller'`.
  - `GRANT SELECT (id, name) ON app.public_catalog_shops TO app_runtime;`
- **Grants cột tối thiểu mới cho `app_writer`:**
  - `app.profiles`: `SELECT (id, display_name)`, `INSERT (id)`, `UPDATE (display_name, updated_at)`.
  - `app.user_roles`: `INSERT (user_id, role)` (RLS khóa cứng `user_id = actor_id AND role = 'customer'`).
  - `app.seller_applications`: `SELECT (id, customer_id, status, created_at, reviewed_at)`, `INSERT (customer_id, status)`.
- **RLS policies mới:**
  - `app.profiles`: `writer_identity_profiles_select`, `writer_identity_profiles_insert`, `writer_identity_profiles_update` (cùng yêu cầu `actor_kind = 'authenticated' AND id::text = actor_id`).
  - `app.user_roles`: `writer_identity_own_roles_select` (`actor_kind = 'authenticated' AND user_id::text = actor_id`) và `writer_identity_customer_role_insert` (`actor_kind = 'authenticated' AND user_id::text = actor_id AND role = 'customer'`).
  - `app.seller_applications`: `writer_identity_seller_apps_select` (`customer_id = actor_id`), `writer_identity_seller_apps_insert` (`customer_id = actor_id AND status = 'pending' AND EXISTS customer role`).
- **Allowlist `EXECUTE` cho `app_runtime` (tăng từ 17 → đúng 20 hàm `app_writer` `SECURITY DEFINER`, `search_path = pg_catalog, pg_temp`, `row_security = on`):**
  - Thêm 3 hàm: `app.ensure_profile()`, `app.update_profile(text)`, `app.submit_seller_application()`.
  - 2 helper nội bộ `app.cart_writer_buyer_id()`, `app.seller_writer_shop_id()` giữ nguyên `SECURITY INVOKER`, từ chối `app_runtime`/`PUBLIC`.
