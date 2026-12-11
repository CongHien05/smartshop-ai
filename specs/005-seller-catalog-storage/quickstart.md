# Hướng dẫn kiểm chứng cục bộ — `005-seller-catalog-storage` (Quickstart)

## Điều kiện tiên quyết (Local)
- PostgreSQL `17.12` (`%TEMP%\smartshop-t006-tools\pgsql\bin`)
- Deno `2.9.8` · Node `24.14.1`

## Kịch bản kiểm chứng bắt buộc (LOCAL — Hosted Cloud NOT VERIFIED)

1. **Tĩnh & Offline (`T020` Storage Unit + Foundation):**
   - `deno fmt --check`, `deno lint`, `deno check api-v1-public/index.ts api-v1-private/index.ts`.
   - `deno task --config supabase/functions/deno.json test:foundation` → 100% PASS (bao gồm toàn bộ bộ kiểm thử `supabase/tests/edge/storage_test.ts` của `T020` và JWT offline của Seller Products).
2. **Sealed Baseline (13 migration, trước migration `#14`):**
   - `seller_products_access_test.ts --filter "sealed baseline"` bằng `app_runtime` → cả 4 tuyến Seller Products fail-closed `503 SERVICE_UNAVAILABLE`.
3. **Production RLS & Boundary SQL (14 migration):**
   - `schema_test.sql` → `PASS|16|16|0|[]`.
   - `seller_catalog_rls_test.sql` (`S01–S02`) + live probe `S03`: 15 barrier `app_runtime`, 1 barrier `app_writer` (`video_products`), đúng **32** hàm allowlist, đúng **15** cột `SELECT` của `app_runtime`, trigger `products_protect_moderation_hidden_at` chặn tuyệt đối Seller sửa `moderation_hidden_at`, cấm sửa `shop_id` / sản phẩm shop khác.
4. **Tích hợp & Cạnh tranh 2 kết nối (`seller_products_access_test.ts` trên 14 migration):**
   - `TC-PROD-01` & `TC-AUTH-06`: tạo bản nháp → từ chối `active` khi chưa có ảnh (`409 PRODUCT_NOT_READY`) → cấp phiên tải ảnh → upload JPEG/PNG hợp lệ → gắn ảnh + đổi thứ tự ảnh + kích hoạt `active` → xuất hiện ngay trên `GET /products`, `GET /products/{id}` (kèm signed URL thật từ adapter), `GET /shops/{id}` → ẩn `hidden` → ngừng cấp signed URL công khai ngay lập tức; Seller B bị `404` khi đọc/upload/sửa sản phẩm Seller A; Buyer/Admin bị `403`; sản phẩm bị Admin ẩn giữ nguyên `moderation_hidden: true`.
   - `DB-CONC-02` (2 kết nối): Checkout mua 2 commit trước khi Seller chỉnh tồn với `expected_stock_quantity` cũ → `409 STOCK_CHANGED`, tồn giữ nguyên.
   - `DB-CONC-05`: Sản phẩm có đơn `pending` qty 2 → Seller đặt tồn `2147483646` bị `409 STOCK_LIMIT_EXCEEDED`; đặt `2147483645` thành công `200`, sau đó Buyer hủy đơn hoàn kho lên đúng `2147483647` không lỗi tràn.
5. **Hồi quy đủ 7 bộ test hiện có trên DB 14 migration:**
   - Admin (`4/4`), Identity/Gateway (`6/6`), Public Catalog (`7/7`), Orders (`5/5`), Checkout (`7/7`), Addresses (`7/7`), Cart (`10/10`) → 100% PASS + secret scan CLEAN + 0 tiến trình `postgres` sót.
