# Checklist chất lượng đặc tả 006-video-ai

**Mục đích** Rà [đặc tả](../spec.md) trước khi trình Project Lead.
**Ngày lập** 18/12/2026 · **Phạm vi** Specify và Clarify.

## Chất lượng nội dung

- [x] Không chọn công nghệ triển khai trong đặc tả. Bảng V1–V8/A1 chỉ đối chiếu hợp đồng Approved theo yêu cầu Sprint 10A.
- [x] Mục tiêu và ba hành trình tập trung vào giá trị cho Seller, Guest và người mua.
- [x] Điều kiện, hành động và kết quả AC01–16 đọc được độc lập với mã nguồn.
- [x] Đủ kịch bản, yêu cầu, thực thể, tiêu chí đo và giả định theo mẫu.

## Tính đầy đủ

- [x] Không còn dấu giữ chỗ cần làm rõ trong đặc tả.
- [x] Các yêu cầu có kết quả đơn nghĩa, kể cả khi liên kết cuối mất hiệu lực và khi gửi lại kết quả từ chối.
- [x] SC1–SC4 có ngưỡng, mẫu và cách phân biệt kết quả chưa kiểm chứng.
- [x] Kết quả thành công đo được độc lập với công nghệ triển khai.
- [x] Có luồng thành công, từ chối, phục hồi và liên kết đến từng thao tác.
- [x] AC11–16 bao phủ biên tệp, đồng thời, quyền, phân trang, hạn mức và dữ liệu riêng tư.
- [x] Giới hạn đúng 9 thao tác P0, chỉ kế thừa kiểm duyệt và quyền từ phạm vi khác.
- [x] Giả định, cấu hình đề xuất, phụ thuộc và cổng phê duyệt được tách rõ.

## Sẵn sàng trình duyệt

- [x] Từng FR P0 trong phạm vi có AC và TC qua ma trận truy vết.
- [x] Có ba ca độc lập và đủ hành trình từ tải tới mở sản phẩm, từ câu hỏi tới đề xuất.
- [x] Tiêu chí bao phủ đúng kết quả cần chứng minh về quyền, hiệu năng, căn cứ AI và đa nền tảng.
- [x] Chi tiết kỹ thuật và quyền sở hữu tệp nằm riêng trong [phiếu duyệt](../review.md).

## Ghi chú

Lần rà đầu ghi nhận hai điểm ở “khi đọc công khai” (V6–V8) và “tệp sai đã xác định” (V2) cần nêu kết quả cụ thể. Trạng thái ô thể hiện lần rà mới nhất của Specify/Clarify. Không thay thế phê duyệt của Lead hoặc bằng chứng triển khai.
