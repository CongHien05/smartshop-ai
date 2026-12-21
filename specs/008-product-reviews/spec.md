# Đặc tả tính năng — Đánh giá sản phẩm

**Nhánh** `codex/sprint-17a-product-reviews` · **Mốc** `d314550e` · **Trạng thái** Thiết kế đã duyệt

## Kịch bản và kiểm thử

### US1 — Xem đánh giá công khai (P1)

Guest mở chi tiết sản phẩm công khai trên Web hoặc Android, xem điểm trung bình, tổng số và danh sách đánh giá. Kiểm thử độc lập bằng sản phẩm có hai đánh giá hiển thị (3 và 4 sao), một đánh giá ẩn và một sản phẩm chưa có đánh giá. Kỳ vọng lần lượt là 3,5 với tổng 2 và giá trị rỗng với tổng 0.

### US2 — Đánh giá giao dịch đã giao (P1)

Customer mở dòng hàng trong đơn của mình đã giao, nhập sao và nội dung. Kiểm thử độc lập với đơn đủ điều kiện, đơn của người khác, đơn chưa giao và sản phẩm ngoài đơn. Chỉ trường hợp đầu thành công. Hai yêu cầu đồng thời hoặc hai đơn đã giao của cùng khách cho cùng sản phẩm tạo tối đa một đánh giá.

### US3 — Admin kiểm duyệt (P1)

Admin Web tìm và ẩn đánh giá. Kiểm thử độc lập bằng một đánh giá đang công khai. Sau khi ẩn, danh sách và thống kê cập nhật, lần ẩn thứ hai thành công với cùng trạng thái và không thêm audit. Customer hoặc Seller bị từ chối thao tác kiểm duyệt.

### Trường hợp biên

Điểm ngoài 1–5, nội dung toàn khoảng trắng hoặc dài quá giới hạn, sản phẩm mất quyền hiển thị, trang kế tiếp sau khi một đánh giá bị ẩn, chèn audit thất bại và Seller có thêm quyền Customer.

## Yêu cầu

- **REV-01** Guest đọc đánh giá hiển thị và điểm trung bình của toàn bộ đánh giá hiển thị thuộc sản phẩm công khai. Sản phẩm không công khai trả 404.
- **REV-02** Chỉ Customer có đơn `delivered` do mình sở hữu, chứa đúng sản phẩm công khai, được đăng. Danh tính lấy từ phiên xác thực.
- **REV-03** Điểm nguyên 1–5 và nội dung văn bản thuần 1–1.000 ký tự Unicode sau chuẩn hóa.
- **REV-04** Tối đa một đánh giá mỗi Customer/sản phẩm, kể cả sau khi ẩn hoặc mua lại.
- **REV-05** Chỉ Admin được liệt kê để kiểm duyệt và ẩn. Lần ẩn đầu và audit cùng một giao dịch.
- **REV-06** Phản hồi không chứa mã Customer, mã đơn hoặc dữ liệu hồ sơ/giao hàng. Web và Android dùng cùng hợp đồng và hiển thị văn bản thuần.

Thực thể chính là đánh giá, liên kết Customer và dòng đơn đã giao. Truy vết SRS v1.1 FR-005, FR-010, FR-018, FR-037 và NFR-004/011/012/014. REV là phạm vi bổ sung cho Sprint 17A.

## Tiêu chí thành công

- Web và Android đọc cùng số lượng, điểm trung bình và danh sách tại cùng trạng thái dữ liệu.
- Kiểm thử cạnh tranh trả đúng một 201, một 409 và chỉ một bản ghi.
- Kiểm thử ma trận quyền và đơn hàng chặn mọi lần tạo/kiểm duyệt trái quyền trong bộ ca nghiệm thu.
- Sau khi ẩn, yêu cầu đọc mới loại đánh giá khỏi trang và thống kê, có đúng một audit. Lỗi ghi audit giữ nguyên trạng thái.

## Giả định và phạm vi

Tái sử dụng trạng thái giao hàng hiện có và giao diện chi tiết sản phẩm/đơn. Phạm vi kiểm duyệt là ẩn. Phạm vi triển khai theo thiết kế đã duyệt.
