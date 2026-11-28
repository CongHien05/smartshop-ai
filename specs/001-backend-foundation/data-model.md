# Mô hình dữ liệu — Backend Foundation

Áp dụng đúng 16 bảng P0 trong schema `app`. Bảng dưới đây tóm tắt khóa và ràng buộc ảnh hưởng đến thứ tự migration, ranh giới quyền và fixture. Từ điển cột, kiểu, mặc định, FK, chỉ mục và quan hệ còn lại áp dụng toàn bộ theo Database Design §4.1–4.16, §6–8. `auth.users` và `storage.objects` do nền tảng quản lý. Metadata nghiệp vụ lưu khóa đối tượng, không tạo FK tới `storage.objects`. [Database Design 1.0](../../docs/database/DATABASE-DESIGN-v1.0.md)

| Nhóm migration | Bảng | Cột và ràng buộc Foundation cần đối chiếu | Nguồn |
| --- | --- | --- | --- |
| 001 · Danh tính và vai trò | `profiles` | `id` dùng UUID Auth, PK/FK tới `auth.users.id`, xóa RESTRICT. | DB §4.1 |
| 001 · Danh tính và vai trò | `user_roles` | PK gồm `user_id` và `role`. `user_id` tham chiếu hồ sơ. `role` nhận `customer`, `seller`, `admin`. | DB §4.2 |
| 001 · Danh tính và vai trò | `seller_applications` | `customer_id` tham chiếu hồ sơ, duy nhất từng phần khi `status = pending`. `status` nhận `pending`, `approved`, `rejected`. | DB §4.3 |
| 002 · Shop và catalog | `shops` | `owner_id` tham chiếu hồ sơ và UNIQUE, một shop trên chủ Seller. | DB §4.4 |
| 002 · Shop và catalog | `categories` | `slug` có giá trị đã chuẩn hóa, khác rỗng và UNIQUE. | DB §4.5 |
| 002 · Shop và catalog | `products` | `shop_id` tham chiếu shop và bất biến, `category_id` tham chiếu danh mục. `price_amount` là VND BIGINT không âm, `stock_quantity` là số nguyên không âm. `status` nhận `draft`, `active`, `hidden`. | DB §4.6 |
| 002 · Shop và catalog | `product_images` | `product_id` tham chiếu sản phẩm, cặp `product_id` và `position` duy nhất, thứ tự không âm. `storage_path` khác rỗng và UNIQUE. | DB §4.7 |
| 003 · Giỏ và đơn | `addresses` | `customer_id` tham chiếu hồ sơ và bất biến sau khi tạo. | DB §4.8 |
| 003 · Giỏ và đơn | `carts` | `customer_id` tham chiếu hồ sơ và UNIQUE, một giỏ trên Customer. | DB §4.9 |
| 003 · Giỏ và đơn | `cart_items` | FK tới giỏ và sản phẩm, cặp `cart_id` và `product_id` UNIQUE. `quantity` nguyên lớn hơn 0. | DB §4.10 |
| 003 · Giỏ và đơn | `checkout_requests` | Cặp `customer_id` và `idempotency_key` UNIQUE. Cặp `id` và `customer_id` làm đích FK ghép. `request_hash` dài 32 byte. `status` nhận `processing`, `succeeded`, `rejected`. | DB §4.11 |
| 003 · Giỏ và đơn | `orders` | `shop_id` tham chiếu shop, `buyer_id` tham chiếu hồ sơ. Cặp `checkout_request_id` và `buyer_id` tham chiếu yêu cầu checkout cùng chủ. `checkout_request_id` UNIQUE. `status` nhận `pending`, `confirmed`, `shipping`, `delivered`, `cancelled`. `payment_method` chỉ `demo_cod` hoặc `demo_paid`. `total_amount` là VND BIGINT không âm. | DB §4.12 |
| 003 · Giỏ và đơn | `order_items` | PK ghép `order_id` và `product_id`. Hai FK ghép theo `shop_id` buộc đơn và sản phẩm cùng shop. `product_name` khác rỗng, `unit_price` BIGINT không âm và `quantity` nguyên dương là snapshot. | DB §4.13 |
| 004 · Media và audit | `videos` | `shop_id` tham chiếu shop và bất biến. `storage_path` khác rỗng và UNIQUE, `upload_status` nhận `pending`, `ready`, `rejected`, `is_public` mặc định false. | DB §4.14 |
| 004 · Media và audit | `video_products` | PK ghép `video_id` và `product_id`. Hai FK ghép theo `shop_id` giữ liên kết cùng shop. | DB §4.15 |
| 004 · Media và audit | `audit_logs` | `actor_id` tham chiếu hồ sơ. `request_id` UUID tương quan, `action` và `target_type` theo phạm vi hành động P0 Approved. | DB §4.16 |

## Thứ tự và ranh giới ghi

1. Tạo schema, chủ đối tượng và roles với mặc định từ chối. Áp dụng nhóm 001 → 002 → 003 → 004 theo FK, sau đó kiểm kê và hoàn tất grants/RLS trước khi expose Edge.
2. Dùng role runtime hạn quyền và ngữ cảnh xác minh. Quyền đọc của Admin và Seller tuân theo phạm vi cột đã duyệt. Chủ của hàm ghi là writer hạn quyền dưới RLS. Chỉ cấp quyền ghi mức cần thiết cho các hàm đã được feature duyệt.
3. Trạng thái trong bảng tuân theo tập giá trị Approved. Chuyển trạng thái checkout/đơn, tồn và snapshot liên bảng thuộc luồng nghiệp vụ ở Database §9–10. Duyệt Seller, xác minh media và ghi audit nghiệp vụ đi theo các feature tương ứng.
4. Seed cơ sở chỉ gồm dữ liệu giả độc lập với danh tính thử. Tạo tài khoản Auth thử ở bước bootstrap phía server rồi tạo bản ghi theo UUID thật của các tài khoản giả. Bộ fixture có Customer, Seller, Admin, hai người mua, hai shop, dữ liệu công khai và dữ liệu hạn chế. Quản lý thông tin đăng nhập test ngoài repository. Thử phục hồi trong môi trường cô lập, đối chiếu lại ràng buộc và truy cập theo vai trò.

[Tiêu chí nghiệm thu](spec.md#tiêu-chí-thành-công-đo-được) · [Tasks](tasks.md)
