# Sprint 23 — Quản trị và phân tích bán hàng

**Nhánh** `codex/sprint-23-management` · **Mốc gốc** `5b825c6`

## Kịch bản và yêu cầu

- **UC-01 / FR-001** Quản trị viên xem tổng toàn hệ thống, doanh thu gộp đơn đã giao và biểu đồ theo ngày/tháng. Báo cáo phải tổng hợp qua mọi bản ghi.
- **UC-02 / FR-002** Quản trị viên tìm, lọc, phân trang và xem thông tin người dùng, cửa hàng, đơn hàng, hồ sơ đăng ký Seller, nội dung và nhật ký. Thao tác đình chỉ, kích hoạt lại, duyệt hồ sơ và kiểm duyệt phải có xác nhận và kết quả rõ ràng.
- **UC-03 / FR-003** Seller xem thống kê đơn, doanh thu, sản phẩm bán chạy và tồn kho của chính cửa hàng. Phân tích được tải lại sau khi cập nhật đơn. Doanh thu phân kỳ dùng thời điểm chuyển sang đã giao, theo `Asia/Ho_Chi_Minh`.
- **UC-04 / FR-004** Phiên đăng nhập hiện tại bị chặn truy cập được bảo vệ sau đình chỉ. Tài khoản Admin được bảo vệ. Khi Seller bị đình chỉ, cửa hàng ẩn, ngừng nhận đơn mới và xử lý đơn cũ tạm dừng đến khi kích hoạt lại. Buyer vẫn xem đơn của mình và sử dụng các chuyển trạng thái Buyer vốn được phép. Lịch sử và nhật ký được giữ.

## Tiêu chí nghiệm thu

- **SC-001** Thử với hai cửa hàng và nhiều đơn hơn một trang. Số liệu khớp nguồn và chỉ đơn đã giao đóng góp doanh thu và số lượng bán.
- **SC-002** Thử đơn trước/sau nửa đêm Việt Nam và đơn cũ thiếu mốc giao. Đơn thiếu mốc vẫn được tính trong tổng doanh thu và hiển thị riêng, không gán thời gian suy đoán.
- **SC-003** API/SQL xác minh phân quyền, cách ly cửa hàng, chặn phiên đã có, kích hoạt lại, lịch sử, COD idempotency và quyền đánh giá. Web hiển thị Admin và Seller qua Turbopack.
- **NFR-001** Giữ thiết kế Web Member A và hợp đồng Mobile hiện hữu. Hosted Test giữ dữ liệu Sprint 22, tắt email/lịch và chỉ triển khai khi duyệt chung. Mobile thiết bị và APK được hoãn.
