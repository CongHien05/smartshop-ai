# Quyết định thiết kế

- **Bằng chứng mua**. Dòng `order_items(order_id, product_id)` đã có khóa kép. `app.cart_writer_buyer_id()` cùng RLS đơn hiện có cung cấp phạm vi đọc của Customer. Đơn `delivered` là trạng thái kết thúc trong luồng đơn hiện hành. RPC tạo kiểm tra rõ `orders.buyer_id` vì caller đồng thời có thể là Seller hoặc Admin.
- **Thống kê**. Tính trung bình từ các hàng hiển thị trong cùng snapshot với trang kết quả. Không lưu bộ đếm hoặc tiến trình đồng bộ.
- **Kiểm duyệt**. Dùng tab riêng trong trang Admin nội dung, kiểm tra lại Admin trong DB, giữ audit append-only. Mở rộng đúng cặp `hide_content/product_review` trong CHECK hiện giới hạn product/video.
- **Tương thích**. Dùng route và client v1 hiện có. Nội dung thuần; một phiên bản quy tắc Unicode được chuẩn hóa ở DB. Tránh sửa contract sản phẩm/đơn hiện tại.
- **Catalogue**. View công khai yêu cầu Guest. Bản triển khai dùng helper boolean với app_catalog_reader, tái sử dụng RLS và các quan hệ của view. PostgreSQL cục bộ từ chối khai báo GUC actor ở mức hàm dưới app_writer. Phương án đã kiểm thử giữ nguyên actor và không thêm quyền đọc trực tiếp cho runtime.
