# Đặc tả tính năng: Hồ sơ danh tính, Đăng ký Seller, Trang cửa hàng & Điểm vào API v1

**Feature Branch**: `feat/backend-identity-gateway`  
**Feature Directory**: `specs/003-identity-gateway`  
**Ngày tạo**: 2026-12-11  
**Trạng thái**: Draft *(chờ Project Lead phê duyệt trước khi triển khai theo Hiến chương I)*  
**Phụ trách**: Backend Member B ONLY  
**Căn cứ Approved**: [SRS v1.1](../../docs/SRS-SmartShop-AI-v1.1.md) (`FR-001..FR-006`, `FR-013`, `UC-01`, `UC-02`, `UC-04`, `BR-001`, `BR-002`, `BR-011`, `NFR-004`, `NFR-005`, `NFR-014`) · [API Design v1.0](../../docs/api/API-DESIGN-v1.0.md) (`§2–4.1`, `§5–6`) · [Database Design v1.0](../../docs/database/DATABASE-DESIGN-v1.0.md) (`§4.1–4.7`, `§8`) · [Backend Foundation Tasks T019](../001-backend-foundation/tasks.md)

## Kịch bản người dùng & Kiểm thử *(bắt buộc)*

### User Story 1 — Xem và cập nhật hồ sơ cá nhân sau đăng nhập (Priority: P1 · `FR-001..FR-004`, `UC-01`)

Người dùng sau khi đăng nhập thành công cần xem hồ sơ và danh sách vai trò hiện hành của chính mình; nếu là tài khoản mua sắm lần đầu vào hệ thống, hồ sơ và vai trò người mua được khởi tạo an toàn và lặp lại không sinh lỗi; người dùng có thể cập nhật tên hiển thị của riêng mình nhưng không bao giờ được tự thay đổi vai trò hay chạm vào hồ sơ người khác.

**Vì sao ưu tiên P1**: Đây là điểm khởi đầu bắt buộc của mọi phiên đăng nhập trên Web và Mobile để nhận diện vai trò (`customer`, `seller`, `admin`) và điều hướng đúng giao diện.

**Kiểm thử độc lập**: Xác thực bằng người dùng mới chưa có hồ sơ, người dùng đã có hồ sơ, người dùng quản trị chỉ có vai trò `admin`, và yêu cầu chưa đăng nhập/giả mạo vai trò.

**Kịch bản nghiệm thu**:

1. **Given** người dùng đã xác thực lần đầu chưa có bản ghi hồ sơ trong hệ thống, **When** người dùng đọc hồ sơ của mình, **Then** hệ thống khởi tạo hồ sơ cùng vai trò `customer` một cách an toàn (idempotent khi gọi đồng thời hoặc lặp lại) và trả về mã định danh, tên hiển thị (`null` ban đầu) cùng danh sách vai trò `["customer"]`.
2. **Given** người dùng đã có hồ sơ, **When** người dùng cập nhật tên hiển thị hợp lệ (không rỗng sau khi bỏ khoảng trắng đầu cuối), **Then** tên hiển thị mới được lưu và phản hồi trả về đúng hồ sơ cùng tập vai trò hiện có không bị thay đổi.
3. **Given** người dùng cố gửi thêm trường vai trò hoặc định danh người khác khi cập nhật hồ sơ, hoặc gửi tên hiển thị chỉ toàn khoảng trắng, **When** gửi yêu cầu, **Then** hệ thống từ chối bằng lỗi dữ liệu đầu vào hợp lệ và không thay đổi dữ liệu.
4. **Given** tài khoản quản trị chỉ có vai trò `admin` đã được cấp sẵn hồ sơ, **When** tài khoản đọc hồ sơ của mình, **Then** hệ thống trả đúng tập vai trò `["admin"]` và không tự động cấp thêm vai trò `customer`.
5. **Given** khách chưa đăng nhập hoặc phiên không hợp lệ, **When** gọi xem hoặc sửa hồ sơ, **Then** hệ thống từ chối truy cập ngay lập tức trước khi truy vấn dữ liệu hồ sơ.

---

### User Story 2 — Khách hàng gửi đơn đăng ký trở thành Seller (Priority: P1 · `FR-006`, `UC-02`, `BR-002`)

Khách hàng đang có vai trò `customer` nhưng chưa có vai trò `seller` gửi yêu cầu mở gian hàng. Hệ thống tạo đúng một yêu cầu ở trạng thái `pending` chờ Admin xét duyệt, chặn gửi trùng khi đã có đơn `pending` hoặc đã là Seller, và cho phép nộp lại nếu đơn trước đó đã bị từ chối.

**Vì sao ưu tiên P1**: Khép kín đầu vào cho quy trình nâng cấp quyền Seller theo `UC-02` và ràng buộc mỗi khách hàng tối đa một yêu cầu đang chờ.

**Kiểm thử độc lập**: Kiểm thử bằng Customer thường, hai yêu cầu gửi đồng thời của cùng Customer, Customer đã có đơn `rejected` nộp lại, Seller hiện hữu, Admin không có vai trò Customer, và Guest.

**Kịch bản nghiệm thu**:

1. **Given** Customer chưa có vai trò `seller` và chưa có đơn nào ở trạng thái `pending`, **When** gửi đăng ký bán hàng, **Then** hệ thống tạo yêu cầu mới với trạng thái `pending`, `reviewed_at` là `null`, gắn đúng chủ sở hữu từ phiên xác thực và trả kết quả tạo mới thành công.
2. **Given** Customer đã có một đơn ở trạng thái `pending` (kể cả khi gửi hai yêu cầu đồng thời), **When** gửi thêm yêu cầu đăng ký, **Then** chỉ có đúng một yêu cầu `pending` được tạo và yêu cầu trùng nhận lỗi xung đột `APPLICATION_PENDING`.
3. **Given** người dùng đã có vai trò `seller`, **When** gửi yêu cầu đăng ký bán hàng, **Then** hệ thống từ chối bằng mã lỗi `ALREADY_SELLER`.
4. **Given** Customer có yêu cầu trước đó ở trạng thái `rejected` và chưa là Seller, **When** gửi yêu cầu mới, **Then** hệ thống cho phép tạo một yêu cầu `pending` mới.
5. **Given** tài khoản chỉ có vai trò `admin` hoặc tài khoản không có vai trò hợp lệ, **When** gửi yêu cầu đăng ký bán hàng, **Then** hệ thống từ chối do không đủ quyền (`FORBIDDEN`).

---

### User Story 3 — Xem trang cửa hàng công khai và danh sách sản phẩm của cửa hàng (Priority: P2 · `FR-013`, `UC-04`)

Khách chưa đăng nhập hoặc bất kỳ người dùng nào đều có thể xem trang cửa hàng công khai theo mã cửa hàng, bao gồm tên cửa hàng và danh sách sản phẩm đang bán hợp lệ của cửa hàng đó có phân trang ổn định, không lộ sản phẩm nháp, sản phẩm đã ẩn, sản phẩm bị quản trị ẩn, số lượng tồn thô hay thông tin chủ cửa hàng.

**Vì sao ưu tiên P2**: Hoàn thiện trọn vẹn nhóm duyệt công khai danh mục/sản phẩm/cửa hàng (4/7 route công khai của `UC-04`), phục vụ trực tiếp trang cửa hàng trên Web và Mobile.

**Kiểm thử độc lập**: Truy vấn bằng ngữ cảnh Guest với cửa hàng đủ điều kiện (chủ có vai trò `seller`), cửa hàng chứa lẫn sản phẩm nháp/ẩn/bị kiểm duyệt/hết hàng, cửa hàng không đủ điều kiện (chủ không có vai trò `seller`), và mã cửa hàng không tồn tại.

**Kịch bản nghiệm thu**:

1. **Given** một cửa hàng đủ điều kiện công khai có nhiều sản phẩm đang bán hợp lệ và một số sản phẩm nháp/ẩn/bị kiểm duyệt, **When** khách xem trang cửa hàng kèm phân trang, **Then** hệ thống trả về thông tin công khai tối thiểu của cửa hàng (`id`, `name`) và trang sản phẩm công khai sắp xếp ổn định, chỉ gồm sản phẩm đủ điều kiện bán, ẩn tồn thô (chỉ báo còn hàng `in_stock`) và không lộ đường dẫn lưu trữ nội bộ.
2. **Given** mã cửa hàng không tồn tại hoặc chủ cửa hàng không còn vai trò `seller`, **When** khách xem trang cửa hàng, **Then** hệ thống trả về không tìm thấy (`NOT_FOUND`).
3. **Given** cửa hàng đủ điều kiện nhưng hiện chưa có sản phẩm công khai nào, **When** khách xem trang cửa hàng, **Then** hệ thống vẫn trả về thông tin cửa hàng cùng danh sách sản phẩm rỗng và không có trang tiếp theo.

---

### User Story 4 — Điểm vào hợp nhất công khai và bảo vệ cho toàn bộ API v1 (`T019` · `FR-001..FR-021`)

Web và ứng dụng di động kết nối tới đúng hai điểm vào tách biệt: bề mặt công khai (chỉ phục vụ các tuyến công khai ở chế độ Guest) và bề mặt bảo vệ (yêu cầu phiên đăng nhập hợp lệ cho mọi tuyến riêng tư), nối toàn bộ các mô-đun nghiệp vụ đã hoàn thiện (Public Catalog, Shop, Identity, Seller Application, Cart, Addresses, Checkout, Orders) và từ chối an toàn các tuyến chưa triển khai.

**Vì sao ưu tiên P1 (cổng tích hợp Frontend)**: Không có hai điểm vào này, các mô-đun nghiệp vụ đã hoàn tất ở Sprint 6A–6D chưa thể gọi qua một bề mặt thống nhất bởi Web/Expo.

**Kiểm thử độc lập**: Chạy kiểm thử hợp đồng và tích hợp cục bộ qua cả hai điểm vào cho đủ các tuyến đã kích hoạt, kiểm tra CORS, phản hồi lỗi chuẩn, tách biệt Guest/Private, và hành vi fail-closed cho tuyến chưa triển khai.

**Kịch bản nghiệm thu**:

1. **Given** điểm vào công khai nhận yêu cầu tới tuyến công khai đã hoàn thiện (`GET /categories`, `GET /products`, `GET /products/{id}`, `GET /shops/{id}`), **When** yêu cầu hợp lệ được gửi (không cần đăng nhập), **Then** hệ thống phục vụ dưới ngữ cảnh Guest minh bạch và trả đúng cấu trúc phản hồi chuẩn.
2. **Given** điểm vào công khai nhận yêu cầu tới tuyến bảo vệ (ví dụ `/me`, `/cart`, `/orders`), **When** gửi yêu cầu, **Then** hệ thống từ chối (`NOT_FOUND`) và không lộ dữ liệu riêng tư.
3. **Given** điểm vào bảo vệ nhận yêu cầu tới bất kỳ tuyến nào trong 16 tuyến riêng tư đã hoàn thiện (Identity, Seller Application, Cart, Addresses, Checkout, Orders), **When** thiếu phiên hoặc phiên sai/hết hạn, **Then** hệ thống trả `UNAUTHENTICATED` trước khi chạm cơ sở dữ liệu; khi phiên và quyền hợp lệ, yêu cầu được định tuyến tới đúng mô-đun nghiệp vụ tương ứng.
4. **Given** điểm vào bảo vệ hoặc công khai nhận yêu cầu tới tuyến P0 thuộc sprint sau chưa kích hoạt (như Seller Catalog, Video, AI, Admin), **When** yêu cầu đã qua kiểm tra hợp đồng/xác thực cơ bản, **Then** hệ thống thất bại an toàn (`SERVICE_UNAVAILABLE`) và không bỏ qua xác thực hay ghi dữ liệu.

---

### Trường hợp biên & Ngoại lệ

- **Khởi tạo hồ sơ đồng thời (`GET /me`):** Hai yêu cầu đầu tiên của cùng tài khoản mới gửi song song phải cùng thành công và chỉ tạo đúng một bản ghi hồ sơ cùng một vai trò `customer`, không lỗi trùng khóa.
- **Đăng ký Seller đồng thời (`POST /seller-applications`):** Hai yêu cầu song song từ cùng Customer phải đảm bảo đúng 1 yêu cầu nhận kết quả tạo mới (`201`) và yêu cầu còn lại nhận `APPLICATION_PENDING` (`409`).
- **Tái sử dụng con trỏ phân trang sai phạm vi (`GET /shops/{id}`):** Con trỏ của shop A hoặc của danh sách `/products` gửi sang shop B phải bị từ chối với lỗi dữ liệu đầu vào (`VALIDATION_ERROR`).
- **Ngữ cảnh kết nối dùng chung:** Khi nhiều người dùng (Buyer A, Buyer B, Seller, Admin) và Guest luân phiên trên cùng kết nối sau commit hoặc rollback, không bao giờ xảy ra rò rỉ vai trò hay danh tính.
- **Cấu hình thiếu biến môi trường bắt buộc ở điểm vào:** Nếu thiếu cấu hình xác thực hoặc kết nối dữ liệu, điểm vào thất bại an toàn, không cho qua xác thực và không lộ giá trị bí mật trong phản hồi.

## Yêu cầu chức năng *(bắt buộc)*

### Functional Requirements

- **IG-FR-01 (`GET /me` · `FR-001`, `FR-002`, `UC-01`):** Hệ thống PHẢI trả về hồ sơ và danh sách vai trò hiện hành của người dùng đã xác thực (`id`, `display_name`, `roles`), đồng thời tự khởi tạo an toàn và idempotent hồ sơ cùng vai trò `customer` nếu tài khoản xác thực chưa có bản ghi hồ sơ; không tự cấp thêm vai trò `customer` cho tài khoản đã tồn tại hồ sơ (như tài khoản chỉ có vai trò `admin`).
- **IG-FR-02 (`PATCH /me` · `FR-004`):** Hệ thống PHẢI cho phép người dùng đã xác thực cập nhật duy nhất trường `display_name` hợp lệ (khác rỗng sau khi bỏ khoảng trắng) trên hồ sơ của chính mình và trả về hồ sơ cập nhật kèm vai trò hiện tại; từ chối mọi trường ngoài danh sách và tuyệt đối cấm thay đổi vai trò hay chủ sở hữu.
- **IG-FR-03 (`POST /seller-applications` · `FR-006`, `UC-02`, `BR-002`):** Hệ thống PHẢI cho phép người dùng có vai trò `customer` chưa có vai trò `seller` tạo tối đa một yêu cầu đăng ký bán hàng đang chờ (`pending`), trả về `{ id, customer_id, status, created_at, reviewed_at }`; từ chối `ALREADY_SELLER` nếu đã là Seller, `APPLICATION_PENDING` nếu đã có yêu cầu đang chờ (kể cả dưới truy cập đồng thời), và `FORBIDDEN` nếu không có quyền mua.
- **IG-FR-04 (`GET /shops/{id}` · `FR-013`, `UC-04`):** Hệ thống PHẢI cung cấp trang cửa hàng công khai theo ngữ cảnh Guest chỉ gồm `{ id, name }` của cửa hàng có chủ sở hữu mang vai trò `seller`, cùng danh sách sản phẩm công khai của chính cửa hàng đó theo phân trang keyset ổn định; từ chối `NOT_FOUND` nếu cửa hàng không tồn tại hoặc không đủ điều kiện công khai.
- **IG-FR-05 (Phân quyền & Cô lập dữ liệu · `NFR-004`, `NFR-005`, `NFR-014`):** Mọi thao tác trên hồ sơ và đơn đăng ký Seller PHẢI thực thi nguyên tắc đặc quyền tối thiểu, kiểm tra quyền và sở hữu ở cả lớp ứng dụng lẫn lớp dữ liệu, không cấp quyền đọc/ghi bảng trực tiếp rộng và không lộ dữ liệu người dùng khác hay thông tin nội bộ `reviewed_by` khi không được phép.
- **IG-FR-06 (Điểm vào công khai & bảo vệ · `T019`):** Hệ thống PHẢI cung cấp hai điểm vào tách biệt cho bề mặt công khai (7 tuyến PUB) và bề mặt bảo vệ (31 tuyến riêng tư), gắn đầy đủ 20 tuyến nghiệp vụ đã hoàn thiện (4 PUB + 16 Private), áp dụng xác thực phiên nghiêm ngặt ở bề mặt bảo vệ, tôn trọng cấu hình nguồn cho phép (CORS) và thất bại an toàn cho các tuyến chưa triển khai.

### Các thực thể dữ liệu chính

- **Hồ sơ người dùng (`Profile`)**: Đại diện thông tin cơ bản của tài khoản đã xác thực (`id`, `display_name`, thời điểm tạo/cập nhật), liên kết 1–1 với tài khoản xác thực.
- **Vai trò người dùng (`UserRole`)**: Tập vai trò nghiệp vụ được hệ thống gán cho từng tài khoản (`customer`, `seller`, `admin`), là nguồn sự thật duy nhất để quyết định quyền.
- **Đơn đăng ký Seller (`SellerApplication`)**: Ghi nhận yêu cầu nâng cấp lên Seller của một Customer (`id`, `customer_id`, `status`, thời điểm tạo và xét duyệt), ràng buộc tối đa một bản ghi `pending` cho mỗi Customer.
- **Cửa hàng công khai (`Shop`)**: Thông tin hiển thị công khai tối thiểu (`id`, `name`) của gian hàng thuộc một Seller hợp lệ, liên kết 1–N tới tập sản phẩm công khai của gian hàng đó.

## Tiêu chí thành công đo được *(bắt buộc)*

### Kết quả đo lường được

- **SC-001 (Độ chính xác khởi tạo & cập nhật hồ sơ):** 100% ca kiểm thử đọc hồ sơ lần đầu (kể cả 2 yêu cầu đồng thời), đọc lặp lại, cập nhật tên hiển thị hợp lệ/không hợp lệ và cô lập người dùng A/B đạt kết quả chính xác không sinh lỗi trùng khóa hay leo thang vai trò.
- **SC-002 (An toàn đăng ký Seller):** 100% ca kiểm thử gửi đơn hợp lệ, gửi trùng đồng thời (2 kết nối song song chỉ tạo đúng 1 đơn `pending`, yêu cầu thứ hai nhận `APPLICATION_PENDING`), tái nộp sau khi bị từ chối, người đã là Seller (`ALREADY_SELLER`) và sai vai trò (`FORBIDDEN`) đạt yêu cầu.
- **SC-003 (An toàn dữ liệu trang cửa hàng công khai):** 100% ca kiểm thử `GET /shops/{id}` xác nhận 0 sản phẩm nháp/ẩn/bị kiểm duyệt, 0 trường tồn kho thô/chủ shop/đường dẫn nội bộ bị rò rỉ, phân trang ổn định và từ chối con trỏ sai phạm vi.
- **SC-004 (Độ bao phủ & an toàn hai điểm vào API v1):** 100% tuyến trong cả hai bề mặt (7 PUB + 31 Private) đi qua đúng hợp đồng, tất cả 20 tuyến đã hoàn thiện hoạt động thông suốt qua hai điểm vào hợp nhất, 100% tuyến chưa triển khai thất bại an toàn, và 0 hồi quy trên toàn bộ bộ kiểm thử hiện có (Public Catalog, Cart, Addresses, Checkout, Orders).

## Giả định & Ranh giới phạm vi

- **Phạm vi Backend B ONLY:** Chỉ thay đổi trong `supabase/`, `specs/`, `docs/`; không chỉnh sửa `apps/` (Frontend Member A) và không thay đổi hợp đồng API v1.0 đã phê duyệt.
- **Duyệt đơn Seller thuộc sprint Admin riêng:** Feature này chỉ triển khai phía Customer gửi đơn (`POST /seller-applications`); luồng Admin liệt kê và duyệt/từ chối đơn (`GET/PATCH /admin/seller-applications`) cùng `R08` (`GET /admin/users`) nằm ở sprint Admin tiếp theo.
- **Ký URL ảnh Storage (`T020–T021`):** Trong khi bucket private Storage thật chưa kích hoạt ở cục bộ, `GET /shops/{id}` sử dụng cùng giao diện `signImage` có điều kiện như `GET /products` (trả `thumbnail_url: null` nếu chưa cấu hình signer, hoặc URL ký HTTPS hợp lệ khi có signer).
- **Môi trường kiểm chứng:** Toàn bộ kiểm thử trong Sprint 7 thực hiện trên môi trường **LOCAL** (PostgreSQL 17.12 + Deno 2.9.8); deploy và kiểm thử trên **Hosted Supabase Cloud** (`T016`, deploy `T019`) giữ trạng thái **NOT VERIFIED** cho tới khi có cổng phê duyệt riêng của Project Lead.
