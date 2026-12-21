# Cơ sở thiết kế 006 · 18/12/2026

Đọc cùng [quyết định 10B và lịch sử 10A](review.md), [DB §8, §11](../../docs/database/DATABASE-DESIGN-v1.0.md), [ma trận nền](../../docs/testing/backend-foundation-access-matrix.md) và [API §8–9, §12](../../docs/api/API-DESIGN-v1.0.md). Đây là quyết định thiết kế, chưa phải bằng chứng chạy.

| Quyết định | Lý do và phương án loại |
| --- | --- |
| Q1 · MP4 H.264, âm thanh tùy chọn AAC, kiểm từ byte thật và đối tượng bất biến | Bộ đọc đầu ảnh 005 không chứng minh codec, cỡ hay thời lượng. Thử giới hạn Range của 10A, thiếu bằng chứng thì đóng an toàn. Không nhận cờ verified từ client. |
| Q2 · TUS ký riêng, 30 phút nghiệp vụ, phát 5 phút | Phân biệt token kho với hạn ghi DB. Không truyền video qua Edge. Không tự chuyển sang signed_upload hay hứa thu hồi bản đệm. |
| Q3 · Đếm trượt nguyên tử chung, Redis chờ duyệt hạ tầng | Bộ đếm trong bộ nhớ từng instance không đảm bảo tổng. Giữ 16 bảng. Thử bằng adapter giả trước, không kết nối dịch vụ khi chưa duyệt. |
| Q4 · Gemini Flash có đầu ra cấu trúc | Chọn ID từ danh mục và kiểm lại ở backend. Không dùng phản hồi dự phòng. Phụ thuộc mã model, chi phí và quyền gọi thật. |
| Q5 · Cô lập chủ trong cả truy vấn và policy | #13 chỉ mở video cho Admin, #14 còn barrier writer trên liên kết. Không bỏ barrier runtime. Tách reject khỏi finalize để ghi lỗi vĩnh viễn trước ánh xạ HTTP. 10 chữ ký ứng viên do 7 thao tác nội bộ Seller và 3 đọc Guest, sửa phép đếm 10A. Không thêm hàm AI. |
| Q6 · Xét quyền video và sản phẩm riêng | Yêu cầu có liên kết khi đăng, lọc lại khi đọc. Không tự đổi trạng thái video do biến động catalog. |

Khóa hàng video trước, khóa sản phẩm theo UUID để tuần tự hóa với 005. Xét lại điều kiện sau chờ khóa. Không giữ giao dịch khi gọi mạng. Không thay đổi các migration trước. Quyền Q5 chi tiết ở [hợp đồng](contracts/video-db.md).
