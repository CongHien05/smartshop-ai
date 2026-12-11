# Đặc tả tính năng: Quản lý sản phẩm Seller, Kho hàng an toàn & Lưu trữ ảnh riêng tư (`T020–T021`)

**Feature Branch**: `feat/backend-seller-catalog-storage`  
**Feature Directory**: `specs/005-seller-catalog-storage`  
**Ngày tạo**: 2026-12-11  
**Trạng thái**: Draft *(chờ Project Lead phê duyệt trước khi triển khai theo Hiến chương I)*  
**Phụ trách**: Backend Member B ONLY  
**Căn cứ Approved**: [SRS v1.1](../../docs/SRS-SmartShop-AI-v1.1.md) (`FR-008..FR-010`, `UC-03`, `BR-002`, `BR-005`, `BR-010`, `NFR-004`, `NFR-006`, `NFR-013`, `NFR-014`, `TC-PROD-01`, `TC-AUTH-06`) · [API Design v1.0](../../docs/api/API-DESIGN-v1.0.md) (`§4.2`, `§5–6`, `§10.2`, `§12.1`) · [Database Design v1.0](../../docs/database/DATABASE-DESIGN-v1.0.md) (`§4.4–4.7`, `§8`, `§10.1–10.2`, `§11`) · [Backend Foundation Tasks `T020–T021`](../001-backend-foundation/tasks.md)

## Kịch bản người dùng & Kiểm thử *(bắt buộc)*

### User Story 1 — Seller liệt kê và tạo bản nháp sản phẩm của riêng cửa hàng mình (Priority: P1 · `FR-008`, `UC-03`, `TC-PROD-01`, `TC-AUTH-06`)

Seller đã xác minh xem danh sách tất cả sản phẩm thuộc cửa hàng của mình (bao gồm `draft`, `active`, `hidden` và sản phẩm đang bị quản trị ẩn `moderation_hidden: true`) có lọc trạng thái và phân trang, đồng thời tạo mới sản phẩm ở trạng thái bản nháp (`draft`, tồn kho mặc định `0`) trong đúng cửa hàng của mình với danh mục đang hoạt động. Seller không thể xem hay tạo sản phẩm cho cửa hàng khác, và người không phải Seller bị từ chối.

**Vì sao ưu tiên P1**: Là bước đầu bắt buộc trong quy trình đăng bán sản phẩm `UC-03`, bảo đảm ranh giới sở hữu theo cửa hàng (`shop_id` lấy tuyệt đối từ cơ sở dữ liệu).

**Kiểm thử độc lập**: Seller A tạo bản nháp và lọc `GET /seller/products?status=draft`, Seller B kiểm tra không thấy bản nháp của Seller A, Buyer/Admin bị từ chối `403`, danh mục không tồn tại/ngừng hoạt động bị từ chối `400`.

**Kịch bản nghiệm thu**:

1. **Given** Seller A đã xác minh sở hữu Shop 1 và danh mục hợp lệ đang hoạt động, **When** Seller A tạo sản phẩm mới với tên, danh mục, giá VND hợp lệ (tùy chọn mô tả và thuộc tính), **Then** hệ thống tạo sản phẩm ở trạng thái `draft` với `stock_quantity = 0`, `moderation_hidden = false`, gắn tự động `shop_id = Shop 1` và trả về `201 SellerProduct`.
2. **Given** Shop 1 có nhiều sản phẩm ở các trạng thái `draft`, `active`, `hidden` và một sản phẩm bị Admin ẩn kiểm duyệt, **When** Seller A gọi danh sách sản phẩm của mình (có hoặc không có bộ lọc `status` và phân trang), **Then** hệ thống chỉ trả sản phẩm của Shop 1 kèm `stock_quantity` thật, `status`, `moderation_hidden` và danh sách ảnh có URL ký hợp lệ (hoặc rỗng nếu chưa có ảnh), không trả `storage_path` thô.
3. **Given** Seller B sở hữu Shop 3, **When** Seller B gọi danh sách sản phẩm của mình, **Then** kết quả không bao giờ chứa bất kỳ sản phẩm nào của Shop 1.
4. **Given** Buyer thường, Admin không có quyền Seller hoặc Guest, **When** gọi tạo hoặc xem danh sách sản phẩm Seller, **Then** Guest nhận `UNAUTHENTICATED` và non-Seller nhận `FORBIDDEN`.

---

### User Story 2 — Cấp quyền tải ảnh riêng tư theo đối tượng và gắn ảnh đã xác minh vào sản phẩm (Priority: P1 · `FR-008`, `T020–T021`, `NFR-013`, `NFR-014`)

Seller yêu cầu phiên tải ảnh riêng tư cho đúng một sản phẩm thuộc cửa hàng mình. Hệ thống kiểm tra loại ảnh (`image/jpeg`, `image/png`) và dung lượng (tối đa 5.000.000 byte), cấp quyền tải giới hạn cho một khóa đối tượng mới (không ghi đè) cùng chứng nhận gắn ảnh có chữ ký (`image_token`) gắn chặt với cặp `(shop_id, product_id, storage_path)` và hạn 30 phút. Khi Seller cập nhật sản phẩm kèm danh sách ảnh, hệ thống xác minh `image_token`, xác nhận tệp đã tồn tại trên kho riêng tư đúng định dạng thực tế (magic bytes) và dung lượng, rồi đồng bộ thứ tự ảnh trong cùng giao dịch.

**Vì sao ưu tiên P1**: Đáp ứng trực tiếp yêu cầu bảo mật Storage riêng tư theo đối tượng (`T020–T021`, `BF-SR-05`) và ngăn chặn tấn công gắn chéo ảnh giữa các shop/sản phẩm hoặc tải tệp giả mạo loại MIME.

**Kiểm thử độc lập**: Chạy trọn bộ kịch bản Storage (`T020`): cấp quyền hợp lệ, từ chối MIME sai/dung lượng quá hạn (`MEDIA_INVALID`), từ chối tải cho sản phẩm shop khác (`NOT_FOUND`), từ chối `image_token` giả mạo/hết hạn/chéo sản phẩm/chéo shop, từ chối tệp chưa tải lên hoặc tệp giả mạo byte đầu, đổi thứ tự và xóa bớt ảnh hiện hữu, và ký URL đọc ảnh 5 phút kiểm lại trạng thái công khai.

**Kịch bản nghiệm thu**:

1. **Given** Seller A sở hữu sản phẩm P1, **When** gửi yêu cầu phiên tải ảnh với `content_type: "image/jpeg"` (hoặc `"image/png"`) và `size_bytes <= 5.000.000`, **Then** hệ thống trả `201 UploadGrant` gồm `{ transport: "signed_upload", upload_url, upload_token, expires_at, image_token }` gắn với một khóa đối tượng mới trong phạm vi Shop 1 / P1.
2. **Given** Seller A gửi loại tệp không phải JPEG/PNG (như `image/svg+xml`, `application/pdf`) hoặc dung lượng vượt `5.000.000` byte, **When** yêu cầu phiên tải ảnh, **Then** hệ thống từ chối bằng `422 MEDIA_INVALID`.
3. **Given** Seller A đã tải tệp JPEG/PNG thật theo quyền đã cấp, **When** Seller A gửi cập nhật sản phẩm P1 kèm `images: [{ position: 0, image_token }]`, **Then** hệ thống xác minh chữ ký/hạn/phạm vi của `image_token`, xác minh tệp thật trên Storage, lưu ảnh vào P1 và trả về ảnh có URL ký ngắn hạn (không lộ `storage_path`).
4. **Given** kẻ tấn công hoặc Seller B cố gắn `image_token` của sản phẩm P1 (hoặc `image_id` thuộc shop khác) vào sản phẩm P2, hoặc gửi tệp giả mạo nội dung không phải JPEG/PNG, hoặc tệp chưa tồn tại trên Storage, **When** gửi cập nhật sản phẩm, **Then** hệ thống từ chối với `422 MEDIA_INVALID` (hoặc `409 UPLOAD_INCOMPLETE` / `410 UPLOAD_EXPIRED` khi hết hạn phiên) và không ghi bản ghi ảnh.

---

### User Story 3 — Seller chỉnh sửa thông tin, kích hoạt bán và cập nhật tồn kho an toàn cạnh tranh (Priority: P1 · `FR-009`, `FR-010`, `BR-005`, `DB-CONC-02`, `DB-CONC-05`)

Seller cập nhật tên, mô tả, thuộc tính, danh mục, giá, trạng thái (`draft`/`active`/`hidden`) và số lượng tồn kho tuyệt đối cho sản phẩm thuộc shop mình. Để tránh ghi đè mù khi có đơn checkout hoặc hủy đơn song song, mọi yêu cầu chỉnh tồn kho bắt buộc kèm `expected_stock_quantity`; hệ thống khóa sản phẩm, đối chiếu tồn hiện hành (`STOCK_CHANGED`) và bảo đảm tổng `stock_quantity + tổng lượng có thể hoàn từ các đơn pending` không vượt cận `integer` (`STOCK_LIMIT_EXCEEDED`). Sản phẩm chỉ được chuyển sang `active` khi đã có ít nhất một ảnh hợp lệ và danh mục đang hoạt động (`PRODUCT_NOT_READY`). Seller tuyệt đối không thể sửa `shop_id` hay tự gỡ cờ ẩn kiểm duyệt của Admin.

**Vì sao ưu tiên P1**: Bảo toàn bất biến tồn kho cốt lõi của Hiến chương III (`DB-CONC-02` và `DB-CONC-05`) và khép kín vòng đời sản phẩm từ bản nháp tới đang bán công khai.

**Kiểm thử độc lập**: Kích hoạt `draft → active` khi chưa có ảnh (`409 PRODUCT_NOT_READY`) và sau khi gắn ảnh (`200`, lập tức xuất hiện trên `GET /products` & `GET /shops/{id}`); `DB-CONC-02` (Checkout mua 2 commit trước khi Seller chỉnh tồn với `expected_stock_quantity` cũ → `409 STOCK_CHANGED`); `DB-CONC-05` (Seller đặt tồn sát `2147483647` khi còn đơn `pending` → `409 STOCK_LIMIT_EXCEEDED`; đặt giá trị vừa đủ → `200` và hủy đơn sau đó hoàn kho không tràn); kiểm chứng Seller không gỡ được `moderation_hidden_at`.

**Kịch bản nghiệm thu**:

1. **Given** bản nháp P1 chưa có ảnh nào, **When** Seller A chuyển `status: "active"`, **Then** hệ thống từ chối với `409 PRODUCT_NOT_READY`; **When** Seller A gắn ảnh hợp lệ và đặt `status: "active"`, **Then** sản phẩm chuyển sang `active` và xuất hiện ngay trên danh mục công khai.
2. **Given** sản phẩm P1 có tồn hiện hành là `5` và Checkout của Buyer mua `2` vừa commit (tồn còn `3`), **When** Seller A gửi chỉnh tồn `{ stock_quantity: 10, expected_stock_quantity: 5 }`, **Then** hệ thống từ chối bằng `409 STOCK_CHANGED` và giữ nguyên tồn là `3` (`DB-CONC-02`).
3. **Given** sản phẩm P1 đang có đơn `pending` với tổng số lượng có thể hoàn là `2`, **When** Seller A đặt `stock_quantity = 2147483646` (tổng `2147483648 > 2147483647`), **Then** hệ thống từ chối bằng `409 STOCK_LIMIT_EXCEEDED`; **When** đặt `stock_quantity = 2147483645`, **Then** hệ thống chấp nhận và Buyer hủy đơn sau đó hoàn kho lên đúng `2147483647` không lỗi tràn (`DB-CONC-05`).
4. **Given** sản phẩm P1 đang bị Admin ẩn (`moderation_hidden_at IS NOT NULL`), **When** Seller A cập nhật thông tin hoặc đặt `status: "active"`, **Then** cờ ẩn kiểm duyệt vẫn giữ nguyên (`moderation_hidden: true`) và sản phẩm vẫn không hiển thị trên kênh công khai.
5. **Given** Seller B cố cập nhật sản phẩm thuộc Shop 1 của Seller A, **When** gửi yêu cầu, **Then** hệ thống trả `404 NOT_FOUND` và không thay đổi dữ liệu.

---

### Trường hợp biên & Ngoại lệ

- **Cập nhật rỗng hoặc chỉ gửi một trong hai trường tồn kho:** `PATCH /seller/products/{id}` với `{}` hoặc chỉ có `stock_quantity` mà thiếu `expected_stock_quantity` (hoặc ngược lại) trả `400 VALIDATION_ERROR`.
- **Đổi thứ tự ảnh (hoán đổi `position: 0` và `position: 1`):** Phải hoàn tất thành công trong cùng giao dịch mà không gặp lỗi trùng khóa duy nhất `(product_id, position)`.
- **Xóa sạch ảnh của sản phẩm đang `active`:** Nếu `images: []` được gửi lên cho sản phẩm đang `active` (hoặc đồng thời đặt `status: "active"`), hệ thống từ chối với `409 PRODUCT_NOT_READY`.
- **Lỗi dịch vụ Storage tạm thời:** Nếu kho Storage không phản hồi khi cấp phiên tải lên hoặc xác minh tệp hoặc ký URL tải xuống, hệ thống trả `503 MEDIA_UNAVAILABLE` và không ghi dữ liệu ảnh sai lệch vào DB.
- **Thu hồi quyền truy cập sau khi ẩn:** Khi Seller đặt `status: "hidden"` hoặc Admin ẩn sản phẩm, đường ký URL công khai lập tức ngừng cấp link mới (kiểm tra lại trạng thái DB ngay thời điểm ký).

## Yêu cầu chức năng *(bắt buộc)*

### Functional Requirements

- **SC-FR-01 (`GET /seller/products` · `FR-008`, `TC-AUTH-06`):** Hệ thống PHẢI cho phép Seller liệt kê sản phẩm thuộc duy nhất cửa hàng của mình (hỗ trợ lọc `status` và phân trang keyset), trả đủ `SellerProduct` gồm `stock_quantity`, `status`, `moderation_hidden` và danh sách ảnh có URL ký hợp lệ, không lộ `storage_path` thô.
- **SC-FR-02 (`POST /seller/products` · `FR-008`, `UC-03`):** Hệ thống PHẢI cho phép Seller tạo bản nháp sản phẩm mới (`status = 'draft'`, `stock_quantity = 0`) thuộc đúng cửa hàng của mình với danh mục đang hoạt động, trả `201 SellerProduct`.
- **SC-FR-03 (`POST /seller/products/{id}/image-upload-session` & Private Storage `T020–T021` · `NFR-013`, `NFR-014`):** Hệ thống PHẢI kiểm tra quyền sở hữu sản phẩm, kiểm tra loại ảnh (`image/jpeg`, `image/png`) và dung lượng (`1..5.000.000` byte), cấp quyền tải đối tượng riêng tư mới (không ghi đè) cùng `image_token` ký HMAC gắn `(shop_id, product_id, storage_path, content_type, max_size_bytes, exp)` với hạn 30 phút.
- **SC-FR-04 (`PATCH /seller/products/{id}` — Thông tin, Ảnh & Kích hoạt · `FR-008`, `FR-010`, `TC-PROD-01`):** Hệ thống PHẢI xác minh mọi `image_token` (chữ ký, hạn, đúng shop/product, tồn tại thật trên Storage, đúng magic bytes JPEG/PNG và dung lượng) ngoài giao dịch DB, sau đó đồng bộ thông tin, danh sách ảnh (hỗ trợ hoán đổi vị trí) và kiểm tra điều kiện kích hoạt `active` (có ≥1 ảnh + danh mục đang hoạt động → `PRODUCT_NOT_READY`) trong một giao dịch nguyên tử; cấm tuyệt đối sửa `shop_id` hay gỡ `moderation_hidden_at`.
- **SC-FR-05 (`PATCH /seller/products/{id}` — Tồn kho cạnh tranh · `FR-009`, `BR-005`, `DB-CONC-02`, `DB-CONC-05`):** Mọi cập nhật tồn kho PHẢI khóa hàng sản phẩm (`FOR NO KEY UPDATE`), kiểm khớp `expected_stock_quantity` (`STOCK_CHANGED`) và bảo đảm `stock_quantity + tổng lượng đơn pending <= 2147483647` (`STOCK_LIMIT_EXCEEDED`).
- **SC-FR-06 (Ký URL ảnh đọc công khai/Seller & Nối Gateway · `T020–T021`):** Hệ thống PHẢI cung cấp tầng Storage riêng tư kiểm tra quyền sở hữu/hiển thị trực tiếp từ DB trước khi cấp signed URL 5 phút, và nối đủ 4 tuyến Seller Products vào `createPrivateGateway` (nâng tổng tuyến hoạt động lên **29 / 38 tuyến P0**).

### Các thực thể dữ liệu chính

- **Sản phẩm Seller (`SellerProduct`)**: Sản phẩm thuộc cửa hàng của Seller (`id`, `shop_id`, `category_id`, `name`, `description`, `attributes`, `price_amount`, `stock_quantity`, `status`, `moderation_hidden`, `images[]`).
- **Ảnh sản phẩm (`ProductImage`)**: Bản ghi ảnh thuộc sản phẩm (`id`, `product_id`, `storage_path` nội bộ, `position` duy nhất ≥ 0), xuất ra API dạng `{ id, url, position }`.
- **Quyền tải lên & Chứng nhận ảnh (`UploadGrant`, `image_token`)**: Quyền tải ngắn hạn 30 phút cho đúng một đối tượng mới trên bucket riêng tư và token ký ràng buộc phạm vi gắn ảnh.

## Tiêu chí thành công đo được *(bắt buộc)*

### Kết quả đo lường được

- **SC-001 (Vòng đời sản phẩm & cô lập Seller · `TC-PROD-01`, `TC-AUTH-06`):** 100% ca tạo bản nháp, gắn ảnh, kích hoạt `active`, hiển thị ngay trên catalog công khai, ẩn `hidden`, cô lập chéo shop Seller A/B (`404`), từ chối Buyer/Admin (`403`) và bảo toàn `moderation_hidden_at` đạt kết quả chính xác.
- **SC-002 (An toàn lưu trữ riêng tư theo đối tượng · `T020`, `BF-AC-06`):** 100% ca kiểm thử quyền Storage (đúng/sai đối tượng, chéo shop, chéo sản phẩm, MIME giả mạo byte, quá 5 MB, chưa tải tệp, hết hạn 30 phút, cấm ghi đè, lỗi Storage `503 MEDIA_UNAVAILABLE`, ngừng cấp link mới sau khi ẩn) đạt yêu cầu với 0 rò rỉ `storage_path`.
- **SC-003 (An toàn cạnh tranh tồn kho 2 kết nối · `DB-CONC-02`, `DB-CONC-05`):** 100% ca đua 2 kết nối Checkout vs Seller chỉnh tồn (trả `409 STOCK_CHANGED` khi tồn cũ lệch) và kiểm cận hoàn kho `2147483647` (trả `409 STOCK_LIMIT_EXCEEDED` khi vượt cận, hủy đơn thành công không tràn khi hợp lệ) đạt trên PostgreSQL 17.12 thật.
- **SC-004 (Tích hợp Gateway & 0 hồi quy):** Cả 4 tuyến Seller Products hoạt động qua `api-v1-private` (tổng 29/38 tuyến P0) và 100% toàn bộ 7 bộ kiểm thử hiện có (Admin, Identity/Gateway, Public Catalog, Orders, Checkout, Addresses, Cart) không hồi quy.

## Giả định & Ranh giới phạm vi

- **Phạm vi Backend B ONLY:** Chỉ thay đổi trong `supabase/`, `specs/`, `docs/`; không chạm `apps/` và giữ nguyên hợp đồng API v1.0 Approved.
- **Kiểm chứng Storage theo 2 lớp (`T020` vs Hosted):** Sprint 9 triển khai đầy đủ `_shared/storage.ts` (gồm cả adapter Supabase Storage thật cho runtime lẫn adapter bộ nhớ/fixture cho kiểm thử cục bộ `T020` trên PostgreSQL 17.12 + Deno 2.9.8), cùng migration SQL bucket riêng tư tham chiếu; việc tạo bucket/chạy `hosted/storage_test.ts` trên **Hosted Supabase Cloud** giữ trạng thái **NOT VERIFIED** tới khi có cổng phê duyệt Cloud riêng.
- **Rate limit 10 lượt upload/60s:** Giao diện cấu hình giới hạn tần suất nằm ngoài lớp SQL/RLS và sẽ được gắn đồng bộ cùng lớp Rate Limit dùng chung ở pha vận hành/Edge (được ghi rõ trong giả định để không lẫn phạm vi).
