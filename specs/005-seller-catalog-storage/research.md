# Nghiên cứu thiết kế — `005-seller-catalog-storage` (Phase 0)

**Feature**: `specs/005-seller-catalog-storage` · **Ngày**: 2026-12-11 · **Trạng thái**: Hoàn tất Phase 0 (0 mục `NEEDS CLARIFICATION`)

## Quyết định 1 — Kiến trúc lưu trữ riêng tư theo đối tượng (`_shared/storage.ts`, `T020–T021`)

- **Decision**: Tách giao diện `StorageAdapter` (gồm `createSignedUpload`, `inspectObject`, `createSignedDownload`) khỏi mã nghiệp vụ sản phẩm, triển khai hai adapter:
  1. `createSupabaseStorageAdapter` cho runtime Supabase Storage với bucket riêng tư `smartshop-media` (không dùng public URL, không ghi đè `upsert: false`, hạn tải lên 30 phút, hạn đọc ký 5 phút).
  2. `createMemoryStorageAdapter` cho bộ kiểm thử `T020` ngoại tuyến/cục bộ (mô phỏng đầy đủ: khóa đối tượng, cấm ghi đè, hết hạn phiên tải, lỗi tạm thời `503 MEDIA_UNAVAILABLE`, byte thực tế để kiểm tra magic bytes JPEG `FF D8 FF` và PNG `89 50 4E 47 0D 0A 1A 0A`).
- **Rationale**:
  - Đáp ứng trọn vẹn `T020` (kiểm thử toàn bộ kịch bản quyền Storage bằng fixture cục bộ không cần Cloud) và sẵn sàng kết nối bucket private thật ở `T021` khi có cổng duyệt Hosted.
  - Xác minh tệp thực (existence + size `<= 5_000_000` + JPEG/PNG magic bytes) diễn ra ở Edge **trước khi** mở giao dịch ghi PostgreSQL, tuân thủ DB Design §9.2 & §11 (không gọi mạng bên ngoài trong transaction DB).
- **Alternatives considered**: Chỉ tin `content_type` do client khai báo mà không kiểm magic bytes: bị loại vì vi phạm `NFR-013` và `T020`.

## Quyết định 2 — Chứng nhận gắn ảnh ký HMAC (`image_token`)

- **Decision**: Dùng Web Crypto HMAC-SHA256 (`createImageTokenSigner`, cùng chuẩn với `quote_token.ts`) ký payload `{ v: 1, shop_id, product_id, storage_path, content_type, max_size_bytes, exp }` với đường dẫn đối tượng server-generated `shops/<shop_id>/products/<product_id>/<uuid>.<jpg|png>` và TTL 30 phút (1800 giây).
- **Rationale**:
  - Ràng buộc cứng `(shop_id, product_id, storage_path)` ở mức mật mã học: Seller B không thể tái sử dụng token của Seller A, và Seller A không thể gắn ảnh tải cho sản phẩm P1 sang sản phẩm P2.
  - `storage_path` nằm trong payload ký server-side và **không bao giờ** trả trực tiếp cho client dưới dạng đường dẫn thô trong `ProductCard`, `ProductDetail` hay `SellerProduct`.

## Quyết định 3 — Bảo vệ tuyệt đối `moderation_hidden_at` và tránh giao thoa permissive RLS trên `app.products`

- **Decision**:
  - Giữ nguyên cột `shop_id` không có quyền `UPDATE` cho `app_writer`.
  - Bổ sung trigger `BEFORE UPDATE` (`products_protect_moderation_hidden_at`) thuộc `app_owner` trên `app.products`: nếu `NEW.moderation_hidden_at IS DISTINCT FROM OLD.moderation_hidden_at` khi `current_user = 'app_writer'` và `NOT app.is_authenticated_admin()` → raise `42501`.
  - Trong `writer_seller_products_update`, áp đặt `USING (shop_id = app.seller_writer_shop_id())` và `WITH CHECK (shop_id = app.seller_writer_shop_id())`.
- **Rationale**: Ngăn chặn triệt để mọi khả năng Seller lợi dụng quyền `UPDATE` của chính mình hoặc giao thoa permissive `OR` (bài học từ `G03` Sprint 8) để tự gỡ cờ ẩn kiểm duyệt của Admin hay đổi `shop_id`.

## Quyết định 4 — Đồng bộ vị trí ảnh không xung đột `UNIQUE (product_id, position)` và kiểm tồn `DB-CONC-02/05`

- **Decision**:
  - Do `app.product_images` có `CHECK (position >= 0)` và `UNIQUE (product_id, position)`, khi đồng bộ `images[]` trong `app.update_seller_product`: (1) kiểm tra toàn bộ `image_id` giữ lại thuộc đúng `product_id`, (2) xóa các ảnh bị bỏ, (3) dịch tạm `position = position + 1000000` cho các ảnh giữ lại (luôn `>= 0`), (4) cập nhật về vị trí đích `0..N-1` rồi chèn các ảnh mới từ `image_token` đã xác minh.
  - Khi cập nhật `stock_quantity`, khóa `app.products` bằng `FOR NO KEY UPDATE`, đối chiếu `expected_stock_quantity` (`P0P01 → 409 STOCK_CHANGED`), rồi tính tổng lượng có thể hoàn từ các đơn `pending` (`COALESCE(SUM(oi.quantity)::bigint, 0)`) và kiểm `new_stock::bigint + pending_qty <= 2147483647` (`P0O02 → 409 STOCK_LIMIT_EXCEEDED`).
- **Rationale**: Tránh hoàn toàn lỗi unique collision khi hoán đổi vị trí ảnh (ví dụ đổi ảnh `0` ↔ `1`) và đáp ứng chính xác `DB-CONC-02` & `DB-CONC-05`.
