# Thiết kế cơ sở dữ liệu và ERD — SmartShop AI

- **Phiên bản** — 1.0
- **Trạng thái** — Đã phê duyệt (`Approved`).
- **Ngày phê duyệt của nhóm** — 24/11/2026.
- **Giai đoạn** — 2.2, thiết kế dữ liệu cho MVP Mức 2.

## 1. Tổng quan cơ sở dữ liệu

PostgreSQL trên Supabase là nguồn dữ liệu nghiệp vụ. Supabase Auth quản lý danh tính trong
`auth.users`, còn Supabase Storage giữ nội dung ảnh và video. Edge Functions nhận yêu cầu,
xác minh danh tính và gọi truy vấn hoặc giao dịch theo mô-đun của backend dùng chung.
RLS và quyền PostgreSQL hạn chế truy cập hàng và thao tác. SQL migrations sẽ quản lý thay đổi
schema, ràng buộc, quyền và hàm giao dịch ở giai đoạn triển khai đã được duyệt.

Thiết kế gồm **16 bảng ứng dụng P0** và **4 bảng dự kiến P1**. `auth.users`, `storage.objects`
và các bảng nền tảng do Supabase quản lý nằm ngoài số đếm. AI P0 dùng trực tiếp danh mục sản phẩm
đã công khai và không cần lưu hội thoại. Bảng thống kê quản trị P1 nếu được triển khai sẽ lấy số
liệu tổng hợp từ các bảng nghiệp vụ hiện có.

Căn cứ chính là SRS 1.1, hiến chương 0.3.0 và ADR-001 được phê duyệt Giai đoạn 1.
Kiến trúc hệ thống 1.0 thuộc bộ thiết kế được nhóm phê duyệt ngày 24/11/2026.
[SRS 1.1](../SRS-SmartShop-AI-v1.1.md) ·
[Hiến chương](../../.specify/memory/constitution.md) ·
[ADR-001](../decisions/ADR-001-mvp-scope.md) ·
[Kiến trúc hệ thống 1.0](../architecture/SYSTEM-ARCHITECTURE-v1.0.md)

## 2. Nguyên tắc thiết kế

- **Danh tính và quyền.** Dùng khóa chính UUID của `auth.users` làm định danh hồ sơ. Chỉ
  tham chiếu khóa chính được Supabase quản lý. Mật khẩu và vòng đời token do Auth xử lý.
  Vai trò và quyền sở hữu được kiểm tra từ dữ liệu server. Guest là truy cập ẩn danh.
  [Hướng dẫn quản lý dữ liệu người dùng của Supabase](https://supabase.com/docs/guides/auth/managing-user-data)
- **Ranh giới dữ liệu.** Đề xuất schema ứng dụng riêng `app`, nằm ngoài schema được Data API
  công khai. Đặt dữ liệu nhạy cảm, quyền ghi và hàm đặc quyền sau backend. PostgreSQL lưu metadata
  và khóa đối tượng media. Storage lưu tệp. Khóa API và thông tin kết nối thuộc kho bí mật server.
- **Đơn và tiền.** Dữ liệu demo dùng VND. Giá, đơn giá snapshot và tổng tiền lưu bằng `bigint`,
  theo số đồng nguyên không âm. Backend kiểm tra dữ liệu đầu vào trước khi ghi, tính trung gian
  bằng `numeric` chính xác và kiểm tra cận trước khi chuyển kết quả sang `bigint`.
  [Kiểu số PostgreSQL](https://www.postgresql.org/docs/current/datatype-numeric.html)
- **Toàn vẹn và truy vết.** Dùng FK, UNIQUE và CHECK cho quy tắc có thể kiểm tra ở bảng.
  Kiểm tra tổng tiền, chuyển trạng thái, tồn kho đồng thời và tác vụ liên bảng trong giao dịch.
  Hiển thị thanh toán mô phỏng qua `demo_cod` hoặc `demo_paid`.
- **Quyết định của lượt thiết kế.** Checkout thành công chỉ xóa các dòng đã mua trong cùng giao
  dịch. Hỗ trợ trả lại kết quả theo khóa idempotency ít nhất 24 giờ kể từ khi ghi kết quả. Đây là
  tham số đã được yêu cầu cho Giai đoạn 2.2. Mục 9 quy định cách đối soát và xử lý khóa hết hạn.
  Chính sách giữ dữ liệu demo ở mục 14.

## 3. Danh sách bảng và mô tả

`shops` là tên bảng đề xuất cho `stores` trong SRS. `chat_sessions` và `chat_messages`
là tên đề xuất cho `ai_conversations` và `ai_messages`. Các mã yêu cầu giữ nguyên.

| Mô-đun | Mức ưu tiên | Bảng | Mục đích |
| --- | --- | --- | --- |
| Xác thực và người dùng | P0 | `profiles` | Hồ sơ nghiệp vụ dùng chung cho các nhóm đã xác thực. |
| Xác thực và người dùng | P0 | `user_roles` | Nguồn vai trò nghiệp vụ có thẩm quyền. Guest được biểu diễn bằng truy cập ẩn danh. |
| Xác thực và người dùng | P0 | `seller_applications` | Yêu cầu trở thành Seller và quyết định xét duyệt. |
| Cửa hàng và sản phẩm | P0 | `shops` | Một cửa hàng của một Seller được duyệt. Tương ứng tên nghiệp vụ sơ bộ `stores` trong SRS. |
| Cửa hàng và sản phẩm | P0 | `categories` | Danh mục đơn cấp dùng cho lọc, tìm kiếm và truy xuất AI. |
| Cửa hàng và sản phẩm | P0 | `products` | Danh mục sản phẩm, giá và số lượng tồn hiện hành theo cửa hàng. |
| Cửa hàng và sản phẩm | P0 | `product_images` | Tham chiếu đối tượng ảnh và thứ tự hiển thị của một sản phẩm. |
| Giỏ và đơn | P0 | `addresses` | Địa chỉ nhận hàng thuộc Customer. Đơn chỉ giữ bản chụp thông tin cần thiết. |
| Giỏ và đơn | P0 | `carts` | Giỏ hiện hành của Customer và điểm khóa phối hợp thay đổi giỏ. |
| Giỏ và đơn | P0 | `cart_items` | Số lượng sản phẩm trong giỏ, có thể thuộc nhiều cửa hàng. |
| Giỏ và đơn | P0 | `checkout_requests` | Điều phối idempotency theo người mua, giữ trạng thái, dấu vân tay yêu cầu và kết quả an toàn. |
| Giỏ và đơn | P0 | `orders` | Một đơn của một cửa hàng, có người mua, tổng tiền, trạng thái và địa chỉ tại lúc đặt. |
| Giỏ và đơn | P0 | `order_items` | Dòng đơn và snapshot tên, đơn giá, số lượng đã mua. |
| Video ngắn | P0 | `videos` | Metadata video, đường dẫn Storage và trạng thái xác minh, công khai, kiểm duyệt. |
| Video ngắn | P0 | `video_products` | Liên kết N–N giữa video và sản phẩm của cùng một cửa hàng. |
| Quản trị | P0 | `audit_logs` | Nhật ký có cấu trúc cho các quyết định Admin P0. |
| P1 · Tương tác video | P1 | `video_likes` | Một lượt thích của một người dùng cho một video. |
| P1 · Tương tác video | P1 | `video_comments` | Bình luận và quyền xóa theo tác giả trong phạm vi P1. |
| P1 · Lịch sử AI | P1 | `chat_sessions` | Phiên hội thoại sở hữu bởi người dùng. Tương ứng `ai_conversations` trong SRS. |
| P1 · Lịch sử AI | P1 | `chat_messages` | Tin nhắn thuộc một phiên cùng quyền với chủ phiên. Tương ứng `ai_messages` trong SRS. |

## 4. Từ điển dữ liệu

Mọi bảng ứng dụng thuộc schema riêng `app`. Các tên dưới đây bỏ tiền tố schema cho dễ đọc.
`NN` là NOT NULL, `NULL` là cho phép rỗng, `PK` là khóa chính, `FK` là khóa ngoại,
`UQ` là UNIQUE và `—` nghĩa là cột không có mặc định. Trừ ngoại lệ nêu rõ, FK dùng
`ON DELETE RESTRICT` và định danh bất biến. Các cột thời gian dùng `timestamptz`,
so sánh qua đồng hồ PostgreSQL. Mặc định `now()` chỉ lúc thêm hàng. Luồng cập nhật
được cấp quyền phải đặt lại `updated_at` nếu bảng có cột này. Quyền CRUD của từng bảng ở mục 8.

### 4.1. `profiles`

Hồ sơ nghiệp vụ dùng chung cho các nhóm đã xác thực.

| Cột | Kiểu PostgreSQL | Khóa và NULL | Mặc định | Quy tắc hoặc đích FK |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | NN, PK, FK | — | `auth.users(id)` với `RESTRICT`. Dùng lại UUID từ Auth. |
| `display_name` | `text` | NULL | — | Nếu có, CHECK khác rỗng sau khi bỏ khoảng trắng. |
| `created_at` | `timestamptz` | NN | `now()` | Thời điểm tạo. |
| `updated_at` | `timestamptz` | NN | `now()` | Nghiệp vụ được phép cập nhật khi sửa. |

Không sao chép email hoặc dữ liệu xác thực. Hồ sơ và quyền Customer được cấp idempotent qua luồng khởi tạo phía server dựa trên định danh đã xác minh; luồng Admin dùng cấp quyền kiểm soát riêng.

- **Chỉ mục** — PK `id` cho truy vấn theo Auth. Nếu màn hình Admin phân trang theo ngày tạo, dùng `(created_at DESC, id DESC)`.
- **Truy vết** — FR-001, FR-004, FR-005, FR-036 · NFR-004, NFR-014 · UC-01, UC-14.

### 4.2. `user_roles`

Nguồn vai trò nghiệp vụ có thẩm quyền. Guest được biểu diễn bằng truy cập ẩn danh.

| Cột | Kiểu PostgreSQL | Khóa và NULL | Mặc định | Quy tắc hoặc đích FK |
| --- | --- | --- | --- | --- |
| `user_id` | `uuid` | NN, PK, FK | — | `profiles(id)`, `RESTRICT`. |
| `role` | `text` | NN, PK | — | CHECK `customer`, `seller`, `admin`. |
| `granted_at` | `timestamptz` | NN | `now()` | Thời điểm cấp quyền. |

PK ghép `(user_id, role)`. Tài khoản thông thường nhận `customer`; Seller chỉ được cấp sau khi duyệt và kế thừa quyền Customer. Tài khoản Admin demo được cấp từ quy trình nội bộ, theo quyền riêng, không do người dùng tự đăng ký.

- **Chỉ mục** — PK đủ cho kiểm tra vai trò theo người dùng.
- **Truy vết** — FR-001, FR-005, FR-007 · NFR-004, NFR-005 · UC-01, UC-02 · BR-001, BR-011.

### 4.3. `seller_applications`

Yêu cầu trở thành Seller và quyết định xét duyệt.

| Cột | Kiểu PostgreSQL | Khóa và NULL | Mặc định | Quy tắc hoặc đích FK |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | NN, PK | `gen_random_uuid()` | Định danh. |
| `customer_id` | `uuid` | NN, FK | — | `profiles(id)`. Từ chối xóa bản ghi cha khi còn tham chiếu. |
| `status` | `text` | NN | `pending` | CHECK `pending`, `approved`, `rejected`. |
| `reviewed_by` | `uuid` | NULL, FK | — | `profiles(id)`. Chỉ có giá trị khi đã quyết định. |
| `reviewed_at` | `timestamptz` | NULL | — | Thời điểm duyệt hoặc từ chối. |
| `created_at` | `timestamptz` | NN | `now()` | Thời điểm tạo. |

CHECK `pending` thì cả hai trường quyết định là NULL, trạng thái kết thúc thì cả hai có giá trị. Chỉ một yêu cầu đang chờ cho mỗi Customer. Luồng duyệt khóa yêu cầu, ghi quyết định, tạo cửa hàng nếu cần, cấp Seller và ghi audit trong cùng giao dịch.

- **Chỉ mục** — UNIQUE từng phần `(customer_id)` cho `pending`. B-tree `(status, created_at, id)` cho hàng đợi và `(customer_id, created_at DESC, id DESC)` cho truy vấn theo chủ.
- **Truy vết** — FR-006, FR-007 · NFR-004, NFR-012 · UC-02 · BR-001.

### 4.4. `shops`

Một cửa hàng của một Seller được duyệt. Tương ứng tên nghiệp vụ sơ bộ `stores` trong SRS.

| Cột | Kiểu PostgreSQL | Khóa và NULL | Mặc định | Quy tắc hoặc đích FK |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | NN, PK | `gen_random_uuid()` | Định danh. |
| `owner_id` | `uuid` | NN, FK, UQ | — | `profiles(id)`, `RESTRICT`. Chủ cửa hàng do luồng duyệt xác định. |
| `name` | `text` | NN | — | CHECK khác rỗng sau khi bỏ khoảng trắng. |
| `created_at` | `timestamptz` | NN | `now()` | Thời điểm tạo. |

UNIQUE `owner_id` bảo đảm tối đa một cửa hàng mỗi hồ sơ. API chỉ công khai cửa hàng đủ điều kiện Seller. Chủ cửa hàng bất biến trong MVP.

- **Chỉ mục** — PK và UNIQUE `owner_id` phục vụ trang cửa hàng và tra quyền sở hữu.
- **Truy vết** — FR-007, FR-008, FR-013 · NFR-004 · UC-02, UC-03, UC-04 · BR-001, BR-002.

### 4.5. `categories`

Danh mục đơn cấp dùng cho lọc, tìm kiếm và truy xuất AI.

| Cột | Kiểu PostgreSQL | Khóa và NULL | Mặc định | Quy tắc hoặc đích FK |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | NN, PK | `gen_random_uuid()` | Định danh. |
| `name` | `text` | NN | — | CHECK khác rỗng sau khi bỏ khoảng trắng. |
| `slug` | `text` | NN, UQ | — | CHECK mã không rỗng, duy nhất và đã chuẩn hóa. |
| `is_active` | `boolean` | NN | `true` | Danh mục đang dùng trong truy vấn công khai. |
| `created_at` | `timestamptz` | NN | `now()` | Thời điểm tạo. |

Danh mục demo do quy trình chuẩn bị dữ liệu quản lý. Giữ bản ghi đang được sản phẩm tham chiếu.

- **Chỉ mục** — PK và UNIQUE `slug` đủ cho truy vấn ban đầu.
- **Truy vết** — FR-011, FR-012, FR-032 · NFR-002 · UC-04, UC-12.

### 4.6. `products`

Danh mục sản phẩm, giá và số lượng tồn hiện hành theo cửa hàng.

| Cột | Kiểu PostgreSQL | Khóa và NULL | Mặc định | Quy tắc hoặc đích FK |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | NN, PK | `gen_random_uuid()` | Định danh. |
| `shop_id` | `uuid` | NN, FK | — | `shops(id)`. Bất biến sau khi tạo. |
| `category_id` | `uuid` | NN, FK | — | `categories(id)`. Từ chối xóa bản ghi cha khi còn tham chiếu. |
| `name` | `text` | NN | — | CHECK khác rỗng. |
| `description` | `text` | NULL | — | Mô tả danh mục. |
| `attributes` | `jsonb` | NN | `{}` | CHECK giá trị là đối tượng JSON. Chỉ thuộc tính danh mục. |
| `price_amount` | `bigint` | NN | — | CHECK không âm. Đơn giá đang bán, đơn vị đồng VND. |
| `stock_quantity` | `integer` | NN | `0` | CHECK lớn hơn hoặc bằng 0. |
| `status` | `text` | NN | `draft` | CHECK `draft`, `active`, `hidden`. |
| `moderation_hidden_at` | `timestamptz` | NULL | — | Dấu ẩn của Admin, Seller không ghi. |
| `created_at` | `timestamptz` | NN | `now()` | Thời điểm tạo. |
| `updated_at` | `timestamptz` | NN | `now()` | Nghiệp vụ được phép cập nhật khi sửa. |

UNIQUE `(id, shop_id)` làm đích FK ghép. Công khai, bán và gợi ý khi `active`, không bị Admin ẩn và đủ điều kiện công khai hiện hành. Luồng công khai kiểm tra ảnh và trường bắt buộc. Không xóa cứng sản phẩm có lịch sử đơn.

- **Chỉ mục** — B-tree `(shop_id, created_at DESC, id DESC)` và chỉ mục công khai đề xuất tại mục 7.
- **Truy vết** — FR-008, FR-009, FR-010, FR-011, FR-012, FR-017, FR-032, FR-037 · NFR-002, NFR-004, NFR-006 · UC-03, UC-04, UC-06, UC-12, UC-14 · BR-002, BR-005, BR-007, BR-010.

### 4.7. `product_images`

Tham chiếu đối tượng ảnh và thứ tự hiển thị của một sản phẩm.

| Cột | Kiểu PostgreSQL | Khóa và NULL | Mặc định | Quy tắc hoặc đích FK |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | NN, PK | `gen_random_uuid()` | Định danh. |
| `product_id` | `uuid` | NN, FK | — | `products(id)`. Xóa theo quy trình dọn ảnh có kiểm soát, mặc định `RESTRICT`. |
| `storage_path` | `text` | NN, UQ | — | CHECK khác rỗng. Khóa đối tượng trong bucket ảnh cấu hình. |
| `position` | `integer` | NN | `0` | CHECK từ 0 trở lên. |
| `created_at` | `timestamptz` | NN | `now()` | Thời điểm tạo. |

UNIQUE `(product_id, position)`. API lọc theo quyền đối với sản phẩm cha và cấp link theo trạng thái.

- **Chỉ mục** — UNIQUE `(product_id, position)` phục vụ đọc ảnh theo sản phẩm và thứ tự.
- **Truy vết** — FR-008, FR-010 · NFR-004, NFR-014 · UC-03, UC-04 · BR-002, BR-010.

### 4.8. `addresses`

Địa chỉ nhận hàng thuộc Customer. Đơn chỉ giữ bản chụp thông tin cần thiết.

| Cột | Kiểu PostgreSQL | Khóa và NULL | Mặc định | Quy tắc hoặc đích FK |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | NN, PK | `gen_random_uuid()` | Định danh. |
| `customer_id` | `uuid` | NN, FK | — | `profiles(id)`. Bất biến sau khi tạo. |
| `recipient_name` | `text` | NN | — | CHECK khác rỗng. |
| `recipient_phone` | `text` | NN | — | CHECK khác rỗng. Backend kiểm tra định dạng theo phạm vi demo. |
| `address_text` | `text` | NN | — | CHECK khác rỗng. |
| `created_at` | `timestamptz` | NN | `now()` | Thời điểm tạo. |
| `updated_at` | `timestamptz` | NN | `now()` | Nghiệp vụ được phép cập nhật khi sửa. |

Chỉ chủ địa chỉ có quyền quản lý. Sau checkout, chỉnh sửa hoặc xóa địa chỉ không đổi bản chụp trong đơn.

- **Chỉ mục** — B-tree `(customer_id, created_at DESC, id DESC)` cho danh sách và kiểm tra chủ.
- **Truy vết** — FR-016, FR-017 · NFR-004, NFR-014 · UC-06.

### 4.9. `carts`

Giỏ hiện hành của Customer và điểm khóa phối hợp thay đổi giỏ.

| Cột | Kiểu PostgreSQL | Khóa và NULL | Mặc định | Quy tắc hoặc đích FK |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | NN, PK | `gen_random_uuid()` | Định danh. |
| `customer_id` | `uuid` | NN, FK, UQ | — | `profiles(id)`, `RESTRICT`. Một giỏ trên mỗi Customer. |
| `created_at` | `timestamptz` | NN | `now()` | Thời điểm tạo. |
| `updated_at` | `timestamptz` | NN | `now()` | Nghiệp vụ được phép cập nhật khi sửa. |

Tạo khi cần qua backend. Giỏ không gắn với một Seller. Các ghi vào dòng giỏ phải lấy khóa trên giỏ cha trước.

- **Chỉ mục** — UNIQUE `customer_id` cho truy xuất giỏ theo người mua.
- **Truy vết** — FR-014, FR-015, FR-017 · NFR-004, NFR-006, NFR-014 · UC-05, UC-06 · BR-003.

### 4.10. `cart_items`

Số lượng sản phẩm trong giỏ, có thể thuộc nhiều cửa hàng.

| Cột | Kiểu PostgreSQL | Khóa và NULL | Mặc định | Quy tắc hoặc đích FK |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | NN, PK | `gen_random_uuid()` | Định danh. |
| `cart_id` | `uuid` | NN, FK | — | `carts(id)`. Xóa dòng theo luồng giỏ hoặc checkout; FK `RESTRICT`. |
| `product_id` | `uuid` | NN, FK | — | `products(id)`. Từ chối xóa bản ghi cha khi còn tham chiếu. |
| `quantity` | `integer` | NN | — | CHECK lớn hơn 0. Số lượng mong muốn, chưa giữ chỗ tồn kho. |
| `created_at` | `timestamptz` | NN | `now()` | Thời điểm tạo. |
| `updated_at` | `timestamptz` | NN | `now()` | Nghiệp vụ được phép cập nhật khi sửa. |

UNIQUE `(cart_id, product_id)`. Seller của dòng lấy qua sản phẩm. Không lưu giá do client gửi làm giá giao dịch.

- **Chỉ mục** — UNIQUE `(cart_id, product_id)` cho danh sách và chống trùng. B-tree `(product_id)` cho chiều tham chiếu sản phẩm.
- **Truy vết** — FR-014, FR-015, FR-017 · NFR-004, NFR-006, NFR-014 · UC-05, UC-06 · BR-003, BR-007.

### 4.11. `checkout_requests`

Điều phối idempotency theo người mua, giữ trạng thái, dấu vân tay yêu cầu và kết quả an toàn.

| Cột | Kiểu PostgreSQL | Khóa và NULL | Mặc định | Quy tắc hoặc đích FK |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | NN, PK | `gen_random_uuid()` | Định danh. |
| `customer_id` | `uuid` | NN, FK | — | `profiles(id)`. Từ chối xóa bản ghi cha khi còn tham chiếu. |
| `idempotency_key` | `uuid` | NN | — | Khóa do caller tạo cho một lần xác nhận. |
| `hash_version` | `smallint` | NN | `1` | CHECK lớn hơn 0. Phiên bản quy tắc chuẩn hóa để tính lại dấu vân tay khi gửi lại. |
| `request_hash` | `bytea` | NN | — | CHECK dài 32 byte. SHA-256 trên thông điệp chuẩn hóa có phiên bản. |
| `status` | `text` | NN | `processing` | CHECK `processing`, `succeeded`, `rejected`. |
| `result_code` | `text` | NULL | — | Mã lỗi ổn định đã chuẩn hóa nếu bị từ chối. |
| `finished_at` | `timestamptz` | NULL | — | Thời điểm trạng thái kết thúc được ghi. |
| `replay_until` | `timestamptz` | NULL | — | Hạn trả kết quả đầy đủ. Ít nhất 24 giờ tính từ khi hoàn tất. |
| `created_at` | `timestamptz` | NN | `now()` | Thời điểm tạo. |

UNIQUE `(customer_id, idempotency_key)` và `(id, customer_id)`. CHECK trạng thái `processing`
có `finished_at`, `replay_until` và `result_code` đều NULL. Trạng thái kết thúc có `finished_at`
và `replay_until` ít nhất 24 giờ sau `finished_at`. Chỉ `rejected` có `result_code`.
Thành công liên kết một đơn qua FK từ `orders`. Bản ghi đã commit cho phép đối chiếu dấu vân tay.
Khóa hàng PostgreSQL điều phối ghi theo mục 9.

- **Chỉ mục** — Hai UNIQUE phục vụ tra khóa và FK.
- **Truy vết** — FR-017 · NFR-006, NFR-008, NFR-014 · UC-06 · BR-003, BR-005.

### 4.12. `orders`

Một đơn của một cửa hàng, có người mua, tổng tiền, trạng thái và địa chỉ tại lúc đặt.

| Cột | Kiểu PostgreSQL | Khóa và NULL | Mặc định | Quy tắc hoặc đích FK |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | NN, PK | `gen_random_uuid()` | Định danh. |
| `buyer_id` | `uuid` | NN, FK | — | `profiles(id)`. Là một phần FK ghép với yêu cầu checkout. |
| `shop_id` | `uuid` | NN, FK | — | `shops(id)`. Cửa hàng duy nhất của đơn. |
| `checkout_request_id` | `uuid` | NN, FK, UQ | — | Ghép với `buyer_id` tham chiếu `checkout_requests(id, customer_id)`. |
| `status` | `text` | NN | `pending` | CHECK `pending`, `confirmed`, `shipping`, `delivered`, `cancelled`. |
| `payment_method` | `text` | NN | — | CHECK `demo_cod` hoặc `demo_paid`. Chỉ ghi nhận mô phỏng. |
| `total_amount` | `bigint` | NN | — | CHECK không âm. Tổng theo dòng đơn bằng đồng VND, tính trong giao dịch. |
| `shipping_name` | `text` | NN | — | CHECK khác rỗng. Bản chụp tên người nhận. |
| `shipping_phone` | `text` | NN | — | CHECK khác rỗng. Bản chụp số điện thoại. |
| `shipping_address` | `text` | NN | — | CHECK khác rỗng. Bản chụp địa chỉ. |
| `created_at` | `timestamptz` | NN | `now()` | Thời điểm tạo. |
| `updated_at` | `timestamptz` | NN | `now()` | Nghiệp vụ được phép cập nhật khi sửa. |

UNIQUE `(id, shop_id)` làm đích FK ghép của dòng đơn. UNIQUE `checkout_request_id` bảo vệ mỗi yêu cầu chỉ có một đơn. Địa chỉ chụp từ địa chỉ đã xác minh, không đặt FK bắt buộc sang địa chỉ hiện tại. Sau khi tạo chỉ cập nhật trạng thái và thời điểm qua nghiệp vụ.

- **Chỉ mục** — B-tree `(buyer_id, created_at DESC, id DESC)`, `(shop_id, created_at DESC, id DESC)` và `(created_at DESC, id DESC)` cho ba danh sách tương ứng.
- **Truy vết** — FR-016, FR-017, FR-018, FR-019, FR-020, FR-021, FR-038 · NFR-004, NFR-006, NFR-014 · UC-06, UC-07, UC-08, UC-15 · BR-003, BR-004, BR-005, BR-006, BR-009.

### 4.13. `order_items`

Dòng đơn và snapshot tên, đơn giá, số lượng đã mua.

| Cột | Kiểu PostgreSQL | Khóa và NULL | Mặc định | Quy tắc hoặc đích FK |
| --- | --- | --- | --- | --- |
| `order_id` | `uuid` | NN, PK, FK | — | Cùng `shop_id` tham chiếu `orders(id, shop_id)`. |
| `product_id` | `uuid` | NN, PK, FK | — | Cùng `shop_id` tham chiếu `products(id, shop_id)`. |
| `shop_id` | `uuid` | NN, FK | — | Tham gia cả hai FK ghép để buộc đơn và sản phẩm cùng cửa hàng. |
| `product_name` | `text` | NN | — | CHECK khác rỗng. Snapshot tên. |
| `unit_price` | `bigint` | NN | — | CHECK không âm. Snapshot đơn giá bằng đồng VND. |
| `quantity` | `integer` | NN | — | CHECK lớn hơn 0. Snapshot số lượng, dùng khi hoàn kho. |

PK `(order_id, product_id)`. Hai FK ghép dùng `RESTRICT`. Mỗi đơn thành công có ít nhất một dòng. Dòng đơn bất biến, kể cả khi tên hoặc giá sản phẩm thay đổi.

- **Chỉ mục** — PK hỗ trợ lấy dòng qua đơn. B-tree `(product_id, shop_id)` hỗ trợ chiều FK sản phẩm.
- **Truy vết** — FR-017, FR-018, FR-019, FR-020 · NFR-004, NFR-006, NFR-014 · UC-06, UC-07, UC-08 · BR-003, BR-005, BR-008.

### 4.14. `videos`

Metadata video, đường dẫn Storage và trạng thái xác minh, công khai, kiểm duyệt.

| Cột | Kiểu PostgreSQL | Khóa và NULL | Mặc định | Quy tắc hoặc đích FK |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | NN, PK | `gen_random_uuid()` | Định danh. |
| `shop_id` | `uuid` | NN, FK | — | `shops(id)`. Bất biến sau khi mở phiên tải. |
| `storage_path` | `text` | NN, UQ | — | CHECK khác rỗng. Khóa đối tượng riêng tư do backend cấp. |
| `caption` | `text` | NULL | — | Mô tả ngắn của Seller. |
| `upload_status` | `text` | NN | `pending` | CHECK `pending`, `ready`, `rejected`. |
| `upload_expires_at` | `timestamptz` | NN | — | Hạn của phiên tải nội bộ. |
| `size_bytes` | `bigint` | NULL | — | Nếu có, CHECK lớn hơn 0. Đo từ đối tượng. |
| `duration_ms` | `integer` | NULL | — | Nếu có, CHECK lớn hơn 0. Đo hoặc xác minh phía server. |
| `content_type` | `text` | NULL | — | Loại tệp được xác minh. Giá trị được cấu hình theo định dạng cho phép. |
| `is_public` | `boolean` | NN | `false` | Ý định hiển thị được ghi qua backend. |
| `published_at` | `timestamptz` | NULL | — | Thời điểm sắp xếp theo lần phát hành đầu. |
| `moderation_hidden_at` | `timestamptz` | NULL | — | Dấu ẩn Admin, Seller không sửa được. |
| `deleted_at` | `timestamptz` | NULL | — | Dấu xóa mềm trước khi dọn Storage. |
| `created_at` | `timestamptz` | NN | `now()` | Thời điểm tạo. |
| `updated_at` | `timestamptz` | NN | `now()` | Nghiệp vụ được phép cập nhật khi sửa. |

UNIQUE `(id, shop_id)`. CHECK `ready` cần đủ metadata hợp lệ, công khai cần `ready`, có `published_at` và chưa xóa. Điều kiện đọc công khai kiểm tra thêm dấu ẩn Admin và cửa hàng. Kiểm tra giới hạn dung lượng, thời lượng theo cấu hình ở Storage và backend.

- **Chỉ mục** — B-tree `(shop_id, created_at DESC, id DESC)` cho Seller. Chỉ mục feed tại mục 7.
- **Truy vết** — FR-022, FR-023, FR-025, FR-027, FR-037 · NFR-003, NFR-004, NFR-013 · UC-09, UC-10, UC-14 · BR-002, BR-010.

### 4.15. `video_products`

Liên kết N–N giữa video và sản phẩm của cùng một cửa hàng.

| Cột | Kiểu PostgreSQL | Khóa và NULL | Mặc định | Quy tắc hoặc đích FK |
| --- | --- | --- | --- | --- |
| `video_id` | `uuid` | NN, PK, FK | — | Cùng `shop_id` tham chiếu `videos(id, shop_id)`. |
| `product_id` | `uuid` | NN, PK, FK | — | Cùng `shop_id` tham chiếu `products(id, shop_id)`. |
| `shop_id` | `uuid` | NN, FK | — | Cột chung để ràng buộc cùng cửa hàng. |
| `created_at` | `timestamptz` | NN | `now()` | Thời điểm tạo. |

PK `(video_id, product_id)`. Cả hai FK ghép dùng `RESTRICT`. Khi gắn, kiểm tra sản phẩm đang hoạt động và cùng Seller. Khi đọc công khai, kiểm tra cả hai đầu liên kết còn công khai.

- **Chỉ mục** — PK cho danh sách theo video. B-tree `(product_id, shop_id)` cho truy vấn ngược.
- **Truy vết** — FR-024, FR-025, FR-026 · NFR-004 · UC-09, UC-10 · BR-002, BR-007.

### 4.16. `audit_logs`

Nhật ký có cấu trúc cho các quyết định Admin P0.

| Cột | Kiểu PostgreSQL | Khóa và NULL | Mặc định | Quy tắc hoặc đích FK |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | NN, PK | `gen_random_uuid()` | Định danh. |
| `actor_id` | `uuid` | NN, FK | — | `profiles(id)`. Danh tính Admin thực hiện từ phiên đã xác minh. |
| `action` | `text` | NN | — | CHECK thuộc tập hành động P0 như duyệt, từ chối Seller và ẩn nội dung. |
| `target_type` | `text` | NN | — | CHECK đối tượng phù hợp với hành động đã chốt. |
| `target_id` | `uuid` | NN | — | Định danh nghiệp vụ. Kiểm tra tại luồng chuyên trách. |
| `request_id` | `uuid` | NN | — | Mã tương quan phục vụ theo dõi, không phải token. |
| `created_at` | `timestamptz` | NN | `now()` | Thời điểm tạo. |

Chỉ thêm từ nghiệp vụ Admin được phép, cùng giao dịch với quyết định. `target_id` đa loại, không FK chung. Giữ nhật ký khi nội dung bị ẩn hoặc dọn. Lỗi không thành công đi vào log vận hành đã lọc. Không ghi payload nhạy cảm.

- **Chỉ mục** — B-tree `(target_type, target_id, created_at DESC)` cho truy vết. Thêm `(actor_id, created_at DESC)` khi kiểm chứng có truy vấn theo người thực hiện.
- **Truy vết** — FR-007, FR-037 · NFR-012, NFR-014 · UC-02, UC-14 · BR-001, BR-010.

### 4.17. `video_likes` — P1

Một lượt thích của một người dùng cho một video.

| Cột | Kiểu PostgreSQL | Khóa và NULL | Mặc định | Quy tắc hoặc đích FK |
| --- | --- | --- | --- | --- |
| `video_id` | `uuid` | NN, PK, FK | — | `videos(id)`, `RESTRICT`. |
| `user_id` | `uuid` | NN, PK, FK | — | `profiles(id)`, `RESTRICT`. |
| `created_at` | `timestamptz` | NN | `now()` | Thời điểm tạo. |

PK `(video_id, user_id)`. Thích hoặc bỏ thích do chính người dùng thao tác khi video đủ điều kiện.

- **Chỉ mục** — PK đủ cho xem trạng thái thích theo video và người dùng.
- **Truy vết** — FR-028 · NFR-004 · UC-11.

### 4.18. `video_comments` — P1

Bình luận và quyền xóa theo tác giả trong phạm vi P1.

| Cột | Kiểu PostgreSQL | Khóa và NULL | Mặc định | Quy tắc hoặc đích FK |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | NN, PK | `gen_random_uuid()` | Định danh. |
| `video_id` | `uuid` | NN, FK | — | `videos(id)`. Từ chối xóa bản ghi cha khi còn tham chiếu. |
| `author_id` | `uuid` | NN, FK | — | `profiles(id)`. Từ chối xóa bản ghi cha khi còn tham chiếu. |
| `body` | `text` | NN | — | CHECK khác rỗng. Kiểm tra nội dung ở backend. |
| `created_at` | `timestamptz` | NN | `now()` | Thời điểm tạo. |

Quyền đọc, tạo và xóa theo chính sách P1. Ma trận đề xuất chỉ mở đọc cho người dùng đăng nhập trên video còn công khai và xóa bởi tác giả.

- **Chỉ mục** — B-tree `(video_id, created_at, id)` cho đọc theo video. Thêm `(author_id)` nếu cần phục vụ FK hoặc quy trình dọn dữ liệu.
- **Truy vết** — FR-029 · NFR-004 · UC-11.

### 4.19. `chat_sessions` — P1

Phiên hội thoại sở hữu bởi người dùng. Tương ứng `ai_conversations` trong SRS.

| Cột | Kiểu PostgreSQL | Khóa và NULL | Mặc định | Quy tắc hoặc đích FK |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | NN, PK | `gen_random_uuid()` | Định danh. |
| `customer_id` | `uuid` | NN, FK | — | `profiles(id)`. Chủ phiên bất biến. |
| `created_at` | `timestamptz` | NN | `now()` | Thời điểm tạo. |

Chỉ ghi qua backend khi P1 được duyệt. Các lượt tư vấn P0 dùng dữ liệu danh mục và phản hồi hiện tại.

- **Chỉ mục** — B-tree `(customer_id, created_at DESC, id DESC)` cho lịch sử chủ phiên.
- **Truy vết** — FR-035 · NFR-004, NFR-014 · UC-13.

### 4.20. `chat_messages` — P1

Tin nhắn thuộc một phiên cùng quyền với chủ phiên. Tương ứng `ai_messages` trong SRS.

| Cột | Kiểu PostgreSQL | Khóa và NULL | Mặc định | Quy tắc hoặc đích FK |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | NN, PK | `gen_random_uuid()` | Định danh. |
| `session_id` | `uuid` | NN, FK | — | `chat_sessions(id)`. `CASCADE` khi quy trình lưu giữ xóa phiên. |
| `sequence_no` | `integer` | NN | — | CHECK lớn hơn 0. Số thứ tự do backend cấp. |
| `sender` | `text` | NN | — | CHECK `user`, `assistant`. |
| `body` | `text` | NN | — | CHECK khác rỗng. Nội dung hội thoại, có thể nhạy cảm. |
| `created_at` | `timestamptz` | NN | `now()` | Thời điểm tạo. |

UNIQUE `(session_id, sequence_no)`. Phiên cha quyết định quyền đọc. Cấp thứ tự dưới khóa phiên để tránh trùng. Chốt thời hạn lưu trước khi triển khai P1.

- **Chỉ mục** — UNIQUE `(session_id, sequence_no)` phục vụ đọc theo thứ tự.
- **Truy vết** — FR-035 · NFR-004, NFR-014 · UC-13.

## 5. Sơ đồ ERD Mermaid

### 5.1. Bảng cốt lõi P0

Sơ đồ hiển thị cột khóa. `auth_users` biểu diễn `auth.users` do Supabase quản lý.
Cột `reviewed_by` cho phép NULL khi chưa duyệt. `order_items` và `video_products` dùng
FK ghép chung cột `shop_id` để ràng buộc đúng Seller. Quan hệ theo cặp cột được ghi
ở từ điển dữ liệu và mục 6.

```mermaid
erDiagram
    auth_users ||--o| profiles : "có hồ sơ"
    profiles ||--o{ user_roles : "được cấp quyền"
    profiles ||..o{ seller_applications : "gửi yêu cầu"
    profiles o|..o{ seller_applications : "xét duyệt"
    profiles ||..o| shops : "sở hữu cửa hàng"
    shops ||..o{ products : "bán sản phẩm"
    categories ||..o{ products : "phân loại"
    products ||..o{ product_images : "có ảnh"
    profiles ||..o{ addresses : "lưu địa chỉ"
    profiles ||..o| carts : "sở hữu giỏ"
    carts ||..o{ cart_items : "chứa dòng giỏ"
    products ||..o{ cart_items : "được chọn vào giỏ"
    profiles ||..o{ checkout_requests : "gửi checkout"
    profiles ||..o{ orders : "đặt đơn"
    shops ||..o{ orders : "nhận đơn"
    checkout_requests ||..o| orders : "ghi nhận một đơn"
    orders ||..|{ order_items : "chứa dòng đơn"
    products ||..o{ order_items : "nguồn snapshot"
    shops ||..o{ videos : "đăng video"
    videos ||..o{ video_products : "gắn sản phẩm"
    products ||..o{ video_products : "xuất hiện trong video"
    profiles ||..o{ audit_logs : "thực hiện hành động"
    auth_users {
        uuid id PK
    }
    profiles {
        uuid id PK, FK
    }
    user_roles {
        uuid user_id PK, FK
        text role PK
    }
    seller_applications {
        uuid id PK
        uuid customer_id FK
        uuid reviewed_by FK
    }
    shops {
        uuid id PK
        uuid owner_id FK
    }
    categories {
        uuid id PK
    }
    products {
        uuid id PK
        uuid shop_id FK
        uuid category_id FK
    }
    product_images {
        uuid id PK
        uuid product_id FK
    }
    addresses {
        uuid id PK
        uuid customer_id FK
    }
    carts {
        uuid id PK
        uuid customer_id FK
    }
    cart_items {
        uuid id PK
        uuid cart_id FK
        uuid product_id FK
    }
    checkout_requests {
        uuid id PK
        uuid customer_id FK
    }
    orders {
        uuid id PK
        uuid buyer_id FK
        uuid shop_id FK
        uuid checkout_request_id FK
    }
    order_items {
        uuid order_id PK, FK
        uuid product_id PK, FK
        uuid shop_id FK
    }
    videos {
        uuid id PK
        uuid shop_id FK
    }
    video_products {
        uuid video_id PK, FK
        uuid product_id PK, FK
        uuid shop_id FK
    }
    audit_logs {
        uuid id PK
        uuid actor_id FK
    }
```

### 5.2. Bảng mở rộng P1

`profiles` và `videos` là các điểm nối với sơ đồ P0. Lượt thích nối N–N người dùng với video.

```mermaid
erDiagram
    videos ||--o{ video_likes : "nhận lượt thích"
    profiles ||--o{ video_likes : "thích video"
    videos ||..o{ video_comments : "nhận bình luận"
    profiles ||..o{ video_comments : "viết bình luận"
    profiles ||..o{ chat_sessions : "sở hữu phiên chat"
    chat_sessions ||..o{ chat_messages : "chứa tin nhắn"
    profiles {
        uuid id PK, FK
    }
    videos {
        uuid id PK
        uuid shop_id FK
    }
    video_likes {
        uuid video_id PK, FK
        uuid user_id PK, FK
    }
    video_comments {
        uuid id PK
        uuid video_id FK
        uuid author_id FK
    }
    chat_sessions {
        uuid id PK
        uuid customer_id FK
    }
    chat_messages {
        uuid id PK
        uuid session_id FK
    }
```

## 6. Ràng buộc dữ liệu và quan hệ

- `profiles.id` vừa là PK vừa là FK đến `auth.users.id`. Một Auth user có tối đa một hồ sơ.
  Một hồ sơ có tối đa một shop và một giỏ qua UNIQUE của khóa chủ sở hữu. Cấp Seller đi cùng
  giao dịch duyệt và tạo shop nếu cần. Hồ sơ và các đơn được giữ bởi FK hạn chế xóa. Hủy tài
  khoản, ẩn danh và thời hạn lưu dữ liệu cần quy trình riêng trước khi vận hành.
- `orders` có một `shop_id` và một người mua. FK `(checkout_request_id, buyer_id)` đến
  `checkout_requests(id, customer_id)` giữ yêu cầu và đơn cùng chủ. UNIQUE
  `orders.checkout_request_id` chặn đơn trùng nếu một đường viết gọi lặp.
- `order_items` dùng hai FK ghép theo `(order_id, shop_id)` và `(product_id, shop_id)`.
  `video_products` dùng cặp FK tương tự giữa video và sản phẩm. `shop_id` của sản phẩm và video
  bất biến trong MVP; giữ sản phẩm ẩn để bảo toàn tham chiếu lịch sử. Bảng cha có UNIQUE tương
  ứng với đúng thứ tự cột. [Ràng buộc và FK ghép trong PostgreSQL](https://www.postgresql.org/docs/current/ddl-constraints.html)
- Snapshot đơn hàng và số lượng dòng đơn được ghi một lần. Ràng buộc ít nhất một dòng đơn, tổng
  chính xác, đơn thành công tương ứng trạng thái checkout thành công, quy tắc chỉ gắn sản phẩm
  đang hoạt động và đủ điều kiện công khai được thực thi ở giao dịch nghiệp vụ hoặc truy vấn
  phục vụ đọc. CHECK cấp hàng chỉ xác minh cột cùng bản ghi.
- `stock_quantity` không âm và `quantity` là số nguyên dương. Giá VND nhận dưới dạng biểu diễn
  số nguyên chính xác, đề xuất chuỗi chữ số thập phân ở biên API để giữ đủ độ chính xác. Từ chối
  phần lẻ, số âm và giá trị lớn hơn `9223372036854775807` trước khi lưu `bigint`. Chuyển đơn giá
  sang `numeric` trước phép nhân với số lượng và tính tổng từ các dòng dưới khóa. Kiểm tra tổng
  nằm trong miền `bigint` rồi mới ghi. Tránh dùng số dấu phẩy động cho cả tính toán và chuyển
  đổi, kể cả khi đọc hoặc trả số tiền vượt miền số nguyên an toàn của JavaScript.
  [Miền của bigint và độ chính xác của numeric](https://www.postgresql.org/docs/current/datatype-numeric.html)
- Bảo đảm có chỗ hoàn kho trong miền `integer`. Khi Seller cập nhật kho, khóa hàng sản phẩm và
  kiểm tra kho mới cộng tổng số lượng của các đơn `pending` có thể hoàn vẫn nằm trong miền.
  Checkout giảm kho và tăng lượng có thể hoàn cùng lúc. Hủy đảo chiều. Xác nhận đơn chỉ giảm
  lượng có thể hoàn. Đề xuất tính tổng theo dòng đơn đang chờ trong cùng giao dịch, tránh thêm
  cột đếm khi dữ liệu demo còn nhỏ.

## 7. Thiết kế chỉ mục

PK và UNIQUE đã có chỉ mục. Mục 4 ghi chỉ mục theo từng bảng. Bảng dưới đây tập trung vào
truy vấn cần đo hiệu năng. Kiểm tra kế hoạch truy vấn với dữ liệu mẫu trước khi thêm chỉ mục
tùy chọn. PostgreSQL không tự tạo chỉ mục ở phía tham chiếu của FK. Bổ sung những chiều FK
thường truy vấn hoặc cần cho dọn dữ liệu có kiểm soát.
[Ràng buộc FK trong PostgreSQL](https://www.postgresql.org/docs/current/ddl-constraints.html)

| Truy vấn | Đề xuất chỉ mục và lý do |
| --- | --- |
| Duyệt Seller | UNIQUE từng phần `seller_applications(customer_id)` với trạng thái `pending`, thêm B-tree theo `(status, created_at, id)` cho hàng đợi. |
| Danh mục và lọc giá | B-tree `products(category_id, price_amount, id)` từng phần cho `active` và không bị Admin ẩn. Dùng truy vấn cùng điều kiện để planner có thể chọn. Theo dõi tìm kiếm tiếng Việt và `NFR-002` trước khi cân nhắc chỉ mục tìm kiếm văn bản. |
| Sản phẩm và video của shop | B-tree với `shop_id` đứng đầu và thứ tự `created_at DESC, id DESC` cho phân trang quản lý. |
| Giỏ và idempotency | UNIQUE chủ giỏ, cặp giỏ/sản phẩm và cặp Customer/khóa. PK của dòng giỏ phục vụ lựa chọn đúng ID. Tra bản ghi điều phối bằng khóa duy nhất. |
| Đơn và hoàn kho | B-tree theo `buyer_id` hoặc `shop_id` rồi `created_at DESC, id DESC`. Admin dùng chỉ mục thời gian. PK dòng đơn phục vụ lấy snapshot. `order_items(product_id, shop_id)` hỗ trợ lấy dòng theo sản phẩm. Đo truy vấn tổng lượng có thể hoàn trên đơn chờ. |
| Feed video | B-tree `videos(published_at DESC, id DESC)` từng phần với điều kiện đã sẵn sàng, công khai, chưa bị ẩn và chưa xóa. PK của `video_products` phục vụ đọc liên kết theo video. |
| Nhật ký và P1 | Nhật ký lập chỉ mục theo mục tiêu và thời gian. Khi mở P1, lịch sử AI theo chủ phiên và trình tự tin nhắn, bình luận theo video và thời gian. |

Điều kiện chỉ mục từng phần phản ánh điều kiện lọc thực tế. Chỉ mục phục vụ tra cứu quyền được
ưu tiên trước các chỉ mục tùy chọn để giảm chi phí ghi.
[Chỉ mục từng phần của PostgreSQL](https://www.postgresql.org/docs/current/indexes-partial.html)

## 8. Thiết kế RLS và quyền truy cập

### 8.1. Kết nối Supabase, ranh giới truy cập và quyền nâng cao

**Phương án chọn cho MVP.** Edge Functions dùng driver PostgreSQL chạy trên Deno qua
**Supavisor shared pooler, transaction mode**, đăng nhập bằng role riêng `app_runtime`.
Driver lấy host từ cấu hình kết nối dự án, dùng cổng `6543` và tên đăng nhập dạng
`app_runtime.<project-ref>`. Giữ thông tin kết nối trong secrets của Edge. Bật TLS, tắt
prepared statements đặt tên và dùng pool nhỏ ở cấp instance, bắt đầu với một kết nối.
Giữ mọi câu lệnh của một giao dịch trên cùng kết nối mượn từ pool. Luồng đọc trạng thái
trong lúc có checkout đang chạy có thể dùng kết nối ở instance khác. Đo ảnh hưởng chờ
pool trước khi tăng giới hạn. Đây là cách dùng driver PostgreSQL và role tùy chỉnh
được tài liệu Supabase hỗ trợ. [Edge Functions kết nối PostgreSQL](https://supabase.com/docs/guides/functions/connect-to-postgres) ·
[Supavisor và cấu hình driver](https://supabase.com/docs/guides/database/connecting-to-postgres) ·
[Secrets của Edge Functions](https://supabase.com/docs/guides/functions/secrets)

- **Schema và grants.** Giữ `app` ngoài danh sách schema được Data API công khai. Thu hồi quyền
  mặc định trên schema, bảng và hàm của `PUBLIC`, `anon`, `authenticated`; không cấp quyền
  nghiệp vụ cho `service_role`. Rà cả default privileges của role tạo đối tượng để bảng hoặc
  hàm mới giữ cùng ranh giới. Client dùng Supabase Auth, gọi Backend API cho dữ liệu nghiệp vụ
  và chỉ truyền media với quyền đã cấp cho từng đối tượng.
  [Schema và grants của Data API](https://supabase.com/docs/guides/api/securing-your-api)
- **JWT và danh tính.** Tích hợp Supabase Auth bằng khóa công khai. Với yêu cầu bảo vệ, Edge
  xác minh access token người dùng bằng cơ chế Auth đã cấu hình, kiểm tra token còn hạn và
  thuộc đúng dự án, rồi lấy UUID người dùng từ `sub`. Quyền nghiệp vụ đọc từ `user_roles`
  và quan hệ sở hữu, không lấy từ payload hay metadata do người dùng sửa được. Tách điểm vào
  Guest chỉ đọc công khai khỏi điểm vào cần phiên. Nếu dùng `verify_jwt = false` cho điểm vào
  Guest, chỉ mở các thao tác công khai tại đó. Các điểm vào bảo vệ vẫn bắt buộc xác minh.
  [Xác thực Edge Functions](https://supabase.com/docs/guides/functions/auth) ·
  [Xác minh JWT với Supabase Auth](https://supabase.com/docs/reference/javascript/auth-getclaims)
- **Ngữ cảnh PostgreSQL.** Kết nối driver không tự nhận JWT hoặc `auth.uid()` từ yêu cầu HTTP.
  Sau khi mở giao dịch, backend đặt ngữ cảnh cục bộ, chẳng hạn `app.actor_id` và
  `app.actor_kind`, bằng `set_config` ở chế độ chỉ áp dụng cho giao dịch. UUID đến từ bước đã
  xác minh. Guest nhận dấu hiệu Guest tường minh và UUID rỗng. RLS coi ngữ cảnh thiếu, rỗng
  ngoài trường hợp Guest, hoặc không hợp lệ là từ chối. Role đăng nhập là ranh giới tin cậy
  của backend. Giới hạn câu lệnh đã định và tham số hóa. Không cung cấp đường cho client đặt
  ngữ cảnh hay thực thi SQL. Kiểm tra kết nối dùng lại sau cả commit và rollback.
  [Phạm vi giao dịch của set_config](https://www.postgresql.org/docs/current/functions-admin.html)
- **Role đọc và ghi.** `app_runtime` là `LOGIN`, có `USAGE` trên `app`, SELECT cần thiết
  dưới RLS và `EXECUTE` các hàm nội bộ được liệt kê. Role này không sở hữu bảng và không có
  `BYPASSRLS` hay quyền ghi trực tiếp. Các hàm ghi dùng `SECURITY DEFINER` với chủ hàm
  `app_writer` là `NOLOGIN`, không là chủ bảng, không có `BYPASSRLS`. Runtime không được
  chuyển sang role này. Cấp cho chủ hàm quyền bảng và cột cần dùng, kể cả quyền cần cho khóa
  hàng. Định danh tên bảng/hàm theo schema, cố định `search_path`, thu hồi `EXECUTE` mặc định
  và chỉ cấp cho runtime. Role tạo và sở hữu bảng tách khỏi cả hai role.
- **Chính sách thực thi.** Bật RLS cho các bảng ứng dụng. Dùng `USING` cho hàng đọc,
  sửa hoặc xóa và `WITH CHECK` cho hàng thêm hoặc dữ liệu sau sửa. Kiểm tra quyền theo bảng cha
  và giới hạn cột trong phản hồi. Chủ hàm ghi vẫn chịu RLS. Chính sách của luồng kho cho phép
  sửa đúng hàng sản phẩm liên kết từ giỏ hoặc đơn của người gọi sau khi hàm xác minh quyền,
  trạng thái và thao tác. Hoàn kho có thể cần cập nhật sản phẩm đã ẩn. Quyền đọc nội bộ để kiểm
  tra vai trò được giới hạn và không gọi lại chính sách trên `user_roles` theo vòng lặp.
  [RLS, grants và quyền sở hữu](https://supabase.com/docs/guides/database/postgres/row-level-security) ·
  [Quyền thực thi hàm](https://supabase.com/docs/guides/database/functions)
- **Khóa đặc quyền.** JWT người dùng là bằng chứng danh tính ở API. DSN xác thực role PostgreSQL
  của backend. Secret key Supabase và khóa `service_role` cũ là thông tin đặc quyền riêng.
  Khi một lời gọi chạy với `service_role`, role có `BYPASSRLS`. Không dùng các khóa này cho
  kết nối nghiệp vụ. Nếu cần quyền đặc biệt để ký media, dùng client Storage riêng ở server,
  sau khi xác minh quyền và đường dẫn, và không chuyển thông tin đặc quyền cho client hay log.
  [Khóa API và BYPASSRLS](https://supabase.com/docs/guides/getting-started/api-keys)

Cần thử tích hợp sau khi có môi trường được nhóm cho phép. Kiểm tra kết nối TLS bằng role tùy
chỉnh, xác minh Guest và JWT thật, gọi trái quyền, giới hạn `EXECUTE`, khóa hàng trong hàm ghi,
và ngữ cảnh qua pool sau commit, rollback và luân phiên hai người dùng.

### 8.2. Ma trận quyền hiệu dụng theo bảng

Mỗi ô theo thứ tự **SELECT / INSERT / UPDATE / DELETE**. `—` là từ chối. Các giá trị còn
lại nêu điều kiện và được backend thực thi qua truy vấn bảo vệ hoặc nghiệp vụ chuyên trách.
Bảng thể hiện quyền hiệu dụng của người dùng đối với dữ liệu qua API, kể cả khi nghiệp vụ
nội bộ thực hiện thay họ. Toàn bộ bảng `app` đều chỉ qua backend. Seller kế thừa quyền
Customer và có thêm các thao tác giới hạn theo shop.

| Bảng | Guest | Customer | Seller | Admin | Cơ chế phía server |
| --- | --- | --- | --- | --- | --- |
| `profiles` | — / — / — / — | của mình / — / hồ sơ mình / — | của mình / — / hồ sơ mình / — | trường được cấp và hồ sơ mình / — / hồ sơ mình / — | SELECT theo chủ hoặc tập trường Admin, UPDATE có danh sách cột, tạo qua khởi tạo Auth. |
| `user_roles` | — / — / — / — | — / — / — / — | — / — / — / — | — / cấp Seller khi duyệt / — / — | Chỉ hàm kiểm tra quyền đọc dữ liệu vai trò. Cấp Customer qua khởi tạo và Admin qua quy trình nội bộ. |
| `seller_applications` | — / — / — / — | của mình trong nghiệp vụ / gửi của mình / — / — | kiểm tra của mình / — / — / — | được cấp / — / duyệt hoặc từ chối / — | Luồng xét duyệt kiểm tra trạng thái và ghi audit. |
| `shops` | công khai / — / — / — | công khai / — / — / — | công khai hoặc của mình / — / — / — | công khai / tạo khi duyệt / — / — | Quyền công khai theo Seller hợp lệ. Cửa hàng chỉ tạo trong luồng duyệt. |
| `categories` | công khai / — / — / — | công khai / — / — / — | công khai / — / — / — | công khai / — / — / — | Dữ liệu công khai đang dùng. Ghi bằng quy trình dữ liệu mẫu hạn quyền. |
| `products` | công khai / — / — / — | công khai / — / — / — | công khai hoặc của shop mình / shop mình / shop mình trong phạm vi cột / — | trường kiểm duyệt / — / ẩn / — | API kiểm tra vai trò, shop, trạng thái và cột kiểm duyệt, tồn kho qua luồng chuyên trách. |
| `product_images` | ảnh sản phẩm công khai / — / — / — | ảnh sản phẩm công khai / — / — / — | công khai hoặc của shop mình / shop mình / shop mình / shop mình | công khai / — / — / — | Kế thừa quyền sản phẩm cha. Thay ảnh hoặc dọn tệp theo phiên và đối tượng. |
| `addresses` | — / — / — / — | của mình / của mình / của mình / — | của mình / của mình / của mình / — | — / — / — / — | Kiểm tra chủ hàng và địa chỉ xác nhận khi checkout. Xử lý xóa dữ liệu qua chính sách lưu giữ được duyệt. |
| `carts` | — / — / — / — | của mình / khởi tạo của mình / cập nhật nội bộ / — | của mình / khởi tạo của mình / cập nhật nội bộ / — | — / — / — / — | Khóa giỏ cha cùng các thao tác thay đổi giỏ. |
| `cart_items` | — / — / — / — | giỏ mình / giỏ mình / giỏ mình / giỏ mình | giỏ mình / giỏ mình / giỏ mình / giỏ mình | — / — / — / — | Quyền qua giỏ cha. Checkout chỉ xóa đúng dòng đã ghi vào đơn. |
| `checkout_requests` | — / — / — / — | kết quả của mình / đặt qua checkout / — / — | kết quả của mình / đặt qua checkout / — / — | — / — / — / — | Khóa hàng qua hàm nghiệp vụ. API chỉ trả kết quả đã lọc, loại dấu vân tay khỏi phản hồi. |
| `orders` | — / — / — / — | của mình / checkout / hủy hợp lệ / — | của mình hoặc đơn shop mình / checkout với quyền Customer / hủy đơn mình hoặc xử lý tiến đơn shop / — | trường được cấp / — / — / — | Tạo và chuyển trạng thái chỉ bằng giao dịch. Bảo vệ bản chụp thông tin nhận hàng. |
| `order_items` | — / — / — / — | theo đơn của mình / checkout / — / — | theo đơn mình hoặc shop mình / checkout với quyền Customer / — / — | trường được cấp theo đơn / — / — / — | FK ghép, kiểm tra quyền từ đơn cha, snapshot bất biến. |
| `videos` | đã sẵn sàng và công khai / — / — / — | công khai / — / — / — | công khai hoặc shop mình / mở phiên shop mình / shop mình / xóa mềm shop mình | trường kiểm duyệt / — / ẩn / — | Backend xác minh tệp và quản lý cả trạng thái lẫn quyền phát. |
| `video_products` | liên kết còn công khai / — / — / — | liên kết còn công khai / — / — / — | công khai hoặc shop mình / shop mình / — / shop mình | công khai / — / — / — | Thay danh sách liên kết trong giao dịch. Kiểm tra hai đầu cùng shop và đủ điều kiện khi gắn. |
| `audit_logs` | — / — / — / — | — / — / — / — | — / — / — / — | — / ghi tự động qua nghiệp vụ / — / — | Chỉ tác vụ kiểm tra nội bộ có SELECT. Nghiệp vụ ghi cùng giao dịch và không cấp sửa hoặc xóa cho người dùng. |
| `video_likes` (P1) | — / — / — / — | của mình / của mình / — / của mình | của mình / của mình / — / của mình | — / — / — / — | Cặp người dùng/video duy nhất. Kiểm tra quyền video khi thao tác. |
| `video_comments` (P1) | — / — / — / — | video công khai / của mình / — / của mình | video công khai / của mình / — / của mình | — / — / — / — | Kiểm tra video, nội dung và quyền tác giả. |
| `chat_sessions` (P1) | — / — / — / — | của mình / qua lượt tư vấn / — / — | của mình / qua lượt tư vấn / — / — | — / — / — / — | Dùng danh tính đã xác minh từ backend. Chỉ quy trình lưu giữ được phép dọn phiên. |
| `chat_messages` (P1) | — / — / — / — | theo phiên mình / qua lượt tư vấn / — / — | theo phiên mình / qua lượt tư vấn / — / — | — / — / — / — | Tra quyền từ phiên cha. Backend quyết định người gửi và trình tự. |

Cấp ngữ cảnh nội bộ tách biệt cho khởi tạo, migration, kiểm tra audit và dữ liệu mẫu. Xác thực
Admin từ `user_roles` và ghi audit trước khi cho thay đổi đặc quyền hoàn tất. Việc Customer
chỉ cần xem hoặc sửa địa chỉ trong P0 không mở quyền xóa qua API. Quyền hệ thống trực tiếp
trên `auth.users` và `storage.objects` tiếp tục theo Auth và Storage, ngoài ma trận bảng ứng dụng.

## 9. Thiết kế giao dịch checkout

### 9.1. Idempotency và thời hạn giữ kết quả

Khóa được phân vùng theo `(customer_id, idempotency_key)`. Lấy Customer từ phiên đã xác minh.
Chuẩn hóa tập ID dòng giỏ theo thứ tự ổn định, từ chối ID lặp, đưa ID địa chỉ, phương thức mô phỏng
và mã băm của dữ liệu xác nhận giá, số lượng vào nội dung băm. Có thể đối chiếu mã băm của dữ liệu
xác nhận ngay cả khi xác nhận đã hết hạn. Lưu SHA-256 và `hash_version`.
Khi gửi lại, dùng phiên bản đã lưu. Một lần xác nhận giữ nguyên khóa và nội dung. Dữ liệu xác
nhận có chữ ký và thời hạn ngắn do backend cấp, ràng buộc Customer, lựa chọn, giá và số lượng.
Kiểm tra hiệu lực xác nhận khi bắt đầu xử lý. Kết quả đã ghi được tra trước khi kiểm tra lại giỏ
hoặc thời hạn xác nhận.

**Phương án MVP** dùng một bản ghi điều phối đã commit và khóa hàng PostgreSQL trong giao dịch
nghiệp vụ. Bản ghi điều phối lưu dấu vân tay trước khi có thay đổi nghiệp vụ, nhờ đó yêu cầu
khác nội dung bị từ chối ngay cả khi lần đầu đang giữ khóa. Giao dịch nghiệp vụ giữ khóa hàng
đến commit hoặc rollback. Khi giao dịch kết thúc hoặc kết nối bị PostgreSQL đóng, khóa được
giải phóng. Lần gửi lại cùng nội dung tự đối soát trạng thái và có thể tiếp tục khi hàng đang
`processing` và khóa khả dụng. Phương án này bỏ `claim_token`, lease và tác vụ gia hạn.
[Khóa hàng PostgreSQL](https://www.postgresql.org/docs/current/explicit-locking.html) ·
[Cú pháp NOWAIT](https://www.postgresql.org/docs/current/sql-select.html)

Giữ kết quả đủ để trả lại tối thiểu **24 giờ kể từ khi ghi trạng thái kết thúc**. Kết quả thành
công ổn định là ID đơn tìm qua FK duy nhất. Kết quả từ chối xác định là mã lỗi đã ghi. Trong
cửa sổ này, yêu cầu cùng khóa và nội dung nhận lại kết quả gốc, kể cả khi giỏ đã đổi. Từ
`replay_until` trở đi, cùng khóa và nội dung đã kết thúc nhận trạng thái khóa hết hạn, hướng
người mua kiểm tra lịch sử đơn. Giữ định danh khóa, dấu vân tay và quan hệ đến đơn theo mục 14.
Cùng khóa khác nội dung luôn bị từ chối, kể cả sau hạn. Cửa sổ 24 giờ tính theo trạng thái
kết thúc và không dùng để tái phân bổ yêu cầu `processing`.

### 9.2. Thuật toán

1. **Xác thực.** Backend xác minh danh tính và quyền Customer, kể cả Seller có quyền mua.
   Kiểm tra đầu vào, khóa UUID và tính dấu vân tay theo phiên bản phù hợp.
2. **Giao dịch điều phối.** Đọc bản ghi đã commit theo Customer và khóa. Nếu chưa thấy, dùng
   UNIQUE để thêm `processing` cùng dấu vân tay. Khi gặp cạnh tranh chèn cùng khóa, đọc lại
   bằng câu lệnh mới sau khi bên thắng commit để đối chiếu, giữ thời gian chờ hữu hạn. Giao dịch
   này chỉ đăng ký khóa, chưa ghi đơn, kho hoặc giỏ.
3. **Đối chiếu và lấy khóa hàng.** Từ chối dấu vân tay khác. Với bản ghi đã kết thúc, áp dụng
   quy tắc trả kết quả hoặc hết hạn ở mục 9.1. Với `processing`, mở giao dịch nghiệp vụ
   `READ COMMITTED`, lấy `FOR UPDATE NOWAIT` trên đúng bản ghi. Nếu đang có giao dịch giữ hàng,
   rollback lần thử khóa rồi trả đang xử lý hoặc đọc lại kết quả nếu vừa hoàn tất. Sau khi lấy
   được khóa, đọc lại dấu vân tay, trạng thái và thời hạn dưới khóa. Chỉ `processing` cùng nội
   dung tiếp tục. Nếu lần điều phối chưa rõ kết quả, đối soát lại cùng khóa trước khi ghi.
4. **Kiểm tra giỏ và quyền sở hữu.** Khóa giỏ cha, sau đó các dòng được chọn theo ID và giữ khóa
   đọc địa chỉ thuộc Customer. Xác nhận danh sách không rỗng, các dòng thuộc giỏ và số lượng
   hợp lệ. Từ chối xác định ở bước này được ghi giống bước 5. Mọi đường sửa giỏ cùng khóa giỏ cha
   trước để ngăn thay đổi lựa chọn giữa giao dịch.
5. **Khóa sản phẩm và xác nhận lại.** Khóa hàng sản phẩm bằng `FOR NO KEY UPDATE` theo ID ổn định
   và đọc giá, tồn, trạng thái dưới khóa. Xác nhận mọi dòng thuộc cùng một shop. Nếu sản phẩm
   ngừng bán, dữ liệu xác nhận hết hạn, giá hoặc số lượng khác, hoặc kho không đủ, ghi
   `rejected` và hạn trả kết quả trong chính giao dịch đang giữ khóa, trước mọi ghi đơn, kho
   hoặc giỏ. Với giá và số lượng đổi, người mua xác nhận lại và dùng khóa mới cho nội dung mới.
6. **Ghi nghiệp vụ cùng giao dịch.** Tính tổng VND từ đơn giá backend và số lượng. Tạo một đơn
   `pending`, ghi dòng đơn và snapshot, trừ tồn bằng cập nhật có điều kiện còn đủ kho. Xóa
   đúng các ID dòng đã mua trong giỏ đã khóa và kiểm tra số hàng thay đổi. Ghi `succeeded`,
   `finished_at` theo đồng hồ PostgreSQL ở bước cuối và `replay_until` cách ít nhất 24 giờ thực,
   trong cùng giao dịch. Mọi dòng chưa chọn giữ nguyên.
7. **Kết thúc và đối soát timeout.** Chỉ báo thành công sau commit. Lỗi phát sinh trong phần ghi,
   lỗi khóa hoặc deadlock rollback toàn bộ giao dịch nghiệp vụ. Bản ghi điều phối đã commit vẫn
   ở `processing` nếu chưa có kết quả. Khi client hoặc Edge mất kết nối lúc commit, đọc lại bản
   ghi và đơn ở một giao dịch mới trên PostgreSQL chính bằng đúng Customer, khóa và nội dung.
   Nếu đã kết thúc, trả kết quả theo cửa sổ lưu. Nếu còn `processing`, khóa hàng phân biệt một
   giao dịch vẫn chạy với trường hợp có thể thử lại. Nếu chưa thấy bản ghi, đăng ký lại cùng
   khóa dưới UNIQUE. Nếu truy vấn đối soát chưa thực hiện được, báo chưa xác định và yêu cầu gửi
   lại cùng khóa. Người mua không đổi khóa chỉ vì timeout.

Giới hạn thời gian câu lệnh, chờ khóa và giao dịch nhàn rỗi ở PostgreSQL. Giữ mọi thao tác
trong giao dịch ngắn và gọi dịch vụ ngoài trước hoặc sau giao dịch. Khi lỗi khóa tạm thời,
thử lại hữu hạn bằng cùng khóa sau đối soát. Luồng frontend thực hiện một lệnh nghiệp vụ.
Giao dịch điều phối đứng riêng để công bố dấu vân tay, còn mọi thay đổi nghiệp vụ và kết quả
thành công luôn commit hoặc rollback cùng nhau.
[Mức cô lập READ COMMITTED](https://www.postgresql.org/docs/current/transaction-iso.html) ·
[Thứ tự khóa và xử lý deadlock](https://www.postgresql.org/docs/current/explicit-locking.html)

### 9.3. Lập luận an toàn và tình huống gửi lại

| Tình huống | Vì sao giữ được bất biến |
| --- | --- |
| Hai yêu cầu đồng thời cùng khóa | UNIQUE chọn một bản ghi điều phối, khóa độc quyền chọn tối đa một giao dịch nghiệp vụ tại một thời điểm. Giao dịch đến sau kiểm tra lại trạng thái dưới khóa, và UNIQUE `orders.checkout_request_id` chặn đơn thứ hai. |
| Cùng khóa nhưng payload khác khi lần đầu đang chạy | Dấu vân tay đã commit trước khi ghi nghiệp vụ, đọc được mà không cần chờ khóa hàng. Từ chối trước khi đọc giỏ hoặc ghi bất kỳ thay đổi nào. |
| Tiến trình dừng sau khi đăng ký hoặc sau rollback | Bản ghi `processing` còn lại. Một lần gửi lại cùng nội dung có thể lấy khóa hàng và kiểm tra lại dữ liệu. Nếu tiến trình trước quay lại, nó cũng phải lấy khóa và đọc lại trạng thái. |
| Timeout ngay sau commit | Đơn, tồn, giỏ và kết quả cùng tồn tại. Lần gửi lại tra được ID đơn kể cả khi giỏ đã mất dòng đã mua. |
| Khóa đã hết hạn hoặc lần đầu xác nhận giá đã cũ | Khóa kết thúc còn được giữ để từ chối tái sử dụng. Yêu cầu chưa kết thúc vẫn phải qua kiểm tra xác nhận khi lấy được khóa. |
| Hỏng giữa giao dịch, giá đổi hoặc dòng giỏ sai | Lỗi xác định trước khi ghi được trả rõ và có kết quả lặp. Lỗi sau khi ghi rollback toàn bộ. Giỏ không mất dòng nếu đơn chưa thành công. |

## 10. Quản lý trạng thái và tồn kho

`orders.status` có CHECK tập giá trị. Checkout tạo đơn ở `pending`. Hai giá trị
`demo_cod` và `demo_paid` ghi nhận lựa chọn thanh toán mô phỏng.

| Từ | Đến | Ai được thao tác | Tác động đến kho |
| --- | --- | --- | --- |
| `pending` | `confirmed` | Seller sở hữu shop của đơn | Giữ tồn đã trừ. Đơn ra khỏi tập có thể hoàn. |
| `confirmed` | `shipping` | Seller của đơn | Giữ nguyên tồn. |
| `shipping` | `delivered` | Seller của đơn | Giữ nguyên tồn. |
| `pending` | `cancelled` | Customer là chủ đơn | Hoàn đúng số lượng snapshot một lần. |

### 10.1. Thứ tự khóa và bất biến

| Thao tác | Thứ tự khóa | Kiểm tra dưới khóa |
| --- | --- | --- |
| Checkout | Hàng yêu cầu → giỏ cha → dòng giỏ theo ID → địa chỉ → sản phẩm theo ID tăng dần | Cùng Seller, quyền sở hữu, giá và số lượng đã xác nhận, trạng thái bán và tồn hiện hành. |
| Seller chỉnh tồn | Sản phẩm theo ID tăng dần nếu có nhiều hàng | Shop của Seller, tồn đã thấy còn khớp và kho mới cộng lượng đơn `pending` có thể hoàn không vượt miền `integer`. |
| Seller xác nhận hoặc chuyển tiến | Hàng đơn | Shop và trạng thái trước. Xác nhận giảm lượng có thể hoàn mà không thay đổi tồn, nên chỉ cần khóa đơn. |
| Customer hủy | Hàng đơn → sản phẩm theo ID tăng dần | Chủ đơn, `pending`, khôi phục theo snapshot kể cả sản phẩm đã ẩn. |

Các ràng buộc áp dụng là **tồn kho không âm**, **mỗi checkout thành công trừ đúng số lượng một
lần** và **chỉ đơn hủy hợp lệ mới hoàn kho một lần**. Giới hạn `stock_quantity + tổng số lượng có
thể hoàn từ đơn pending` trong miền `integer` bảo đảm hoàn kho vừa kiểu dữ liệu ngay cả sau khi
Seller điều chỉnh. Khi Seller chỉnh tồn tuyệt đối, gửi kèm tồn đã đọc để kiểm tra dưới khóa.
Nếu checkout hoặc hủy đã đổi giá trị, yêu cầu chỉnh cũ bị từ chối để Seller đọc lại. Tính tổng
đơn `pending` bằng số chính xác đủ rộng trong câu lệnh mới sau khi khóa sản phẩm. Checkout và
hủy cùng giữ khóa sản phẩm khi thay đổi cả tồn và trạng thái liên quan. Xác nhận song song chỉ
giảm lượng có thể hoàn và có thể làm lần chỉnh tồn bị từ chối bảo thủ nếu đọc trước commit.

Luồng hủy khóa đơn và xác minh chủ, `pending`, rồi khóa các sản phẩm và hoàn kho từ snapshot.
Cập nhật trạng thái có điều kiện sang `cancelled` và xác nhận đúng một hàng thay đổi. Hoàn kho
và chuyển trạng thái cùng commit. Nếu không chuyển được hoặc có lỗi, rollback cả phần hoàn kho.
Lần hủy đến sau đọc trạng thái dưới cùng khóa đơn. Nếu xác nhận đã thắng, hủy bị từ chối. Nếu
hủy đã thắng, yêu cầu hủy lặp trả trạng thái `cancelled` và xác nhận bị từ chối.

Các đường sửa giỏ cùng khóa giỏ trước sản phẩm nếu cần cả hai. Các đường đã khóa sản phẩm
tránh khóa ngược sang đơn hoặc giỏ. Giữ ID sản phẩm bất biến và lấy khóa cùng thứ tự để giảm
deadlock. RLS và hàm giao dịch cùng xác minh các hàng được phép tác động.

### 10.2. Ca kiểm thử cạnh tranh bổ sung

Dùng ít nhất hai kết nối PostgreSQL độc lập và điểm đồng bộ tại bước giữ khóa hoặc commit.
Các mã dưới đây là mã của tài liệu thiết kế, kèm truy vết sang ca SRS.

| Mã | Kịch bản kiểm thử | Kết quả dự kiến và truy vết |
| --- | --- | --- |
| DB-CONC-01 | Hai Customer tranh một sản phẩm có tồn 1. Giữ giao dịch đầu sau khi khóa sản phẩm rồi cho giao dịch thứ hai tiếp tục. | Một đơn thành công, tồn 0, giỏ người thất bại giữ nguyên. TC-ORDER-02. |
| DB-CONC-02 | Seller gửi giá trị tồn tuyệt đối dựa trên tồn 5. Checkout mua 2 commit trước khi Seller lấy được khóa. Đổi thứ tự cho lần thử thứ hai. | Thứ tự đầu từ chối chỉnh tồn cũ, tồn 3. Thứ tự sau checkout đọc và kiểm tra tồn đã được Seller ghi. FR-009, NFR-006, TC-ORDER-02. |
| DB-CONC-03 | Hai yêu cầu hủy cùng đơn `pending` có snapshot số lượng 2 và tồn đang là 3. | Một chuyển sang `cancelled`, cả hai phản hồi nhất quán và tồn cuối là 5. TC-ORDER-04. |
| DB-CONC-04 | Hủy và xác nhận cùng cạnh tranh trên một đơn, thử cả hai thứ tự giữ khóa. | Hủy thắng thì hoàn một lần và xác nhận bị từ chối. Xác nhận thắng thì hủy bị từ chối và tồn giữ nguyên. TC-ORDER-04. |
| DB-CONC-05 | Seller đặt tồn sát cận `integer` khi còn đơn `pending` có thể hoàn, rồi thực hiện hủy. | Giá trị làm tổng vượt cận bị từ chối. Với giá trị hợp lệ, hủy hoàn đủ mà không tràn. FR-009, NFR-006, TC-ORDER-04. |
| DB-CONC-06 | Cùng khóa và nội dung gửi lại khi hàng yêu cầu bị khóa. Sau đó mô phỏng ngắt kết nối trước commit, và trường hợp ngắt sau commit trước phản hồi. | Khi đang giữ khóa trả trạng thái đang xử lý. Sau rollback, chỉ một lần gửi lại xử lý được. Sau commit, trả lại ID đơn, kho và giỏ chỉ đổi một lần. TC-ORDER-03, TC-ORDER-06. |
| DB-CONC-07 | Giữ khóa nghiệp vụ và gửi cùng khóa với payload khác. Lặp thử trước, đúng và sau `replay_until` với kết quả đã ghi. | Payload khác luôn bị từ chối. Payload giống trả kết quả khi còn hạn, hết hạn thì trả trạng thái hết hạn. Số đơn, kho và giỏ giữ nguyên qua các lần gửi lại. TC-ORDER-03, TC-ORDER-08. |
| DB-CONC-08 | Chọn hai sản phẩm theo hai thứ tự đầu vào ngược nhau, phối hợp với hủy. Gây lỗi lần lượt sau khi ghi đơn, trừ kho và xóa dòng giỏ. | Các luồng khóa sản phẩm theo ID. Mỗi lỗi rollback đơn, dòng đơn, kho, giỏ và kết quả thành công. TC-ORDER-01, TC-ORDER-04, TC-ORDER-06. |

## 11. Thiết kế lưu trữ media

- Dùng bucket riêng tư và đường dẫn do backend cấp cho từng đối tượng. `product_images` và
  `videos` chỉ lưu khóa đối tượng, còn dữ liệu nhị phân nằm trong Storage. Đường dẫn liên kết
  đúng shop và đối tượng nghiệp vụ. `storage.objects` thuộc nền tảng và không dùng làm đích FK.
  Đối soát tồn tại đối tượng qua Storage khi hoàn tất tải và khi dọn.
- Backend kiểm tra Seller, shop và điều kiện có ít nhất một sản phẩm đang hoạt động theo `UC-10`
  trước khi mở phiên. Client nhận quyền tải có hạn cho đúng
  khóa đối tượng, ưu tiên khóa mới và không cho ghi đè. Kết thúc tải, server đối chiếu quyền,
  dung lượng thực, loại tệp và thời lượng, rồi ghi metadata đã xác minh. Áp dụng giới hạn bucket
  và quy tắc cấu hình theo `NFR-013`. Tệp chưa đủ hoặc bị từ chối ở ngoài feed.
- Tạo liên kết sản phẩm và cập nhật trạng thái công khai trong giao dịch PostgreSQL sau khi
  đối tượng đã đủ điều kiện. Storage nằm ngoài giao dịch đó. Nếu ghi DB thất bại, giữ trạng thái
  chưa công khai và dùng đối soát để dọn tệp mồ côi. Luồng dọn chỉ xóa đúng đối tượng đã kiểm tra.
- Feed trả metadata. Route phát P0 cấp riêng link ngắn hạn sau khi xác minh video còn công khai
  và đủ điều kiện. Khi Seller ẩn hoặc xóa, hoặc Admin ẩn, dừng cấp link mới và lọc khỏi feed.
  Kiểm tra tác động của cache và thời hạn link đã phát. Dọn đối tượng theo chính sách lưu trữ,
  lưu riêng nhật ký kiểm duyệt, tránh ghi URL ký hoặc bí mật vào DB và log.

[Bucket và kiểm soát truy cập Storage](https://supabase.com/docs/guides/storage/buckets/fundamentals) ·
[Cấp quyền đọc đối tượng riêng tư](https://supabase.com/docs/guides/storage/serving/downloads) ·
[Hành vi cache của link ký](https://supabase.com/docs/guides/storage/cdn/smart-cdn)

## 12. Dữ liệu mẫu demo

| Nhóm | Dữ liệu đề xuất | Mục đích sử dụng |
| --- | --- | --- |
| Danh tính và quyền | Ít nhất hai Customer, ba Seller được duyệt, một Admin, một yêu cầu Seller đang chờ và một yêu cầu bị từ chối. | So quyền giữa tài khoản, Seller kế thừa quyền Customer và truy vết duyệt. Auth tạo tài khoản thử nghiệm bằng quy trình riêng. |
| Danh mục | Ba shop, khoảng bốn danh mục và **50 sản phẩm** theo `D-007`. Có hàng công khai, ẩn, hết kho, chỉ còn một sản phẩm và giá theo nhiều mức. | Lọc, phân trang, quyền sở hữu, giao dịch tranh tồn và AI. |
| Video | 15 video mẫu có quyền sử dụng. Bao gồm nhiều liên kết của cùng shop, một sản phẩm liên kết đã bị ẩn, và mục lỗi hoặc chưa sẵn sàng ngoài feed. | Kiểm tra phát, lọc liên kết, trạng thái tải và kiểm duyệt. |
| Giỏ và đơn | Giỏ Customer có A1, A2 cùng Seller A và B1 thuộc Seller B. Hai Customer có thể chọn hàng tồn một. Đơn có `pending`, `confirmed`, `shipping`, `delivered`, `cancelled`; cả hai lựa chọn thanh toán mô phỏng. | Chọn riêng A1, giữ A2 và B1. Dùng snapshot để kiểm thử hủy, kiểm kho và biên 24 giờ. |
| AI | Ít nhất 30 truy vấn tiếng Việt, có ngân sách, trường hợp không kết quả, sản phẩm ẩn, giá hoặc thuộc tính thiếu và thay đổi tồn kho. | Đo tỷ lệ ID hợp lệ, thông tin sai và trạng thái rỗng. Các lượt tư vấn P0 dùng danh mục có thật trong dữ liệu mẫu. |

Dùng tên giả, địa chỉ thử nghiệm và email miền `example.test` trong bộ mẫu mô tả. Thông tin
đăng nhập và bí mật của môi trường thử do nhóm cấu hình qua kho bí mật. Khi tạo dữ liệu thử
ở giai đoạn triển khai, đơn mẫu phải có snapshot, khóa checkout và số dư tồn kho nhất quán.
Thực hiện luồng fixture tạo đơn, xác nhận, hủy hoặc đặt trạng thái qua giao dịch chuyên trách
để tái lập bằng chứng. Dữ liệu mẫu ở đây là đề xuất theo `NFR-015`, không gồm script hay
dữ liệu người thật.

## 13. Ma trận truy vết SRS

| Phạm vi | FR | NFR và UC | BR | Bằng chứng dự kiến |
| --- | --- | --- | --- | --- |
| Danh tính, hồ sơ, phân quyền | FR-001, FR-002, FR-003, FR-004, FR-005 | NFR-004, NFR-005, NFR-008, NFR-014 · UC-01 | — | FK Auth, quyền hàng và mã phiên. TC-AUTH-01 đến TC-AUTH-08. |
| Seller và shop | FR-006, FR-007, FR-013 | NFR-004, NFR-012 · UC-02, UC-04 | BR-001, BR-002, BR-011 | Một shop một chủ, hàng đợi, giao dịch duyệt và audit. TC-ADMIN-02. |
| Danh mục và dữ liệu AI | FR-008, FR-009, FR-010, FR-011, FR-012, FR-032 | NFR-002, NFR-004, NFR-006, NFR-007 · UC-03, UC-04, UC-12 | BR-002, BR-005, BR-007, BR-010, BR-012 | Tách shop, giá/kho hợp lệ và truy vấn dữ liệu hoạt động. TC-PROD-01, TC-AUTH-06, TC-AI-01. |
| Giỏ, đơn, checkout và hủy | FR-014, FR-015, FR-016, FR-017, FR-018, FR-019, FR-020, FR-021 | NFR-004, NFR-006, NFR-008, NFR-014 · UC-05, UC-06, UC-07, UC-08 | BR-003, BR-004, BR-005, BR-006, BR-008, BR-009 | FK ghép, khóa hàng, snapshot, ngăn xóa dòng ngoài lựa chọn, hoàn kho lặp và chống dùng lại khóa hết hạn. TC-ORDER-01 đến TC-ORDER-08. |
| Video ngắn | FR-022, FR-023, FR-024, FR-025, FR-026, FR-027 | NFR-003, NFR-004, NFR-013 · UC-09, UC-10 | BR-002, BR-007, BR-010 | FK ghép cùng shop, metadata, quyền phát và đọc liên kết. TC-VIDEO-01, TC-VIDEO-02, TC-ADMIN-01. |
| Trợ lý AI P0 | FR-030, FR-031, FR-032, FR-033, FR-034 | NFR-005, NFR-007, NFR-014 · UC-12 | BR-007, BR-012 | Truy xuất từ danh mục đã lọc, xác minh ID, giá, tồn kho và thuộc tính với dữ liệu thật. TC-AI-01, TC-AI-02. |
| Quản trị | FR-036, FR-037, FR-038 | NFR-004, NFR-012, NFR-014 · UC-14, UC-15 | BR-010 | Cột được phép, phê duyệt Seller, ẩn video/sản phẩm và nhật ký. TC-ADMIN-01, TC-ADMIN-02. |
| Tái lập demo và tính nhất quán | Các FR P0 được phân bổ | NFR-001, NFR-009, NFR-010, NFR-011, NFR-015 | — | Dữ liệu dùng chung, kiểu dữ liệu và ràng buộc có phiên bản, bằng chứng theo nền tảng, thử phục hồi. TC-PLAT-01, TC-PLAT-02. |
| P1 | FR-028, FR-029, FR-035, FR-039 | NFR-004, NFR-014 · UC-11, UC-13, UC-15 | — | Bốn bảng dự kiến P1, báo cáo dùng tổng hợp dữ liệu hiện có. Quyền và dữ liệu lưu giữ sẽ nghiệm thu khi P1 được duyệt. |

## 14. Lưu giữ dữ liệu và các điểm cần xác nhận

### 14.1. Chính sách tối thiểu đề xuất cho demo

Dùng dữ liệu tổng hợp. Chỉ giữ thông tin cần cho vận hành và nghiệm thu demo, giới hạn quyền
đọc như mục 8. Đề xuất dọn môi trường và bản sao demo trong vòng 30 ngày sau khi kết thúc
nghiệm thu, trừ dữ liệu tổng hợp cần giữ làm bằng chứng theo quyết định của nhóm.

| Dữ liệu | Phạm vi và thời gian giữ đề xuất |
| --- | --- |
| `addresses` | Giữ địa chỉ hiện hành phục vụ checkout trong thời gian demo. Giới hạn đọc theo chủ. Việc sửa địa chỉ không làm thay đổi đơn. Loại bản dư và bản sao cùng đợt dọn môi trường. |
| Snapshot đơn | Giữ dữ liệu nhận hàng trong môi trường bảo vệ đủ cho xử lý và nghiệm thu đơn. Bản xuất làm bằng chứng chỉ giữ định danh giả hoặc dữ liệu tổng hợp cần thiết, loại tên, số điện thoại và địa chỉ. Giữ nguyên snapshot tên sản phẩm, đơn giá và số lượng cho các đơn còn được lưu. |
| `audit_logs` | Giữ thời điểm, tác nhân, hành động, đối tượng và mã tương quan đến khi hoàn thành rà soát demo. Chỉ người được giao rà soát đọc. Loại token, nội dung yêu cầu, địa chỉ và số điện thoại. Khi cần giữ bằng chứng lâu hơn, xuất kết quả đã giảm định danh. |
| `checkout_requests` | Giữ kết quả tối thiểu 24 giờ sau khi hoàn tất. Sau hạn, giữ hàng nhận diện đã dùng gồm chủ, khóa, dấu vân tay, phiên bản và trạng thái. Hàng liên kết đơn phải còn trong suốt vòng đời đơn. Hàng còn lại được giữ trong phạm vi dữ liệu demo còn nhận yêu cầu cũ, gồm trường hợp kết quả từ chối. Không chuyển payload hoặc thông tin nhận hàng vào bảng này. |

Thực hiện dọn theo chính sách vận hành sau khi nhóm duyệt. Ngừng nhận checkout mới, đối soát
các giao dịch đang chạy và đóng cửa sổ trả kết quả cuối cùng trước khi dọn. Thu hồi quyền môi
trường và đối chiếu vòng đời bản sao lưu. Nếu một môi trường vẫn có thể nhận yêu cầu cũ, giữ
hàng nhận diện khóa hoặc một cơ chế tương đương có khả năng từ chối chắc chắn khóa cũ.
Thiết kế hiện tại dùng các cột riêng
cho snapshot nhận hàng, nên về sau có thể tách hoặc ẩn danh chúng theo quy trình được duyệt mà
vẫn giữ lịch sử sản phẩm, trạng thái và đối soát đơn. Việc xử lý tài khoản nằm ngoài phạm vi MVP.

### 14.2. Những điểm còn cần xác nhận

| Chủ đề | Điểm cần chốt hoặc kiểm thử trên môi trường được phép |
| --- | --- |
| Kết nối và RLS | Supabase hỗ trợ phương án về mặt tài liệu. Cần thử TLS, driver, role tùy chỉnh, grants và chủ hàm trên dự án thật hoặc môi trường tương đương. Kiểm tra context qua pool, xác minh JWT/Guest và danh sách cột Admin. |
| Phạm vi phiên Auth | Chốt thu hồi refresh token, thời hạn access token và chính sách từ chối tức thời theo ADR-001. |
| Checkout | Kiểm thử biên khóa, pool chờ, rollback sau timeout, commit chưa rõ, cùng khóa khác nội dung và lỗi cạnh tranh. Chốt thời gian chờ hữu hạn, mã phản hồi và cách mang dữ liệu xác nhận trong hợp đồng. |
| Lưu giữ | Xác nhận mốc dọn dữ liệu demo, bản sao lưu, thời hạn giữ bằng chứng và người có quyền thực hiện. |
| Media và demo | Chốt môi trường thiết bị, giới hạn bucket và TTL link phát. Kiểm thử video ẩn, kết nối di động và tình huống PostgreSQL và Storage lệch trạng thái. |

## 15. Ghi nhận thay đổi sau rà soát

| Nội dung | Thay đổi và lý do |
| --- | --- |
| Kết nối Supabase | Chọn Supavisor transaction mode với role PostgreSQL riêng. Xác định đường kết nối, ngữ cảnh giao dịch, grants, chủ hàm và ranh giới giữa JWT, DSN và khóa đặc quyền. Giữ schema `app` riêng tư để các bảng nghiệp vụ đi qua backend. |
| Checkout và idempotency | Bỏ `claim_token`, lease và chỉ mục theo lease. Giữ bản ghi dấu vân tay đã commit, dùng khóa hàng và đọc lại trạng thái. Cách này giữ khả năng phân biệt payload trong lúc đang chạy và phục hồi sau rollback với ít trạng thái hơn. Chốt đối soát timeout và từ chối tái sử dụng khóa sau hạn. |
| Tồn kho | Làm rõ thứ tự khóa giữa checkout, chỉnh tồn, xác nhận và hủy. Giữ khóa đơn làm điểm cạnh tranh trạng thái và bổ sung kiểm tra tồn cũ khi Seller chỉnh. Thêm ca kiểm thử cho chờ khóa, biên kiểu số, hủy lặp và lỗi giữa giao dịch. |
| Tiền và lưu dữ liệu | Chuẩn hóa VND nguyên bằng `bigint`, tính trung gian chính xác đủ rộng và kiểm tra cận. Đề xuất chính sách tối thiểu cho địa chỉ, snapshot, audit và khóa checkout. |
| Mô hình và phạm vi | Giữ 16 bảng P0, 4 bảng P1, các khóa quan hệ, bất biến nghiệp vụ và mã yêu cầu đã duyệt. Nhóm đã phê duyệt bộ thiết kế ngày 24/11/2026. Các giả định trên Supabase vẫn cần kiểm thử trong Giai đoạn 3. |
