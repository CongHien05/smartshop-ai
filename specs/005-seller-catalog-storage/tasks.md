---
description: "Danh sách nhiệm vụ triển khai cho tính năng 005-seller-catalog-storage (Sprint 9)"
---

# Tasks: Quản lý sản phẩm Seller, Kho hàng an toàn & Lưu trữ ảnh riêng tư (`T020–T021`)

**Input**: Tài liệu thiết kế tại `/specs/005-seller-catalog-storage/`  
**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/seller-catalog-storage-v1.md](contracts/seller-catalog-storage-v1.md), [quickstart.md](quickstart.md)

**Tests**: Bắt buộc theo Hiến chương VI (`T020` `storage_test.ts`, `TC-PROD-01`, `TC-AUTH-06`, `DB-CONC-02`, `DB-CONC-05`, sealed baseline và hồi quy 7 bộ test trước).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Có thể chạy song song (tệp khác nhau, không phụ thuộc nhiệm vụ chưa xong)
- **[Story]**: Gắn nhãn câu chuyện người dùng (`[US1]`, `[US2]`, `[US3]`)
- Mọi đường dẫn tính từ thư mục gốc repository (phạm vi Backend Member B ONLY)

---

## Phase 1: Foundational (Migration `#14` Seller RLS, Trigger bảo vệ Moderation & Allowlist)

**Purpose**: Tạo nền tảng bảo mật PostgreSQL (migration `#14`: 32 hàm allowlist, trigger chặn Seller sửa `moderation_hidden_at`, 15 barrier `app_runtime`, 1 barrier `app_writer`).

**⚠️ CRITICAL**: Hoàn thành migration `#14` và bộ kiểm tra SQL boundary trước khi chạy tích hợp US1–US3.

- [x] T001 Tạo migration `supabase/migrations/20261211200000_seller_catalog_storage_rls.sql` gồm precondition guard baseline 13 migration (26 hàm allowlist), cấp quyền cột tối thiểu & RLS cho Seller trên `products.id`, `products.shop_id`, `products.category_id`, `products.name`, `products.description`, `products.attributes`, `products.price_amount`, `products.stock_quantity`, `products.status`, `products.moderation_hidden_at`, `products.created_at`, `products.updated_at`, `product_images.id`, `product_images.product_id`, `product_images.storage_path`, `product_images.position`, `categories.is_active` theo [data-model.md](data-model.md), tạo trigger `products_protect_moderation_hidden_at` thuộc `app_owner`, và tạo 6 hàm allowlist `app_writer` `SECURITY DEFINER` (`app.list_seller_products`, `app.create_seller_product`, `app.assert_seller_product_owner`, `app.update_seller_product`, `app.resolve_public_product_image_path`, `app.resolve_seller_product_image_path`)
- [x] T002 [P] Tạo fixture chỉ chứa dữ liệu (0 role/policy/hàm tạm, kế thừa `admin_governance_access_fixture.sql`) tại `supabase/tests/database/seller_catalog_access_fixture.sql`
- [x] T003 [P] Tạo bộ kiểm thử SQL boundary, đúng 32 hàm allowlist, đúng 15 cột `SELECT` của `app_runtime`, kiểm trigger bảo vệ `moderation_hidden_at`, cấm đổi `shop_id` và ca fail-closed tại `supabase/tests/database/seller_catalog_rls_test.sql`

**Checkpoint**: Migration `#14` sạch trên PostgreSQL 17.12, `schema_test.sql` PASS 16/16, `seller_catalog_rls_test.sql` PASS dưới `app_runtime`.

---

## Phase 2: User Story 2 — Tầng lưu trữ ảnh riêng tư theo đối tượng (`T020–T021`) (Priority: P1) 🎯 Foundation Security

**Goal**: Xây dựng `_shared/storage.ts` (HMAC `image_token`, kiểm magic bytes JPEG/PNG, giới hạn 5 MB, cấm ghi đè, hạn tải 30 phút, hạn ký đọc 5 phút, adapter Supabase Storage & memory fixture) cùng bộ test `T020` ngoại tuyến.

**Independent Test**: Chạy `supabase/tests/edge/storage_test.ts` ngoại tuyến (`deno task test:foundation`) kiểm đủ: đúng/sai đối tượng, chéo shop, chéo sản phẩm, MIME giả mạo byte, quá 5 MB, hết hạn 30 phút, cấm ghi đè, lỗi Storage `503 MEDIA_UNAVAILABLE` và hết hạn signed download URL.

- [x] T004 [P] [US2] Triển khai `_shared/storage.ts` gồm `StorageAdapter`, `createImageTokenSigner` (HMAC-SHA256 ràng buộc `shop_id`, `product_id`, `storage_path`, `content_type`, `max_size_bytes`, `exp`), trình kiểm định magic bytes JPEG/PNG & 5 MB, `createSupabaseStorageAdapter` và `createMemoryStorageAdapter` (tuân thủ `product_images.storage_path`, `product_images.product_id`, `products.shop_id` trong [data-model.md](data-model.md)) tại `supabase/functions/_shared/storage.ts`
- [x] T005 [US2] Viết bộ kiểm thử quyền Storage ngoại tuyến `T020` (đúng/sai đối tượng, chéo shop/sản phẩm, thiếu quyền, hết hạn, cấm ghi đè, chưa tải tệp, giả mạo magic bytes, lỗi tạm thời `MEDIA_UNAVAILABLE`) tại `supabase/tests/edge/storage_test.ts` (phụ thuộc T004)

**Checkpoint**: `storage_test.ts` (`T020`) chạy 100% PASS trong `deno task test:foundation`.

---

## Phase 3: User Story 1 & User Story 3 — 4 tuyến Seller Products, Đồng bộ ảnh & Tồn kho cạnh tranh (`DB-CONC-02/05`) (Priority: P1)

**Goal**: Triển khai đủ `GET /seller/products`, `POST /seller/products`, `POST /seller/products/{id}/image-upload-session`, `PATCH /seller/products/{id}` và nối vào `api-v1-public` / `api-v1-private` (đạt 29/38 tuyến P0).

**Independent Test**: `TC-PROD-01`, `TC-AUTH-06`, `DB-CONC-02` (Checkout vs Seller chỉnh tồn), `DB-CONC-05` (cận hoàn kho `2147483647`), hoán đổi vị trí ảnh, kích hoạt `active` hiện trên kênh công khai có signed URL, ẩn `hidden` ngừng cấp link mới.

- [x] T006 [US1] Khởi tạo `createSellerProductHandlers` & `createSellerProductRouter` cho `GET /seller/products` và `POST /seller/products` (tuân thủ `products.id`, `products.shop_id`, `products.category_id`, `products.name`, `products.description`, `products.attributes`, `products.price_amount`, `products.stock_quantity`, `products.status`, `products.moderation_hidden_at`, `products.created_at`, `categories.is_active` trong [data-model.md](data-model.md)) tại `supabase/functions/_shared/seller_products.ts` (phụ thuộc T001, T004)
- [x] T007 [US3] Bổ sung handlers `POST /seller/products/{id}/image-upload-session` và `PATCH /seller/products/{id}` (xác minh `image_token` + byte thật ngoài DB, gọi `app.update_seller_product` xử lý `STOCK_CHANGED`, `STOCK_LIMIT_EXCEEDED`, `PRODUCT_NOT_READY`, hoán đổi `product_images.position`, `product_images.id`, `product_images.storage_path`, `products.updated_at` theo [data-model.md](data-model.md) và `contracts/seller-catalog-storage-v1.md`) tại `supabase/functions/_shared/seller_products.ts` (phụ thuộc T006)
- [x] T008 [US3] Nối `createSellerProductHandlers` và ký ảnh công khai (`resolve_public_product_image_path` + `storage`) vào `createPublicGateway` & `createPrivateGateway` tại `supabase/functions/_shared/gateway.ts` (phụ thuộc T007)
- [x] T009 [US3] Viết bộ kiểm thử JWT offline, sealed baseline (13 migration), `TC-PROD-01`, `TC-AUTH-06`, `DB-CONC-02` (2 kết nối), `DB-CONC-05` (cận `2147483647`), hoán đổi ảnh, bảo toàn `moderation_hidden_at` và ký URL ảnh công khai/ẩn tại `supabase/tests/edge/seller_products_access_test.ts` (phụ thuộc T002, T003, T008)

**Checkpoint**: 4 tuyến Seller Products + Private Storage hoạt động thông suốt qua Gateway (29/38 tuyến P0).

---

## Phase 4: Polish, Hồi quy 7 bộ test & Tài liệu bàn giao

**Purpose**: Chạy trọn bộ kiểm thử, 7 bộ hồi quy thực chạy, rà bí mật, cập nhật tài liệu và chạy `$speckit-converge`.

- [x] T010 Chạy đầy đủ kịch bản `specs/005-seller-catalog-storage/quickstart.md`: `deno fmt --check`, `deno lint`, `deno check` 2 Edge entrypoints, `deno task test:foundation` (gồm `storage_test.ts`), sealed baseline (13 migration), `schema_test.sql` + `seller_catalog_rls_test.sql` + live probe `S03` + `seller_products_access_test.ts` (14 migration), và hồi quy đủ 7 bộ test trước (`admin`, `identity_gateway`, `public_catalog`, `orders`, `checkout`, `addresses`, `cart`) + secret scan
- [x] T011 [P] Cập nhật allowlist cục bộ (**32 hàm**), trạng thái `T020` (DONE offline) / `T021` (LOCAL PASS, Hosted NOT VERIFIED) và bằng chứng Sprint 9 tại `docs/testing/backend-foundation-access-matrix.md` và `docs/plans/BACKEND-STATE.md`
- [x] T012 Chạy `$speckit-converge` đối chiếu toàn bộ mã nguồn với `specs/005-seller-catalog-storage/` và dừng báo cáo PR-ready chờ Project Lead duyệt commit/merge

---

## Dependencies & Execution Order

- **Phase 1 (`T001` → `T002`/`T003` song song)** và **Phase 2 (`T004` → `T005`)** có thể triển khai song song trên 2 nhóm tệp độc lập (SQL vs `_shared/storage.ts`).
- **Phase 3 (`T006` → `T007` → `T008` → `T009`)** phụ thuộc `T001` và `T004`.
- **Phase 4 (`T010–T012`)** chạy cuối cùng.

## Implementation Strategy

- **MVP Scope:** Phase 1 + Phase 2 hoàn thiện `T020` Private Storage security suite ngay lập tức; Phase 3 hoàn thiện đủ 4 tuyến Seller Products và khóa tồn kho `DB-CONC-02/05` trong cùng một PR sạch.
