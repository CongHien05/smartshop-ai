# Checklist duyệt yêu cầu bảo mật và tích hợp 006-video-ai

**Mục đích** Project Lead rà các rủi ro P0 trước khi duyệt [đặc tả](../spec.md) và [đề xuất Q1–Q6](../review.md).
**Ngày lập** 18/12/2026 · **Phạm vi** Ba hành trình, quyền dữ liệu và ranh giới tích hợp.

Theo `$speckit-checklist`, chỉ người rà soát đánh dấu `[x]` khi yêu cầu đủ rõ và đầy đủ. Dấu này không xác nhận kết quả triển khai.

## Độ đầy đủ và nhất quán

- [x] CHK001 Phạm vi quyền của Guest, người mua, Seller hai shop và Admin có rõ cho cả chín thao tác không? [Đầy đủ, Spec §AC13, V1–V8, A1]
- [x] CHK002 Tiêu chí quyền dữ liệu có bao phủ truy cập trực tiếp, hợp quyền ngoài ý muốn và kết nối dùng lại sau hoàn tác không? [Bao phủ, Spec §AC13, Q5]
- [x] CHK003 Quyền một đối tượng, hạn nghiệp vụ, hạn quyền kho và hiệu lực cache có được phân biệt không? [Rõ ràng, Spec §AC01–02, AC07, AC11, Q2]
- [x] CHK004 Điều kiện chấp nhận tệp có đủ căn cứ về định dạng, codec, cỡ và thời lượng thực, kể cả khi thiếu bằng chứng không? [Đầy đủ, Spec §AC11, Q1]

## Ngoại lệ và khôi phục

- [x] CHK005 Kết quả hoàn tất lặp, hết hạn, bị từ chối, xóa đồng thời và lỗi tạm có phân biệt được không? [Nhất quán, Spec §AC02, AC11–12]
- [x] CHK006 Quy tắc thay liên kết có mô tả tính nguyên tử, sản phẩm khác chủ và liên kết cuối mất hiệu lực không? [Biên, Spec §AC03, AC06, Q6]
- [x] CHK007 Việc ẩn bởi Seller hoặc Admin có cùng hiệu lực ở ba luồng công khai và giữ được dấu kiểm duyệt độc lập không? [Nhất quán, Spec §AC07, AC12]
- [x] CHK008 Phạm vi con trỏ, thứ tự khi trùng thời gian và quyền thay đổi giữa các trang có được xác định không? [Bao phủ, Spec §AC14]
- [x] CHK009 Hạn mức cộng gộp có định lượng được qua nhiều máy chủ, kể cả khi bộ đếm lỗi và khi gửi lại không? [Đo lường, Spec §AC15, Q3]

## Căn cứ tư vấn và bằng chứng

- [x] CHK010 Tiêu chí có phân biệt không khớp, mất điều kiện, ID bịa, quá hạn và hết quota không? [Rõ ràng, Spec §AC08–10]
- [x] CHK011 Giới hạn dữ liệu đưa ra ngoài, chỉ dẫn độc hại và thông tin cấm ghi có rõ ở cả bằng chứng và log không? [Quyền riêng tư, Spec §AC10, AC16]
- [x] CHK012 Các chỉ số độ trễ, tỷ lệ sai và ID hợp lệ có mẫu đo cùng ranh giới giữa mô phỏng, dịch vụ thật và thiết bị không? [Đo lường, Spec §SC2–4, Q4]
- [x] CHK013 Phần chờ duyệt có nêu rõ trách nhiệm, phụ thuộc, tác động hạn đóng tính năng và giới hạn quyền triển khai không? [Phụ thuộc, Spec §Giả định và giới hạn, Q1–Q6]

## Ghi chú

Ghi nhận xét ngay cạnh mục liên quan. `$speckit-implement` chỉ đọc trạng thái checklist. [Checklist chất lượng đặc tả](requirements.md) được Specify và Clarify đánh giá riêng.

### Rà soát 10B ngày 18/12/2026

Theo yêu cầu của Lead, Codex rà 13 mục trên theo tiêu chí chất lượng yêu cầu. CHK001–004 có ma trận quyền, tách ba hạn và biên xác minh tại Q1–2, Q5 và [interface §1–4](../contracts/video-db.md). CHK005–009 có kết quả terminal, ẩn, trang và đếm chung ở AC02–07, AC11–15 và Q3/Q6. CHK010–012 tách no_match khỏi lỗi, quy định dữ liệu tối thiểu và mẫu SC2–4. CHK013 có chủ tệp, tác động lịch và điều kiện Q3/Q5 trong [plan](../plan.md) và phiếu duyệt. Kết quả 13/13 về yêu cầu không cấp quyền DB, ngân sách hay xác nhận triển khai.
