# 007 · Gợi ý sản phẩm tự huấn luyện

Trưởng nhóm đã duyệt đặc tả 007 ngày 20/12/2026 trên feat/fullstack-integration. [SRS 1.1](../../docs/SRS-SmartShop-AI-v1.1.md) FR-010–012, FR-030–034 và NFR-004/005/008/014 là ràng buộc liên quan. ML01–03 là yêu cầu học thuật P0 bổ sung theo đề bài, chưa có mã FR được duyệt. Không gán lại nghĩa cho FR-033.

## Clarifications

### Session 2026-12-20

Quyết định Sprint 15A và các điểm còn mở tại T001/T011 trong [kế hoạch](../../docs/plans/MASTER-DELIVERY-PLAN.md).

1. Đã duyệt 007 P0, Popularity, TF-IDF cosine, Implicit ALS, Hybrid và huấn luyện Python CPU ngoại tuyến. A phụ trách frontend, B phụ trách ML, Hosted và tích hợp AI. AI Video Copilot giữ P1.
2. Sprint 15B–15C duyệt UCI 352 theo CC BY 4.0, Python 3.12.9 cô lập, Jupyter, huấn luyện CPU, chia theo thời gian, đánh giá độc lập không đặt ngưỡng tuyệt đối và xuất kết quả. Cho phép T012–015 ngoại tuyến trước phần phục vụ của T011/T016.
3. Ngày 20/12, Sprint 15D.2 duyệt T016 cục bộ trên Edge, danh mục TF-IDF bằng UUID SmartShop, đơn đã giao đúng chủ, quota 30/phút và công bố kết quả UCI qua Lab Web/Android. [Hợp đồng đã duyệt](contracts/recommendations.md). T017 và Hosted cần quyết định riêng.

## Kịch bản người dùng và nghiệm thu

- US1 · P0 · Người nghiên cứu cần tạo lại bốn mô hình từ cùng một tập. Cho dữ liệu có bản ghi trùng, ID lạ và sự kiện tương lai, khi chuẩn bị và huấn luyện thì báo số loại bỏ, không học từ tương lai và lưu bốn phiên bản. Kiểm độc lập bằng biên bản hai lần chạy.
- US2 · P0 · Hội đồng cần so sánh công bằng. Với một lần đánh giá khóa, khi mở Lab trên Web và Android thì bảng và đồ thị khớp tệp nguồn. Thiếu phiên bản phải báo chưa có kết quả. Kiểm riêng bằng đối chiếu từng giá trị.
- US3 · P0 · Người mua cần danh sách theo lịch sử của mình. Khi chọn một kết quả thì mở đúng sản phẩm đang bán. Khi lịch sử trống thì có giải thích dự phòng. Khi hàng bị ẩn hoặc phiên sai thì không lộ dữ liệu. Kiểm riêng bằng hai tài khoản và danh mục có thay đổi.

## Yêu cầu

- ML01 · Ghi nguồn, quyền, danh mục, tương tác, cách chia và cấu hình. Tự huấn luyện, lưu và đối chiếu mô hình phổ biến, nội dung, cộng tác và kết hợp.
- ML02 · Công bố độ chính xác, độ bao phủ mục liên quan, chất lượng thứ hạng, độ phủ danh mục, thời gian học và thời gian suy luận trên cùng giao thức. Phân biệt số đo với ví dụ.
- ML03 · Chỉ sử dụng lịch sử đúng chủ. Hiển thị kết quả duy nhất, có thể mở, đúng giá và tồn hiện thời. Có trạng thái chờ, rỗng, lỗi và thử lại. Không gửi lịch sử cho Gemini.

## Tiêu chí thành công

SC1 có đủ 4/4 mô hình tái lập theo [giao thức](research.md), không có giao thoa sai giữa các tập. SC2 có đủ 4 × 6 phép đo và hai màn hình khớp số liệu sau làm tròn. SC3 toàn bộ ca quyền và lọc đạt, hai hồ sơ có sở thích đối nghịch cho thứ tự dự kiến khác nhau, có ca lạnh và ca rỗng. Không yêu cầu mô hình kết hợp thắng nếu dữ liệu không chứng minh. Không coi gọi Gemini là huấn luyện.
