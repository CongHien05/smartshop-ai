# Nghiên cứu thiết kế — `003-identity-gateway` (Phase 0)

**Feature**: `specs/003-identity-gateway` · **Ngày**: 2026-12-11 · **Trạng thái**: Hoàn tất Phase 0 (0 mục `NEEDS CLARIFICATION` còn mở)

## Quyết định 1 — Khởi tạo idempotent `GET /me` không leo thang tài khoản quản trị

- **Decision**: `app.ensure_profile()` thực hiện `INSERT INTO app.profiles (id) VALUES (actor) ON CONFLICT (id) DO NOTHING RETURNING id`. Chỉ khi chính lệnh `INSERT` này tạo mới bản ghi `profiles` (`RETURNING id IS NOT NULL`) thì hàm mới chèn thêm `(actor, 'customer')` vào `app.user_roles` (`ON CONFLICT DO NOTHING`).
- **Rationale**:
  - Đáp ứng `UC-01` & API Design §3: người dùng Auth mới gọi `GET /me` lần đầu (kể cả 2 yêu cầu đồng thời) được khởi tạo hồ sơ và vai trò `customer` an toàn, không lỗi `23505`.
  - Bảo vệ các tài khoản đặc biệt đã có sẵn `profiles` (ví dụ tài khoản Admin-only chỉ mang role `admin`, hoặc tài khoản test Roleless): không bao giờ bị tự động gán thêm quyền `customer`.
  - Khi hai yêu cầu `GET /me` đầu tiên chạy đồng thời: giao dịch 1 chèn `profiles` + `user_roles('customer')` và commit; giao dịch 2 đợi trên xung đột PK của `profiles`, nhận `RETURNING NULL`, sau đó đọc `profiles` + `user_roles` đã commit từ giao dịch 1 → cả hai cùng nhận `roles: ["customer"]`.
- **Alternatives considered**:
  - Chèn `('customer')` mỗi khi `user_roles` trống: bị loại vì có thể vô tình cấp quyền mua cho tài khoản Roleless chủ đích hoặc gây tranh chấp với tài khoản bị thu hồi quyền.

## Quyết định 2 — Chống trùng lặp đồng thời cho `POST /seller-applications`

- **Decision**: `app.submit_seller_application()` khóa dòng `app.profiles` của caller bằng `FOR KEY SHARE`, kiểm tra nếu đã có role `seller` → raise `P0S01` (`409 ALREADY_SELLER`), nếu không có role `customer` → raise `P0C02` (`403 FORBIDDEN`), rồi chèn `('pending')` vào `app.seller_applications` và bắt `unique_violation` (`23505`) từ partial unique index `seller_applications_one_pending_per_customer_idx` để ánh xạ thành `P0S02` (`409 APPLICATION_PENDING`).
- **Rationale**: Tận dụng trực tiếp partial unique index `WHERE status = 'pending'` của `20261129150817_foundation_identity.sql`: vừa đảm bảo 100% an toàn cạnh tranh 2 kết nối, vừa cho phép Customer nộp lại đơn mới khi đơn trước đó đã bị `rejected`.
- **Alternatives considered**: Chỉ kiểm tra `EXISTS (... status = 'pending')` trước khi `INSERT` mà không bắt `23505`: bị loại vì có cửa sổ TOCTOU dưới truy cập đồng thời.

## Quyết định 3 — View công khai `app.public_catalog_shops` thuộc `app_catalog_reader` cho `GET /shops/{id}`

- **Decision**: Bổ sung `GRANT SELECT (name) ON app.shops TO app_catalog_reader`, tạo view `app.public_catalog_shops WITH (security_barrier = true, security_invoker = false)` thuộc sở hữu `app_catalog_reader` chỉ chiếu `(id, name)` với điều kiện `actor_kind = 'guest'`, `actor_id = ''`, và `EXISTS (SELECT 1 FROM app.user_roles WHERE user_id = s.owner_id AND role = 'seller')`, rồi cấp `SELECT (id, name)` trên view cho `app_runtime`.
- **Rationale**:
  - Giữ nhất quán 100% với mẫu đã kiểm chứng của `app.public_catalog_products` (`20261204150000_public_catalog_read.sql`).
  - `app_runtime` giữ nguyên **15** restrictive barrier và **0** quyền trực tiếp trên bảng `app.shops`; cột `owner_id` không xuất hiện trong view.
- **Alternatives considered**: Mở `SELECT (id, name)` trực tiếp trên `app.shops` cho `app_runtime`: bị loại vì phải gỡ barrier `app_runtime` trên `app.shops` và dễ rò rỉ shop của tài khoản mất vai trò Seller.

## Quyết định 4 — Kiến trúc hợp nhất 2 điểm vào Edge (`T019`) không nhân đôi logic định tuyến

- **Decision**:
  - Bổ sung hàm export `createCartHandlers`, `createAddressHandlers`, `createCheckoutHandlers`, `createOrdersHandlers` (giữ nguyên toàn bộ `create*Router` hiện hữu để 0 vỡ tương thích ngược), cộng thêm `createIdentityHandlers` (`_shared/identity.ts`) và mở rộng `createPublicCatalogHandlers` thêm `"GET /shops/{id}"`.
  - Tạo `_shared/gateway.ts` xuất `createPublicGateway` (bề mặt `public`, 4 route đã gắn + 3 route Video PUB fail-closed `503`) và `createPrivateGateway` (bề mặt `private`, 16 route đã gắn + 15 route chưa triển khai fail-closed `503` sau JWT).
  - **Quyết định 13C.2 được Project Lead và nhóm duyệt** theo API §2.1 và 001 BF-SR-02. Trong `supabase/config.jsonc`, giữ `api-v1-public` ở `verify_jwt=false` với Guest và đổi `api-v1-private` sang `verify_jwt=true`. Giữ xác thực độc lập trong handler và phân quyền từ DB.
  - [Relay](https://supabase.com/docs/guides/functions/auth-headers) kiểm tra JWT trước handler, hỗ trợ HS256 cũ và [khóa ký bất đối xứng](https://supabase.com/docs/guides/auth/signing-keys). [Publishable key](https://supabase.com/docs/guides/api/api-keys) có thể qua relay theo cơ chế tương thích. Gửi khóa bằng `apikey` và JWT người dùng bằng `Authorization: Bearer`. Chỉ có khóa thì handler phải từ chối.
  - Relay có thể trả 401 trước khi mã ứng dụng chạy. Client cần chuẩn hóa lỗi thiếu phong bì nghiệp vụ theo API §6. Kiểm [CORS và OPTIONS](https://supabase.com/docs/guides/functions/cors) ở cả relay và handler trên Test. Đây là hành vi theo tài liệu và yêu cầu nghiệm thu, chưa có bằng chứng Hosted.
- **Rationale**: Tránh 6 `createRouter` lồng nhau, giữ một điểm kiểm soát CORS/body-limit/request-id/auth thống nhất cho mỗi bề mặt, cho phép kiểm thử handler cục bộ. Relay cần kiểm riêng trên Hosted.
- **Alternatives considered**: Tạo proxy switch thủ công theo prefix path giữa nhiều `create*Router`: bị loại vì trùng lặp xử lý CORS/preflight/404/auth và khó kiểm chứng ma trận 38 route.
