# Mô hình dữ liệu & Phạm vi RLS — `004-admin-governance` (Phase 1)

**Căn cứ**: [Database Design v1.0](../../docs/database/DATABASE-DESIGN-v1.0.md) (§4.1–4.4, §4.11, §4.14, §4.16, §8) · [20261129153925_foundation_media_audit.sql](../../supabase/migrations/20261129153925_foundation_media_audit.sql)

## 1. Các thực thể và ràng buộc trường chuẩn (Canonical Constrained Fields)

Không tạo bảng mới; thao tác tối thiểu trên các bảng đã có trong schema `app`.

| Thực thể (`Entity.field`) | Kiểu & Ràng buộc chuẩn | Ghi chú nghiệp vụ & quyền Sprint 8 |
|---|---|---|
| `seller_applications.id` | `uuid PRIMARY KEY` | Định danh đơn duyệt và `audit_logs.target_id`. |
| `seller_applications.customer_id` | `uuid NOT NULL`, FK → `app.profiles(id)` | Bất biến; dùng để cấp role `'seller'` và tạo shop khi duyệt. |
| `seller_applications.status` | `text NOT NULL`, `CHECK (status IN ('pending','approved','rejected'))` | Admin chuyển duy nhất `pending → approved` hoặc `pending → rejected`. |
| `seller_applications.reviewed_by` | `uuid NULL`, FK → `app.profiles(id)` | Server gán bằng `admin_id` khi duyệt/từ chối; **không** trả ra API response. |
| `seller_applications.reviewed_at` | `timestamptz NULL` | Server gán `now()` khi duyệt/từ chối; phải cùng khác NULL với `reviewed_by`. |
| `seller_applications.created_at` | `timestamptz NOT NULL` | Dùng cho sắp xếp FIFO `(created_at ASC, id ASC)` và response. |
| `profiles.id` | `uuid PRIMARY KEY` | Chiếu trong `AdminUserSummary` (`R08`). |
| `profiles.display_name` | `text NULL`, `CHECK (display_name ~ '[^[:space:]]')` | Chiếu trong `AdminUserSummary` (`R08`) và làm nguồn tên shop mặc định khi duyệt Seller. |
| `profiles.created_at` | `timestamptz NOT NULL` | Chiếu trong `AdminUserSummary` (`R08`) và làm khóa phân trang. |
| `user_roles.user_id` | `uuid NOT NULL` | Khớp `profiles.id` và `seller_applications.customer_id`. |
| `user_roles.role` | `text NOT NULL`, `CHECK (role IN ('customer','seller','admin'))` | RLS nhánh Admin chỉ cho phép `INSERT role = 'seller'` (cấm tuyệt đối chèn `'admin'`). |
| `shops.owner_id` | `uuid NOT NULL UNIQUE` | Chèn đúng 1 shop cho `customer_id` khi duyệt `approved` (`ON CONFLICT DO NOTHING`). |
| `shops.name` | `text NOT NULL`, `CHECK (name ~ '[^[:space:]]')` | Tên shop khởi tạo khác rỗng từ `display_name` hoặc `'Shop ' \|\| left(customer_id::text, 8)`. |
| `products.id` | `uuid PRIMARY KEY` | Định danh mục tiêu kiểm duyệt khi `resource_type = 'product'`. |
| `products.moderation_hidden_at` | `timestamptz NULL` | Admin chỉ đặt `now()` (NOT NULL); cấm mở lại hoặc sửa cột giá/tồn kho. |
| `videos.id` | `uuid PRIMARY KEY` | Định danh mục tiêu kiểm duyệt khi `resource_type = 'video'`. |
| `videos.moderation_hidden_at` | `timestamptz NULL` | Admin chỉ đặt `now()` (NOT NULL); cấm đọc `storage_path` hay xóa. |
| `orders.id` | `uuid PRIMARY KEY` | Chiếu trong `OrderSummary` giám sát Admin. |
| `orders.shop_id` | `uuid NOT NULL` | Hỗ trợ lọc `shop_id` và chiếu trong `OrderSummary`. |
| `orders.status` | `text NOT NULL` | Hỗ trợ lọc `status` và chiếu trong `OrderSummary`. |
| `orders.payment_method` | `text NOT NULL` | Chiếu trong `OrderSummary`. |
| `orders.total_amount` | `bigint NOT NULL` | Chiếu chuỗi VND trong `OrderSummary`. |
| `orders.created_at` | `timestamptz NOT NULL` | Phân trang `(created_at DESC, id DESC)` và chiếu trong `OrderSummary`. |
| `audit_logs.actor_id` | `uuid NOT NULL`, FK → `app.profiles(id)` | Gán từ `admin_id` đã xác minh; `app_writer` chỉ có `INSERT` (không `SELECT`/`UPDATE`/`DELETE`). |
| `audit_logs.action` | `text NOT NULL` | `CHECK`: `approve_seller`/`reject_seller` (cho `seller_application`) hoặc `hide_content` (cho `product`/`video`). |
| `audit_logs.target_type` | `text NOT NULL` | `'seller_application'`, `'product'`, hoặc `'video'`. |
| `audit_logs.target_id` | `uuid NOT NULL` | ID đối tượng được duyệt hoặc ẩn. |
| `audit_logs.request_id` | `uuid NOT NULL` | Truyền từ `X-Request-Id` phía server Edge; bắt buộc NOT NULL. |

## 2. Chuyển đổi trạng thái (State Transitions)

- **`seller_applications`:** `pending → approved` (cấp `seller` + tạo shop + audit `approve_seller`) hoặc `pending → rejected` (audit `reject_seller`). Quyết định lặp cùng đích trả `200` không ghi thêm audit; quyết định ngược lại trả `409 APPLICATION_STATE_CONFLICT`.
- **`products` / `videos` (kiểm duyệt):** `moderation_hidden_at IS NULL → NOT NULL` (audit `hide_content`). Lặp lại khi đã `NOT NULL` trả `200` không ghi thêm audit.

## 3. Thay đổi RLS, Roles, Grants & Allowlist trong migration `20261211190000_admin_governance_rls.sql`

- **Role nội bộ mới:** `app_role_reader` (`NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION NOINHERIT`), chỉ có `USAGE ON SCHEMA app`, `SELECT (user_id, role) ON app.user_roles` kèm policy không đệ quy `role_reader_own_admin_select`, và sở hữu hàm nội bộ `app.is_authenticated_admin()` (`SECURITY DEFINER`, `row_security = on`, chỉ cấp `EXECUTE` cho `app_writer`).
- **Barriers sau migration `#13`:**
  - `app_runtime`: giữ nguyên **15** restrictive barriers (0 quyền bảng cơ sở mới; giữ nguyên đúng **15 cột `SELECT`** trên `categories` + 2 view công khai).
  - `app_writer`: gỡ barrier chỉ trên `app.audit_logs` và `app.videos` → còn đúng **1** restrictive barrier (`app.video_products`).
- **Grants tối thiểu mới cho `app_writer`:**
  - `app.profiles`: `SELECT (created_at)`.
  - `app.seller_applications`: `UPDATE (status, reviewed_by, reviewed_at)` (vẫn cấm `DELETE`, cấm `SELECT reviewed_by`, cấm `UPDATE customer_id`).
  - `app.shops`: `INSERT (owner_id, name)`.
  - `app.products`: `UPDATE (moderation_hidden_at)`.
  - `app.videos`: `SELECT (id, moderation_hidden_at)`, `UPDATE (moderation_hidden_at, updated_at)` (không `storage_path`, không `INSERT`/`DELETE`).
  - `app.audit_logs`: `INSERT (actor_id, action, target_type, target_id, request_id)` (tuyệt đối **không** `SELECT`/`UPDATE`/`DELETE`).
- **Allowlist `EXECUTE` cho `app_runtime` (tăng từ 20 → đúng 26 hàm `app_writer` `SECURITY DEFINER`, `search_path = pg_catalog, pg_temp`, `row_security = on`):**
  1. `app.admin_has_access()`
  2. `app.list_admin_seller_applications(text, integer, timestamptz, uuid)`
  3. `app.review_seller_application(uuid, text, uuid)`
  4. `app.list_admin_users(integer, timestamptz, uuid)`
  5. `app.hide_content(text, uuid, uuid)`
  6. `app.list_admin_orders(text, uuid, integer, timestamptz, uuid)`
- **Internal sealed helpers (3 hàm `SECURITY INVOKER` thuộc `app_writer` + 1 hàm `SECURITY DEFINER` nội bộ thuộc `app_role_reader` — tất cả bị từ chối đối với `app_runtime` và `PUBLIC`):** `app.cart_writer_buyer_id()`, `app.seller_writer_shop_id()`, `app.admin_writer_actor_id()`, `app.is_authenticated_admin()`.
