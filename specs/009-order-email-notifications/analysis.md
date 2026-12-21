# Phân tích nhất quán — Sprint 17B

| Yêu cầu | Nhiệm vụ | Nghiệm thu |
|---|---|---|
| MAIL-01 | T002–004 | EM-T01 |
| MAIL-02 | T003–004, T009–010 | EM-T01/04 |
| MAIL-03 | T005–007 | EM-T02 |
| MAIL-04 | T002, T008–009 | EM-T03/04 |
| MAIL-05 | T002, T005–007, T009 | EM-T02/05 |

Bao phủ 5/5 yêu cầu và 16/16 trường ràng buộc. Đã đối chiếu ba RPC đơn ở mốc f2b8c114. Một đơn chỉ đi qua một nhánh kết thúc và không quay lại trạng thái cũ, do đó UNIQUE đơn/trạng thái đủ cho năm sự kiện.

- **Crash sau tiếp nhận.** Tránh cam kết exactly-once vô điều kiện. Adapter giữ provider, payload và khóa idempotency qua retry; hết kỳ hạn dừng ở unknown nếu trạng thái gửi bất định.
- **Nguồn địa chỉ.** Xác minh Auth và lease ngay trước gửi. Không có giao dịch nguyên tử bao gồm cả Auth và provider; một email đổi sau khi request đã bắt đầu không thể thu hồi. Bất kỳ lần gửi lại nào phải tái xác minh và giữ nguyên payload.
- **Hạ tầng.** Không cần thêm quyền DB hoặc policy Auth. Xác minh ngữ nghĩa xác minh Auth, credential Admin được cô lập và project ghim trước khi kích hoạt. Đã kiểm worker mock cục bộ. Kích hoạt provider thật, lịch Hosted và credential vẫn chờ duyệt riêng.
