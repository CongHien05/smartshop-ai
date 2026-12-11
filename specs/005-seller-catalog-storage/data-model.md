# Mô hình dữ liệu & Phạm vi RLS — `005-seller-catalog-storage` (Phase 1)

**Căn cứ**: [Database Design v1.0](../../docs/database/DATABASE-DESIGN-v1.0.md) (§4.4–4.7, §8, §10.1–10.2, §11) · [20261129152232_foundation_catalog.sql](../../supabase/migrations/20261129152232_foundation_catalog.sql)

## 1. Các thực thể và ràng buộc trường chuẩn (Canonical Constrained Fields)

Không tạo bảng mới; thao tác trên `app.products`, `app.product_images`, `app.categories`, `app.orders`, `app.order_items` cùng tầng Storage riêng tư `smartshop-media`.

| Thực thể (`Entity.field`) | Kiểu & Ràng buộc chuẩn | Ghi chú nghiệp vụ & quyền Sprint 9 |
|---|---|---|
| `products.id` | `uuid PRIMARY KEY DEFAULT gen_random_uuid()` | Định danh sản phẩm; bất biến. |
| `products.shop_id` | `uuid NOT NULL`, FK → `app.shops(id)` | Gán tự động từ `app.seller_writer_shop_id()`; **cấm `UPDATE`**. |
| `products.category_id` | `uuid NOT NULL`, FK → `app.categories(id)` | Phải thuộc danh mục đang hoạt động (`categories.is_active = true`). |
| `products.name` | `text NOT NULL`, `CHECK (name ~ '[^[:space:]]')` | Chuỗi khác rỗng sau trim. |
| `products.description` | `text NULL` | Tùy chọn. |
| `products.attributes` | `jsonb NOT NULL DEFAULT '{}'::jsonb`, `CHECK (jsonb_typeof(attributes) = 'object')` | Đối tượng JSON. |
| `products.price_amount` | `bigint NOT NULL`, `CHECK (price_amount >= 0)` | Số nguyên VND chính xác (`0..9223372036854775807`), xuất chuỗi ở API. |
| `products.stock_quantity` | `integer NOT NULL DEFAULT 0`, `CHECK (stock_quantity >= 0)` | Tạo mới mặc định `0`; sửa yêu cầu `expected_stock_quantity` và `stock_quantity + pending_qty <= 2147483647`. |
| `products.status` | `text NOT NULL DEFAULT 'draft'`, `CHECK (status IN ('draft','active','hidden'))` | Tạo mới `'draft'`; chuyển `'active'` yêu cầu ≥1 ảnh và danh mục active (`409 PRODUCT_NOT_READY`). |
| `products.moderation_hidden_at` | `timestamptz NULL` | Bất khả xâm phạm bởi Seller (bảo vệ bằng trigger `products_protect_moderation_hidden_at` + RLS); API chiếu dạng boolean `moderation_hidden`. |
| `products.created_at` | `timestamptz NOT NULL DEFAULT now()` | Khóa phân trang `GET /seller/products` (`created_at DESC, id DESC`). |
| `products.updated_at` | `timestamptz NOT NULL DEFAULT now()` | Server tự cập nhật khi `PATCH`. |
| `product_images.id` | `uuid PRIMARY KEY DEFAULT gen_random_uuid()` | Chiếu ra API `{ id, url, position }`. |
| `product_images.product_id` | `uuid NOT NULL`, FK → `app.products(id)` | Phải thuộc sản phẩm của chính shop Seller; cấm gắn chéo. |
| `product_images.storage_path` | `text NOT NULL UNIQUE`, `CHECK (storage_path ~ '[^[:space:]]')` | Đường dẫn server-generated `shops/<shop_id>/products/<product_id>/<uuid>.<ext>`; **tuyệt đối không trả ra API**. |
| `product_images.position` | `integer NOT NULL DEFAULT 0`, `CHECK (position >= 0)`, `UNIQUE (product_id, position)` | Duy nhất theo sản phẩm; hỗ trợ hoán đổi thứ tự an toàn. |
| `categories.is_active` | `boolean NOT NULL DEFAULT true` | Kiểm tra danh mục hoạt động khi tạo hoặc kích hoạt sản phẩm. |

## 2. Chuyển đổi trạng thái (State Transitions)

- **`products.status` (nhánh Seller):** Tạo mới luôn ở `draft` (`stock_quantity = 0`) → `active` (chỉ khi có ≥1 ảnh & danh mục active) ↔ `hidden` ↔ `draft`. Cờ `moderation_hidden_at` của Admin độc lập hoàn toàn với `products.status`.

## 3. Thay đổi RLS, Trigger, Grants & Allowlist trong migration `20261211200000_seller_catalog_storage_rls.sql`

- **Barriers sau migration `#14`:**
  - `app_runtime`: giữ nguyên **15** restrictive barriers và đúng **15 cột `SELECT`**.
  - `app_writer`: giữ nguyên **1** restrictive barrier (`app.video_products`).
- **Grants tối thiểu mới cho `app_writer`:**
  - `app.products`: `SELECT (description, attributes, created_at, updated_at)`, `INSERT (shop_id, category_id, name, description, attributes, price_amount, stock_quantity, status)`, `UPDATE (category_id, name, description, attributes, price_amount, status)` (đã có `UPDATE (stock_quantity, updated_at, moderation_hidden_at)`; vẫn **cấm** `DELETE`, **cấm** `UPDATE (id, shop_id, created_at)`).
  - `app.product_images`: `SELECT (id, storage_path, position)`, `INSERT (product_id, storage_path, position)`, `UPDATE (position)`, `DELETE`.
- **RLS policies & Trigger bảo vệ mới:**
  - `app.products`: `writer_seller_products_select`, `writer_seller_products_insert` (`status = 'draft' AND stock_quantity = 0 AND moderation_hidden_at IS NULL`), `writer_seller_products_update` (`shop_id = app.seller_writer_shop_id()`).
  - Trigger `app_owner` `products_protect_moderation_hidden_at`: chặn tuyệt đối mọi thay đổi `moderation_hidden_at` từ `app_writer` khi `NOT app.is_authenticated_admin()`.
  - `app.product_images`: `writer_seller_images_insert`, `writer_seller_images_update`, `writer_seller_images_delete` (chỉ khi `product_id` thuộc shop của `app.seller_writer_shop_id()`).
- **Allowlist `EXECUTE` cho `app_runtime` (tăng từ 26 → đúng 32 hàm `app_writer` `SECURITY DEFINER`, `search_path = pg_catalog, pg_temp`, `row_security = on`):**
  1. `app.list_seller_products(text, integer, timestamptz, uuid)`
  2. `app.create_seller_product(uuid, text, bigint, text, jsonb)`
  3. `app.assert_seller_product_owner(uuid)`
  4. `app.update_seller_product(uuid, jsonb, jsonb)`
  5. `app.resolve_public_product_image_path(uuid, uuid)`
  6. `app.resolve_seller_product_image_path(uuid, uuid)`
