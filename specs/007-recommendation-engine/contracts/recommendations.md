# Hợp đồng T016 · Duyệt triển khai cục bộ ngày 20/12/2026

GET /api/v1/recommendations là đường dẫn logic. Gọi Edge qua /functions/v1/api-v1-private/recommendations. Quyền C dùng JWT đã xác minh và app.cart_has_buyer_access(). Tham số duy nhất là limit nguyên 1–10 (mặc định 4) và context_product_id kiểu UUID. Trả 400 nếu sai định dạng, có khóa lạ hoặc lặp. Danh tính từ actor của máy chủ.

200 theo vỏ `{data}`. Trong data có items (ProductCard[]), strategy (content, popularity hoặc recent), model_version (phiên bản nhánh nội dung/phổ biến hoặc null), catalog_version (SHA-256 của UUID và đặc trưng văn bản chuẩn hóa trong cửa sổ hiện tại), personalized, fallback_reason và request_id trùng X-Request-Id. Cache-Control là no-store. thumbnail_url có thể null như trong API danh mục. 401 nếu phiên thiếu hoặc sai, 403 nếu thiếu quyền C, 429 có Retry-After khi vượt 30 lượt/60 giây/tài khoản, 503 khi không kiểm được quota hoặc truy vấn lỗi.

Nguồn ứng viên gồm tối đa 256 sản phẩm công khai còn hàng mới nhất theo created_at và UUID từ app.public_catalog_products, dùng cùng snapshot với giá, trạng thái và điều kiện ảnh. Giá tính bằng VND dạng chuỗi. Lịch sử trong giao dịch actor riêng dùng app.list_buyer_orders('delivered',...) và app.read_buyer_order(), chọn tối đa 256 UUID phân biệt trong tám đơn đã giao gần nhất theo thời điểm tạo. Cửa sổ này giới hạn cả tín hiệu và danh sách loại trừ. Hàng vừa đặt chưa giao và hàng ngoài cửa sổ có thể được đề xuất lại. Checkout kiểm lại giá và tồn tại thời điểm đặt.

Ưu tiên ngữ cảnh có trong danh mục, sau đó lịch sử có metadata tương ứng. TF-IDF tiếng Việt dùng từ đơn và cặp từ, làm trơn IDF, chuẩn hóa L2 và cộng cosine các mục tham chiếu. Chỉ trả điểm dương, có thể ít hơn K. Chỉ nhánh nội dung thực sự sử dụng lịch sử mới đặt personalized=true. Hàng ẩn hoặc UUID lạ được xử lý giống thiếu ngữ cảnh. Bảng phổ biến tùy chọn là số đơn đã giao tổng hợp theo UUID, phải khớp catalog_version, còn hạn và có version. Khi thiếu tín hiệu, trả ứng viên mới nhất hoặc []. Không dùng thứ tự phổ biến UCI. Bảo vệ gói bên ngoài qua quy trình rà soát bản dựng, không nhận tệp mô hình hoặc số đếm qua request.

## Tái lập gói danh mục

Từ gốc dự án, dùng Deno với một mảng JSON gồm id (UUID SmartShop), name, description và category. Có thể dùng dữ liệu xuất từ nguồn được duyệt hoặc fixture được đánh dấu. Backend dựng cùng phiên bản TF-IDF trực tiếp từ snapshot công khai hiện tại trong mỗi yêu cầu. Gói xuất là bằng chứng tái lập, không có bước lấy một fixture mặc định khi thiếu tệp.

```powershell
deno run --no-config --cached-only --allow-read=supabase/tests/fixtures/recommendation_catalog.json --allow-write=supabase/tests/fixtures/recommendation_model.json ml/prepare_catalog.ts supabase/tests/fixtures/recommendation_catalog.json supabase/tests/fixtures/recommendation_model.json
```

Fixture gồm ba SKU tiếng Việt dùng UUID từ dải sản phẩm trong public_catalog_fixture.sql, metadata được kiểm soát riêng cho kiểm thử ngôn ngữ. Phiên bản vi-tfidf-v1-94fb44bccab66281aa8f58bf3a85cb2bf8a6cc1974231971e49c403ffef31917. Chưa nghiệm thu danh mục khách hàng thật. File recommendation_popularity.json mặc định null. Nếu có bản tổng hợp được duyệt, đóng gói đối tượng có source=smartshop-delivered-orders, version, catalog_version, expires_at và counts (UUID → số đơn). Không suy số lần mua từ mức tồn.

Khi có đủ lịch sử SmartShop được phép dùng, chuẩn bị tập train/validation/test theo thời gian và học lại ALS, chọn trọng số Hybrid trên validation. So sánh với nội dung và phổ biến trên cùng tập. Bảng Lab uci352-v1 là bằng chứng học thuật riêng. J15–16 Hosted, T017 và các cổng G4.4–11 còn chờ.
