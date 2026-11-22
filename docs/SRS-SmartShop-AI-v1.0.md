# SOFTWARE REQUIREMENTS SPECIFICATION (SRS)

**Dự án:** SmartShop AI — Ứng dụng thương mại điện tử đa nền tảng tích hợp video ngắn và AI  
**Mã tài liệu:** SRS-SMARTSHOP-001  
**Phiên bản:** 1.0 (DRAFT — chờ nhóm và giảng viên phê duyệt)  
**Ngày:** 2026-11-22  
**Phạm vi:** MVP Mức 2 dành cho đồ án môn học / tốt nghiệp.

## 1. Giới thiệu

### 1.1 Mục đích
Đặc tả các chức năng, ràng buộc, chất lượng và tiêu chí nghiệm thu cho hệ thống SmartShop AI. SRS là cơ sở cho kiến trúc, thiết kế CSDL, giao diện, API, kế hoạch kiểm thử và tài liệu đặc tả theo GitHub Spec Kit.

### 1.2 Tầm nhìn
Cung cấp trải nghiệm khám phá sản phẩm qua video ngắn, nhận tư vấn bởi AI dựa trên danh mục sản phẩm thật, sau đó đặt hàng trong một hệ thống có các client web và mobile dùng chung backend.

### 1.3 Phạm vi
- Web: giao diện mua sắm, người bán, admin.
- Android: mobile cho khách hàng và các chức năng người bán thiết yếu.
- iOS: codebase Expo hỗ trợ iOS, việc kiểm chứng native cần môi trường Apple tương thích; không cam kết phát hành App Store trong MVP.
- Đặt hàng mô phỏng, không giao dịch tiền thật.
- Video tải lên, xem cuộn dọc, đính kèm sản phẩm; AI dùng dịch vụ LLM kết hợp truy xuất danh mục sản phẩm.
- Không làm livestream, logistics thật, đề xuất video ML cá nhân hóa, hệ thống chống gian lận nâng cao hay cổng thanh toán production trong MVP.

### 1.4 Định nghĩa
- **Customer:** Người mua; **Seller:** người bán đã được duyệt; **Admin:** quản trị viên.
- **P0:** Bắt buộc cho MVP; **P1:** Chỉ thực hiện sau khi P0 ổn định; **P2:** Ngoài MVP.
- **FR:** Functional Requirement; **NFR:** Non-functional Requirement; **UC:** Use Case; **AC:** Acceptance Criterion.

## 2. Bối cảnh và tác nhân

### 2.1 Tác nhân
1. **Guest:** xem nội dung công khai; đăng ký/đăng nhập. Chức năng phụ thuộc xác thực (giỏ hàng, đặt hàng, chat AI, đăng video) yêu cầu đăng nhập.
2. **Customer:** xem sản phẩm/video, chat AI, đặt và theo dõi đơn, yêu cầu trở thành Seller.
3. **Seller:** kế thừa quyền Customer, quản lý sản phẩm/video/các đơn có hàng thuộc cửa hàng mình.
4. **Admin:** kiểm duyệt và giám sát theo quyền quản trị; không được mặc định truy cập các bí mật đăng nhập.
5. **External AI API:** dịch vụ tích hợp phía server, không phải tài khoản người dùng.

### 2.2 Quy tắc phạm vi cho MVP
- Mỗi seller có một cửa hàng; một tài khoản có thể đồng thời mua hàng và bán hàng.
- Một giỏ hàng có thể chứa sản phẩm của nhiều seller; tại bước đặt hàng, hệ thống tách theo seller thành các đơn độc lập cùng một checkout group. Mọi đơn trong một lần checkout được tạo theo giao dịch nhất quán hoặc toàn bộ thất bại. Nếu phạm vi cần giản lược, có thể chốt phương án chỉ checkout một seller và cập nhật SRS trước khi coding.
- Giá và tên sản phẩm cần được lưu snapshot trong order items; chỉnh sửa sản phẩm sau đó không làm thay đổi đơn đã đặt.
- Trạng thái đơn: `pending` → `confirmed` → `shipping` → `delivered`; `pending` → `cancelled`. Seller không thể chuyển lùi trạng thái; customer chỉ tự hủy khi `pending`.
- Đơn hàng có phương thức thanh toán `demo_cod` hoặc `demo_paid`, đều là mô phỏng; giao diện phải chỉ rõ đây là giả lập.
- Video hiển thị nếu đã được tải lên thành công và ở trạng thái công khai; sản phẩm bị ẩn không được phép checkout kể cả khi còn gắn trên video.
- AI chỉ đề xuất sản phẩm đang hoạt động và được truy xuất từ CSDL; giá/tồn kho phải lấy từ dữ liệu truy xuất, không tự suy diễn.

## 3. Functional Requirements

| ID | Module | Mô tả yêu cầu | Priority | Tiêu chí nghiệm thu tóm tắt |
|---|---|---|---|---|
| FR-001 | Auth | Đăng ký bằng email/mật khẩu | P0 | Email hợp lệ; không tạo 2 tài khoản cùng email; lỗi có thông báo |
| FR-002 | Auth | Đăng nhập và đăng xuất | P0 | Sai mật khẩu bị từ chối; logout vô hiệu hóa phiên client |
| FR-003 | Auth | Khôi phục mật khẩu qua email | P0 | Chỉ link/token hợp lệ còn hạn mới đặt lại được |
| FR-004 | Auth | Xem/chỉnh sửa hồ sơ | P0 | Chỉ chủ tài khoản được cập nhật hồ sơ cá nhân |
| FR-005 | Auth | Phân quyền Customer/Seller/Admin | P0 | API từ chối truy cập trái quyền, không chỉ ẩn UI |
| FR-006 | Auth | Customer gửi yêu cầu thành Seller | P0 | Yêu cầu được lưu với trạng thái pending |
| FR-007 | Auth | Admin duyệt/từ chối Seller | P0 | Duyệt mới cấp quyền Seller; có log quyết định |
| FR-008 | Product | Seller tạo/sửa/ẩn sản phẩm của mình | P0 | Không sửa được sản phẩm seller khác; validate bắt buộc |
| FR-009 | Product | Seller quản lý giá và tồn kho | P0 | Giá không âm; kho nguyên >= 0; cập nhật có quyền |
| FR-010 | Product | Customer xem danh sách và chi tiết | P0 | Hiển thị đúng hàng active, có tên/giá/ảnh/thông tin |
| FR-011 | Product | Tìm kiếm theo từ khóa/danh mục | P0 | Có kết quả liên quan; hỗ trợ không tìm thấy |
| FR-012 | Product | Lọc theo khoảng giá/danh mục | P0 | Kết quả đúng điều kiện; phân trang |
| FR-013 | Product | Xem cửa hàng Seller | P0 | Danh sách sản phẩm thuộc đúng cửa hàng |
| FR-014 | Cart | Thêm sản phẩm vào giỏ | P0 | Sản phẩm tồn tại, active; cập nhật đúng giỏ tài khoản |
| FR-015 | Cart | Sửa số lượng/xóa dòng giỏ | P0 | Số lượng hợp lệ; không vượt kho khi checkout |
| FR-016 | Order | Quản lý địa chỉ nhận hàng | P0 | Khách chỉ xem/sửa địa chỉ thuộc mình; kiểm tra dữ liệu |
| FR-017 | Order | Tạo đơn từ giỏ | P0 | Tổng tiền tính ở backend; tạo đơn và cập nhật kho nguyên tử |
| FR-018 | Order | Xem lịch sử/chi tiết đơn | P0 | Customer chỉ đọc đơn của mình |
| FR-019 | Order | Seller xem/xử lý đơn | P0 | Seller chỉ thao tác đơn của cửa hàng; trạng thái hợp lệ |
| FR-020 | Order | Customer hủy đơn chưa xác nhận | P0 | Chỉ hủy `pending`; hoàn tồn kho đúng một lần |
| FR-021 | Order | Thanh toán giả lập | P0 | Ghi nhận trạng thái demo; không chuyển tiền thật |
| FR-022 | Video | Feed video cuộn dọc | P0 | Video active phát được, chuyển video liên tục |
| FR-023 | Video | Seller tải video ngắn | P0 | Xác thực file, dung lượng, thời lượng, quyền tải |
| FR-024 | Video | Seller gắn nhiều sản phẩm vào video | P0 | Chỉ gắn sản phẩm thuộc seller và active |
| FR-025 | Video | Xem danh sách sản phẩm gắn | P0 | Danh sách liên kết đúng video; không hiện sản phẩm bị ẩn để mua |
| FR-026 | Video | Điều hướng sang trang chi tiết sản phẩm | P0 | Đúng ID sản phẩm qua web/mobile |
| FR-027 | Video | Seller quản lý/ẩn/xóa video của mình | P0 | Seller không sửa video người khác |
| FR-028 | Social | Like/unlike video | P1 | Không tạo like trùng cho cùng user-video |
| FR-029 | Social | Bình luận video | P1 | Có kiểm tra nội dung, quyền tạo/xóa bình luận |
| FR-030 | AI | Chat tiếng Việt | P0 | Hỏi/đáp từ client qua backend, có trạng thái lỗi |
| FR-031 | AI | Tách nhu cầu/ngân sách/thuộc tính | P0 | Trích xuất điều kiện tìm kiếm từ truy vấn mẫu |
| FR-032 | AI | Truy xuất sản phẩm từ CSDL | P0 | Chỉ sử dụng dữ liệu sản phẩm active, trả danh sách ID hợp lệ |
| FR-033 | AI | Gợi ý sản phẩm kèm liên kết | P0 | Đề xuất có ID/link tới chi tiết sản phẩm |
| FR-034 | AI | Không bịa giá, tồn kho, thuộc tính | P0 | Nếu không có dữ liệu, thừa nhận thiếu thông tin |
| FR-035 | AI | Lưu lịch sử hội thoại | P1 | Chỉ tài khoản sở hữu đọc được chat của mình |
| FR-036 | Admin | Quản lý danh sách tài khoản | P0 | Chỉ Admin truy cập; không lộ mật khẩu/token |
| FR-037 | Admin | Ẩn sản phẩm/video không phù hợp | P0 | Nội dung bị ẩn không còn public; có nhật ký |
| FR-038 | Admin | Xem đơn toàn hệ thống | P0 | Admin được xem danh sách theo quyền, bảo vệ PII |
| FR-039 | Admin | Dashboard thống kê | P1 | Tính đúng số user, product, order từ CSDL |

**Thống kê:** 39 FR = 35 P0 + 4 P1.

## 4. Non-functional Requirements

| ID | Nhóm | Mục tiêu đo được / kiểm chứng |
|---|---|---|
| NFR-001 | Cross-platform | Web & Android test trên thiết bị/trình duyệt xác định; iOS hỗ trợ build, smoke test nếu có Mac/iPhone/Expo pipeline |
| NFR-002 | API performance | P95 endpoint GET danh sách/chi tiết < 1 giây tại tải thử, không tính mạng client; công bố cấu hình và quy mô dữ liệu |
| NFR-003 | Video performance | P95 thời gian bắt đầu phát < 3 giây với video mẫu đã chuẩn hóa, điều kiện mạng được ghi nhận |
| NFR-004 | Authorization | 100% test case kiểm tra quyền các endpoint P0 đạt; kiểm tra theo role và ownership phía backend/RLS |
| NFR-005 | Secrets | Không có service-role/API bí mật ở client, Git hay log; LLM được gọi qua backend |
| NFR-006 | Transaction integrity | Test đặt đơn đồng thời không làm tồn kho âm, không nhân đôi đơn/hủy kho |
| NFR-007 | AI groundedness | Bộ >=30 truy vấn thử nghiệm; ghi tỷ lệ gợi ý ID hợp lệ, tỷ lệ thông tin sai, trường hợp không có kết quả |
| NFR-008 | Failure handling | Có loading, empty, retry và thông báo lỗi cho luồng P0; không hiển thị stack trace nội bộ |
| NFR-009 | UX/responsiveness | Giao diện Web responsive, thao tác mobile không bị cắt; kiểm thử 3 kích thước màn hình |
| NFR-010 | Maintainability | TypeScript, chia module, định dạng/lint và API contract nhất quán |
| NFR-011 | Test coverage | Mỗi FR P0 có ít nhất một AC và một test case, tổng hợp pass/fail kèm bằng chứng |
| NFR-012 | Observability | Server log lỗi và hành động quản trị; không ghi dữ liệu bí mật và nội dung nhạy cảm tùy tiện |
| NFR-013 | Media validation | Chỉ loại video cho phép, giới hạn dung lượng/thời lượng cấu hình; từ chối tệp không hợp lệ |
| NFR-014 | Privacy | RLS/access checks cho profile, địa chỉ, giỏ, đơn, chat; không truy cập chéo tài khoản |
| NFR-015 | Backup/recovery | Có hướng dẫn khôi phục database và seed để tái tạo demo; thử chạy một lần |

## 5. Use Cases

| UC | Tên | Actor | FR liên quan | Độ ưu tiên |
|---|---|---|---|---|
| UC-01 | Quản lý tài khoản | Guest/Customer/Seller/Admin | 001–005 | P0 |
| UC-02 | Đăng ký Seller | Customer/Admin | 006–007 | P0 |
| UC-03 | Quản lý sản phẩm | Seller | 008–009 | P0 |
| UC-04 | Xem/tìm kiếm sản phẩm/cửa hàng | Guest/Customer | 010–013 | P0 |
| UC-05 | Giỏ hàng | Customer | 014–015 | P0 |
| UC-06 | Đặt hàng | Customer | 016–017, 021 | P0 |
| UC-07 | Theo dõi/hủy đơn | Customer | 018, 020 | P0 |
| UC-08 | Xử lý đơn | Seller | 019 | P0 |
| UC-09 | Xem video và sản phẩm gắn | Guest/Customer | 022, 025–026 | P0 |
| UC-10 | Đăng/quản lý video | Seller | 023–024, 027 | P0 |
| UC-11 | Like/bình luận video | Customer/Seller | 028–029 | P1 |
| UC-12 | Tư vấn AI | Customer | 030–034 | P0 |
| UC-13 | Lịch sử chat | Customer | 035 | P1 |
| UC-14 | Kiểm duyệt tài khoản/nội dung | Admin | 036–037 | P0 |
| UC-15 | Giám sát đơn/thống kê | Admin | 038–039 | P0/P1 |

### UC-06 — Đặt hàng (đầy đủ)
- **Actor:** Customer.
- **Preconditions:** Customer đã đăng nhập, có ít nhất một sản phẩm trong giỏ, địa chỉ hợp lệ.
- **Trigger:** Chọn xác nhận đặt hàng.
- **Main flow:** (1) Mở giỏ; (2) backend xác thực sản phẩm, giá và kho; (3) chọn địa chỉ; (4) chọn phương thức demo; (5) backend tính tổng theo giá hiện hành; (6) user xác nhận; (7) hệ thống kiểm tra kho lại và tạo đơn theo seller trong transaction, trừ kho; (8) trả kết quả và hiển thị danh sách đơn.
- **Alternate flows:** Sản phẩm hết hàng, ngừng bán, thay đổi giá, thiếu địa chỉ, request timeout, đặt trùng do nhấp nhiều lần. Server từ chối có thông báo; dùng idempotency key để chống tạo đơn lặp.
- **Postconditions:** Tất cả đơn thuộc checkout group được tạo với snapshot và kho trừ chính xác, hoặc không có thay đổi nào.
- **AC-UC06-01:** Tổng tiền server tính từ giá sản phẩm active.
- **AC-UC06-02:** Cạnh tranh mua cùng tồn kho không tạo số âm.
- **AC-UC06-03:** Người dùng chỉ thấy đơn của mình.
- **AC-UC06-04:** Yêu cầu trùng không tạo đơn trùng.

### UC-10 — Seller tải video và gắn sản phẩm
- **Preconditions:** Đăng nhập với role Seller, có ít nhất 1 sản phẩm active.
- **Main flow:** Chọn tải lên; xác thực tệp; gửi storage qua luồng được cấp quyền; nhập mô tả; chọn sản phẩm thuộc cửa hàng; lưu video; phát hiện trong feed sau khi sẵn sàng.
- **Exceptions:** File không hợp lệ/quá dung lượng, upload lỗi, sản phẩm không thuộc seller, sản phẩm bị ẩn.
- **AC:** Video được gắn đúng sản phẩm, không lộ video private, không gắn được sản phẩm seller khác.

### UC-12 — Chatbot tư vấn sản phẩm
- **Preconditions:** Customer đăng nhập, API AI khả dụng.
- **Main flow:** Nhập câu hỏi; backend phân tích ràng buộc; truy xuất sản phẩm active; chuẩn hóa dữ liệu cho LLM; LLM trả tư vấn kèm ID sản phẩm; backend xác minh ID/giá/tồn kho trước khi trả; UI hiển thị thẻ sản phẩm có thể bấm.
- **Exceptions:** Không có sản phẩm phù hợp => trả lời không có kết quả; API lỗi/hết quota => thông báo thử lại; không cho model quyết định quyền truy cập CSDL.
- **AC:** 100% ID sản phẩm gợi ý phải tồn tại trong kết quả truy xuất; giá hiển thị lấy từ backend; ghi lại kết quả trên tập kiểm thử mẫu.

## 6. Business Rules

- **BR-001:** Chỉ Admin có quyền duyệt Seller.
- **BR-002:** Seller quản lý sản phẩm/video của mình; không truy cập dữ liệu seller khác.
- **BR-003:** Mỗi order thuộc một seller; checkout nhiều seller có thể sinh nhiều order liên kết qua checkout group.
- **BR-004:** Tổng tiền do backend tính, không tin client.
- **BR-005:** Tồn kho >=0; cập nhật checkout/hủy đơn phải giao dịch nhất quán.
- **BR-006:** Đơn chỉ được thay đổi theo trạng thái hợp lệ; hủy pending khôi phục kho đúng một lần.
- **BR-007:** Chỉ sản phẩm active được mua và gợi ý AI; liên kết video không vượt quyền sở hữu seller.
- **BR-008:** Dữ liệu order items là snapshot tại thời điểm tạo đơn.
- **BR-009:** Trạng thái thanh toán là demo, không có giao dịch tiền thật.
- **BR-010:** Nội dung bị Admin ẩn không còn xuất hiện trong danh sách public.
- **BR-011:** Tài khoản Seller kế thừa quyền người mua để dùng cùng ứng dụng.
- **BR-012:** AI không tự sinh ID sản phẩm, giá và tồn kho; backend xác minh kết quả.

## 7. Entity model sơ bộ

`users/profiles`, `seller_applications`, `stores`, `categories`, `products`, `product_images`, `addresses`, `carts`, `cart_items`, `checkout_groups`, `orders`, `order_items`, `videos`, `video_products`, `video_likes` (P1), `video_comments` (P1), `ai_conversations` (P1), `ai_messages` (P1), `audit_logs`.

**Ràng buộc chính:** FK rõ ràng; unique `(user_id, product_id)` trong cart_items; unique `(user_id, video_id)` trong video_likes; số lượng dương; giá không âm; RLS theo quyền.

## 8. API contracts sơ bộ (sẽ chuẩn hóa ở bước Plan)

- Auth: Supabase Auth; `GET/PATCH /me`, `POST /seller-applications`, `PATCH /admin/seller-applications/{id}`.
- Catalog: `GET /products`, `GET /products/{id}`, `POST/PATCH /seller/products`.
- Cart/orders: `GET/PUT /cart`, `POST /checkout`, `GET /orders`, `PATCH /orders/{id}/cancel`, `PATCH /seller/orders/{id}`.
- Media: `POST /seller/videos/upload-session`, `POST /seller/videos`, `GET /videos/feed`, `GET /videos/{id}/products`.
- AI: `POST /ai/chat`.
- Admin: `GET /admin/users`, `PATCH /admin/content/{id}/visibility`, `GET /admin/orders`.

Đây là **định hướng contract**, chưa xác định cuối cùng REST so với RPC/Edge Functions; phải thống nhất trước triển khai.

## 9. Traceability & Test Matrix (mẫu)

| Test Case | Mục tiêu | FR/NFR | UC |
|---|---|---|---|
| TC-AUTH-01 | Customer không truy cập API admin | FR-005, NFR-004 | UC-01 |
| TC-PROD-01 | Seller A không sửa sản phẩm Seller B | FR-008, NFR-004 | UC-03 |
| TC-ORDER-01 | Checkout nhiều seller chia đơn đúng | FR-017, NFR-006 | UC-06 |
| TC-ORDER-02 | 2 checkout cùng mua sản phẩm cuối: chỉ một thành công | FR-017, NFR-006 | UC-06 |
| TC-ORDER-03 | Hai request retry không tạo đơn trùng | FR-017, NFR-006 | UC-06 |
| TC-ORDER-04 | Cancel pending hoàn tồn một lần | FR-020, NFR-006 | UC-07 |
| TC-VIDEO-01 | Video chỉ gắn product thuộc Seller | FR-024, NFR-004 | UC-10 |
| TC-VIDEO-02 | Bấm video tới đúng product | FR-026 | UC-09 |
| TC-AI-01 | AI trả ID hợp lệ từ truy xuất | FR-032–034, NFR-007 | UC-12 |
| TC-AI-02 | Không có kết quả -> không bịa sản phẩm | FR-034, NFR-007 | UC-12 |
| TC-ADMIN-01 | Admin ẩn video và không còn trong feed | FR-037 | UC-14 |

**Định nghĩa hoàn thành P0:** Có AC & TC cho từng FR P0, chạy kiểm thử có ghi kết quả, luồng tích hợp hoạt động trên Web/Android, tài liệu và demo tái lập được.

## 10. Rủi ro và giới hạn

1. Video bandwidth và storage có thể phát sinh chi phí; giới hạn video demo, TTL/thumbnails, kiểm soát upload.
2. API AI có quota và chi phí; áp rate-limit, token budget, kịch bản fallback khi lỗi.
3. iOS cần thiết bị/hạ tầng phù hợp để thử native; không gắn trạng thái hoàn thành nếu chỉ test Android.
4. Chồng chéo nghiệp vụ mua hàng nhiều seller làm tăng độ khó; cần chốt trước thiết kế DB.
5. Quyền dữ liệu và concurrency là các điểm quan trọng hơn việc xây dựng giao diện đẹp.
6. Seed demo phải dùng nội dung và video có quyền sử dụng.

## 11. Giả định, quyết định cần chốt

- **D-001:** Dùng Next.js cho Web và Expo/React Native cho Android/iOS, TypeScript chung, Supabase/PostgreSQL backend; quyết định kiến trúc cuối cùng tại `/speckit.plan`.
- **D-002:** 1 seller = 1 shop trong MVP.
- **D-003:** Checkout đa seller tách đơn, transaction nhất quán.
- **D-004:** Payment demo only.
- **D-005:** Giới hạn video mặc định đề xuất: 60 giây và 50 MB; điều chỉnh theo hạ tầng thực tế.
- **D-006:** Chỉ hỗ trợ tiếng Việt trong giao diện/chat AI MVP.
- **D-007:** Dữ liệu catalog seed tối thiểu đề xuất 50 sản phẩm, 3 cửa hàng, 15 video, 30 câu hỏi test AI.
- **D-008:** Thời gian mục tiêu 8–12 tuần, tùy số thành viên và lịch học.

## 12. Tài liệu tiếp theo

- `constitution.md`: nguyên tắc phát triển;
- `specs/<feature>/spec.md`: yêu cầu cho từng feature qua Spec Kit;
- `plan.md`: thiết kế, research, contracts và data model;
- `tasks.md`: công việc thực thi và test;
- ERD, Use Case Diagram, API docs, test reports.

**Ghi chú:** Đây là tài liệu đề xuất học thuật, không phải tiêu chuẩn pháp lý hay chứng nhận an toàn ứng dụng.
