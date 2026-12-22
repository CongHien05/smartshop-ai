# Sprint 23 · Đề nghị triển khai Hosted Test

**Trạng thái** Chờ duyệt toàn bộ phạm vi bên dưới. **Đích duy nhất** `fflaqgakytndxbmrhlkt`. **Mốc gốc** `5b825c672c02360b8bf6c134f9a190dd138f6253`.

## Phạm vi cần duyệt

| Hạng mục | Giới hạn |
| --- | --- |
| Kiểm tra và bảo trì | Một cửa sổ tối đa 30 phút. Xác minh project, journal, khả năng phục hồi đã được chấp nhận, TLS và quyền executor, trạng thái Edge/Auth, scheduler và email đang OFF. Ghi nhận số bản ghi và dấu vết theo ID trước/sau, tránh xuất dữ liệu cá nhân hoặc bí mật. Tạm ngừng QA ghi trong lúc áp migration. |
| Migration | Chỉ `20261222120000_management_analytics.sql`, migration 20, SHA-256 của nội dung LF `41f8b2ccae3dc690a79af6398f0efaa559a766b1a2d4de73fc4f71f5ede1e3ce`. Thêm trạng thái đình chỉ và mốc giao hàng, policy/RPC quản trị, thống kê và audit. Cập nhật cột mới trên đơn đã giao khi tồn tại sự kiện giao tương ứng. |
| Deploy | Sau migration thành công, deploy đúng Edge `api-v1-private` từ checkpoint Sprint 23 và giữ xác minh JWT bật. Kiểm khói Edge public hiện hành vì quyền hiển thị đọc từ RLS mới. Candidate Web được kiểm từ máy cục bộ với cấu hình Hosted Test sau duyệt. |
| Tài khoản và dữ liệu thử | Dùng Admin đã được cấp quyền để thao tác trên danh tính thử có mã lượt chạy. Tối đa 3 tài khoản Auth synthetic gồm 1 Seller, 1 người nộp để thử từ chối, 1 Buyer. Tối đa 2 hồ sơ đăng ký, 1 shop và 1 SKU có ảnh gốc nhỏ, 1 địa chỉ, 1 đơn COD đã giao, 1 đánh giá. Ghi ID ngay khi tạo, không dùng dữ liệu người thật. |
| Thử ghi | Duyệt/từ chối hồ sơ synthetic, chỉ đình chỉ và kích hoạt lại tài khoản fixture. Xác minh phiên cũ bị chặn, shop tạm ẩn, lịch sử và xử lý đơn phục hồi. Tạo đơn qua luồng COD, lặp một lần với cùng khóa idempotency, giao qua quy trình Seller, gửi đánh giá đủ điều kiện và ẩn đúng đánh giá fixture để xác minh audit. Cuối lượt gỡ niêm yết SKU fixture bằng điều khiển Seller. Giữ hồ sơ và audit của lượt thử. |

## Trình tự và điều kiện dừng

1. Dùng quyền và thông tin xác thực DPAPI hiện có, kết nối Session Pooler đã ghim CA. Đối chiếu journal kết thúc tại 19, mốc gốc và digest. Dừng nếu target, journal, quyền, khả năng phục hồi, chế độ JWT, email/scheduler hoặc cửa sổ bảo trì khác dự kiến.
2. Áp duy nhất migration 20 trong transaction. Đối chiếu số lượng và trường có sẵn của người dùng, danh mục, shop, sản phẩm, video, đơn, đánh giá và outbox. Kiểm tra timestamp chỉ được điền từ sự kiện giao tương ứng. Dừng trước deploy khi có sai khác ngoài migration.
3. Deploy private Edge một lần. Kiểm `/me`, phân quyền, danh mục/cửa hàng/feed, Admin và Seller trên Web, xu hướng doanh thu theo giờ Việt Nam, phân trang và audit. Sau khi kiểm đọc đạt, tạo theo dõi từng ID fixture và chạy thử ghi trong giới hạn. Nếu cần tiếp tục, chỉ dùng lại ID và khóa idempotency đã ghi nhận.
4. Kiểm lại dữ liệu Sprint 22, JWT và email/scheduler OFF. Giữ nhật ký quản trị phát sinh từ hành động thật. Khi lỗi không tự phục hồi, dừng và báo cáo cùng ID liên quan. Việc phục hồi phá hủy dữ liệu hoặc thay đổi cấu hình ngoài phạm vi phải được duyệt riêng.

Không reseed, xóa dữ liệu, đình chỉ tài khoản demo dùng chung, gửi email, kích hoạt scheduler, thay đổi Auth redirects/số phiên, hoặc push/merge Git. Các tài khoản thử được tạo bằng cơ chế quản trị không gửi thư. **Mobile thiết bị, Expo Go và APK: DEFERRED.**
