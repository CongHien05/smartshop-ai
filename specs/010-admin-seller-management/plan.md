# Kế hoạch Sprint 23

- Dùng PostgreSQL và RPC `app` dưới RLS, Edge gateway hiện hữu và Web BFF đã có. Thêm migration theo hướng tương thích ngược và API riêng cho màn hình quản trị/analytics.
- Dùng thời điểm sự kiện `delivered` đã lưu trong outbox để điền mốc lịch sử nếu có. Trigger lưu mốc khi trạng thái chuyển sang `delivered`. Biểu đồ có cửa sổ 14 ngày và 12 tháng theo giờ Việt Nam.
- Web giữ sidebar, thẻ và bảng hiện có. Danh sách quản trị dùng bộ lọc phía server và cursor. Thao tác cũ dùng lại endpoint duyệt và ẩn; đình chỉ được ghi audit trong cùng transaction.
- Xác minh qua PostgreSQL loopback, test Edge, Web lint/typecheck/test/build và ảnh trình duyệt Turbopack. Chuẩn bị manifest Hosted riêng, không chạm Hosted trong quá trình thử.

## Hợp đồng bổ sung

- Admin dùng `GET /admin/dashboard` và `GET /admin/management/{users,shops,applications,orders,products,videos,reviews,audit}`. Danh sách nhận `q`, `status`, `role` cho người dùng, `limit` và cursor có chữ ký gắn với bộ lọc. Chi tiết đơn dùng `GET /admin/management/orders/{id}`.
- `PATCH /admin/management/users/{id}/suspension` nhận `{ "suspended": true|false }`. Trạng thái và audit cùng transaction. Yêu cầu lặp cùng trạng thái không thêm audit. Kiểm duyệt và duyệt đăng ký dùng lại endpoint cũ.
- `GET /seller/analytics` chỉ đọc shop xác định từ người dùng đã xác thực. Số tiền trả dưới dạng số nguyên VND biểu diễn bằng chuỗi. Báo cáo có doanh thu lũy kế và 14 ngày/12 tháng theo ngày giao, cùng số lượng và giá trị đơn cũ thiếu mốc giao.
