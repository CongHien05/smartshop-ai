# Đặc tả tính năng: Quản trị hệ thống, Xét duyệt Seller, Kiểm duyệt nội dung & Nhật ký kiểm toán

**Feature Branch**: `feat/backend-admin-governance`  
**Feature Directory**: `specs/004-admin-governance`  
**Ngày tạo**: 2026-12-11  
**Trạng thái**: Draft *(chờ Project Lead phê duyệt trước khi triển khai theo Hiến chương I)*  
**Phụ trách**: Backend Member B ONLY  
**Căn cứ Approved**: [SRS v1.1](../../docs/SRS-SmartShop-AI-v1.1.md) (`FR-007`, `FR-036..FR-038`, `UC-02`, `UC-14`, `UC-15`, `BR-001`, `BR-002`, `BR-010`, `NFR-004`, `NFR-012`, `NFR-014`) · [API Design v1.0](../../docs/api/API-DESIGN-v1.0.md) (`§4.5`, `§5–6`) · [Database Design v1.0](../../docs/database/DATABASE-DESIGN-v1.0.md) (`§4.1–4.4`, `§4.14`, `§4.16`, `§8`) · **Quyết định `R08` đã chốt**: `AdminUserSummary` dùng đúng `id, display_name, roles, created_at`.

## Kịch bản người dùng & Kiểm thử *(bắt buộc)*

### User Story 1 — Admin xem hàng đợi và xét duyệt / từ chối đơn đăng ký Seller (Priority: P1 · `FR-007`, `UC-02`, `BR-001`, `BR-002`, `TC-ADMIN-02`)

Quản trị viên xem danh sách yêu cầu đăng ký làm Seller (có thể lọc theo trạng thái và phân trang) và quyết định duyệt (`approved`) hoặc từ chối (`rejected`) một đơn đang chờ (`pending`). Khi duyệt thành công, trong cùng một thao tác nguyên tử, hệ thống cập nhật trạng thái đơn, cấp đúng vai trò `seller` (tuyệt đối không cấp `admin`), khởi tạo đúng một cửa hàng cho tài khoản đó và ghi nhận đúng một bản ghi nhật ký kiểm toán (`audit_logs`). Mọi người dùng không phải Admin đều bị từ chối.

**Vì sao ưu tiên P1**: Hoàn thiện trọn vẹn luồng `UC-02` (kết nối trực tiếp với `POST /seller-applications` của Sprint 7) và bảo đảm tính nguyên tử giữa cấp quyền Seller, tạo shop và ghi nhật ký kiểm toán.

**Kiểm thử độc lập**: Kiểm thử bằng Admin duyệt đơn `pending`, Admin từ chối đơn `pending`, hai yêu cầu quyết định đồng thời trái ngược nhau trên cùng đơn, lặp cùng quyết định, tài khoản không phải Admin (`customer`/`seller`/Roleless/Guest), và kiểm chứng `audit_logs` bằng kết nối quan sát.

**Kịch bản nghiệm thu**:

1. **Given** Admin đã xác thực và có nhiều yêu cầu đăng ký Seller ở các trạng thái khác nhau, **When** Admin xem danh sách yêu cầu kèm bộ lọc trạng thái và phân trang, **Then** hệ thống trả đúng tập bản ghi với các trường tối thiểu (`id`, `customer_id`, `status`, `created_at`, `reviewed_at`) và không lộ email, phiên đăng nhập hay trường `reviewed_by`.
2. **Given** một yêu cầu đăng ký Seller đang ở trạng thái `pending` của Customer chưa có shop, **When** Admin duyệt (`approved`), **Then** trong cùng một giao dịch nguyên tử: yêu cầu chuyển thành `approved` kèm thời điểm duyệt, Customer được cấp vai trò `seller`, đúng một cửa hàng được tạo cho Customer đó, và đúng một bản ghi kiểm toán `approve_seller` được ghi nhận cùng mã yêu cầu server.
3. **Given** một yêu cầu đăng ký Seller đang ở trạng thái `pending`, **When** Admin từ chối (`rejected`), **Then** yêu cầu chuyển thành `rejected`, Customer không nhận vai trò `seller` hay shop, và đúng một bản ghi kiểm toán `reject_seller` được ghi nhận.
4. **Given** một yêu cầu đã được quyết định là `approved` (hoặc `rejected`), **When** Admin gửi lặp lại đúng quyết định đó, **Then** hệ thống trả về trạng thái hiện tại thành công mà không tạo thêm bản ghi kiểm toán hay shop trùng; **When** Admin gửi quyết định ngược lại, **Then** hệ thống từ chối bằng mã xung đột `APPLICATION_STATE_CONFLICT`.
5. **Given** hai Admin gửi quyết định đồng thời (một `approved`, một `rejected`) lên cùng một yêu cầu `pending`, **When** chạy song song, **Then** chỉ đúng một quyết định thắng, bên còn lại nhận `APPLICATION_STATE_CONFLICT`, và dữ liệu vai trò, cửa hàng cùng nhật ký kiểm toán hoàn toàn nhất quán với bên thắng.
6. **Given** Customer, Seller hoặc Guest gọi bất kỳ thao tác xét duyệt Seller nào, **When** gửi yêu cầu, **Then** hệ thống từ chối truy cập (Guest `UNAUTHENTICATED`, không phải Admin `FORBIDDEN`) và không thay đổi dữ liệu.

---

### User Story 2 — Admin ẩn sản phẩm hoặc video vi phạm kèm nhật ký kiểm toán nguyên tử (Priority: P1 · `FR-037`, `UC-14`, `BR-010`, `TC-ADMIN-01`)

Quản trị viên ẩn một sản phẩm hoặc video vi phạm (`visible: false`). Lần ẩn đầu tiên đặt mốc ẩn kiểm duyệt và ghi đúng một bản ghi kiểm toán `hide_content` trong cùng giao dịch; sản phẩm bị ẩn lập tức biến mất khỏi danh mục công khai và trang cửa hàng, nhưng không phá vỡ dữ liệu đơn hàng cũ. Lần gửi ẩn lặp lại cho đối tượng đã ẩn trả kết quả thành công ổn định mà không ghi trùng nhật ký kiểm toán.

**Vì sao ưu tiên P1**: Đáp ứng trực tiếp yêu cầu kiểm duyệt nội dung P0 (`FR-037`, `TC-ADMIN-01`) và bảo đảm tính nhất quán giữa kiểm duyệt với kênh mua hàng công khai.

**Kiểm thử độc lập**: Admin ẩn sản phẩm đang bán (xác minh ngay trên `GET /products`, `GET /products/{id}`, `GET /shops/{id}`, `GET /cart`), Admin ẩn video, ẩn lặp lại kiểm chứng chỉ 1 dòng audit, ẩn ID không tồn tại (`NOT_FOUND`), và non-Admin bị từ chối (`FORBIDDEN`).

**Kịch bản nghiệm thu**:

1. **Given** một sản phẩm đang hoạt động công khai, **When** Admin ẩn sản phẩm đó (`resource_type: "product"`, `visible: false`), **Then** phản hồi trả `{ id, resource_type: "product", visible: false }`, đúng một bản ghi kiểm toán `hide_content` được ghi cùng giao dịch, và sản phẩm đó lập tức không còn xuất hiện trên danh mục công khai, chi tiết công khai hay trang cửa hàng.
2. **Given** một video tồn tại trong hệ thống, **When** Admin ẩn video đó (`resource_type: "video"`, `visible: false`), **Then** video được đánh dấu ẩn kiểm duyệt và đúng một bản ghi kiểm toán `hide_content` được ghi cùng giao dịch.
3. **Given** một sản phẩm hoặc video đã ở trạng thái ẩn kiểm duyệt trước đó, **When** Admin gửi lại lệnh ẩn (`visible: false`), **Then** hệ thống trả thành công (`visible: false`) và không ghi thêm bản ghi kiểm toán thứ hai.
4. **Given** mã đối tượng không tồn tại hoặc sai loại tài nguyên, **When** Admin gửi lệnh ẩn, **Then** hệ thống trả không tìm thấy (`NOT_FOUND`) và không ghi bản ghi kiểm toán.

---

### User Story 3 — Admin xem danh sách người dùng và giám sát đơn hàng tối thiểu (Priority: P2 · `FR-036`, `FR-038`, `UC-15`, `R08`)

Quản trị viên xem danh sách tài khoản người dùng với tập trường tối thiểu đã chốt (`id`, `display_name`, `roles`, `created_at` — không lộ email hay dữ liệu xác thực thô) và danh sách đơn hàng toàn sàn có thể lọc theo trạng thái và cửa hàng, chỉ gồm trường tóm tắt (`OrderSummary`) và tuyệt đối loại bỏ thông tin giao nhận (`shipping`) hay chi tiết riêng tư của người mua.

**Vì sao ưu tiên P2**: Khép kín trọn bộ 5 tuyến quản trị P0 trong hợp đồng API v1.0 mà vẫn tuân thủ nghiêm ngặt giới hạn bảo vệ dữ liệu cá nhân (`NFR-014`).

**Kiểm thử độc lập**: Admin phân trang danh sách người dùng và danh sách đơn hàng (không lọc / lọc theo `status` / lọc theo `shop_id`), kiểm chứng 0 trường nhạy cảm (`email`, `shipping`, `buyer_id`, `checkout_request_id`), kiểm chứng con trỏ chéo bộ lọc bị từ chối, và non-Admin bị `403`.

**Kịch bản nghiệm thu**:

1. **Given** hệ thống có nhiều người dùng với các vai trò khác nhau, **When** Admin đọc danh sách người dùng kèm phân trang, **Then** hệ thống trả đúng các trường `{ id, display_name, roles, created_at }` cho mỗi tài khoản và không chứa email, mật khẩu hay thông tin phiên.
2. **Given** hệ thống có nhiều đơn hàng thuộc nhiều cửa hàng và nhiều trạng thái, **When** Admin đọc danh sách đơn hàng kèm bộ lọc `status` và/hoặc `shop_id` và phân trang, **Then** hệ thống trả đúng tập đơn thỏa mãn điều kiện lọc theo định dạng tóm tắt (`id`, `shop_id`, `status`, `payment_method`, `total_amount`, `currency`, `created_at`), không chứa bất kỳ trường `shipping` hay `buyer_id` nào.
3. **Given** người dùng không phải Admin (Customer hoặc Seller), **When** gọi danh sách người dùng hoặc đơn hàng quản trị, **Then** hệ thống từ chối với `FORBIDDEN`.

---

### Trường hợp biên & Ngoại lệ

- **Tính nguyên tử của nhật ký kiểm toán:** Không cho phép bất kỳ thao tác duyệt/từ chối Seller hoặc ẩn nội dung nào hoàn tất nếu ghi bản ghi `audit_logs` thất bại; không có hàm ghi/sửa/xóa `audit_logs` tự do cho lớp ứng dụng.
- **Chống leo thang quyền `admin`:** Thao tác duyệt Seller chỉ được phép cấp duy nhất vai trò `seller` và không thể tạo vai trò `admin` dưới bất kỳ đầu vào nào.
- **Admin đồng thời không có quyền mua/bán:** Tài khoản chỉ mang vai trò `admin` vẫn bị từ chối trên các tuyến Buyer (`Cart`, `Addresses`, `Checkout`, `Orders`) và Seller (`Seller Orders`) như đã kiểm chứng ở các sprint trước.
- **Con trỏ phân trang sai phạm vi:** Con trỏ của `GET /admin/orders?status=pending` gửi sang `GET /admin/orders?status=delivered` hoặc `GET /admin/users` bị từ chối (`VALIDATION_ERROR`).
- **Gửi `visible: true` trên tuyến ẩn nội dung:** Bị từ chối ngay ở lớp kiểm tra hợp đồng (`VALIDATION_ERROR`), giữ nguyên phạm vi P0 chỉ hỗ trợ ẩn nội dung.

## Yêu cầu chức năng *(bắt buộc)*

### Functional Requirements

- **AG-FR-01 (`GET /admin/seller-applications` · `FR-007`, `UC-02`):** Hệ thống PHẢI cho phép Admin liệt kê hàng đợi đơn đăng ký Seller theo phân trang ổn định, hỗ trợ lọc `status`, trả đúng `{ id, customer_id, status, created_at, reviewed_at }` và không lộ `reviewed_by` hay dữ liệu xác thực.
- **AG-FR-02 (`PATCH /admin/seller-applications/{id}` · `FR-007`, `UC-02`, `BR-001`, `BR-002`):** Hệ thống PHẢI cho phép Admin quyết định `approved` hoặc `rejected` trên đơn `pending` trong một giao dịch nguyên tử: ghi quyết định, cấp đúng vai trò `seller` và tạo đúng một cửa hàng (nếu `approved`), và ghi đúng một bản ghi kiểm toán `approve_seller`/`reject_seller`; quyết định lặp trùng trả kết quả hiện tại không ghi thêm audit, quyết định trái ngược trả `APPLICATION_STATE_CONFLICT`.
- **AG-FR-03 (`GET /admin/users` · `FR-036`, `R08`):** Hệ thống PHẢI cho phép Admin liệt kê danh sách tài khoản theo phân trang ổn định với tập trường tối thiểu đã chốt `{ id, display_name, roles, created_at }`, tuyệt đối không truy cập bảng xác thực thô và không trả email hay dữ liệu phiên.
- **AG-FR-04 (`PATCH /admin/content/{id}/visibility` · `FR-037`, `UC-14`, `BR-010`):** Hệ thống PHẢI cho phép Admin ẩn sản phẩm (`product`) hoặc video (`video`) với `visible: false`, ghi đúng một bản ghi kiểm toán `hide_content` ở lần ẩn đầu tiên trong cùng giao dịch, lập tức loại bỏ nội dung khỏi các bề mặt công khai, và xử lý idempotent cho lần ẩn lặp lại.
- **AG-FR-05 (`GET /admin/orders` · `FR-038`, `UC-15`):** Hệ thống PHẢI cho phép Admin giám sát đơn hàng toàn sàn có lọc `status` và `shop_id`, trả đúng `OrderSummary` (`id`, `shop_id`, `status`, `payment_method`, `total_amount`, `currency`, `created_at`) và tuyệt đối loại bỏ mọi thông tin giao nhận (`shipping`) hay `buyer_id`.
- **AG-FR-06 (Phân quyền, Audit bất biến & Nối Gateway · `NFR-004`, `NFR-012`, `NFR-014`):** Mọi tuyến quản trị PHẢI xác minh vai trò `admin` từ cơ sở dữ liệu ở cả Edge và lớp dữ liệu, gắn nối đầy đủ vào điểm vào `api-v1-private` (đạt **25 / 38 tuyến P0** hoạt động), bảo đảm `audit_logs` chỉ ghi nguyên tử từ bên trong nghiệp vụ (cấm `SELECT`/`UPDATE`/`DELETE` từ lớp ứng dụng).

### Các thực thể dữ liệu chính

- **Đơn đăng ký Seller (`SellerApplication`)**: Đơn chờ duyệt (`pending`) chuyển sang `approved` hoặc `rejected`, ghi nhận người duyệt và thời điểm duyệt phía server.
- **Tóm tắt người dùng quản trị (`AdminUserSummary`)**: Phép chiếu chỉ đọc tối thiểu `{ id, display_name, roles, created_at }` theo quyết định `R08`.
- **Nội dung kiểm duyệt (`Product`, `Video`)**: Thực thể sản phẩm hoặc video mang dấu thời gian ẩn kiểm duyệt `moderation_hidden_at`.
- **Nhật ký kiểm toán (`AuditLog`)**: Bản ghi bất biến chỉ thêm mới lưu `{ actor_id, action, target_type, target_id, request_id, created_at }` gắn nguyên tử với quyết định duyệt Seller hoặc ẩn nội dung.
- **Tóm tắt đơn hàng quản trị (`OrderSummary`)**: Phép chiếu giám sát đơn toàn sàn không có thông tin giao nhận.

## Tiêu chí thành công đo được *(bắt buộc)*

### Kết quả đo lường được

- **SC-001 (Xét duyệt Seller nguyên tử & an toàn cạnh tranh · `TC-ADMIN-02`):** 100% ca duyệt/từ chối đơn `pending`, đua 2 kết nối quyết định trái ngược trên cùng đơn, lặp cùng quyết định, xác nhận vai trò `seller` + đúng 1 cửa hàng + đúng 1 bản ghi `audit_logs`, và hoàn tác toàn bộ khi thiếu/lỗi audit đạt kết quả chính xác.
- **SC-002 (Kiểm duyệt nội dung tức thì & audit đúng một lần · `TC-ADMIN-01`):** 100% ca ẩn sản phẩm/video ghi đúng 1 dòng `audit_logs` ở lần ẩn đầu, 0 dòng thừa khi ẩn lặp, và sản phẩm bị ẩn biến mất ngay trên toàn bộ bề mặt công khai (`GET /products`, `GET /products/{id}`, `GET /shops/{id}`) và hiện `unavailable` trong giỏ hàng.
- **SC-003 (Bảo vệ dữ liệu tối thiểu & phân quyền chặt · `NFR-004`, `NFR-014`):** 100% ca kiểm thử xác nhận Customer, Seller, Roleless (`403`) và Guest (`401`) không truy cập được bất kỳ tuyến Admin nào; `GET /admin/users` không lộ email/Auth; `GET /admin/orders` không lộ `shipping`/`buyer_id`; `app_runtime` giữ nguyên 0 quyền bảng cơ sở và 0 quyền đọc/sửa/xóa `audit_logs`.
- **SC-004 (Tích hợp Gateway & 0 hồi quy):** Toàn bộ 5 tuyến Admin hoạt động thông suốt qua điểm vào `api-v1-private` (tổng 25/38 tuyến P0) và 100% các bộ kiểm thử hiện có (Public Catalog, Identity & Gateway, Cart, Addresses, Checkout, Orders) không hồi quy.

## Giả định & Ranh giới phạm vi

- **Phạm vi Backend B ONLY:** Chỉ thay đổi trong `supabase/`, `specs/`, `docs/`; không chỉnh sửa `apps/` và giữ nguyên hợp đồng API v1.0 Approved.
- **Tên cửa hàng mặc định khi duyệt Seller:** Vì API v1.0 `POST /seller-applications` không nhận tên shop từ client, khi duyệt `approved` hệ thống đặt tên shop khởi tạo hợp lệ (không rỗng) từ tên hiển thị của tài khoản (nếu có) hoặc mẫu mặc định an toàn (`Shop <8 ký tự đầu UUID>`), bảo đảm ràng buộc `shops.name ~ '[^[:space:]]'` và 1 shop duy nhất mỗi Seller (`BR-001`).
- **Môi trường kiểm chứng:** Thực hiện 100% trên **LOCAL** (PostgreSQL 17.12 + Deno 2.9.8); **Hosted Supabase Cloud** giữ trạng thái **NOT VERIFIED** tới khi có cổng phê duyệt riêng.
