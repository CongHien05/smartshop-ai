# SMARTSHOP AI — THIẾT KẾ API VÀ SƠ ĐỒ TUẦN TỰ

**Phiên bản 1.0 · Approved · Giai đoạn 2.3 · MVP Mức 2**

**Ngày phê duyệt của nhóm** — 24/11/2026.

## 1. Tổng quan

Web Next.js và Mobile React Native/Expo dùng chung hợp đồng nghiệp vụ. Web có thể chuyển tiếp yêu cầu từ lớp server Next.js. Android hỗ trợ Customer và Seller theo SRS, Admin thao tác trên Web. iOS dùng chung mã Expo và ghi kết quả kiểm chứng riêng.

| Loại | Đường gọi và trách nhiệm |
| --- | --- |
| A · Xác thực | Web và Mobile dùng Supabase Auth SDK cho email/mật khẩu, phiên và khôi phục mật khẩu. |
| B · API nghiệp vụ | Edge Functions kiểm tra dữ liệu, quyền và trạng thái nghiệp vụ. Driver PostgreSQL dùng Supavisor transaction mode, role `app_runtime` và ngữ cảnh cục bộ theo giao dịch. Schema `app` nằm ngoài Data API. |
| C · Giao dịch nội bộ | Hàm PostgreSQL được cấp quyền giới hạn xử lý duyệt Seller, cập nhật tồn, hoàn tất checkout, chuyển trạng thái đơn, gắn video và ghi nhật ký liên quan. Client chỉ gọi API nghiệp vụ. |
| D · Storage | Client tải và phát trực tiếp với quyền ngắn hạn cho từng đối tượng. Edge kiểm tra chủ sở hữu, cấp quyền và xác minh tệp trước khi dữ liệu được công khai. |

Nguồn yêu cầu Giai đoạn 1 và bộ thiết kế Giai đoạn 2 đã được phê duyệt. [SRS 1.1](../SRS-SmartShop-AI-v1.1.md) · [Hiến chương](../../.specify/memory/constitution.md) · [ADR-001](../decisions/ADR-001-mvp-scope.md) · [Kiến trúc hệ thống](../architecture/SYSTEM-ARCHITECTURE-v1.0.md) · [Thiết kế dữ liệu](../database/DATABASE-DESIGN-v1.0.md)

## 2. Quy ước API

- **Đường dẫn.** Bảng dùng đường dẫn tương đối dưới tiền tố logic `/api/v1`. Web proxy và Edge triển khai cùng hợp đồng. UUID trong path sai định dạng trả `400 VALIDATION_ERROR`. ID đúng định dạng nhưng không có hoặc ngoài phạm vi sở hữu trả `404 NOT_FOUND`.
- **JSON.** Request ghi dùng `application/json`, tên trường `snake_case`. Phản hồi thành công có `data`. `204` không có body. PATCH chỉ sửa trường được gửi và cho phép sửa. Giá dùng chuỗi số nguyên VND từ `0` đến `9223372036854775807`, số lượng dùng số nguyên PostgreSQL `integer`. Timestamp dùng RFC 3339 UTC. Tổng tiền do server tính bằng số chính xác, kiểm tra cận trước khi lưu.
- **Danh sách.** Tham số chung `cursor` đục, `limit` mặc định 20 và tối đa 50. `Page<T>` là `data.items: T[]`, `data.next_cursor: string hoặc null`. Cursor gắn bộ lọc và cặp giá trị sắp xếp, có ID để phân định. Đơn, sản phẩm và feed dùng thời gian giảm dần rồi ID, danh mục dùng tên rồi ID. Trang rỗng trả `items: []`.
- **Validation.** Từ chối trường lạ, UUID sai định dạng, enum ngoài tập giá trị và danh sách sai kiểu. Kiểm tra kích thước trước khi đọc hoặc xử lý. Giới hạn cụ thể được cấu hình đồng nhất theo môi trường.
- **Trạng thái và log.** Client phân nhánh theo HTTP và `error.code`, hiển thị tiếng Việt. Mọi phản hồi nghiệp vụ có `X-Request-Id`, lỗi lặp giữ mã lỗi nghiệp vụ và có mã yêu cầu mới. Đặt `Cache-Control: no-store` cho phiên, dữ liệu cá nhân, phản hồi chứa URL ký và mọi phản hồi checkout. Log bỏ token, khóa, URL ký, địa chỉ và câu hỏi thô.

### 2.1. Ánh xạ triển khai đề xuất

| Điểm gọi | Ánh xạ |
| --- | --- |
| Web Next.js | Trình duyệt gọi cùng origin `/api/v1/<resource>`. Route Handler Next.js làm proxy đến đúng Edge Function theo cặp method và path trong mục 4. |
| Expo Android/iOS | Adapter dùng cùng bảng route và gọi trực tiếp `<SUPABASE_URL>/functions/v1/<function>/<resource>`. `EXPO_PUBLIC_SUPABASE_URL` chỉ chứa URL dự án theo môi trường. |
| Edge công khai | `<function> = api-v1-public`. Chỉ nhận 7 route PUB ở mục 4, ví dụ `GET /api/v1/products` ánh xạ sang `GET /functions/v1/api-v1-public/products`. Tắt `verify_jwt` cho function này, kiểm tra đúng method và quyền đọc công khai trong handler. |
| Edge yêu cầu đăng nhập | `<function> = api-v1-private`. Nhận các route U, C, S và A, ví dụ `POST /api/v1/checkout` ánh xạ sang `POST /functions/v1/api-v1-private/checkout`. Bật `verify_jwt`, tiếp tục xác minh danh tính và quyền nghiệp vụ tại Edge theo mục 3. |

Thay tiền tố `/api/v1` đúng một lần và giữ method, query, tham số path và body. Cả Web và Expo dùng khóa công khai trong header `apikey`. Với route bảo vệ, Expo gửi access token trong `Authorization`. Proxy Web lấy access token từ phiên server, kiểm tra CSRF khi dùng cookie cho thao tác ghi và chỉ chuyển JWT người dùng. Các route công khai chạy với ngữ cảnh Guest trên cả hai client. Auth SDK và URL Storage có chữ ký đi thẳng đến dịch vụ tương ứng.

Proxy chỉ chuyển tiếp tới origin Supabase đã cấu hình và các route được liệt kê. Chuyển `Content-Type` và `Idempotency-Key` khi có, trả nguyên status, body nghiệp vụ, `Retry-After`, `X-Request-Id` và chính sách cache từ Edge. Proxy không cache hay tự gửi lại checkout. Khi mất phản hồi upstream, áp dụng quy tắc chưa biết kết quả ở mục 7. Web và Expo dùng chung schema, bộ mã lỗi và quy tắc retry.
[Tài liệu định tuyến Edge Functions](https://supabase.com/docs/guides/functions/routing) · [Header xác thực Edge](https://supabase.com/docs/guides/functions/auth-headers) · [Route Handler làm proxy trong Next.js](https://nextjs.org/docs/app/guides/backend-for-frontend) · [Cấu hình môi trường Expo](https://docs.expo.dev/guides/environment-variables/)

## 3. Xác thực và phân quyền

**Ký hiệu trong bảng.** **PUB** là mọi người được đọc dữ liệu công khai, gồm Guest. **U** là người dùng đã xác thực, gồm Customer, Seller, Admin. **C** là Customer hoặc Seller dùng quyền mua. **S** là Seller và chỉ thao tác trong cửa hàng của mình. **A** là Admin qua từng quyền P0. Web và Mobile gửi JWT người dùng qua `Authorization: Bearer` khi gọi Edge có bảo vệ. Nếu lớp Web dùng cookie, cookie bảo mật và kiểm tra CSRF cho yêu cầu thay đổi dữ liệu ở lớp Web.

Edge xác minh JWT đúng dự án và còn hiệu lực, lấy UUID từ `sub`, kiểm tra `user_roles`, chủ tài nguyên và trường được phép. Role PostgreSQL không tự nhận JWT qua driver. Edge đặt ngữ cảnh đã xác minh theo giao dịch, RLS và quyền hàm kiểm tra tiếp ở lớp dữ liệu. `app_runtime` không có `BYPASSRLS` hay quyền ghi trực tiếp. Hàm ghi chạy với `app_writer` hạn quyền. Khóa đặc quyền, DSN và khóa LLM do server giữ. Một lời gọi thực thi với `service_role` có thể bỏ qua RLS. [Kết nối Edge với PostgreSQL](https://supabase.com/docs/guides/functions/connect-to-postgres) · [RLS và khóa đặc quyền](https://supabase.com/docs/guides/database/postgres/row-level-security)

### Thao tác Auth SDK

| Thao tác | Request và kết quả | Kiểm tra và lỗi phía ứng dụng |
| --- | --- | --- |
| `signUp` | Email, mật khẩu. Auth trả trạng thái đăng ký và phiên nếu cấu hình cho phép. | Email hợp lệ và duy nhất do Auth bảo đảm, mật khẩu theo chính sách. Phản hồi công khai trung tính khi có thể lộ tài khoản. `AUTH_INPUT_INVALID`, `RATE_LIMITED`, `AUTH_UNAVAILABLE`. |
| `signInWithPassword` | Email, mật khẩu. Nhận phiên, sau đó gọi `GET /me`. | Sai thông tin dùng `AUTH_INVALID_CREDENTIALS`. Giới hạn tần suất và lỗi dịch vụ theo mã chung. |
| `resetPasswordForEmail` | Email và URL chuyển hướng đã cấu hình. Trả xác nhận tiếp nhận. | Đích chuyển hướng nằm trong danh sách cho phép. Phản hồi trung tính cho email bất kỳ. `AUTH_INPUT_INVALID`, `RATE_LIMITED`, `AUTH_UNAVAILABLE`. |
| Callback khôi phục và `updateUser` | Hoàn tất phiên khôi phục bằng cơ chế SDK đúng với Web/Mobile, rồi gửi mật khẩu mới. | Chỉ cập nhật với phiên khôi phục hợp lệ, token hết hạn hoặc đã dùng trả `AUTH_RECOVERY_INVALID`. |
| Làm mới phiên và `signOut` | SDK làm mới phiên. Đăng xuất xóa phiên cục bộ và yêu cầu thu hồi refresh token theo phạm vi chốt. | Nếu chưa xác nhận thu hồi, client vẫn kết thúc phiên và ghi đúng trạng thái `AUTH_REVOCATION_UNCONFIRMED`. Access token đã cấp có thể còn hiệu lực đến hạn, trừ khi nhóm duyệt cơ chế từ chối sớm. |

Mã trong bảng là mã adapter Web/Mobile ánh xạ từ SDK. Phạm vi đăng xuất đề xuất là phiên hiện tại, chờ nhóm chốt. Khởi tạo `profiles` và quyền Customer là nghiệp vụ server theo danh tính Auth đã xác minh, áp dụng idempotent cho tài khoản mua. [Xác thực bằng mật khẩu](https://supabase.com/docs/guides/auth/passwords) · [Đăng xuất Supabase Auth](https://supabase.com/docs/guides/auth/signout)

## 4. Endpoint P0

Danh sách đếm theo cặp **method + path** của Edge. Thao tác SDK, chuyển byte qua Storage và lệnh PostgreSQL nội bộ dùng phân loại ở mục 1. Mã lỗi chung ở mục 6 áp dụng cho mọi dòng. `—` nghĩa là không có input ngoài path, header hoặc query đã nêu.

### 4.1. Hồ sơ, đăng ký Seller và cửa hàng

| Method và path | Mục đích · quyền | Request → Response | Kiểm tra và lỗi riêng | Dữ liệu hoặc nghiệp vụ |
| --- | --- | --- | --- | --- |
| `GET /recommendations` | Gợi ý trên danh mục SmartShop · C | `limit?` 1–10 (mặc định 4), `context_product_id?` UUID → 200 RecommendationResult | 30 lượt/60 giây/tài khoản. Chỉ nhận danh tính từ JWT. | [Hợp đồng T016](../../specs/007-recommendation-engine/contracts/recommendations.md) |
| `GET /me` | Hồ sơ và vai trò hiện hành · U | — → 200 `Profile` | Danh tính từ phiên, khởi tạo an toàn nếu cần. | `profiles`, `user_roles` |
| `PATCH /me` | Sửa hồ sơ của mình · U | `display_name` → 200 `Profile` | Chỉ tên hợp lệ, cấm thay vai trò. | `profiles` |
| `GET /seller-applications` | Hồ sơ đăng ký gần nhất của chính mình · C | 200 `{application: SellerApplication \| null}` | Chỉ đọc hồ sơ của actor, gồm pending/approved/rejected. | `seller_applications` |
| `POST /seller-applications` | Đăng ký bán · C chưa có quyền Seller | — → 201 `SellerApplication` | Khởi tạo `pending`, một yêu cầu đang chờ. `APPLICATION_PENDING`, `ALREADY_SELLER`. | `seller_applications`, `user_roles` |
| `GET /shops/{id}` | Đọc cửa hàng · PUB | Phân trang sản phẩm → 200 `{shop, products: PageData<ProductCard>}` | Shop đủ điều kiện, chỉ sản phẩm công khai. | `shops`, `products`, `product_images` |

**Kết quả đối chiếu P0.** `FR-013`, `UC-04` yêu cầu trang cửa hàng công khai, đã có `GET /shops/{id}`. Theo `D-002`, mỗi Seller có một shop được bảo đảm trong giao dịch duyệt Seller. Quản lý sản phẩm, video và đơn của shop dùng các route Seller hiện có. SRS chưa quy định Seller tạo hoặc sửa hồ sơ shop riêng. `FR-006`, `FR-007`, `UC-02` yêu cầu lưu yêu cầu ở `pending` và xét duyệt. Customer nhận trạng thái ban đầu từ `POST /seller-applications` và có thể tải lại quyền hiện tại qua `GET /me`. Admin theo dõi và quyết định qua hai route quản trị hiện có. SRS chưa quy định màn hình Customer tra cứu lịch sử hoặc trạng thái bị từ chối. `GET /me` chỉ cho biết quyền hiện tại, không suy ra hồ sơ đang chờ hay bị từ chối. Mốc ban đầu có 38 endpoint. Sprint 15D.2 thêm một endpoint riêng tư, nâng tổng lên 39 (7 công khai, 32 riêng tư).
[SRS 1.1, bảng yêu cầu và ca sử dụng](../SRS-SmartShop-AI-v1.1.md#3-yêu-cầu-chức-năng)

### 4.2. Danh mục và sản phẩm

| Method và path | Mục đích · quyền | Request → Response | Kiểm tra và lỗi riêng | Dữ liệu hoặc nghiệp vụ |
| --- | --- | --- | --- | --- |
| `GET /categories` | Danh mục đang hoạt động · PUB | Phân trang → 200 `Page<Category>` | Chỉ danh mục công khai. | `categories` |
| `POST /admin/categories` | Tạo danh mục · A | `{name, slug}` → 201 `Category` | Danh mục active, slug ASCII duy nhất; 409 `CATEGORY_ALREADY_EXISTS`; ghi audit cùng giao dịch. | `categories`, `audit_logs` |
| `GET /products` | Tìm và lọc danh mục · PUB | `q?, category_id?, min_price?, max_price?`, phân trang → 200 `Page<ProductCard>` | Giá min ≤ max, lọc trạng thái bán trước phân trang. | `products`, `categories`, `shops`, `product_images` |
| `GET /products/{id}` | Chi tiết công khai · PUB | — → 200 `ProductDetail` | Kiểm tra trạng thái hiện tại, kể cả mở từ video/AI. | `products`, `product_images` |
| `GET /seller/products` | Danh sách để quản lý · S | `status?`, phân trang → 200 `Page<SellerProduct>` | Chỉ sản phẩm shop mình, gồm bản nháp và đã ẩn. | `shops`, `products`, `product_images` |
| `POST /seller/products` | Tạo bản nháp · S | `name, category_id, price_amount, description?, attributes?` → 201 `SellerProduct` | Shop lấy từ người gọi, danh mục hợp lệ, tồn mặc định 0. | `shops`, `categories`, `products` |
| `POST /seller/products/{id}/image-upload-session` | Cấp quyền tải ảnh · S | `content_type, size_bytes` → 201 `UploadGrant` có `image_token` | Kiểm tra chủ, giới hạn loại và cỡ. `MEDIA_INVALID`, `MEDIA_UNAVAILABLE`. | `products`, quyền Storage giới hạn theo đối tượng |
| `PATCH /seller/products/{id}` | Sửa thông tin, ảnh, trạng thái bán hoặc tồn · S | `ProductPatch` → 200 `SellerProduct` | Kiểm tra giá, ảnh đã xác minh, tồn kỳ vọng và cận hoàn kho. `STOCK_CHANGED`, `STOCK_LIMIT_EXCEEDED`, `PRODUCT_NOT_READY`, `MEDIA_INVALID`, `MEDIA_UNAVAILABLE`. | `products`, `product_images`, kiểm tra `orders` và `order_items` |

### 4.3. Giỏ và địa chỉ

| Method và path | Mục đích · quyền | Request → Response | Kiểm tra và lỗi riêng | Dữ liệu hoặc nghiệp vụ |
| --- | --- | --- | --- | --- |
| `GET /cart` | Giỏ đa Seller · C | — → 200 `Cart` | Chỉ giỏ của mình, dòng hết hàng hoặc bị ẩn vẫn nhận diện để sửa/xóa. | `carts`, `cart_items`, `products` |
| `PUT /cart` | Đặt số lượng tuyệt đối cho một sản phẩm · C | `product_id, quantity` → 200 `Cart` | 0 xóa dòng và được lặp an toàn, >0 thêm/sửa sản phẩm đang bán. `PRODUCT_UNAVAILABLE`. | `carts`, `cart_items`, khóa giỏ trước khi ghi |
| `GET /addresses` | Liệt kê địa chỉ của mình · C | Phân trang → 200 `Page<Address>` | Scope theo Customer, bảo vệ dữ liệu nhận hàng. | `addresses` |
| `POST /addresses` | Thêm địa chỉ · C | `AddressInput` → 201 `Address` | Kiểm tra trường bắt buộc và số điện thoại. | `addresses` |
| `PATCH /addresses/{id}` | Sửa địa chỉ của mình · C | Các trường `AddressInput` được sửa → 200 `Address` | Kiểm tra chủ, giữ nguyên snapshot của đơn cũ. | `addresses` |

### 4.4. Checkout và đơn

| Method và path | Mục đích · quyền | Request → Response | Kiểm tra và lỗi riêng | Dữ liệu hoặc nghiệp vụ |
| --- | --- | --- | --- | --- |
| `POST /checkout/quote` | Báo lại giá và cấp xác nhận · C | `cart_item_ids, address_id, payment_method` → 200 `CheckoutQuote` | Một shop, đúng chủ, dòng còn bán và đủ tồn tại lúc báo. `CART_SELECTION_INVALID`, `MULTIPLE_SELLERS`, `PRODUCT_UNAVAILABLE`, `INSUFFICIENT_STOCK`, `ORDER_TOTAL_OUT_OF_RANGE`. | `carts`, `cart_items`, `addresses`, `products` |
| `POST /checkout` | Xác nhận tạo một đơn · C | `Idempotency-Key`, `CheckoutRequest` → 200 kết quả hoặc 202 đang xử lý | Xác minh lại dưới khóa, áp dụng mã lỗi ở mục 7. | `checkout_requests`, `orders`, `order_items`, cập nhật kho và giỏ nguyên tử |
| `GET /orders` | Lịch sử mua · C | `status?`, phân trang → 200 `Page<OrderSummary>` | Chỉ đơn mình mua. | `orders` |
| `GET /orders/{id}` | Chi tiết đơn mua · C | — → 200 `OrderDetail` | Chủ đơn, trả snapshot theo quyền. | `orders`, `order_items` |
| `PATCH /orders/{id}/cancel` | Hủy và hoàn kho · C | — → 200 `{order_id, status}` | Chỉ chủ từ `pending`, hủy lặp trả `cancelled`. `ORDER_STATE_CONFLICT`. | Khóa đơn, hoàn tồn từ `order_items`, chuyển trạng thái nguyên tử |
| `GET /seller/orders` | Danh sách cần xử lý · S | `status?`, phân trang → 200 `Page<OrderSummary>` | Chỉ đơn của shop mình. | `orders`, `shops` |
| `GET /seller/orders/{id}` | Chi tiết cần xử lý · S | — → 200 `OrderDetail` | Chỉ shop mình, trường nhận hàng tối thiểu cho xử lý đơn. | `orders`, `order_items` |
| `PATCH /seller/orders/{id}` | Chuyển tiến trạng thái · S | `status` → 200 `{order_id, status}` | Chỉ bước kế tiếp `confirmed`, `shipping`, `delivered`. Nếu đã ở đúng đích thì trả trạng thái hiện tại. `ORDER_STATE_CONFLICT`. | Khóa hàng `orders`, cạnh tranh với lệnh hủy |

### 4.5. Video, AI và quản trị

| Method và path | Mục đích · quyền | Request → Response | Kiểm tra và lỗi riêng | Dữ liệu hoặc nghiệp vụ |
| --- | --- | --- | --- | --- |
| `POST /seller/videos/upload-session` | Cấp quyền tải · S | `content_type, size_bytes` → 201 `{video_id, upload: UploadGrant}` | Loại, cỡ, hạn tải và shop có sản phẩm đang hoạt động. `PRODUCT_LINK_INVALID`, `MEDIA_INVALID`, `MEDIA_UNAVAILABLE`. | `videos` trạng thái `pending`, Storage |
| `POST /seller/videos` | Hoàn tất tải và xác minh · S | `video_id` → 200 `SellerVideo` | Đúng chủ, tệp tồn tại, metadata thực hợp lệ. `UPLOAD_INCOMPLETE`, `UPLOAD_EXPIRED`, `MEDIA_INVALID`, `MEDIA_UNAVAILABLE`. | `videos`, Storage |
| `GET /seller/videos` | Danh sách để quản lý · S | Phân trang → 200 `Page<SellerVideo>` | Chỉ video chưa xóa của shop mình. | `videos`, `video_products` |
| `PATCH /seller/videos/{id}` | Sửa mô tả, liên kết, công khai hoặc ẩn · S | `caption?, product_ids?, is_public?` → 200 `SellerVideo` | Kiểm tra cùng shop, đang bán, video đủ điều kiện công khai. `VIDEO_NOT_READY`, `PRODUCT_LINK_INVALID`. | `videos`, `video_products`, `products` |
| `DELETE /seller/videos/{id}` | Xóa mềm · S | — → 204 | Kiểm tra chủ, lặp khi đã xóa trả 204. Ngừng cấp link. | `videos`, dọn Storage theo chính sách |
| `GET /videos/feed` | Feed cuộn dọc · PUB | Phân trang → 200 `Page<VideoCard>` | Chỉ video công khai, sẵn sàng, chưa ẩn hoặc xóa. | `videos`, `shops` |
| `GET /videos/{id}/playback` | Link phát có thời hạn · PUB | — → 200 `{url, expires_at}` | Kiểm tra trạng thái ngay khi cấp. `MEDIA_UNAVAILABLE`. | `videos`, Storage |
| `GET /videos/{id}/products` | Sản phẩm gắn trên video · PUB | Phân trang → 200 `Page<ProductCard>` | Video còn công khai, sản phẩm đang bán thuộc shop. | `video_products`, `products`, `videos` |
| `POST /ai/chat` | Tư vấn bằng tiếng Việt · C | `question` → 200 `AiAnswer` | Giới hạn câu hỏi, lọc catalog và xác minh đề xuất. `RATE_LIMITED`, `AI_UNAVAILABLE`, `AI_TIMEOUT`. | `products`, `categories`, LLM qua Edge |
| `GET /admin/seller-applications` | Hàng đợi xét duyệt · A | `status?`, phân trang → 200 `Page<SellerApplication>` | Chỉ trường cần cho quyết định. | `seller_applications`, `profiles` |
| `PATCH /admin/seller-applications/{id}` | Duyệt hoặc từ chối · A | `decision: approved hoặc rejected` → 200 `SellerApplication` | Chỉ quyết định trên `pending`. Lặp cùng quyết định trả trạng thái hiện tại. `APPLICATION_STATE_CONFLICT`. | Giao dịch quyền Seller, shop và `audit_logs` |
| `GET /admin/users` | Danh sách tài khoản · A | Phân trang → 200 `Page<AdminUserSummary>` | Dùng danh sách trường cho phép, cấm trả thông tin phiên. | `profiles`, `user_roles` |
| `PATCH /admin/content/{id}/visibility` | Ẩn nội dung · A | `resource_type: product hoặc video, visible: false` → 200 `{id, resource_type, visible}` | Kiểm tra loại và ID. Lần ẩn đầu ghi audit cùng giao dịch. | `products` hoặc `videos`, `audit_logs` |
| `GET /admin/orders` | Giám sát đơn · A | `status?, shop_id?`, phân trang → 200 `Page<OrderSummary>` | Chỉ trường giám sát, loại thông tin nhận hàng. | `orders`, `shops` |

**P1 ngoài phạm vi triển khai hiện tại** gồm tương tác video, lịch sử hội thoại và bảng thống kê Admin (`FR-028`, `FR-029`, `FR-035`, `FR-039`).

## 5. Request và response schemas quan trọng

Dưới đây là kiểu của đối tượng trong `data` hoặc request theo bảng endpoint. Trường có `?` được bỏ qua nếu không cần. Trường nullable được ghi rõ. Mọi trường tiền có kiểu chuỗi VND.

| Kiểu | Trường và quy tắc |
| --- | --- |
| `Profile` | `id`, `display_name` (chuỗi hoặc null), `roles` (tập `customer`, `seller`, `admin`). |
| `SellerApplication` | `id, customer_id, status, created_at, reviewed_at`. `reviewed_at` có thể null. |
| `Shop`, `Category` | Shop gồm `id, name`. Danh mục gồm `id, name, slug`. |
| `ProductCard`, `ProductDetail` | Thẻ gồm `id, shop_id, category_id, name, price_amount, thumbnail_url` (chuỗi hoặc null), `in_stock` (boolean). Chi tiết thêm `description` (chuỗi hoặc null), `attributes` (đối tượng JSON), `images[]` gồm `id, url, position`. |
| `SellerProduct`, `ProductPatch` | Seller đọc dữ liệu danh mục, `stock_quantity`, `status` và `moderation_hidden`. Patch nhận `name?, category_id?, price_amount?, description?, attributes?, status?, stock_quantity?, expected_stock_quantity?, images?`. Trạng thái Seller được đặt là `draft`, `active` hoặc `hidden`. Stock và stock kỳ vọng phải đi cùng nhau. `images` nếu có là danh sách ảnh hoàn chỉnh theo thứ tự. Mỗi phần tử có `position` và đúng một trong `image_id` của sản phẩm hoặc `image_token` đã cấp. |
| `Cart` | `items[]` gồm `id, product_id, shop_id, quantity, availability` và `product` là `ProductCard` hoặc null khi không còn công khai. `availability` là `available`, `out_of_stock` hoặc `unavailable`. |
| `AddressInput`, `Address` | `recipient_name, recipient_phone, address_text`. Response thêm `id`. Phone là chuỗi. |
| `OrderSummary`, `OrderDetail` | Tóm tắt gồm `id, shop_id, status, payment_method, total_amount, currency, created_at`. Chi tiết thêm `items[]` gồm `product_id, product_name, unit_price, quantity`, cùng `shipping` theo `AddressInput` trong phạm vi được cấp. Danh sách Admin dùng trường tóm tắt, bỏ `shipping`. |
| `UploadGrant` | `transport, upload_url, upload_token, expires_at`. `transport` đề xuất là `signed_upload` hoặc `tus`. `upload_token` dùng riêng với Storage, `image_token` nếu có chỉ dùng để gắn ảnh qua API. |
| `SellerVideo`, `VideoCard` | Seller đọc `id, caption, upload_status, is_public, moderation_hidden, product_ids[], duration_ms`, trong đó `caption` và `duration_ms` có thể null. Thẻ công khai chỉ có `id, caption, duration_ms, published_at, shop_id`. |
| `AdminUserSummary` | Đề xuất `id, display_name, roles, created_at`. Danh sách trường cuối cùng chờ nhóm duyệt. |

### Ví dụ JSON của checkout

**Báo giá** `200` từ `POST /checkout/quote`. Tiền và số lượng là dữ liệu backend xác nhận. `quote_token` là chuỗi đục có chữ ký, được rút gọn trong ví dụ.

```json
{
  "data": {
    "shop_id": "10000000-0000-4000-8000-000000000001",
    "items": [
      {
        "cart_item_id": "20000000-0000-4000-8000-000000000001",
        "product_name": "Áo thun",
        "quantity": 2,
        "unit_price": "125000"
      }
    ],
    "total_amount": "250000",
    "currency": "VND",
    "quote_token": "<opaque-signed-token>",
    "expires_at": "2026-11-24T09:05:00Z"
  }
}
```

**Request xác nhận** `POST /checkout`. Header `Idempotency-Key: 30000000-0000-4000-8000-000000000001`. Request báo giá dùng cùng ba trường đầu, bỏ `quote_token`.

```json
{
  "cart_item_ids": ["20000000-0000-4000-8000-000000000001"],
  "address_id": "40000000-0000-4000-8000-000000000001",
  "payment_method": "demo_cod",
  "quote_token": "<opaque-signed-token>"
}
```

**Kết quả đã ghi** `200`, dùng cho lần thành công đầu và lần gửi lại. Web và Mobile lấy trạng thái mới nhất từ `GET /orders/{id}`.

```json
{
  "data": {
    "state": "succeeded",
    "order_id": "50000000-0000-4000-8000-000000000001"
  }
}
```

**Đang xử lý** `202` với `Retry-After: 2` là ví dụ theo giây. Client gửi lại đúng request và khóa sau thời gian chờ.

```json
{
  "data": {
    "state": "processing"
  }
}
```

## 6. Chuẩn lỗi

Lỗi trả từ trình xử lý nghiệp vụ Edge dùng cùng cấu trúc. Proxy hoặc client chuẩn hóa lỗi gateway và lỗi mạng khi không nhận được JSON nghiệp vụ. Mất phản hồi checkout áp dụng mục 7. `request_id` trùng `X-Request-Id`. `message` là thông báo tiếng Việt cho người dùng. Client phân nhánh theo `code`. Chi tiết lỗi nội bộ chỉ ở log đã lọc.

```json
{
  "error": {
    "code": "PRICE_CHANGED",
    "message": "Giá đã thay đổi. Vui lòng kiểm tra và xác nhận lại.",
    "request_id": "60000000-0000-4000-8000-000000000001"
  }
}
```

| HTTP | Mã ổn định | Ý nghĩa hoặc cách xử lý |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR`, `IDEMPOTENCY_KEY_INVALID` | Sai cấu trúc, trường hoặc thiếu khóa UUID. Sửa request. |
| 401 | `UNAUTHENTICATED` | Thiếu JWT hợp lệ cho điểm vào bảo vệ. Làm mới phiên nếu được. |
| 403 | `FORBIDDEN` | Có phiên nhưng thiếu quyền cho loại thao tác. |
| 404 | `NOT_FOUND` | Không tồn tại hoặc tài nguyên nằm ngoài phạm vi thấy được. |
| 409 | `APPLICATION_PENDING`, `ALREADY_SELLER`, `APPLICATION_STATE_CONFLICT`, `ORDER_STATE_CONFLICT` | Trạng thái Seller hoặc đơn không còn phù hợp. Tải lại dữ liệu. |
| 409 | `STOCK_CHANGED`, `STOCK_LIMIT_EXCEEDED`, `PRODUCT_NOT_READY`, `PRODUCT_UNAVAILABLE`, `INSUFFICIENT_STOCK` | Tồn, trạng thái bán hoặc điều kiện công khai đã đổi. |
| 409 | `PRICE_CHANGED`, `CART_CHANGED`, `QUOTE_EXPIRED`, `IDEMPOTENCY_CONFLICT` | Báo giá hoặc giỏ đã đổi, báo giá hết hạn, hoặc cùng khóa khác nội dung. Xử lý theo mục 7. |
| 409 | `UPLOAD_INCOMPLETE`, `VIDEO_NOT_READY` | Tệp chưa có hoặc video chưa đủ điều kiện công khai. |
| 410 | `IDEMPOTENCY_KEY_EXPIRED`, `UPLOAD_EXPIRED` | Hết cửa sổ trả kết quả checkout hoặc hết hạn phiên tải. |
| 413 | `PAYLOAD_TOO_LARGE` | Body vượt giới hạn của điểm vào. |
| 422 | `CART_SELECTION_INVALID`, `MULTIPLE_SELLERS`, `QUOTE_INVALID`, `ORDER_TOTAL_OUT_OF_RANGE` | Lựa chọn, dữ liệu xác nhận hoặc tổng không hợp lệ. |
| 422 | `MEDIA_INVALID`, `PRODUCT_LINK_INVALID` | Tệp không đạt kiểm tra, hoặc sản phẩm gắn không hợp lệ với cửa hàng. |
| 429 | `RATE_LIMITED` | Giới hạn tại API. Dùng `Retry-After` theo giây. |
| 503 | `SERVICE_UNAVAILABLE`, `MEDIA_UNAVAILABLE`, `AI_UNAVAILABLE`, `CHECKOUT_OUTCOME_UNKNOWN` | Phụ thuộc tạm lỗi, hoặc chưa đối soát được checkout. Checkout phải gửi lại cùng khóa. |
| 504 | `AI_TIMEOUT` | LLM vượt hạn chờ của Edge. |
| 500 | `INTERNAL_ERROR` | Lỗi bất ngờ. Dùng mã yêu cầu để tra log, checkout gửi lại cùng khóa nếu chưa biết kết quả. |

## 7. Checkout API chi tiết

1. **Báo giá và xác nhận.** `POST /checkout/quote` kiểm tra địa chỉ thuộc người mua và tập dòng không rỗng, không lặp, thuộc cùng cửa hàng. Client cho người mua xác nhận giá và số lượng do server trả. Token ký ngắn hạn ràng buộc Customer, dòng giỏ, shop, địa chỉ, hình thức mô phỏng, đơn giá và số lượng. Báo giá không giữ kho. Nếu giá hoặc số lượng đổi, backend trả `PRICE_CHANGED` hoặc `CART_CHANGED`. Client lấy báo giá mới và chỉ tạo khóa mới khi người mua xác nhận lại nội dung mới.
2. **Fingerprint.** Backend lấy Customer từ phiên. SHA-256 trên dữ liệu chuẩn hóa theo `hash_version`, gồm UUID dòng giỏ đã sắp thứ tự, ID địa chỉ, phương thức mô phỏng và SHA-256 của chính `quote_token` gửi lên. Lần lặp tính lại theo phiên bản đã lưu. Dấu vân tay có thể kiểm tra khi token đã hết hạn. Check cấu trúc và phiên trước khi tra khóa. Xác minh chữ ký và thời hạn báo giá khi xử lý nghiệp vụ mới.
3. **Điều phối.** UNIQUE `(customer_id, idempotency_key)` chọn một bản ghi. Giao dịch ngắn commit `processing` và fingerprint. Yêu cầu lặp thấy kết quả đã commit trước khi đọc lại giỏ hoặc kiểm tra thời hạn báo giá. Với `processing`, mở giao dịch `READ COMMITTED` và lấy khóa hàng `FOR UPDATE NOWAIT`. Nếu hàng đang khóa thì trả 202 hoặc kết quả nếu vừa hoàn tất. Khi lấy được khóa, đọc lại trạng thái. Nếu giao dịch trước rollback, cùng nội dung có thể tiếp tục dưới khóa.
4. **Ghi đơn.** Khóa giỏ, dòng giỏ, địa chỉ và sản phẩm theo thứ tự của thiết kế dữ liệu. Kiểm tra lại Seller, trạng thái bán, giá và kho dưới khóa. Tạo một đơn với một `shop_id`, ghi snapshot tên, đơn giá và số lượng, trừ đúng tồn, xóa đúng dòng giỏ đã mua và ghi kết quả trong cùng giao dịch PostgreSQL. UNIQUE `orders.checkout_request_id` bảo vệ bổ sung. Lỗi xác định trước khi ghi lưu `rejected` và mã lỗi. Lỗi giữa giao dịch rollback đơn, kho, giỏ và kết quả thành công.
5. **Timeout.** Client giữ nguyên khóa và payload khi mất mạng, nhận 202, nhận lỗi tạm thời hoặc kết quả chưa rõ. Lần gửi lại dùng chính `POST /checkout`. Backend đọc bản ghi và đơn từ PostgreSQL chính. Nếu chưa biết kết quả do kết nối gián đoạn, trả `503 CHECKOUT_OUTCOME_UNKNOWN` khi còn gửi được phản hồi. Dùng `Retry-After` nếu backend đưa ra được thời gian chờ.
6. **Hủy.** `PATCH /orders/{id}/cancel` xác minh chủ, khóa hàng đơn và chuyển từ `pending` sang `cancelled`. Chỉ giao dịch chuyển trạng thái thành công hoàn kho theo snapshot, cùng commit. Nếu hủy lặp, trả `200` với `{ "data": { "order_id": "<uuid>", "status": "cancelled" } }`. Xác nhận của Seller thắng trước thì hủy trả `409 ORDER_STATE_CONFLICT`.

| Trường hợp gửi lại `POST /checkout` | Kết quả |
| --- | --- |
| Cùng khóa, payload khác | `409 IDEMPOTENCY_CONFLICT`, kể cả khi đang chạy hoặc hết hạn. |
| Cùng khóa, đang chạy | `202 processing` hoặc kết quả vừa commit. |
| Cùng khóa, thành công còn hạn | `200 succeeded` với cùng ID đơn, kể cả nếu đơn nay đã đổi trạng thái. |
| Cùng khóa, bị từ chối còn hạn | Trả cùng HTTP và mã lỗi đã ghi. Ánh xạ HTTP từ mã lỗi ổn định, `request_id` có thể mới. |
| Cùng khóa, kết quả đã hết cửa sổ | `410 IDEMPOTENCY_KEY_EXPIRED`. Giữ bản ghi chống dùng lại và hướng người mua kiểm tra lịch sử đơn. |
| Chưa đọc được kết quả do timeout | Giữ khóa và payload. Không tự tạo lần xác nhận mới. |

Cửa sổ trả kết quả tối thiểu 24 giờ kể từ khi ghi trạng thái kết thúc. `processing` dùng khóa giao dịch, không dùng thời hạn kết quả để tiếp quản. [Thiết kế giao dịch dữ liệu](../database/DATABASE-DESIGN-v1.0.md#9-thiết-kế-giao-dịch-checkout)

### 7.1. Hướng dẫn frontend khi gửi lại checkout

Web và Expo giữ cặp khóa và nội dung đã gửi, gồm nguyên `quote_token`, theo từng lần xác nhận và tài khoản. Khi đang đối soát, tránh cho gửi thêm một lần xác nhận cho cùng giao dịch. Nếu cần tiếp tục sau khi mở lại ứng dụng, chỉ khôi phục dữ liệu đang chờ cho cùng tài khoản.

| Phản hồi hoặc tình huống | Frontend xử lý | Khóa |
| --- | --- | --- |
| Người mua xác nhận lần đầu | Khóa nút gửi và lưu cặp khóa, nội dung trước khi gọi `POST /checkout`. | Tạo UUID mới cho lần xác nhận này. |
| `200 succeeded` | Dừng gửi lại, mở đơn theo `order_id` và đọc lại giỏ từ API. | Kết thúc lần xác nhận. |
| `202 processing`, `429 RATE_LIMITED` | Hiện trạng thái đang xử lý hoặc chờ. Tôn trọng `Retry-After` và dùng khoảng chờ mục 12 nếu thiếu header. | Dùng lại đúng khóa và nội dung. |
| Timeout, mất mạng, phản hồi không hợp lệ hoặc lỗi tạm thời chưa rõ kết quả | Hiện “Chưa xác định kết quả đặt hàng”. Khi có mạng, gửi lại chính `POST /checkout` theo giới hạn mục 12. Hết lượt tự động thì giữ trạng thái chờ, cho người mua tiếp tục đối soát hoặc mở lịch sử đơn. | Dùng lại đúng khóa và nội dung. Tránh tự lấy báo giá hoặc đổi khóa khi báo giá cũ hết hạn mà kết quả vẫn chưa rõ. |
| `401 UNAUTHENTICATED` | Làm mới phiên hoặc yêu cầu đăng nhập. Chỉ tiếp tục đối soát nếu danh tính vẫn là Customer đã gửi. | Dùng lại khóa và nội dung khi cùng tài khoản. |
| `409 PRICE_CHANGED`, `CART_CHANGED`, `QUOTE_EXPIRED` đã nhận từ API | Dừng gửi lại lần cũ. Tải lại giỏ và báo giá, hiện giá, số lượng và tổng mới để người mua xác nhận. | Chỉ tạo khóa mới sau khi người mua xác nhận báo giá mới. |
| `409 IDEMPOTENCY_CONFLICT` | Dừng thử tự động. Nếu còn bản gốc, dùng nó để đối soát. Nếu thiếu bản gốc, hướng người mua kiểm tra lịch sử đơn. | Chỉ gửi lại với nội dung gốc, tránh tạo khóa mới để vượt xung đột. |
| `410 IDEMPOTENCY_KEY_EXPIRED` | Dừng gửi lại khóa hết hạn và mở lịch sử đơn. Việc chưa thấy đơn trong danh sách chưa đủ để kết luận lần trước thất bại. Khi còn nghi ngờ, yêu cầu người mua kiểm tra kết quả trước khi đặt lại. | Khóa cũ hết cửa sổ trả kết quả. Lần mua mới chỉ có khóa mới sau thao tác xác nhận riêng. |
| Từ chối nghiệp vụ đã xác định, ví dụ `INSUFFICIENT_STOCK` | Hiện nguyên nhân và để người mua điều chỉnh lựa chọn. | Lần xác nhận mới dùng báo giá và khóa mới sau khi đã xử lý nguyên nhân. |

## 8. Video API

1. **Cấp quyền tải.** `POST /seller/videos/upload-session` xác minh Seller, shop và điều kiện có ít nhất một sản phẩm đang hoạt động theo `UC-10`. Kiểm tra khai báo `content_type` và `size_bytes`, tạo video `pending` với khóa Storage mới rồi trả `video_id` và quyền tải tại mục 5. Client tải trực tiếp theo quyền được cấp. Với TUS, dùng token ký theo giao thức Storage. Ảnh sản phẩm cũng dùng quyền theo đối tượng và thêm token chứng nhận phạm vi ảnh để gắn qua API. [Tải lên có thể tiếp tục bằng TUS](https://supabase.com/docs/guides/storage/uploads/resumable-uploads)
2. **Hoàn tất.** `POST /seller/videos` nhận `video_id`, kiểm tra chủ, phiên tải và tệp đúng đối tượng. Xác minh định dạng, kích thước và thời lượng thực bằng cơ chế xác minh được chốt. Tệp chưa có trả `UPLOAD_INCOMPLETE`, tệp sai trả `MEDIA_INVALID`, đánh dấu `rejected` và giữ ngoài feed. Tệp lỗi tạm thời do Storage hoặc bộ xác minh trả `MEDIA_UNAVAILABLE` để thử hoàn tất lại. Khi đã `ready`, gửi lại hoàn tất trả bản ghi hiện tại. Storage lưu và phân phối tệp gốc. Định dạng phát và nhu cầu chuyển mã cần được xác nhận.
3. **Gắn và công khai.** `PATCH /seller/videos/{id}` nhận `product_ids` là danh sách thay thế nếu có, kiểm tra trùng lặp, cùng shop và đang bán. Kiểm tra lại khi công khai. Chỉ phát hành video `ready` có ít nhất một sản phẩm hợp lệ. Backend đặt `published_at` khi công khai lần đầu. Trạng thái ẩn của Admin độc lập với cờ Seller.
4. **Feed và phát.** `GET /videos/feed` phân trang video `ready` còn công khai. Khi bắt đầu phát, gọi `GET /videos/{id}/playback` nhận `url, expires_at`, rồi phát trực tiếp từ Storage. `GET /videos/{id}/products` chỉ trả các liên kết và sản phẩm còn công khai, dùng ID để mở chi tiết.
5. **Ẩn hoặc xóa mềm.** Seller đặt `is_public=false` hoặc gọi DELETE. Admin ẩn theo API quản trị và ghi audit. Endpoint ngừng cấp link mới, loại mục khỏi feed. Link hoặc bản cache đã cấp có thể còn hiệu lực một thời gian. [Cấp link phát riêng tư](https://supabase.com/docs/guides/storage/serving/downloads) · [Cache và URL ký](https://supabase.com/docs/guides/storage/cdn/smart-cdn)

## 9. AI API

`POST /ai/chat` nhận `{ "question": "Có áo thun dưới 300.000 đồng không?" }`. Backend kiểm tra câu hỏi không rỗng và độ dài, giới hạn theo Customer và cửa sổ thời gian dùng chung giữa các instance. Trả `429 RATE_LIMITED` khi vượt giới hạn. Chốt hạn mức trước khi triển khai.

Backend trích điều kiện tìm kiếm có cấu trúc, truy vấn có tham số để lấy sản phẩm đang bán và được phép công khai, rồi gửi tập ứng viên giới hạn cho LLM cùng câu hỏi tiếng Việt. Sau khi nhận kết quả, Edge đối chiếu ID thuộc tập đã truy xuất và đọc lại trạng thái công khai, giá, tồn và thuộc tính. Tạo trường `products` từ dữ liệu này. Chỉ hiển thị diễn giải có thể xác minh, có thể dùng câu mẫu từ dữ liệu truy vấn. LLM nằm sau Edge, dùng khóa server và hạn chờ. Không gửi khóa, địa chỉ, đơn hoặc thông tin phiên. Dữ liệu hội thoại P1 nằm ngoài hợp đồng này.

**`AiAnswer`** có `status` là `answered` hoặc `no_match`, `message` tiếng Việt và `products` là danh sách gồm `id, name, price_amount, currency, in_stock, product_path, thumbnail_url`. Giỏ và trang chi tiết luôn kiểm tra lại giá tại thời điểm sử dụng. Nếu không có ứng viên đã xác minh, trả `200 no_match` với danh sách rỗng. LLM lỗi hoặc hết quota trả `503 AI_UNAVAILABLE`, hết hạn chờ trả `504 AI_TIMEOUT`. Sau lỗi tạm thời, client cho phép thử lại. Nếu LLM trả đầu ra sai cấu trúc hoặc không thể xác minh nội dung, trả `503 AI_UNAVAILABLE`. Phản hồi dự phòng từ PostgreSQL chỉ áp dụng nếu nhóm duyệt và dữ liệu có thể xác minh.


**Ảnh AI tương thích ngược Sprint 24B**. Trả `thumbnail_url: string | null` cho từng phần tử `AiAnswer.products[]`. Sau khi Gemini trả ID và Backend xác minh lại sản phẩm công khai, giá, tồn và thuộc tính, Edge lấy ID ảnh đầu tiên từ view công khai rồi gọi dịch vụ ký ảnh catalogue hiện hữu (TTL 300 giây, kiểm lại quyền Guest và ảnh thuộc sản phẩm). Trả `null` khi ảnh không thể ký; client hiển thị fallback nếu thiếu trường, ảnh lỗi hoặc hết hạn. Không gửi ID ảnh, đường dẫn Storage hoặc URL đã ký đến Gemini, không ghi URL ký vào log. Các trường, trạng thái, lỗi và quyền cũ giữ nguyên. Với API cũ hơn, client vẫn chấp nhận response thiếu trường.

```json
{
  "data": {
    "status": "answered",
    "message": "Có áo thun giá 125.000 đồng đang còn hàng.",
    "products": [
      {
        "id": "70000000-0000-4000-8000-000000000001",
        "name": "Áo thun",
        "price_amount": "125000",
        "currency": "VND",
        "in_stock": true,
        "product_path": "/products/70000000-0000-4000-8000-000000000001",
        "thumbnail_url": null
      }
    ]
  }
}
```

## 10. Sequence Diagrams

### 10.1. Đăng nhập và kiểm tra quyền

```mermaid
sequenceDiagram
    participant C as Web hoặc Mobile
    participant A as Supabase Auth
    participant E as Edge API
    participant P as PostgreSQL
    C->>A: signInWithPassword
    A-->>C: Phiên hoặc lỗi xác thực
    C->>E: GET /me với access token
    E->>E: Xác minh JWT và lấy user ID
    E->>P: Đặt ngữ cảnh giao dịch và đọc quyền
    P-->>E: Hồ sơ và vai trò hiện hành
    E-->>C: 200 Profile hoặc lỗi quyền
```

### 10.2. Seller đăng sản phẩm

```mermaid
sequenceDiagram
    participant S as Seller
    participant E as Edge API
    participant P as PostgreSQL
    participant M as Storage
    S->>E: POST /seller/products
    E->>P: Xác minh shop và tạo bản nháp
    P-->>E: Bản nháp đã ghi
    E-->>S: 201 SellerProduct
    S->>E: Yêu cầu quyền tải ảnh của sản phẩm
    E-->>S: Quyền tải và token gắn ảnh
    S->>M: Tải ảnh theo quyền đã cấp
    S->>E: PATCH sản phẩm với ảnh và trạng thái active
    E->>M: Xác minh ảnh
    E->>P: Ghi ảnh và trạng thái trong giao dịch
    E-->>S: 200 SellerProduct
```

### 10.3. Seller tải video và gắn sản phẩm

```mermaid
sequenceDiagram
    participant S as Seller
    participant E as Edge API
    participant P as PostgreSQL
    participant M as Storage
    S->>E: POST /seller/videos/upload-session
    E->>P: Kiểm tra shop có sản phẩm hoạt động rồi tạo video pending
    E-->>S: ID video và quyền tải
    S->>M: Tải video tới đối tượng được cấp
    S->>E: POST /seller/videos với ID
    E->>M: Đọc tệp để xác minh metadata
    E->>P: Ghi ready nếu hợp lệ
    E-->>S: Trạng thái đã xác minh
    S->>E: PATCH video với product_ids và is_public
    E->>P: Kiểm tra cùng shop, gắn và công khai
    E-->>S: 200 SellerVideo
```

### 10.4. Checkout thành công

```mermaid
sequenceDiagram
    participant C as Customer
    participant E as Edge API
    participant P as PostgreSQL
    C->>E: POST /checkout/quote
    E->>P: Đọc các dòng được chọn và giá
    E-->>C: Giá và quote token
    C->>E: POST /checkout với khóa K sau xác nhận
    E->>P: Commit fingerprint và trạng thái processing
    E->>P: Khóa yêu cầu, giỏ, địa chỉ và sản phẩm
    P->>P: Ghi đơn và snapshot, trừ kho, xóa dòng đã mua, ghi kết quả
    P-->>E: Commit cùng ID đơn
    E-->>C: 200 succeeded với ID đơn
```

### 10.5. Checkout timeout và gửi lại

```mermaid
sequenceDiagram
    participant C as Customer
    participant E as Edge API
    participant P as PostgreSQL
    C->>E: POST /checkout với khóa K
    E->>P: Đăng ký khóa và xử lý
    Note over C,E: Client mất kết nối trước khi nhận phản hồi
    C->>E: Gửi lại cùng khóa K và payload
    E->>P: Đối soát trạng thái trên PostgreSQL chính
    alt Kết quả thành công đã commit
        P-->>E: ID đơn đã ghi
        E-->>C: 200 cùng ID đơn
    else Hàng yêu cầu còn bị khóa
        E-->>C: 202 với Retry-After
    else Rollback và khóa đã được giải phóng
        E->>P: Lấy khóa và kiểm tra lại trước khi ghi
        P-->>E: Kết quả giao dịch mới
        E-->>C: Trả kết quả cho cùng khóa K
    end
```

### 10.6. Hai Customer tranh hàng tồn thấp

```mermaid
sequenceDiagram
    participant A as Customer A
    participant B as Customer B
    participant E as Edge API
    participant P as PostgreSQL
    Note over A,B: Cùng chọn sản phẩm còn một đơn vị
    A->>E: Xác nhận với khóa A
    E->>P: Giao dịch A khóa sản phẩm và thấy tồn 1
    B->>E: Xác nhận với khóa B
    E->>P: Giao dịch B chờ khóa cùng sản phẩm
    P->>P: A tạo đơn, trừ kho và commit
    E-->>A: 200 succeeded
    P->>P: B đọc lại tồn 0, ghi rejected
    E-->>B: 409 INSUFFICIENT_STOCK
```

### 10.7. Hủy đơn và hoàn kho

```mermaid
sequenceDiagram
    participant C as Customer
    participant E as Edge API
    participant P as PostgreSQL
    C->>E: PATCH /orders/{id}/cancel
    E->>P: Kiểm tra chủ và khóa hàng đơn
    alt Đơn còn pending
        P->>P: Khóa sản phẩm, hoàn theo snapshot và đổi sang cancelled
        P-->>E: Commit
        E-->>C: 200 cancelled
    else Đã cancelled
        E-->>C: 200 cancelled, kho giữ nguyên
    else Seller đã xác nhận trước
        E-->>C: 409 ORDER_STATE_CONFLICT
    end
```

### 10.8. AI tư vấn sản phẩm

```mermaid
sequenceDiagram
    participant C as Customer
    participant E as Edge API
    participant P as PostgreSQL
    participant L as LLM
    C->>E: POST /ai/chat với câu hỏi tiếng Việt
    E->>E: Xác thực, kiểm tra hạn mức và phân tích nhu cầu
    E->>P: Truy xuất sản phẩm công khai đang bán
    P-->>E: Tập ứng viên
    alt Có ứng viên
        E->>L: Gửi câu hỏi và dữ liệu tối thiểu
        L-->>E: Đề xuất có cấu trúc
        E->>P: Xác minh lại ID, giá và trạng thái
        E-->>C: Kết quả đã xác minh hoặc lỗi dịch vụ
    else Rỗng
        E-->>C: 200 no_match
    end
```

## 11. Ma trận truy vết yêu cầu

| Nhóm | FR, UC | NFR và bằng chứng liên quan |
| --- | --- | --- |
| Auth SDK, hồ sơ, quyền | FR-001, FR-002, FR-003, FR-004, FR-005 · UC-01 | NFR-004, NFR-005, NFR-014 · TC-AUTH-01 đến TC-AUTH-08 |
| Seller, cửa hàng, danh mục | FR-006, FR-007, FR-008, FR-009, FR-010, FR-011, FR-012, FR-013 · UC-02, UC-03, UC-04 | NFR-002, NFR-004, NFR-012 · TC-PROD-01, TC-ADMIN-02 |
| Giỏ, địa chỉ và đơn | FR-014, FR-015, FR-016, FR-017, FR-018, FR-019, FR-020, FR-021 · UC-05, UC-06, UC-07, UC-08 | NFR-004, NFR-006, NFR-008, NFR-014 · TC-ORDER-01 đến TC-ORDER-08 |
| Video | FR-022, FR-023, FR-024, FR-025, FR-026, FR-027 · UC-09, UC-10 | NFR-003, NFR-004, NFR-013 · TC-VIDEO-01, TC-VIDEO-02 |
| AI | FR-030, FR-031, FR-032, FR-033, FR-034 · UC-12 | NFR-005, NFR-007, NFR-008 · TC-AI-01, TC-AI-02. Đánh giá ít nhất 30 truy vấn và kiểm tra mọi ID thuộc tập truy xuất. |
| Admin | FR-036, FR-037, FR-038 · UC-14, UC-15 | NFR-004, NFR-012, NFR-014 · TC-ADMIN-01, TC-ADMIN-02 |
| Hợp đồng đa nền tảng | Các luồng P0 theo phân bổ SRS | NFR-001, NFR-010, NFR-011 · TC-PLAT-01, TC-PLAT-02. Ghi riêng kết quả iOS. |

## 12. Vấn đề còn mở

### 12.1. Cấu hình mặc định đề xuất

Các giá trị dưới đây dùng làm mốc thử cho MVP. Trạng thái **Chưa kiểm chứng** nghĩa là chưa đo trên môi trường SmartShop AI. Giới hạn tính theo byte dùng đơn vị MB thập phân.

| Nhóm | Mặc định đề xuất | Kiểm chứng cần làm |
| --- | --- | --- |
| Media · Video | MP4 với H.264/AAC, tối đa 60 giây và 50.000.000 byte theo hướng `D-005`. Ưu tiên TUS trên 6 MB hoặc khi mạng thiếu ổn định. | **Chưa kiểm chứng.** Đối chiếu giới hạn bucket và thử tải, xác minh định dạng, phát trên Web/Android/iOS theo thiết bị được cấp. |
| Media · Ảnh | JPEG hoặc PNG, tối đa 5.000.000 byte mỗi ảnh. | **Chưa kiểm chứng.** Thử tệp sai định dạng, ngưỡng dung lượng và ảnh hiển thị trên client. |
| Media · Hạn upload và phát | Phiên upload nghiệp vụ 30 phút, link phát ký 5 phút. Hạn upload của API là mốc chấp nhận hoàn tất hoặc gắn tệp. Token Storage mặc định có thể còn hiệu lực lâu hơn, nên tệp tải muộn vẫn nằm riêng tư và được xử lý theo chính sách dọn. | **Chưa kiểm chứng.** Thử hết hạn, tua, làm mới link và tác động của cache sau khi ẩn. |
| AI · Ngân sách và timeout | Câu hỏi tối đa 1.000 ký tự, tối đa 10 sản phẩm đưa vào ngữ cảnh LLM, tối đa 500 token đầu ra, ngân sách chờ LLM 8 giây cho toàn bộ lượt gọi nhà cung cấp. | **Chưa kiểm chứng.** Đo chất lượng tiếng Việt, chi phí, trường hợp rỗng và ánh xạ `504 AI_TIMEOUT`. |
| Timeout nghiệp vụ | Mỗi lần gọi có hạn xử lý Edge 12 giây, hạn đợi upstream ở proxy Web 14 giây, hạn đợi client Web/Expo 16 giây. PostgreSQL đề xuất chờ pool tối đa 2 giây, `lock_timeout` 1 giây, `statement_timeout` 4 giây và `idle_in_transaction_session_timeout` 5 giây. Truyền phần ngân sách còn lại qua các bước. Tải và phát trực tiếp qua Storage theo timeout của transport riêng. | **Chưa kiểm chứng.** Đo cold start, xác minh media và chờ DB. Hết hạn chờ không chứng minh giao dịch đã rollback. |
| Rate limit nghiệp vụ | Cửa sổ 60 giây. AI 6 lượt mỗi Customer, xác nhận checkout 30 lượt mỗi Customer kể cả đối soát, cấp quyền tải ảnh và video 10 lượt cộng gộp mỗi Seller. Dùng UUID xác minh và bộ đếm dùng chung giữa các instance tại Edge. Khi vượt giới hạn, trả `429` kèm `Retry-After` trước khi chạy nghiệp vụ. | **Chưa kiểm chứng.** Chốt bộ đếm, thử cùng tài khoản trên nhiều instance và đo ảnh hưởng tới retry. |
| Checkout · Thời hạn và gửi lại | Báo giá 5 phút. Trả lại kết quả đã ghi tối thiểu 24 giờ theo thiết kế dữ liệu. Gửi lại tự động tối đa 3 lần liên tiếp, chờ 2, 4, 8 giây nếu thiếu `Retry-After`. Khi có header, chờ ít nhất thời gian server yêu cầu. | Mốc 24 giờ lấy từ thiết kế dữ liệu. **Chưa kiểm chứng** các giá trị trên môi trường chạy, gồm biên thời hạn và mất kết nối lúc commit. |

[Giới hạn tải lên Storage](https://supabase.com/docs/guides/storage/uploads/file-limits) · [Tải tiếp tục bằng TUS](https://supabase.com/docs/guides/storage/uploads/resumable-uploads) · [Hạn URL ký tải lên](https://supabase.com/docs/reference/javascript/storage-from-createsigneduploadurl) · [Giới hạn Edge Functions](https://supabase.com/docs/guides/functions/limits)

### 12.2. Các điểm cần nhóm xác nhận

- **Triển khai Supabase và hợp đồng checkout.** Xác nhận ánh xạ tại mục 2.1, cấu hình Auth, phạm vi thu hồi và thời hạn token. Kiểm chứng thời gian chờ, hạn báo giá và cửa sổ trả kết quả tại mục 12.1. Thử role, grants, RLS qua pool, truy cập chéo shop và retry lúc commit trên môi trường được phép.
- **Media.** Xác nhận mặc định tại mục 12.1, cách xác minh tệp phía server và transport phù hợp cho từng client. Đo độ trễ phát và ảnh hưởng cache sau khi ẩn.
- **AI và Admin.** Xác nhận mặc định tại mục 12.1, nơi giữ bộ đếm và nhà cung cấp LLM. Chốt các trường Admin được đọc và trường nhận hàng tối thiểu dành cho Seller.
