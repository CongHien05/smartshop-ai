# Mô hình dữ liệu 006

Dùng nguyên [Database Design §4.14–15](../../docs/database/DATABASE-DESIGN-v1.0.md) và [migration media](../../supabase/migrations/20261129153925_foundation_media_audit.sql). Không thêm bảng. Tên dưới đây dùng cho trích dẫn nhiệm vụ.

| Trường | Ràng buộc |
| --- | --- |
| `videos.id`, `videos.shop_id` | UUID duy nhất, shop lấy từ Seller hiện hành. Cả hai bất biến. |
| `videos.storage_path`, `videos.upload_expires_at` | Khóa nội bộ riêng duy nhất có cỡ khai báo và hạn UTC từ server sau 30 phút. Không đổi khóa, không ghi đè. |
| `videos.upload_status` | pending → ready hoặc rejected, kết quả cuối bất biến. Hết hạn khi còn pending không tạo trạng thái mới. |
| `videos.size_bytes`, `videos.duration_ms`, `videos.content_type` | Chỉ ghi khi ready, lần lượt 1–50.000.000 khớp khai báo, 1–60.000 và video/mp4 do bộ xác minh tin cậy cung cấp. |
| `videos.caption`, `videos.is_public`, `videos.published_at` | Chuỗi hoặc null, cờ boolean mặc định false, thời điểm phát hành đầu chỉ đặt một lần. Công khai cần ready, liên kết hợp lệ lúc đăng và chưa xóa hoặc bị ẩn. |
| `videos.moderation_hidden_at`, `videos.deleted_at` | Chỉ Admin ẩn theo 004 có audit. Xóa mềm tắt công khai, không hồi sinh. |
| `video_products.video_id`, `video_products.product_id`, `video_products.shop_id` | Cặp khóa duy nhất, hai FK ghép chung shop. Kiểm active, không bị ẩn, danh mục hoạt động, có ảnh, chủ còn quyền Seller. Thay toàn bộ nguyên tử. |
| `Page.cursor`, `Page.limit` | Cursor đục theo phạm vi, cặp thời gian và UUID giảm dần. 1–50, mặc định 20. |
| `AiAnswer.status`, `AiAnswer.products`, `Chat.question` | answered với ID hợp lệ hoặc no_match và danh sách rỗng. 1–1.000 điểm mã sau trim. Không lưu hội thoại. |
| `Quota.actor`, `Quota.window` | UUID xác minh, định danh giả danh theo môi trường và nhóm trong 60 giây. Tổng ảnh + video 10, AI 6. |

Vòng đời, ranh giới link và trường chi tiết theo [spec](spec.md) AC01–16. Các trường thời gian tạo/cập nhật theo schema hiện hữu, không nhận từ client.
