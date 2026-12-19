# Kế hoạch 006-video-ai

**Nhánh** `feat/backend-video-ai` · 18/12/2026 · [Đặc tả](spec.md) · [Quyết định](review.md) · mốc đóng tính năng 21/12.

## Tóm tắt

Từ 14 migration và 29/38 handler, triển khai theo ba hành trình P0. Sprint 10B làm nền DB video và bàn giao interface. Antigravity phụ trách 9 handler riêng. Mục tiêu 38/38 cần bằng chứng tích hợp. Không thay đổi API, schema nghiệp vụ, kiến trúc hay Frontend.

## Bối cảnh kỹ thuật

- PostgreSQL 17.12, RLS, hàm nội bộ, hai gateway Deno 2.9.8 TypeScript theo 001, 004 và 005. Kho Supabase private, TUS ký, xác minh MP4 ở backend. Xem [nghiên cứu](research.md).
- Dùng psql với actor thực trên cluster local mới, hai phiên cạnh tranh, kiểm tra rollback và hồi quy đúng biên. Edge dùng bộ test Deno riêng. Không chạy dịch vụ thật trong 10B.
- Quy mô mẫu, giới hạn và tiêu chí theo SC1–SC4. P95 danh sách/chi tiết dưới 1 giây, bắt đầu phát dưới 3 giây, 100% ca quyền, ít nhất 30 câu tiếng Việt và 100% ID có căn cứ. Không suy từ DB ra hiệu năng thiết bị.
- Q3 chưa duyệt hạ tầng. Q5 đã được Project Lead duyệt riêng và áp dụng delta [§4](contracts/video-db.md) trên PostgreSQL local cô lập (#15); Sprint 11C kiểm lại phạm vi đã duyệt. Không dùng chủ bảng làm bằng chứng RLS. Hosted và chi phí cần cổng riêng.

## Constitution Check

Đánh giá thiết kế theo [Hiến chương](../../.specify/memory/constitution.md). Không có ngoại lệ. Các cổng nêu dưới đây vẫn ràng buộc triển khai.

| Nguyên tắc | Trước thiết kế | Sau thiết kế |
| --- | --- | --- |
| I | Lead duyệt đặc tả 10B | Interface và bài kiểm trước code, Q5 riêng |
| II | Quyền theo actor và chủ | 15 barrier runtime, không direct DML, policy và kiểm quyền âm, kho riêng |
| III | Không đổi checkout | Không ghi kho hàng hoặc đơn, khóa sản phẩm theo thứ tự, kiểm hoàn tác |
| IV | AI chỉ từ danh mục | Đọc lại dữ liệu, tách no_match, provider lỗi, SC3 |
| V | Dùng API v1 cho Web và Android | V1–V8/A1, đối chiếu iOS riêng, không thay client |
| VI | Mỗi FR phải có TC | Tách SQL, mock, tích hợp và bằng chứng thật, không cộng ca chưa chạy |
| VII | 11 FR chính P0 | Không lịch sử chat, tương tác P1, transcoding hoặc route mới |
| VIII | Truy vết theo ma trận spec | Tasks dẫn AC/TC, trường dữ liệu và nguồn kiểm thử. Cập nhật trạng thái khi có bằng chứng |

## Cấu trúc và phụ thuộc

1. Pha 0 chốt Q1–Q6 trong research và điều kiện riêng Q3/Q5. Pha 1 dùng [data-model](data-model.md), [contract](contracts/video-db.md) và [quickstart](quickstart.md). [Tasks](tasks.md) chia US1 Seller, US2 Guest, US3 AI.
2. Codex sở hữu `supabase/tests/database/video_ai*`, SQL ứng viên bên cạnh contract trước duyệt, migration mới sau duyệt tương ứng, và tài liệu 006. US1 và US2 dùng chung một đơn vị kích hoạt nguyên tử. Không chạm migration cũ.
3. Antigravity sở hữu `supabase/functions/_shared/`, hai entrypoint nếu cần và `supabase/tests/edge/`. Dùng mock theo contract ngay, không đợi DB để viết adapter. Nối V1–V8 sau kiểm quyền, A1 độc lập với DB video. Q3 gắn điểm cấp ảnh hiện hữu. Kiểm quyền C trước truy xuất.
4. Bằng chứng theo [quickstart](quickstart.md) và BACKEND-STATE. Chỉ sau khi có bằng chứng mới đóng task tương ứng. Không tự phát hành hoặc áp dụng Hosted.
