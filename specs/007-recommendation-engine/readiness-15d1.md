# Sprint 15D.1 · Đề xuất T016 chờ duyệt

Ngày 20/12/2026. [Mốc ML 612401e](https://github.com/CongHien05/smartshop-ai/commit/612401ef7325eb531b1d6f93eeb2f6fa3373a9bc) đã đồng bộ nhánh feat/fullstack-integration. PR #22 vẫn Draft. [Danh mục bằng chứng](../../ml/reports/index.md) phân biệt gói sản phẩm đã công bố với các tệp huấn luyện chỉ có trên máy. Không cấp quyền triển khai qua tài liệu này.

## Phép đo cô lập

Từ gốc kho, dùng PowerShell với Deno 2.9.8 và môi trường 15B. Không tải thư viện, không kết nối mạng, không đọc dữ liệu giao dịch.

```powershell
$py = "$env:LOCALAPPDATA\SmartShopAI\ml-15a\venv\Scripts\python.exe"
& $py ml/probe_reference.py | deno run --no-config --cached-only --allow-read=ml/artifacts ml/probe_deno.ts
```

Ba tệp config, popularity và neighbors tổng 9.325.255 byte, chưa tính manifest. Một lần nạp 183,89 ms gồm 72,87 ms SHA-256. RSS tiến trình trước/sau 37.490.688 / 55.656.448 byte, cao nhất quan sát sau từng lượt 79.958.016 byte. Heap đã dùng tăng từ 3.347.608 lên 18.848.712 byte. Không suy ra giới hạn Hosted từ số đo máy cá nhân.

|Cách xếp|Khớp top 4 đúng thứ tự|p50 ms|p95 ms|
|---|---:|---:|---:|
|Phổ biến|101/101|1,792|2,931|
|Nội dung|101/101|1,046|2,000|
|ALS qua láng giềng mục|101/101|1,182|2,330|
|Kết hợp|101/101|3,026|5,467|

Đối chiếu Python trên 100 lịch sử giả lập có 1–20 mục phân biệt, trọng số 1–5, seed 42 và một trường hợp trống. Mỗi cách xếp đo 500 lượt có lịch sử sau 10 lượt làm nóng, sau kiểm tra tương thích. Bỏ mã lạ khi có mã đã biết, chỉ mã lạ hoặc lịch sử trống trả phổ biến UCI trong thử nghiệm. Cả hai ca mã lạ đạt. Đây là phép thử khác với 404 lần nạp lại Python trước đó. Chưa đo xác thực, lọc tồn, SQL, HTTP, đồng thời hay Edge. Không dùng chương trình đo làm handler.

## Lựa chọn dữ liệu và thuật toán

- A · Kết quả ALS được công bố dùng cosine giữa nhân tố **sản phẩm** và tối đa 50 láng giềng dương, tổng hợp 20 mục gần nhất. Tái sử dụng được thiết kế này trong TypeScript khi có gói SmartShop. Không đưa vector người lên client.
- B · Điểm trực tiếp là tích vô hướng nhân tố người và hàng. Giao top 4 trung bình với A chỉ **18,25% trên 100 hồ sơ đầu**. Chưa có bảng chất lượng độc lập cho B. B cần xử lý lưu trữ, xóa, cập nhật và phân quyền vector người. Chưa chọn B.
- C · Khởi đầu bằng metadata thật từ app.products.id, tên, mô tả, thuộc tính và danh mục đang hoạt động. Tạo TF-IDF tiếng Việt ngoại tuyến, bảng lân cận khóa bằng UUID và phiên bản danh mục. Với sản phẩm đang xem hợp lệ, trả mục tương tự theo ngữ cảnh. Không có lịch sử hoặc ngữ cảnh thì dùng phổ biến SmartShop nếu đủ dữ liệu, nếu thiếu dùng hàng công khai mới nhất, ghi rõ chưa cá nhân hóa. Hàng mới chưa có vector dùng cùng danh mục sau lọc, không gán điểm ALS giả.
- UCI chỉ dùng cho Lab. Không nối StockCode với UUID kể cả khi tên gần giống. Khi được duyệt, lấy lịch sử qua orders.buyer_id của người xác thực, nối order_items.order_id và product_id, chỉ tính đơn delivered, tối đa một lượt mỗi đơn–hàng. Không lấy địa chỉ, tên người nhận hoặc giá snapshot làm giá hiện tại. Dùng thời điểm giao có bằng chứng, nếu chưa có thì chốt cách ghi nhận theo thời gian trước khi chia tập. Giỏ hiện tại không phải nhật ký lượt xem. Dữ liệu huấn luyện nhiều người cần quy trình riêng được duyệt và giả danh hóa, không mở rộng quyền của yêu cầu người mua.
- Chỉ huấn luyện lại ALS và chọn trọng số Hybrid khi có đồng mua và tập giữ lại đủ để đánh giá. So C, A và B trên cùng tập SmartShop theo thời gian, báo riêng người/mục mới, loại mục đã mua, đánh giá độ phủ, NDCG@4, độ trễ và bộ nhớ. Dùng kỳ độc lập mới nếu đổi lựa chọn, không tối ưu trên test UCI đã mở. Kiểm tra chất lượng sau lọc tồn và sai lệch giữa Python và Deno. Chưa có đủ bằng chứng chấp nhận thiết kế sản xuất.

## Hợp đồng xin duyệt, bổ sung cho bản nháp cũ

GET /api/v1/recommendations?limit=4 qua Web, Mobile dùng api-v1-private/recommendations. Tùy chọn context_product_id kiểu UUID công khai cho ngữ cảnh sản phẩm. Chỉ nhận hai tham số này, limit nguyên 1–10, không phân trang. Từ chối tham số trùng hoặc user_id. JWT qua gateway private, quyền C, Seller kế thừa quyền mua. Xác định chủ từ actor và RLS. Không dùng cache chung, không ghi lịch sử, JWT hay URL ký.

200 theo vỏ API v1 có request_id, data gồm items: ProductCard[], strategy: hybrid | content | popularity | recent | category, model_version: string | null, catalog_version: string, personalized: boolean, fallback_reason: string | null. Chỉ đặt personalized khi thật sự dùng lịch sử đúng chủ. Không gửi điểm thô, ID UCI hay số liệu học thuật. Context không công khai hoặc không tồn tại xử lý giống nhau, bỏ ngữ cảnh. Chỉ trả ít hơn K hoặc [] nếu không đủ hàng an toàn.

Tái kiểm khi trả theo _shared/catalog_repository.ts gồm sản phẩm active, moderation_hidden_at rỗng, danh mục active, chủ shop còn quyền Seller, có ảnh, đủ điều kiện hiển thị và stock_quantity > 0. Loại trùng, hàng ngữ cảnh, hàng đã mua và UUID lỗi thời. Đọc price_amount, tồn và ảnh hiện hành từ DB. Checkout vẫn xác minh riêng.

400 đầu vào, 401 phiên, 403 quyền, 429 vượt hạn mức kèm Retry-After, 503 không xác minh được quyền truy cập dữ liệu, nguồn danh mục hoặc quota không khả dụng. Không dùng dự phòng để vượt lỗi quyền. Gói sai hash hoặc phiên bản phải cách ly, chỉ dùng danh mục hiện hành có kiểm quyền nếu được duyệt, ghi lý do. Đề xuất 30 lượt/phút/tài khoản qua quota phân tán hiện hữu, không dùng bộ đếm riêng từng tiến trình. Không thay API v1 đã duyệt.

## Ánh xạ Lab và trình tự T016

T049–050 dùng reports/lab.json đã kiểm phiên bản. Web apps/web/src/app/ai-lab/page.tsx thay recommendation-demo-engine và MOCK_PRODUCTS. Android apps/mobile/src/app/research/ai-lab.tsx thay runMobileEvaluationSummary. Chọn theo models[].name, hiển thị description và nhãn ALS qua láng giềng. all.precision4 → avgPrecisionAtK / avgPrecisionAt4, all.ndcg4 → avgNdcgAtK / ndcgAt4, all.coverage → phần trăm, cold.precision4 → coldStartPrecision. Hiển thị thêm all.recall4, train_s, all.p50_ms, all.p95_ms, all.users và all.eligible_items. Không dùng catalogSize kinh doanh thay cho mẫu nghiên cứu. Gắn version, nguồn, K, thời gian và giới hạn. Tách thanh trượt, kịch bản demo, Diversity, vi phạm ngân sách, số video, TrustLens và điểm thiếu bằng chứng khỏi báo cáo. Thiếu tệp hoặc sai phiên bản thì báo chưa có số liệu. Không thay frontend ở sprint này.

1. T016.1 · B xin duyệt T011 còn lại, hợp đồng, nguồn có quyền, chính sách lịch sử, cách dự phòng và trần tài nguyên. Đồng bộ tài liệu sau duyệt.
2. T016.2 · B chuẩn bị gói metadata UUID riêng và kiểm phiên bản, hash, ánh xạ, mục mới và loại UCI. Kiểm tải Deno, thời gian lạnh và RAM trên quy mô dự kiến.
3. T016.3 · B xây truy vấn đúng chủ, lọc theo danh mục, giá và tồn, kiểm hai tài khoản, hàng ẩn, hết hàng, đổi giá và mất quyền Seller.
4. T016.4 · B chỉ sau duyệt mới nối _shared/router.ts, gateway.ts và handler private. Kiểm JWT, quota, 400/401/403/429/503, fallback và không rò cache. Đối chiếu top K với Python trên cùng gói.
5. T016.5 · B báo cáo đánh giá bổ sung, quyết định có mở Hybrid, bàn giao A kiểm trạng thái chờ/rỗng/lỗi và UUID cho T047–048. T017 Hosted cần duyệt riêng.
