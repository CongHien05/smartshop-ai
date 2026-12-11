# T012 · Ma trận quyền P0 và kế hoạch T013

**T012 · NEEDS DECISION. T013 local · PARTIAL.** Đã đối chiếu quyền hiệu dụng qua API trên 16 bảng `app`. Migration local bổ sung rào RLS từ chối cho runtime/writer. Quyền nghiệp vụ và projection bên dưới chờ phê duyệt và ngữ cảnh xác minh. [Migration T013](../../supabase/migrations/20261201215500_foundation_rls.sql) · [Bộ ca SQL T012](../../supabase/tests/database/access_test.sql) · [Database Design §8–10](../database/DATABASE-DESIGN-v1.0.md#8-thiết-kế-rls-và-quyền-truy-cập) · [Architecture §6–7](../architecture/SYSTEM-ARCHITECTURE-v1.0.md#6-xác-thực-phân-quyền-và-bảo-vệ-dữ-liệu) · [API Design §2–7](../api/API-DESIGN-v1.0.md#2-quy-ước-api) · [Spec BF-AC-03/04/08](../../specs/001-backend-foundation/spec.md#tiêu-chí-thành-công-đo-được) · [Tasks T012–T016](../../specs/001-backend-foundation/tasks.md)

## Baseline và ngữ cảnh tin cậy

- T004 tạo `app_owner`, `app_writer`, `app_runtime` và ACL mặc định từ chối. T006–T009 tạo 16 bảng, bật RLS và tạo FK/constraint. Baseline chưa có policy nghiệp vụ. Không dùng executor migration, owner hoặc `service_role` để chứng minh quyền ứng dụng.
- T013 giai đoạn local yêu cầu đúng baseline trên và kiểm drift owner, role, membership, policy, routine và ACL. Policy `t013_pending_verified_context` là restrictive `FOR ALL` với `USING (false)` và `WITH CHECK (false)` cho runtime/writer trên từng bảng. Không có grant dữ liệu, routine hoặc EXECUTE mới. App vẫn nằm ngoài Data API theo cấu hình đã duyệt.
- `api-v1-public` dùng Guest tường minh với ID rỗng cho đúng 7 route PUB chỉ đọc. `api-v1-private` yêu cầu JWT thật và handler kiểm chữ ký, issuer, audience, hạn dùng, UUID `sub` và project. Quyền lấy từ DB theo actor và quan hệ sở hữu. Payload, header do client đặt và metadata người dùng sửa được không cấp quyền. Admin chỉ có quyền được nêu, Seller dùng thêm quyền Customer đã được cấp.
- Driver không tự nhận JWT như Data API. Backend mở transaction, gắn actor và loại ngữ cảnh bằng cấu hình cục bộ trên cùng kết nối, rồi thực hiện truy vấn đã định/tham số hóa. Ngữ cảnh thiếu, dạng sai, Guest có UUID, actor thiếu UUID hoặc không khớp danh tính đã xác minh đều bị từ chối. Không đổi JWT không hợp lệ thành Guest trên route bảo vệ. Kết nối tái sử dụng phải sạch sau commit và rollback.
- `app` nằm ngoài Data API. `app_runtime` chỉ có SELECT giới hạn và EXECUTE theo allowlist, không DML trực tiếp, không `SET ROLE` sang owner/writer. Hàm ghi `SECURITY DEFINER` thuộc `app_writer` NOLOGIN, không sở hữu bảng, không BYPASSRLS. Chặn quyền mặc định của PUBLIC, `anon`, `authenticated`, `service_role` trên đối tượng `app`; giới hạn cả quyền cột, hàm và trường trả về. Khóa Storage đặc quyền chỉ dùng ở đường riêng đã kiểm quyền đối tượng.

[T004 roles và ACL](../../supabase/migrations/20261128180238_foundation_schema_roles.sql) · [T006 danh tính](../../supabase/migrations/20261129150817_foundation_identity.sql) · [T007 catalog](../../supabase/migrations/20261129152232_foundation_catalog.sql) · [T008 giỏ và đơn](../../supabase/migrations/20261129153024_foundation_orders.sql) · [T009 media và audit](../../supabase/migrations/20261129153925_foundation_media_audit.sql)

## Ma trận 16 bảng

Mỗi ô theo thứ tự **SELECT / INSERT / UPDATE / DELETE**. Dấu **—** là từ chối. Quyền ghi có tên nghiệp vụ chỉ thực hiện qua hàm được duyệt. Các cột ID chủ và trường nhạy cảm lấy từ nguồn server hoặc chiếu theo contract. Quyền nội bộ bảo trì, fixture, Auth, Storage và migration được duyệt riêng.

| Bảng | Guest | Customer | Seller | Admin | Ranh giới hàng, cột và truy cập chéo |
| --- | --- | --- | --- | --- | --- |
| `profiles` | — / — / — / — | mình / — / tên mình / — | mình / — / tên mình / — | mình, projection quản trị khi duyệt / — / tên mình / — | `id=actor` cho `/me`, khởi tạo Auth idempotent qua server. Quyền xem hồ sơ khác chỉ qua route Admin với projection được chốt. Customer A không đọc hay đổi tên B. |
| `user_roles` | — / — / — / — | — / — / — / — | — / — / — / — | — / cấp Seller khi duyệt / — / — | Role kiểm bằng DB. `/me` có tập role của mình, `/admin/users` dùng projection nội bộ đã duyệt. Không đọc bảng tự do hoặc tự cấp role. Tạo Customer khi init, tạo Admin chỉ qua quy trình nội bộ. |
| `seller_applications` | — / — / — / — | của mình trong nghiệp vụ / gửi của mình / — / — | kiểm của mình nội bộ / — / — / — | hàng đợi được cấp / — / duyệt hoặc từ chối / — | `customer_id=actor` cho luồng của mình. Một hồ sơ pending mỗi Customer; không có route lịch sử cho Customer. `reviewed_by/at` từ server. Admin không sửa trường sở hữu. |
| `shops` | công khai / — / — / — | công khai / — / — / — | công khai hoặc shop mình / — / — / — | công khai / tạo khi duyệt / — / — | `owner_id=actor` và role Seller đã xác minh cho sở hữu. Phần public chỉ `id,name` của shop đủ điều kiện. Selector shop từ server, Seller A không quản trị shop B. |
| `categories` | đang hoạt động / — / — / — | như Guest / — / — / — | như Guest / — / — / — | như Guest / — / — / — | `is_active` và projection `id,name,slug`. Khởi tạo dữ liệu mẫu có quyền riêng; không có route P0 để sửa danh mục. |
| `products` | công khai / — / — / — | công khai / — / — / — | công khai hoặc shop mình / bản nháp shop mình / cột được phép shop mình / — | dữ liệu kiểm duyệt cần thiết / — / ẩn / — | Public yêu cầu `status='active'`, `moderation_hidden_at IS NULL`, shop đủ điều kiện, ảnh và trường bắt buộc theo thiết kế. Guest thấy `in_stock` trong phần dữ liệu tồn. Seller B không đọc draft hoặc quản lý tồn của A. `shop_id` và trường moderation không sửa qua Seller. Checkout/hủy cập nhật tồn qua hàm riêng. |
| `product_images` | qua sản phẩm công khai / — / — / — | như Guest / — / — / — | công khai hoặc shop mình / qua product patch / qua product patch / qua product patch | như Guest / — / — / — | Kế thừa quyền từ product và shop; giới hạn danh sách ảnh, token và vị trí. Không gắn asset khác sản phẩm/shop. API cấp URL theo quyền hiện hành, không trả đường dẫn Storage thô. |
| `addresses` | — / — / — / — | của mình / của mình / của mình / — | của mình khi mua / của mình / của mình / — | — / — / — / — | `customer_id=actor`; Seller nhận snapshot tối thiểu từ đơn shop mình, không đọc bảng địa chỉ Buyer. Tên, điện thoại, địa chỉ là dữ liệu riêng. |
| `carts` | — / — / — / — | của mình / khởi tạo của mình / nội bộ giỏ mình / — | như Customer / như Customer / như Customer / — | — / — / — / — | `customer_id=actor`; khóa giỏ cha trước thay đổi. Giỏ của một Buyer chứa nhiều shop, quyền Seller không cấp quyền đọc giỏ mua của người khác. |
| `cart_items` | — / — / — / — | giỏ mình / giỏ mình / giỏ mình / giỏ mình | như Customer / như Customer / như Customer / như Customer | — / — / — / — | Qua `carts.customer_id`. Số lượng 0 xóa theo API; thêm/sửa phải theo điều kiện bán. Dòng có sản phẩm ẩn vẫn nhận diện để xóa, projection product trả null khi không công khai. |
| `checkout_requests` | — / — / — / — | kết quả mình / đăng ký qua checkout / — / — | như Customer / như Customer / — / — | — / — / — / — | Khoá duy nhất theo buyer + key. Chỉ trả kết quả đã lọc, loại `request_hash` và dữ liệu điều phối. Hàm nghiệp vụ cập nhật trạng thái nội bộ dưới khóa, không cấp UPDATE tùy ý. |
| `orders` | — / — / — / — | đơn mình mua / checkout / hủy hợp lệ / — | mua của mình hoặc đơn shop mình / checkout khi mua / hủy khi là Buyer hoặc tiến trạng thái shop mình / — | tóm tắt được cấp / — / — / — | Route mua kiểm `buyer_id=actor`, route bán kiểm Seller sở hữu shop. Buyer xem snapshot đơn mua của mình. Seller thấy shipping chỉ ở chi tiết đơn shop mình và theo projection được duyệt. Danh sách Seller/Admin không có shipping. |
| `order_items` | — / — / — / — | theo đơn mình / checkout / — / — | theo đơn mình hoặc đơn shop mình / checkout khi mua / — / — | — / — / — / — | Qua đơn cha và FK ghép cùng shop với product. Snapshot bất biến. P0 chỉ có danh sách đơn Admin. |
| `videos` | công khai sẵn sàng / — / — / — | như Guest / — / — / — | công khai hoặc quản lý shop mình / mở phiên shop mình / shop mình / xóa mềm shop mình | dữ liệu kiểm duyệt cần thiết / — / ẩn / — | Public yêu cầu ready, public, đã publish, chưa moderation ẩn/chưa xóa và shop đủ điều kiện; kiểm lại khi cấp link. Xóa mềm là UPDATE nội bộ; SQL DELETE bị chặn. Không trả object path hoặc upload token ngoài luồng. |
| `video_products` | liên kết công khai / — / — / — | như Guest / — / — / — | công khai hoặc shop mình / gắn cùng shop / — / gỡ shop mình | như Guest / — / — / — | Hai đầu đều đủ điều kiện public khi đọc Guest. FK ghép cùng shop. Thay danh sách qua giao dịch, kiểm video và product cùng shop, sản phẩm đang bán lúc gắn. |
| `audit_logs` | — / — / — / — | — / — / — / — | — / — / — / — | — / — / — / — | Hàm nghiệp vụ tự ghi audit cùng transaction duyệt, từ chối Seller hoặc ẩn nội dung. Actor/request ID từ server. Chỉ quy trình audit nội bộ có SELECT. Không có hàm audit ghi tùy ý, sửa hoặc xóa cho runtime. |

## Checkout, kho và audit

1. Quote dùng actor xác minh, chỉ đọc giỏ và địa chỉ của Buyer đó. Dùng đúng một shop cho tập đã chọn, kiểm trạng thái bán, giá và tồn. Buyer A dùng dòng giỏ hoặc địa chỉ của B bị từ chối trước khi ghi.
2. Đăng ký điều phối tách transaction theo `(customer_id, idempotency_key)`. Đối chiếu hash, lấy khóa hàng `NOWAIT`, khóa giỏ cha và dòng đã chọn, khóa đọc địa chỉ và khóa các sản phẩm theo thứ tự ID ổn định. Kiểm lại trạng thái dưới khóa và chỉ truy cập kho thuộc tập sản phẩm đã xác minh.
3. Ghi một đơn, dòng đơn và snapshot nhận hàng, trừ tồn có điều kiện, xóa đúng dòng giỏ được mua, ghi kết quả và mốc replay trong một transaction nghiệp vụ. Lỗi rollback toàn bộ thay đổi nghiệp vụ; điều phối đã commit có thể còn `processing`. Cùng nội dung/cùng khóa tra kết quả trước, khác nội dung bị từ chối. Mất phản hồi lúc commit thì đối soát trên giao dịch mới bằng cùng Buyer và khóa; test cửa sổ trả kết quả tối thiểu 24 giờ.
4. Hủy chỉ do Buyer của đơn còn `pending`, hoàn kho cùng transaction kể cả sản phẩm đã ẩn. Giới hạn qua dòng đơn và SKU đã khóa. Tiến trạng thái chỉ do Seller của shop theo bước API đã duyệt. Seller chỉnh tồn phải so tồn kỳ vọng dưới khóa và giữ tồn mới cộng lượng có thể hoàn từ đơn `pending` trong miền `integer`. Cấm đổi `buyer_id`, `shop_id`, snapshot hoặc chỉnh kho qua quyền thông thường của Buyer.
5. Duyệt/từ chối Seller và ẩn nội dung ghi audit cùng transaction. Duyệt phối hợp khóa hồ sơ, cấp role và tạo đúng một shop cho Seller, với một audit cho lần quyết định. Ca lặp trả trạng thái hiện tại theo contract. Lỗi ghi audit làm rollback tác vụ đặc quyền.

[Database Design §9–10](../database/DATABASE-DESIGN-v1.0.md#9-thiết-kế-giao-dịch-checkout) · [API Checkout §7](../api/API-DESIGN-v1.0.md#7-checkout-api-chi-tiết)

## Quyết định projection

| Route | Phạm vi đề xuất |
| --- | --- |
| `GET /admin/orders` | Theo API §5: `id, shop_id, status, payment_method, total_amount, currency, created_at`. Không trả shipping, chi tiết dòng đơn hoặc dữ liệu checkout nội bộ. |
| `GET /admin/seller-applications` | `id, customer_id, status, created_at, reviewed_at` theo kiểu `SellerApplication`. Trường khác như email, thông tin phiên hoặc `reviewed_by` không đưa vào response. |
| `GET /admin/users` | **NEEDS DECISION.** Đề xuất đúng `id, display_name, roles, created_at` theo `AdminUserSummary` tại API v1.0 §5, với `created_at` lấy từ profile. Chỉ xem xét email đã che một phần nếu có nhu cầu quản trị được duyệt. Chỉ xem xét `account_status` nếu có nguồn trạng thái đáng tin cậy đã chốt. Hai trường này chưa có trong API và bị loại khỏi projection hiện tại. Không cấp quyền đọc Auth thô. |
| `PATCH /admin/content/{id}/visibility` | Hàm nội bộ chỉ đọc ID, loại và trạng thái cần để ẩn một đối tượng. Trả đúng `id, resource_type, visible`. Mọi projection kiểm duyệt rộng hơn cần **NEEDS PROJECT LEAD DECISION**. |
| `GET /seller/orders` và `GET /seller/orders/{id}` | Chỉ đơn thuộc shop Seller đã xác minh từ DB. Danh sách dùng `OrderSummary` và bỏ shipping. Chi tiết chỉ trả các trường xử lý đơn được cấp. **NEEDS DECISION.** API yêu cầu giao nhận tối thiểu nhưng chưa chốt tập trường và trạng thái. Đề xuất chỉ chiếu các trường thực sự cần từ snapshot đơn, xét `confirmed`/`shipping` khi cần giao hàng. Chờ Lead xác nhận hoặc mở rộng có căn cứ trước khi cấp quyền. Seller không được truy cập sổ địa chỉ hoặc toàn bộ đơn của Buyer. |
| `GET /orders/{id}` | Buyer của đơn nhận snapshot theo `AddressInput`. Seller có quyền mua chỉ dùng projection Buyer nếu là `buyer_id` của đơn. |

Đề xuất trên giữ nguyên API v1.0. Các lựa chọn còn ảnh hưởng response phải được Lead duyệt trước khi triển khai. [Kiểu phản hồi API](../api/API-DESIGN-v1.0.md#5-request-và-response-schemas-quan-trọng) · [Quyết định mở](../api/API-DESIGN-v1.0.md#122-các-điểm-cần-nhóm-xác-nhận)

## Quyền SQL và allowlist đề xuất

- `app_runtime` có USAGE trên `app`, SELECT theo cột đã duyệt dưới RLS và EXECUTE đúng chữ ký đã duyệt. Đề xuất SELECT trực tiếp chỉ cho cột projection không nhạy cảm và cột cần lọc/sắp xếp đã review, như `shops(id,name)`, `categories(id,name,slug,is_active)` và trường tóm tắt catalog/đơn được phép. Địa chỉ, tồn thô, chuỗi Storage và shipping đi qua phép chiếu hẹp kiểm quyền. Không cấp SELECT trực tiếp trên `auth.users`, `user_roles`, `checkout_requests`, `audit_logs` hoặc ba cột shipping của `orders`. Cấm ghi bảng, CREATE trong schema, TRUNCATE và SET ROLE sang owner/writer.
- Đề xuất hàm ghi `SECURITY DEFINER` do `app_writer` sở hữu, quyền theo cột và từng thao tác. Dùng `search_path = pg_catalog, pg_temp` với tên quan hệ/hàm ứng dụng đầy đủ schema, không SQL động. Writer không sở hữu bảng và vẫn chịu RLS. Thu hồi mặc định EXECUTE khỏi PUBLIC và mọi role Data API trước khi cấp. View hoặc hàm đọc dùng quyền invoker nếu đáp ứng đủ. Projection cần đặc quyền dùng hàm đọc hẹp đã review riêng, có kiểm quyền và vẫn chịu RLS.
- Đề xuất danh mục EXECUTE theo nghiệp vụ, mỗi mục có chữ ký thực tế được Lead duyệt trước grant. Hàm nội bộ phụ trợ, lookup role thô và thao tác audit riêng không thuộc allowlist cho runtime.

| Allowlist theo nghiệp vụ đề xuất | Đầu vào và giới hạn |
| --- | --- |
| Khởi tạo/cập nhật hồ sơ, gửi đơn Seller | Khởi tạo theo actor đã xác minh; cập nhật chỉ tên; gửi đơn của mình theo điều kiện C chưa là Seller. Không nhận role hoặc actor từ caller. |
| Thêm/sửa địa chỉ, đặt số lượng giỏ | Chỉ địa chỉ và giỏ của actor. Kiểm trường được phép và khóa giỏ đúng thứ tự. |
| Đăng ký checkout, hoàn tất checkout, hủy đơn mua, chuyển tiến đơn bán | Kiểm actor, giỏ, địa chỉ, idempotency, đơn và shop trong từng hàm. Không cấp hàm chỉnh tồn hoặc đổi trạng thái tùy ý. |
| Tạo/sửa sản phẩm và đồng bộ ảnh | Chốt shop từ DB. Cột bất biến, tồn kỳ vọng và tài sản đã kiểm bắt buộc. |
| Mở phiên, xác minh hoàn tất, sửa liên kết hoặc xóa mềm video | Shop và object được kiểm phía server. Liên kết chỉ cùng shop. |
| Duyệt/từ chối Seller, ẩn product/video | Admin từ DB. Ghi audit nguyên tử trong hàm nghiệp vụ. Approval chỉ cấp Seller, không cấp Admin. |
| Đọc có giới hạn | `/me`, địa chỉ của actor, kết quả checkout và projection đơn theo quyền. Tồn thô chỉ trong phạm vi Seller quản lý. Dữ liệu cần ký media để ở đường nội bộ theo quyền đối tượng. Thêm projection Admin và Seller shipping vào allowlist sau khi Lead duyệt chính xác fields, điều kiện và chữ ký. |

Đối chiếu chính xác schema, tên hàm và kiểu đối số, kể cả overload. Giữ quyền gọi helper ngoài runtime và kiểm lookup `user_roles` không đệ quy qua policy của chính bảng này. Phương án lookup nội bộ phải nêu rõ role sở hữu và policy không đệ quy trước khi cấp.

### Chữ ký cần review trước khi cấp EXECUTE

Các tên dưới đây thuộc schema `app` và là đề xuất cho migration kích hoạt. **Allowlist đã kích hoạt cục bộ (LOCAL PASS · HOSTED NOT VERIFIED)** hiện gồm đúng 3 hàm Cart thuộc Sprint 6A (`20261211140000_buyer_cart_rls.sql`): `app.cart_has_buyer_access()`, `app.read_own_cart()`, `app.set_cart_quantity(uuid, integer)` — tất cả do `app_writer` sở hữu, `SECURITY DEFINER`, cố định `search_path = pg_catalog, pg_temp` và `row_security = on`, có `ALTER DEFAULT PRIVILEGES FOR ROLE app_writer` thu hồi `PUBLIC EXECUTE`; helper nội bộ `app.cart_writer_buyer_id()` là `SECURITY INVOKER` và bị từ chối đối với `app_runtime`. Toàn bộ chữ ký khác dưới đây vẫn chưa kích hoạt. ID trong đối số là tài nguyên đích, chưa có giá trị cho tới khi hàm xác minh quyền theo actor và quan hệ trong DB. Không nhận actor, role, shop, giá snapshot hay trạng thái tuỳ ý từ caller. `jsonb` chỉ chứa trường được API cho phép, reject khóa ngoài danh sách. Sử dụng loại trả về hẹp theo projection đã được duyệt.

Ba chữ ký ưu tiên review là `read_seller_order(uuid)`, `cancel_buyer_order(uuid)` và `review_seller_application(uuid,text)`. Cả ba ở trạng thái **NEEDS DECISION** về chữ ký, phạm vi projection hoặc quyền gọi cụ thể. Chưa có hàm hay grant EXECUTE tương ứng.

| API / phạm vi | Chữ ký ứng viên để duyệt |
| --- | --- |
| `GET/PATCH /me` và `POST /seller-applications` | `ensure_profile()`, `update_profile(text)`, `submit_seller_application()`. GET dùng init idempotent khi cần, role Customer do server cấp. |
| `GET/POST /addresses`, `PATCH /addresses/{id}`, `PUT /cart` | `list_own_addresses(integer,text)`, `create_address(text,text,text)`, `update_address(uuid,jsonb)`, `set_cart_quantity(uuid,integer)`. Cart init nếu luồng đọc cần thì xin duyệt riêng. |
| `POST /checkout/quote`, `POST /checkout` | `quote_checkout(uuid[],uuid,text)`, `register_checkout(uuid,bytea,smallint)`, `finalize_checkout(uuid,uuid[],uuid,text,text)`, `read_checkout_result(uuid)`. Hash và dữ liệu xác nhận do server kiểm. Hàm finalize phải kiểm cùng nội dung và quyền dưới khóa. |
| `GET /orders/{id}`, `GET /seller/orders/{id}` và hai route PATCH đơn | `read_buyer_order(uuid)`, `read_seller_order(uuid)`, `cancel_buyer_order(uuid)`, `advance_seller_order(uuid,text)`. Seller shipping chờ Lead duyệt. |
| `POST/PATCH` sản phẩm Seller | `create_seller_product(uuid,text,bigint,text,jsonb)`, `update_seller_product(uuid,jsonb)`. Shop xác định từ DB. Ảnh chỉ thay qua sản phẩm với token được xác minh. |
| Mở/hoàn tất phiên, PATCH và DELETE video Seller | `open_seller_video_upload(text,bigint)`, `finalize_seller_video_upload(uuid)`, `update_seller_video(uuid,jsonb)`, `soft_delete_seller_video(uuid)`. Xác minh metadata Storage theo luồng riêng. |
| Admin xét duyệt và ẩn nội dung | `review_seller_application(uuid,text)`, `hide_content(text,uuid)`. Audit là thao tác nội bộ nguyên tử, không có hàm ghi audit riêng cho runtime. |
| Admin danh sách | `list_admin_seller_applications(text,integer,text)`, `list_admin_orders(text,uuid,integer,text)`, `list_admin_users(integer,text)`. Danh sách người dùng chờ Lead duyệt trường. |

Các route đọc còn lại ưu tiên projection/truy vấn đã định dưới RLS. Nếu cần đọc giới hạn để ký media hoặc tính `in_stock` mà không lộ cột nguồn, duyệt riêng chữ ký và quyền trước khi đưa vào allowlist. Không suy ra EXECUTE từ route tồn tại. Kiểm đủ chữ ký, owner, schema, default ACL và mọi overload trước khi kích hoạt.

## Ranh giới T013–T016

- T013 kiểm tính hợp lệ của context, quyền từ `user_roles`, và sở hữu từ các khóa trong DB. Dùng `USING` cho hàng hiện tại và `WITH CHECK` cho hàng sau thay đổi. Không nhận `actor_id` hay role như tham số do client điều khiển. Kiểm policy permissive hợp nhất có mở chéo phạm vi mua/bán hoặc route hay không.
- T014 gắn `app.actor_id` và `app.actor_kind` cục bộ vào đúng transaction/kết nối. T015 xác minh JWT và cung cấp UUID `sub` cho backend. Hai trường GUC được tin trong ranh giới kết nối backend; SQL không tự xác thực một UUID đúng cú pháp do chính DB login tin cậy cố tình đặt. Giữ DSN server-side, cấm SQL tùy ý, dùng truy vấn tham số hóa và ràng buộc channel/route ở Edge. Ca giả mạo UUID hợp lệ, role client và JWT phải được chứng minh tại Edge ở T014/T015–T016.
- T016 mới chạy JWT thật, thử Data API, và luân phiên Buyer A/B với Guest trên cùng kết nối sau commit/rollback. Kết quả DB baseline T012 chưa chứng minh các luồng đó.

## Kế hoạch triển khai T013

1. Chốt ma trận và cột theo từng route trước khi viết migration mới. [access_test.sql](../../supabase/tests/database/access_test.sql) tách ca catalog baseline khỏi ca cần policy, fixture nhiều chủ hoặc Edge. Giữ các quyền chưa có hợp đồng hoặc còn chờ xác nhận ở default deny.
2. Thiết kế predicate fail closed cho Guest, actor và sở hữu. Chọn cách kiểm role nội bộ không đệ quy trên `user_roles`. Các đường đọc shop hợp lệ, kiểm vai trò và projection Admin phải có phạm vi rõ, không lộ quyền đọc bảng dưới vai trò ứng dụng. Chốt helper, chủ hàm, quyền và cơ chế chống vòng lặp trước khi mở grant.
3. Tách policy đọc và policy writer theo bảng/thao tác. Rà `USING` cho hàng hiện tại và `WITH CHECK` cho hàng mới sau insert/update, kể cả đổi chủ. Xét tổng hợp các policy permissive và sự giao nhau giữa quyền hai route trên cùng `app_runtime`. RLS giới hạn hàng; grant cột và projection/hàm giới hạn dữ liệu hiển thị theo nghiệp vụ. Khi quyền hàng/cột phụ thuộc nhánh route, phải có thiết kế cưỡng chế và ca âm trước khi cấp quyền.
4. Thu hồi quyền rộng và quyền EXECUTE mặc định. Dùng allowlist chữ ký đã duyệt, cố định `search_path`, định danh schema và tránh truy vấn động. Cấp đúng quyền đọc/ghi/khóa phục vụ từng hàm, giữ `app_writer` chịu RLS. Kiểm cả role attributes, membership, default ACL và quyền thực thi thực tế trước khi xin duyệt preview/migration.
5. Rà ngoại tuyến dưới `app_runtime` và qua hàm writer, rồi tách tích hợp giao dịch T014 và JWT T015. T016 dùng JWT thật trên môi trường đã duyệt để đo 100% ca quyền Foundation và 0 ca lẫn actor. Migration hosted và mọi ca có ghi cần cổng phê duyệt riêng.

| Nhóm ca dự kiến | Kết quả cần chứng minh |
| --- | --- |
| Pub/read và cột | Guest tường minh chỉ thấy shop/catalog/video đủ điều kiện, không có draft, hàng ẩn, tồn thô, phone, địa chỉ hay đường dẫn Storage. Bảy route PUB giữ nguyên contract. Role DB của Data API không đọc hay ghi `app`. |
| Buyer A/B | A đọc/sửa tài nguyên của mình. Giỏ, địa chỉ, đơn, dòng đơn và checkout key của B ngoài phạm vi. Cùng key giữa A/B độc lập. Không thể thay chủ bằng ID trong payload. |
| Seller A/B | Mỗi Seller mua như Customer và quản lý catalog, ảnh, video, đơn đúng shop. Ca chéo shop với draft, asset, link video và chuyển tiến đơn bị từ chối. Test Seller vừa mua ở shop khác vừa bán ở shop mình. |
| Admin và audit | Admin được duyệt Seller và ẩn nội dung với audit đúng một lần. Thiếu quyền hoặc audit lỗi không ghi thay đổi. Admin chỉ thấy projection được cấp, không thấy shipping, dữ liệu Auth hoặc ledger checkout. |
| Sai ngữ cảnh / ACL | Guest thiếu marker, UUID sai, JWT sai dự án/hết hạn, role giả từ client và giao dịch thiếu context đều không đọc/ghi dữ liệu ngoài phạm vi. Kiểm `SET ROLE`, DML trực tiếp, EXECUTE ngoài allowlist, và đổi chủ ở UPDATE bị chặn. API dùng 401/403/404 theo contract. |
| Checkout và pool | Kiểm tranh tồn, khóa và gửi lại, hash lệch, rollback giữa ghi, hủy đối đầu chuyển trạng thái, hoàn kho SKU ẩn và đúng dòng giỏ. Luân phiên Buyer A/B và Guest trên cùng kết nối sau commit/rollback; ca tiếp theo thiếu context phải fail closed. |

SQL mặc định chỉ liệt kê phạm vi dự kiến trong DB loopback `smartshop_t012_access_test`. Chế độ `t012_check_catalog=on` yêu cầu login thật `app_runtime` sau T004–T009 và migration T013 local. Chế độ này chạy 5 kiểm tra catalog và 3 nhóm probe từ chối (`R09/R11/R12`). Các probe chứng minh quyền còn đóng, gồm khi đặt context giả. Các ca allow, cách ly giữa các chủ khi quyền được mở và JWT/pool vẫn cần nghiệm thu riêng. Kiểm snapshot fixture bằng kết nối quan sát tách biệt. [BF-AC-03/04/08](../../specs/001-backend-foundation/spec.md#tiêu-chí-thành-công-đo-được)

**Bằng chứng local.** PostgreSQL 17.12 loopback chạy 5 migration baseline và 1 migration T013 trong DB tạm. `C01–C05` PASS. `R09/R11/R12` EXPECTED DENY với 165 phép thử trả đúng `42501` trên 11 context giả lập, gồm Guest, Buyer A/B, Seller A/B, Admin và context thiếu/sai. Phiên kết thúc `ROLLBACK`, kết nối quan sát xác nhận fingerprint fixture không đổi. Còn 10 ca chờ kích hoạt T013, 3 ca chờ quyết định projection/allowlist và 4 ca chờ T014–T016.

**Bằng chứng local Sprint 6A (Buyer Cart RLS — 11/12/2026).** Migration [20261211140000_buyer_cart_rls.sql](../../supabase/migrations/20261211140000_buyer_cart_rls.sql) mở quyền `app_writer` tối thiểu trên 7 bảng Cart (giữ nguyên 15 barrier `app_runtime` và 9 barrier `app_writer` trên các bảng còn lại), thu hẹp RLS `app.products` cho sản phẩm không công khai chỉ trong giỏ của chính Buyer, và khóa `ALTER DEFAULT PRIVILEGES FOR ROLE app_writer`. Kiểm chứng bằng login thật `app_runtime` trên PostgreSQL 17.12 với fixture chỉ chứa dữ liệu [cart_access_fixture.sql](../../supabase/tests/database/cart_access_fixture.sql) (0 role/policy tạm): `schema_test.sql` PASS 16/16, [cart_rls_test.sql](../../supabase/tests/database/cart_rls_test.sql) `T01–T05` PASS, live default-privilege & narrowed `products` RLS probe PASS, và [cart_access_test.ts](../../supabase/tests/edge/cart_access_test.ts) PASS (Deno 2.9.8: 1 JWT offline + 1 sealed-baseline 503 + 9 production RLS gồm Buyer A/B, Seller-as-Buyer, Admin 403, giỏ đa Seller, concurrency khóa giỏ cha, rollback và ACL). **Hosted Cloud vẫn NOT VERIFIED.**

## Quyết định cần Backend Lead duyệt

- Chốt projection `AdminUserSummary`, trường moderation và trường nhận hàng tối thiểu của Seller theo API §5/§12.2. Chốt điều kiện shop/sản phẩm công khai ở các quan hệ gián tiếp và phần đọc được của giỏ khi sản phẩm ẩn. Phần chưa chốt giữ từ chối.
- Duyệt thiết kế lookup vai trò không đệ quy, hợp đồng context T014/T015, cách tách quyền theo nghiệp vụ khi cùng role DB, và allowlist chữ ký hàm writer cho checkout/kho/audit. Duyệt quyền khóa hàng và kiểm chéo Buyer/Seller trước khi cấp grant.
- Duyệt fixture cô lập, phạm vi test T012/T016 và cổng preview/apply riêng của T013. Giữ API v1.0, điểm vào Web/Expo và phần việc của Frontend Lead theo contract hiện tại.
- Trước deploy, hoàn tất migration kích hoạt được review cho đúng đích, thay rào deny trong cùng transaction với policy và ACL đã duyệt. Chỉ mở quyền sau khi T014/T015 kiểm được nguồn danh tính và context theo transaction, bộ ca local khi có quyền thật cho kết quả đúng và T016 có môi trường được duyệt với phạm vi chạy riêng. Lần chuẩn bị này chỉ diễn ra local.
