# Nghiên cứu thiết kế — `004-admin-governance` (Phase 0)

**Feature**: `specs/004-admin-governance` · **Ngày**: 2026-12-11 · **Trạng thái**: Hoàn tất Phase 0 (`R08` đã được Project Lead phê duyệt; 0 mục `NEEDS CLARIFICATION`)

## Quyết định 1 — Kiểm tra vai trò Admin không đệ quy trên `app.user_roles` (Zero `BYPASSRLS`)

- **Decision**: Tạo role nội bộ `app_role_reader` (`NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION NOINHERIT`, không sở hữu bảng nào), cấp duy nhất `USAGE ON SCHEMA app` và `SELECT (user_id, role) ON app.user_roles` kèm một policy đơn giản không có subquery (`role_reader_own_admin_select`: `actor_kind = 'authenticated' AND user_id::text = actor_id AND role = 'admin'`). Tạo hàm nội bộ `app.is_authenticated_admin() RETURNS boolean` (`STABLE SECURITY DEFINER`, `search_path = pg_catalog, pg_temp`, `row_security = on`) thuộc sở hữu `app_role_reader`, chỉ cấp `EXECUTE` cho `app_writer` (từ chối `PUBLIC`, `app_runtime` và mọi role Data API).
- **Rationale**:
  - Giải quyết triệt để lỗi PostgreSQL `42P17 infinite recursion detected in policy for relation "user_roles"` khi `app_writer` cần policy `writer_admin_roles_select` đọc tập vai trò của mọi người dùng cho `GET /admin/users`.
  - Không dùng `BYPASSRLS`, không dùng `app_owner`, nhất quán hoàn toàn với mẫu `app_catalog_reader` đã kiểm chứng từ migration `#7`.
  - Không làm lộ vai trò của người dùng khác khi caller không phải Admin (`app.is_authenticated_admin()` trả `false`).
- **Alternatives considered**:
  - Hàm `SECURITY DEFINER` thuộc `app_owner`: bị loại vì `app_owner` sở hữu bảng và có thể bỏ qua RLS.
  - Truy vấn trực tiếp `app.user_roles` trong policy của `app.user_roles`: bị loại vì gây đệ quy vô hạn `42P17`.

## Quyết định 2 — Tính nguyên tử & Idempotency cho `PATCH /admin/seller-applications/{id}`

- **Decision**: `app.review_seller_application(p_application_id uuid, p_decision text, p_request_id uuid)` khóa dòng `app.seller_applications` bằng `FOR UPDATE` (policy `USING (app.is_authenticated_admin())` không lọc `status = 'pending'` để đọc được dòng đã xử lý; `WITH CHECK` khóa chặt `status IN ('approved', 'rejected')` và `reviewed_by = actor_id`).
  - Nếu `v_app.status = p_decision`: trả ngay `SellerApplication` (`200`) **không** ghi thêm `audit_logs`, **không** ghi thêm `shops`/`user_roles`.
  - Nếu `v_app.status <> 'pending'` (khác `p_decision`): raise `P0A02` (`409 APPLICATION_STATE_CONFLICT`).
  - Nếu `v_app.status = 'pending'`: cập nhật `status`, `reviewed_by = admin_id`, `reviewed_at = now()`; nếu `'approved'` thì chèn `user_roles(customer_id, 'seller')` (`ON CONFLICT DO NOTHING`, RLS cấm tuyệt đối chèn `'admin'`) và chèn `shops(owner_id, name)` (`ON CONFLICT (owner_id) DO NOTHING`, tên mặc định từ `COALESCE(NULLIF(btrim(profile.display_name), ''), 'Shop ' || left(customer_id::text, 8))`); cuối cùng chèn đúng 1 dòng vào `app.audit_logs` trong cùng transaction.
- **Rationale**: Đáp ứng đồng thời `DB Design §8`, `API Design §4.5`, `TC-ADMIN-02` và an toàn cạnh tranh 2 kết nối khi hai Admin quyết định song song.
- **Alternatives considered**: Ghi audit ở transaction riêng trên Edge: bị loại vì vi phạm nguyên tắc nguyên tử (nếu ghi audit lỗi, quyền Seller vẫn bị cấp).

## Quyết định 3 — Kiểm duyệt nội dung `PATCH /admin/content/{id}/visibility` và audit một lần

- **Decision**: `app.hide_content(p_resource_type text, p_target_id uuid, p_request_id uuid)` khóa hàng đích (`app.products` hoặc `app.videos`) bằng `FOR UPDATE`.
  - Nếu không tồn tại → `P0A01` (`404 NOT_FOUND`).
  - Nếu `moderation_hidden_at IS NOT NULL` → trả `{ id, resource_type, visible: false }` (`200`) **không** ghi thêm dòng `audit_logs`.
  - Nếu `moderation_hidden_at IS NULL` → cập nhật `moderation_hidden_at = now(), updated_at = now()` và chèn đúng 1 dòng `audit_logs(admin_id, 'hide_content', p_resource_type, p_target_id, p_request_id)` trong cùng transaction.
  - RLS `WITH CHECK (app.is_authenticated_admin() AND moderation_hidden_at IS NOT NULL)` đảm bảo Admin chỉ được ẩn, không thể tự mở lại hoặc sửa giá/tồn kho/đường dẫn Storage.
- **Rationale**: Đáp ứng `TC-ADMIN-01` và API §4.5 ("Lần ẩn đầu ghi audit cùng giao dịch").

## Quyết định 4 — Thứ tự phân trang cho 3 danh sách Admin

- **Decision**:
  - `GET /admin/seller-applications`: phân trang theo `(created_at ASC, id ASC)` tận dụng trực tiếp `seller_applications_queue_idx (status, created_at, id)` theo nguyên tắc hàng đợi FIFO (đơn chờ lâu nhất hiện trước).
  - `GET /admin/users`: phân trang theo `(created_at DESC, id DESC)`, trả đúng `AdminUserSummary` (`id, display_name, roles, created_at`) theo `R08`.
  - `GET /admin/orders`: phân trang theo `(created_at DESC, id DESC)` tận dụng `orders_created_at_idx` / `orders_shop_created_at_idx`, lọc tùy chọn `status` và `shop_id`, trả đúng `OrderSummary` (không có `shipping` hay `buyer_id`).
  - Tất cả con trỏ HMAC đều gắn chặt scope theo route và bộ lọc hiện hành để chặn tái sử dụng con trỏ chéo bộ lọc/chéo route.
- **Rationale**: Nhất quán với hệ thống keyset cursor hiện có (`addresses`, `orders`, `products`) và tối ưu chỉ mục sẵn có.
