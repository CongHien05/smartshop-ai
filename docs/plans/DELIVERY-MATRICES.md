# Ma trận tích hợp và nghiệm thu · Nháp 20/12

[Sổ công việc và quyền phê duyệt](MASTER-DELIVERY-PLAN.md) · [API v1](../api/API-DESIGN-v1.0.md) · [SRS](../SRS-SmartShop-AI-v1.1.md)

## Từ giao diện đến API

A phụ trách từng dòng, B duyệt dữ liệu, quyền và ML. Web tính từ apps/web/src/app/, Android từ apps/mobile/src/app/. Cột cuối là mã T cần xong trước khi nối cục bộ. Mỗi dòng phải thay dữ liệu mẫu bằng API ghi trong bảng, ánh xạ lỗi, hiển thị chờ, rỗng, thử lại, giữ ngữ cảnh khi lỗi và đạt ca J tương ứng bên dưới bằng HTTP cục bộ. G công khai, U đã đăng nhập, C có quyền mua, S Seller đúng shop, D Admin. Không thêm quyền cho Admin ngoài hợp đồng. J08 trên Android chỉ đăng ký và kiểm lại quyền sau khi Web duyệt.

|Luồng và việc|Nền tảng|Tệp|Hiện trạng cần thay hoặc kiểm|Nguồn cần nối|Chờ|
|---|---|---|---|---|---|
|J01 · T020|Web|san-pham/page.tsx, san-pham/[id]/page.tsx, cua-hang/[id]/page.tsx|danh mục mẫu|G GET /categories, /products, /products/{id}, /shops/{id}|002|
|J01 · T021|Android|(tabs)/index.tsx, product/[id].tsx, shop/[id].tsx|danh mục mẫu|G GET /categories, /products, /products/{id}, /shops/{id}|003|
|J02 · T022|Web|dang-ky/page.tsx, dang-nhap/page.tsx, dang-xuat/page.tsx, quen-mat-khau/page.tsx, dat-lai-mat-khau/page.tsx, tai-khoan/page.tsx|chờ giả, phiên demo, thiếu màn đặt lại riêng trên Android|G Auth SDK → U GET/PATCH /me|002|
|J02 · T023|Android|auth/register.tsx, auth/login.tsx, auth/forgot-password.tsx, (tabs)/account.tsx|chờ giả, phiên demo, thiếu màn đặt lại riêng trên Android|G Auth SDK → U GET/PATCH /me|003|
|J03 · T024|Web|san-pham/page.tsx|lọc mẫu|G GET /products?q với category_id, min_price, max_price|002|
|J03 · T025|Android|(tabs)/index.tsx|lọc mẫu|G GET /products?q với category_id, min_price, max_price|003|
|J04 · T026|Web|gio-hang/page.tsx, san-pham/[id]/page.tsx|giỏ cục bộ|C GET/PUT /cart|002,022|
|J04 · T027|Android|(tabs)/cart.tsx, product/[id].tsx|giỏ cục bộ|C GET/PUT /cart|003,023|
|J05 · T028|Web|dia-chi/page.tsx|dữ liệu mẫu|C GET/POST /addresses, PATCH /addresses/{id}|002,022|
|J05 · T029|Android|account/addresses.tsx|dữ liệu mẫu|C GET/POST /addresses, PATCH /addresses/{id}|003,023|
|J06 · T030|Web|thanh-toan/page.tsx|xác nhận mô phỏng|C POST /checkout/quote rồi /checkout|002,022,026,028|
|J06 · T031|Android|checkout/index.tsx|xác nhận mô phỏng|C POST /checkout/quote rồi /checkout|003,023,027,029|
|J07 · T032|Web|don-hang/page.tsx, don-hang/[id]/page.tsx|lịch sử mẫu|C GET /orders và /orders/{id}, PATCH /orders/{id}/cancel|002,022|
|J07 · T033|Android|orders/index.tsx, orders/[id].tsx|lịch sử mẫu|C GET /orders và /orders/{id}, PATCH /orders/{id}/cancel|003,023|
|J08 · T034|Web|dang-ky-seller/page.tsx, admin/seller/page.tsx|quyền mô phỏng|C POST /seller-applications, D GET /admin/seller-applications và PATCH theo ID trên Web|002,022|
|J08 · T035|Android|seller/apply.tsx|quyền mô phỏng|C POST /seller-applications, D GET /admin/seller-applications và PATCH theo ID trên Web|003,023|
|J09 · T036|Web|seller/san-pham/page.tsx|mẫu, Android cần bổ sung thao tác|S GET/POST /seller/products, POST /seller/products/{id}/image-upload-session, PATCH theo ID|002,022|
|J09 · T037|Android|seller/index.tsx|mẫu, Android cần bổ sung thao tác|S GET/POST /seller/products, POST /seller/products/{id}/image-upload-session, PATCH theo ID|003,023|
|J10 · T038|Web|seller/don-hang/page.tsx|đơn demo|S GET /seller/orders và GET/PATCH /seller/orders/{id}|002,022|
|J10 · T039|Android|seller/index.tsx|đơn demo|S GET /seller/orders và GET/PATCH /seller/orders/{id}|003,023|
|J11 · T040|Web|seller/video/page.tsx|quản lý mẫu|S POST /seller/videos/upload-session, TUS, GET/POST /seller/videos, PATCH/DELETE theo ID|002,022|
|J11 · T041|Android|seller/index.tsx|quản lý mẫu|S POST /seller/videos/upload-session, TUS, GET/POST /seller/videos, PATCH/DELETE theo ID|003,023|
|J12 · T042|Web|video/page.tsx, video/[id]/page.tsx|feed mẫu, có trình phát|G GET /videos/feed, /videos/{id}/playback và /videos/{id}/products|002|
|J12 · T043|Android|(tabs)/video.tsx|feed mẫu, có trình phát|G GET /videos/feed, /videos/{id}/playback và /videos/{id}/products|003|
|J13 · T044|Web|admin/nguoi-dung/page.tsx, admin/noi-dung/page.tsx, admin/don-hang/page.tsx|bảng mẫu|D GET /admin/users, /admin/orders, PATCH /admin/content/{id}/visibility|002,022|
|J14 · T045|Web|ai/page.tsx|mockApi và chat demo|C POST /ai/chat|002,022|
|J14 · T046|Android|(tabs)/ai.tsx|mockApi và chat demo|C POST /ai/chat|003,023|
|J15 · T047|Web|san-pham/[id]/page.tsx, video/[id]/page.tsx|gợi ý demo|U GET /recommendations đề xuất|002,022,016|
|J15 · T048|Android|product/[id].tsx, (tabs)/video.tsx|gợi ý demo|U GET /recommendations đề xuất|003,023,016|
|J16 · T049|Web|ai-lab/page.tsx|chấm dữ liệu demo|Bản công bố tổng hợp đã duyệt, không cần phiên|002,015|
|J16 · T050|Android|research/ai-lab.tsx|chấm dữ liệu demo|Bản công bố tổng hợp đã duyệt, không cần phiên|003,015|

### Điểm đứt đã thấy trong mã

- Web src/app/api/v1/[...route]/route.ts trả NOT_CONFIGURED_RESPONSE 503 cho bốn phương thức. src/lib/mocks/index.ts, mock-products.ts và v3-fixtures.ts là nguồn mẫu. dang-nhap dùng setTimeout, ai gọi mockApi.postAiChat, seller dùng MOCK_ORDERS, MOCK_SELLER_PRODUCTS và MOCK_SELLER_VIDEOS. Chưa có bằng chứng các trạng thái lỗi thực đi hết từ Edge qua proxy. T002 phải giới hạn tuyến, chuyển đúng apikey và phiên, xử lý refresh, ngăn chuyển tiếp token sang đích ngoài.
- Android src/features/store/app-store.tsx khởi tạo DEMO_CUSTOMER_PROFILE, signInDemo và smartshop_demo_session_v5, nhập src/lib/mocks/catalog.ts. Giữ src/lib/api/{client,http-core,routing,secure-storage,endpoints}.ts. GET /orders và /seller/orders khai báo OrderDetail thay vì OrderSummary, Cart dùng unknown[], cần thêm sửa địa chỉ, tạo hàng và cấp phiên tải. Đối chiếu mã 202 và lỗi relay không có vỏ JSON chuẩn trước khi cập nhật store. Không mặc định thao tác thành công khi mất mạng.
- Lab Web nhập recommendation-demo-engine và MOCK_PRODUCTS. Android research/ai-lab.tsx ghi cứng nhãn Model D Precision@4 và dùng avgPrecisionAt4, nDCG trên dữ liệu demo. K và nhãn cố định không chứng minh điểm đo thật, cũng không có cơ sở kết luận mọi số là hằng. T049–050 tách chế độ demo, bỏ mọi số minh họa khỏi báo cáo. Kiểm cả components/video/RecommendedProducts.tsx và components/video/NativeVideoItem.tsx khi nối J12/J15. Các màn so sánh, ngân sách, Intent Pilot và TrustLens không tự tạo thêm API P0, phải gắn nhãn minh họa hoặc cách ly khỏi bản nghiệm thu.
- Mô tả hiện trạng theo luồng phản ánh nguồn mẫu hoặc chỗ chưa chứng minh kết nối, không phải kết luận đã chạy từng màn hình. T020–050 kiểm cả lỗi 401/403 khi áp dụng, 503, mất mạng, tải lại và phản hồi rỗng. Giữ giao diện hiện có.

## Từ yêu cầu đến kiểm thử

Mỗi mã FR trong một khoảng cần một ca riêng trong phiếu J, ghi đủ tiêu chí gốc SRS, kể cả ca âm. T052–067 là việc kiểm thử độc lập với xây màn. B duyệt kết quả ở T073. Mọi hàng hiện NOT VERIFIED ở mức Hosted E2E vì chưa qua G10.

|Hành trình|Đặc tả và FR hoặc ML|Việc|Phạm vi|Điều kiện đạt tối thiểu|Trạng thái|
|---|---|---|---|---|---|
|J01 Danh mục|003+005 · FR-010,013|T052|Web + Android|Phân trang và mở đúng shop, đối chiếu giá và ID, ẩn hàng ngừng bán|BLOCKED|
|J02 Danh tính|003 · FR-001–005|T053|Web + Android|Đăng ký, sai mật khẩu, lưu hồ sơ đúng chủ, liên kết hết hạn bị từ chối, đặt lại hợp lệ, xóa phiên và thử riêng refresh bị thu hồi cùng hạn access token|BLOCKED|
|J03 Tìm kiếm|005 · FR-011,012|T054|Web + Android|So kết quả theo từ khóa tiếng Việt và biên giá, trang rỗng, bỏ phản hồi cũ|BLOCKED|
|J04 Giỏ|002 · FR-014,015|T055|Web + Android|Thêm hai shop, đặt lượng tuyệt đối hai lần, xóa bằng 0, tải lại và đổi tài khoản không lộ giỏ|BLOCKED|
|J05 Địa chỉ|002 · FR-016|T056|Web + Android|Tạo, sửa và đọc lại, từ chối sửa chéo và dữ liệu sai|BLOCKED|
|J06 Đặt hàng|002 · FR-017,021|T057|Web + Android|Một shop, thanh toán giả lập, thử 202 và gửi lại cùng khóa chỉ một đơn, loại nhiều shop, báo lại giá thay đổi, tranh tồn và lỗi giữa giao dịch không âm kho hay ghi dở|BLOCKED|
|J07 Theo dõi|002 · FR-018,020|T058|Web + Android|So snapshot sau đổi giá, chặn đọc chéo, chỉ hủy pending và hoàn đúng một lần khi đua xác nhận|BLOCKED|
|J08 Mở shop|003+004 · FR-006,007|T059|Web + Android|Hai hồ sơ pending, từ chối một, duyệt một có log, chỉ bên được duyệt có quyền sau tải lại|BLOCKED|
|J09 Hàng bán|005 · FR-008,009|T060|Web + Android|Tạo nháp, tải ảnh, bán, cập nhật giá và tồn, ẩn, chặn số âm và shop khác|BLOCKED|
|J10 Xử lý đơn|002 · FR-019|T061|Web + Android|pending → confirmed → shipping → delivered đồng bộ bên mua, chặn nhảy bước và chéo shop|BLOCKED|
|J11 Đăng video|006 · FR-023,024,027|T062|Web + Android|Tải thật, gắn hai hàng cùng shop, ẩn và xóa, từ chối sai MIME, cỡ, thời lượng, gắn chéo và sửa chéo|BLOCKED|
|J12 Xem video|006 · FR-022,025,026|T063|Web + Android|Cuộn, phát, làm mới URL hết hạn, mở đúng hàng, video ẩn biến mất và không ký mới|BLOCKED|
|J13 Quản trị|004 · FR-036–038|T064|Web|Giới hạn trường riêng tư, ẩn cả hàng và video có log, kiểm lại công khai, từ chối ngoài Admin|BLOCKED|
|J14 Tư vấn|006 · FR-030–034|T065|Web + Android|Hỏi tiếng Việt có ngân sách và thuộc tính, so ID, liên kết, tồn và giá thật, thử không khớp và lỗi dịch vụ|BLOCKED|
|J15 Cá nhân hóa|007 · ML03|T066|Web + Android|So hai lịch sử với kết quả chuẩn, mở đúng ID, thử khách hàng mới và hàng vừa ẩn|BLOCKED|
|J16 Phòng nghiên cứu|007 · ML02|T067|Web + Android|Đối chiếu từng cột và biểu đồ bốn mô hình với tệp test cùng phiên bản, thiếu tệp không hiện điểm|BLOCKED|

MOCK dùng dữ liệu giả. LOCAL chạy cục bộ. SQL chỉ chứng minh lớp dữ liệu. HTTP chỉ chứng minh giao thức. HOSTED ghi nhận chạy trên Test. DEVICE ghi nhận bản dựng và thiết bị thật. BLOCKED ghi thiếu điều kiện. NOT VERIFIED ghi thiếu bằng chứng. VERIFIED E2E đòi hỏi hành động giao diện → Hosted → dữ liệu hoặc kết quả đúng → hiển thị lại trên mọi nền tảng áp dụng. J16 phải đối chiếu thêm tệp test của đúng bản Hosted. Không cộng Web và Android thành hai hành trình.

Mỗi phiếu lưu SHA từng bản, phiên bản dịch vụ và mô hình, ngày giờ ICT, thiết bị, trình duyệt, mạng, vai trò giả danh, dữ liệu trước và sau, bước tái hiện, kết quả mong đợi và thực tế, mã HTTP và request_id đã lọc nếu có, ảnh hoặc video, lỗi và người duyệt. Không lưu token, URL ký hay thông tin cá nhân. Sai một nền tảng thì giữ mở, sửa theo nhiệm vụ gốc và chạy lại các ca ảnh hưởng.

## Bao phủ phi chức năng

- NFR-001/008/009/011 → T020–068, T069 kiểm đủ ca. Ghi riêng iOS kể cả chưa thử.
- NFR-002/003 → T068. Đo từng nền tảng và loại GET danh sách, chi tiết, feed, products và playback. P95 server dưới 1 giây, từ yêu cầu phát tới khung đầu dưới 3 giây. Công bố tải, mạng, mẫu chuẩn và quy mô dữ liệu.
- NFR-004/005/012/014 → T008/T019 và mọi ca chéo chủ, rà log và nhật ký quản trị.
- NFR-006 → T019/T057–058/T061. NFR-013 → T009/T062. NFR-015 → T010.
- NFR-007 → T065/T069 đối chiếu Q4 với tối thiểu 30 truy vấn, tỷ lệ ID hợp lệ, sai thông tin và không kết quả. Chỉ mở đánh giá lại nếu đổi mô hình, prompt, bộ lọc hoặc dữ liệu làm mất tính đại diện.
- NFR-010 → T069 kiểm TypeScript, định dạng, cấu trúc và hợp đồng.

## Cổng Hosted Test

B phụ trách G4.4–9 và khôi phục. A phụ trách G10–11, B duyệt phát hành sau đó. Mỗi hàng cần trưởng nhóm duyệt riêng đúng đích Test, RC, thao tác, chi phí và biện pháp lùi trong [quy trình gốc](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md). Chỉ đi tiếp khi có phiếu đạt. Giữ trạng thái lỗi và dừng nếu chưa có quyền lùi.

|Cổng|Đầu vào và quyền riêng|Cách kiểm và bằng chứng|Giới hạn lùi|
|---|---|---|---|
|G4.4 T004|G4.1–3 đạt, chốt origin cụ thể, Redis URL và token Test, khóa Gemini hợp lệ qua DPAPI hoặc Dashboard. Nếu dùng CLI duyệt tệp tạm ACL riêng và đúng một lần --yes|So 0 → 12 tên SMARTSHOP_*, kiểm dọn tệp và nhật ký đã che, ký đóng G4|Không đọc lại giá trị từ danh sách. Phải có nguồn phục hồi hoặc xoay khóa và duyệt gỡ riêng|
|G5 T005|G4 đạt, quyền Storage, xác nhận baseline 0 và hạn mức|smartshop-media private, 50.000.000 byte, JPEG/PNG/MP4, không nới policy, thử vô danh|Chỉ gỡ bucket mới rỗng sau duyệt, dừng nếu phát sinh object|
|G6 T006|G1–5 đạt, khóa bundle và import deno.json, lưu phiên bản cũ, Data API không lộ app, quyền triển khai từng function|api-v1-public chỉ 7 PUB, verify_jwt tắt, private bật. Kiểm CA tin cậy, tên máy, verify-full từ Edge tới pooler runtime, sai CA phải thất bại trên môi trường kiểm soát. Bằng chứng local có --cert không đủ. Xác nhận cơ chế ký và getClaims, kiểm hành vi đầy đủ G8|Không bỏ TLS hoặc JWT. Lùi bundle đã lưu hoặc xin ngừng function mới nếu không có bản trước|
|G7 T007|G6, duyệt riêng SQL, hash, executor, shop, chủ, ảnh có quyền, đường dẫn private, số hàng và kế hoạch dọn|Kiểm ảnh, danh mục, một sản phẩm và hash theo D3, không seed lại T010|Kiểm tham chiếu rồi gỡ ảnh, sản phẩm, danh mục và object đúng ID được tạo. Không xóa theo prefix|
|G8 T008|G7, tài khoản tổng hợp và quyền smoke đọc|Guest 200, chỉ apikey hoặc JWT thiếu, sai, hết hạn, khác dự án 401 trước DB, Buyer vào Seller 403, Seller đúng 200, chặn chéo. OPTIONS origin cho và cấm, CORS cả lỗi, phân biệt relay với Edge. Không gọi /me, AI, checkout, upload hoặc Redis|Dừng khi lệch, giữ mã lỗi, không tự chỉnh quyền hoặc cấu hình|
|G9 T009|G8, Seller active, quota, tệp thật, duyệt Redis, ghi metadata, object và dọn|Theo [T023](../testing/video-ai-platform.md) thử TUS, URL ký, host, Range, hết hạn, ảnh JPEG/PNG ≤5 MB và từ chối chéo|Ẩn và dọn theo ID sau duyệt, URL đã ký có thể còn hạn, xóa metadata không xóa object|
|G10 T051|G9, T017–019, ứng dụng cục bộ đạt, hai SHA và origin, bản Expo ghim, duyệt tích hợp và ghi Test|So proxy Web với Edge trực tiếp Android, login, refresh, CSRF, phát và cùng ID. Tách quyền gọi Gemini cho J14|Lùi cấu hình và build, không tự hoàn tác đơn hoặc thu hồi ngay access token|
|G11 T068|G10, duyệt thiết bị, tài khoản, mạng, video, tải, số mẫu và cửa sổ đo|Lưu phiếu T023 theo NFR-002/003/009, kiểm từng mẫu và p95, T073 xét riêng toàn bộ E2E|Dừng tải, giữ log đã lọc, không công bố đạt khi thiếu mẫu|
|001/T011 → T010|Đích khôi phục biệt lập được phép, bản sao và người giữ, duyệt diễn tập và hủy đích|Theo [hồ sơ](../testing/backend-foundation-recovery.md), so dữ liệu, quyền và thời gian, nêu phần không phục hồi|Không ghi đè nguồn, không suy ra phục hồi Auth hoặc object từ dump DB|

G7 chỉ đủ smoke. T018 cần duyệt riêng dữ liệu nhiều shop trước các ca ghi. T017 dùng danh mục ML có ánh xạ riêng, không ghi đè G7 hay T018. Trước thay đổi RC mới, kiểm lại chênh lệch bundle, grant, đích và quyền. Nếu đổi bề mặt kiểm thử thì chạy lại phần ảnh hưởng, không áp lại migration đã đạt.
