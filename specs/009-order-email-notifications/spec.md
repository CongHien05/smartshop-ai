# Đặc tả — Email giao dịch đơn hàng

**Nhánh** `codex/sprint-17b-order-email` · **Mốc** `f2b8c114` · **Trạng thái** Triển khai cục bộ theo thiết kế đã duyệt

## Kịch bản và kiểm thử

### US1 — Ghi nhận đơn và trạng thái (P1)

Customer đặt đơn, Seller xác nhận/chuyển giao vận, Customer hủy đơn đủ điều kiện. Từ giao dịch đã commit, hệ thống ghi chính xác một sự kiện cho mỗi trạng thái thực tế `pending`, `confirmed`, `shipping`, `delivered`, `cancelled`. Nghiệm thu bằng hai đơn riêng đi qua giao hàng và hủy hợp lệ. Gọi lặp, chuyển trái phép hoặc rollback không tạo sự kiện thừa.

### US2 — Gửi đúng người nhận (P1)

Worker gửi một thông báo giao dịch cho tài khoản đã mua, lấy email hiện hành đã xác minh từ Supabase Auth. Thử với email giả nhập trong checkout, tài khoản chưa xác minh, email đang thay đổi và worker có quyền sai. Không trường hợp nào gửi sai địa chỉ.

### US3 — Khôi phục sau lỗi gửi (P1)

Tạm ngắt provider hoặc dừng worker sau khi provider đã nhận. Đơn và tồn kho vẫn đã commit. Khi worker chạy lại trong thời hạn, dùng cùng khóa idempotency. Provider từ chối vĩnh viễn hoặc hết thời hạn được ghi trạng thái kết thúc để vận hành xử lý.

## Yêu cầu

- **MAIL-01** Ghi outbox bền vững trong cùng giao dịch tạo đơn/chuyển trạng thái. Chống trùng mỗi cặp đơn và trạng thái.
- **MAIL-02** Duy trì hợp đồng API, quyền Seller/Customer, vòng đời và tồn kho. Tách hoàn toàn I/O email khỏi đường xử lý đơn.
- **MAIL-03** Chỉ worker server nhận địa chỉ Auth đã xác minh của buyer; nếu thiếu, đang đổi hoặc không khớp với lần gửi đầu thì dừng gửi sự kiện tương ứng.
- **MAIL-04** Claim theo lease, lưu kết quả và retry lỗi tạm thời trong giới hạn idempotency của provider; chặn ACK từ lease cũ.
- **MAIL-05** Cô lập quyền DB, bí mật và dữ liệu email. Kiểm thử bằng provider giả và trạng thái gửi tách biệt trạng thái đơn.

## Thành công

- Một event mỗi trạng thái thực tế, không trùng trong các ca cạnh tranh, rollback hoặc gửi lại.
- Đơn/stock commit ngay cả khi provider mất kết nối. Lỗi gửi có kết quả quan sát được và có giới hạn.
- Không email tới địa chỉ ngoài Auth đã xác minh. Không lộ nội dung yêu cầu gửi, email hay khóa trong log.
- Worker chết sau provider accept không tạo lần gửi thứ hai với adapter đáp ứng hợp đồng; dừng tự động trước hạn bảo đảm idempotency.

## Giới hạn và truy vết

Bổ sung cho SRS FR-017–020, NFR-004/006/011/014. Thiết kế không bao gồm backfill, email marketing, thay Auth, webhook theo dõi hộp thư hay UI mới.
