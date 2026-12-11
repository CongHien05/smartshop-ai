---
description: "Danh sách nhiệm vụ triển khai cho tính năng 004-admin-governance (Sprint 8)"
---

# Tasks: Quản trị hệ thống, Xét duyệt Seller, Kiểm duyệt nội dung & Nhật ký kiểm toán

**Input**: Tài liệu thiết kế tại `/specs/004-admin-governance/`  
**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/admin-governance-v1.md](contracts/admin-governance-v1.md), [quickstart.md](quickstart.md)

**Tests**: Bắt buộc theo Hiến chương VI (`TC-ADMIN-01`, `TC-ADMIN-02`, đua 2 kết nối, kiểm audit bất biến, sealed baseline và hồi quy 6 bộ test trước).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Có thể chạy song song (tệp khác nhau, không phụ thuộc nhiệm vụ chưa xong)
- **[Story]**: Gắn nhãn câu chuyện người dùng (`[US1]`, `[US2]`, `[US3]`)
- Mọi đường dẫn tính từ thư mục gốc repository (phạm vi Backend Member B ONLY)

---

## Phase 1: Setup & Foundational (Migration `#13` RLS, `app_role_reader`, Grants & Allowlist)

**Purpose**: Tạo nền tảng kiểm tra vai trò Admin không đệ quy (`app_role_reader`) và mở quyền tối thiểu + 6 hàm allowlist (tổng 26 hàm) trước khi cài đặt handler Edge.

**⚠️ CRITICAL**: Không viết handler Admin trước khi hoàn tất migration `#13` và bộ kiểm tra SQL boundary.

- [x] T001 Tạo migration `supabase/migrations/20261211190000_admin_governance_rls.sql` gồm precondition guard baseline 12 migration (20 hàm allowlist, 3 barrier `app_writer`), tạo role `app_role_reader` (`NOLOGIN NOBYPASSRLS`) + policy không đệ quy + hàm nội bộ `app.is_authenticated_admin()`, gỡ barrier `app_writer` chỉ trên `app.audit_logs` và `app.videos` (giữ nguyên 15 barrier `app_runtime`, còn 1 barrier `app_writer` là `app.video_products`), cấp quyền cột tối thiểu & RLS cho toàn bộ trường chuẩn `seller_applications.id`, `seller_applications.customer_id`, `seller_applications.status`, `seller_applications.reviewed_by`, `seller_applications.reviewed_at`, `seller_applications.created_at`, `profiles.id`, `profiles.display_name`, `profiles.created_at`, `user_roles.user_id`, `user_roles.role`, `shops.owner_id`, `shops.name`, `products.id`, `products.moderation_hidden_at`, `videos.id`, `videos.moderation_hidden_at`, `orders.id`, `orders.shop_id`, `orders.status`, `orders.payment_method`, `orders.total_amount`, `orders.created_at`, `audit_logs.actor_id`, `audit_logs.action`, `audit_logs.target_type`, `audit_logs.target_id`, `audit_logs.request_id` theo [data-model.md](data-model.md), tạo helper nội bộ `app.admin_writer_actor_id()` và 6 hàm allowlist `app_writer` `SECURITY DEFINER` (`app.admin_has_access()`, `app.list_admin_seller_applications(text, integer, timestamptz, uuid)`, `app.review_seller_application(uuid, text, uuid)`, `app.list_admin_users(integer, timestamptz, uuid)`, `app.hide_content(text, uuid, uuid)`, `app.list_admin_orders(text, uuid, integer, timestamptz, uuid)`)
- [x] T002 [P] Tạo fixture chỉ chứa dữ liệu (0 role/policy/hàm tạm, kế thừa `identity_shop_access_fixture.sql`, bổ sung 2 đơn Seller `pending`, 1 đơn `approved`, và 2 video mẫu sẵn sàng kiểm duyệt) tại `supabase/tests/database/admin_governance_access_fixture.sql`
- [x] T003 [P] Tạo bộ kiểm thử SQL boundary, `app_role_reader` `NOBYPASSRLS`, đúng 26 hàm allowlist, đúng 15 cột `SELECT` của `app_runtime`, cấm `app_writer` chèn `role = 'admin'` / unhide / đọc-sửa-xóa `audit_logs`, và ca fail-closed tại `supabase/tests/database/admin_governance_rls_test.sql`

**Checkpoint**: Migration `#13` sạch trên PostgreSQL 17.12, `schema_test.sql` PASS 16/16, `admin_governance_rls_test.sql` PASS dưới `app_runtime`.

---

## Phase 2: User Story 1 — Hàng đợi & Xét duyệt / Từ chối Seller (`GET/PATCH /admin/seller-applications`) (Priority: P1) 🎯 MVP

**Goal**: Cho phép Admin xem hàng đợi phân trang FIFO và duyệt/từ chối nguyên tử (cấp `seller` + tạo 1 shop + ghi đúng 1 `audit_logs`), idempotent khi lặp và `409 APPLICATION_STATE_CONFLICT` khi ngược quyết định.

**Independent Test**: Chạy `TC-ADMIN-02` gồm duyệt, từ chối, lặp quyết định (0 audit thừa), quyết định ngược (`409`), đua 2 kết nối `approved` vs `rejected`, xác nhận Customer mới được duyệt mở được `/seller/orders` và `/shops/{id}`, non-Admin `403`.

- [x] T004 [US1] Khởi tạo `createAdminHandlers` và `createAdminRouter` cho `GET /admin/seller-applications` (con trỏ FIFO gắn phạm vi `status`) và `PATCH /admin/seller-applications/{id}` (truyền server `requestId`, tuân thủ `seller_applications.id`, `seller_applications.customer_id`, `seller_applications.status`, `seller_applications.reviewed_by`, `seller_applications.reviewed_at`, `seller_applications.created_at`, `user_roles.user_id`, `user_roles.role`, `shops.owner_id`, `shops.name`, `audit_logs.actor_id`, `audit_logs.action`, `audit_logs.target_type`, `audit_logs.target_id`, `audit_logs.request_id` theo [data-model.md](data-model.md) và `contracts/admin-governance-v1.md`) tại `supabase/functions/_shared/admin.ts`

**Checkpoint**: US1 hoàn tất và kiểm thử độc lập đạt `TC-ADMIN-02`.

---

## Phase 3: User Story 2 — Ẩn nội dung vi phạm (`PATCH /admin/content/{id}/visibility`) (Priority: P1)

**Goal**: Cho phép Admin ẩn sản phẩm hoặc video với `visible: false`, ghi đúng 1 dòng `audit_logs` ở lần ẩn đầu, lặp lại idempotent không ghi thêm audit, sản phẩm bị ẩn biến mất tức thì khỏi bề mặt công khai.

**Independent Test**: Chạy `TC-ADMIN-01` cho cả `product` và `video`, xác minh `GET /products`, `GET /products/{id}`, `GET /shops/{id}` loại sản phẩm bị ẩn ngay lập tức, `GET /cart` báo `unavailable`, ẩn lặp không tăng `audit_logs`, ID không tồn tại `404`.

- [x] T005 [US2] Bổ sung handler `PATCH /admin/content/{id}/visibility` vào `createAdminHandlers` (truyền server `requestId`, tuân thủ `products.id`, `products.moderation_hidden_at`, `videos.id`, `videos.moderation_hidden_at`, `audit_logs.actor_id`, `audit_logs.action`, `audit_logs.target_type`, `audit_logs.target_id`, `audit_logs.request_id` theo [data-model.md](data-model.md)) tại `supabase/functions/_shared/admin.ts`

**Checkpoint**: US1 + US2 hoàn tất cả 2 luồng đặc quyền có ghi `audit_logs` nguyên tử.

---

## Phase 4: User Story 3 — Danh sách người dùng (`R08`) & Giám sát đơn hàng (`GET /admin/users`, `GET /admin/orders`) + Nối Gateway (Priority: P2)

**Goal**: Hoàn tất 2 tuyến đọc quản trị tối thiểu (`R08` không lộ email/Auth; `OrderSummary` không lộ `shipping`/`buyer_id`) và nối trọn bộ 5 tuyến Admin vào `createPrivateGateway` (đạt 25/38 tuyến P0).

**Independent Test**: Phân trang `GET /admin/users`, lọc/phân trang `GET /admin/orders?status=&shop_id=`, kiểm 0 trường nhạy cảm, chống tái sử dụng con trỏ chéo bộ lọc (`400`), và kiểm tra toàn bộ 5 tuyến Admin đi qua `createPrivateGateway` (`api-v1-private`).

- [x] T006 [US3] Bổ sung handlers `GET /admin/users` (tuân thủ `profiles.id`, `profiles.display_name`, `profiles.created_at`, `user_roles.user_id`, `user_roles.role` theo [data-model.md](data-model.md) và `R08`) và `GET /admin/orders` (tuân thủ `orders.id`, `orders.shop_id`, `orders.status`, `orders.payment_method`, `orders.total_amount`, `orders.created_at` theo [data-model.md](data-model.md)) vào `createAdminHandlers` tại `supabase/functions/_shared/admin.ts`
- [x] T007 [US3] Kích hoạt `authorize(actor, "A")` qua `app.admin_has_access()` và ghép `createAdminHandlers` vào `createPrivateGateway` tại `supabase/functions/_shared/gateway.ts` (phụ thuộc T004–T006)
- [x] T008 [US3] Viết bộ kiểm thử JWT offline, sealed baseline (12 migration), `TC-ADMIN-01`, `TC-ADMIN-02`, đua 2 kết nối duyệt/từ chối, `R08`, giám sát đơn và tích hợp qua `api-v1-private` tại `supabase/tests/edge/admin_governance_access_test.ts` (phụ thuộc T002, T003, T007)

**Checkpoint**: Cả 5 tuyến Admin hoạt động qua `api-v1-private` (25/38 tuyến P0).

---

## Phase 5: Polish, Hồi quy toàn phần & Tài liệu bàn giao

**Purpose**: Chạy trọn bộ kiểm thử, 6 bộ hồi quy, rà bí mật, cập nhật tài liệu và chạy `$speckit-converge`.

- [x] T009 Chạy đầy đủ kịch bản `specs/004-admin-governance/quickstart.md`: `deno fmt --check`, `deno lint`, `deno check` 2 Edge entrypoints, `deno task test:foundation`, sealed baseline (12 migration), `schema_test.sql` + `admin_governance_rls_test.sql` + live probe + `admin_governance_access_test.ts` (13 migration), và hồi quy đủ 6 bộ test trước (`identity_gateway`, `public_catalog`, `orders`, `checkout`, `addresses`, `cart`) + secret scan
- [x] T010 [P] Cập nhật quyết định `R08 APPROVED`, allowlist cục bộ (**26 hàm**), role `app_role_reader` và bằng chứng local Sprint 8 (ghi rõ Hosted NOT VERIFIED) tại `docs/testing/backend-foundation-access-matrix.md` và `docs/plans/BACKEND-STATE.md`
- [x] T011 Chạy `$speckit-converge` đối chiếu toàn bộ mã nguồn với `specs/004-admin-governance/` và dừng báo cáo PR-ready chờ Project Lead duyệt commit/merge

---

## Dependencies & Execution Order

- **Phase 1 (`T001` → `T002`/`T003` song song)** chặn toàn bộ US1–US3.
- **US1 (`T004`) → US2 (`T005`) → US3 (`T006` → `T007` → `T008`)** tuần tự trên cùng tệp `_shared/admin.ts` rồi nối `_shared/gateway.ts`.
- **Phase 5 (`T009–T011`)** chạy cuối cùng sau khi toàn bộ US1–US3 hoàn tất.

## Implementation Strategy

- **MVP Scope:** Phase 1 + Phase 2 (`GET/PATCH /admin/seller-applications`) khép kín ngay luồng `UC-02`; Sprint 8 hoàn thiện trọn bộ 5 tuyến Admin P0 + `audit_logs` nguyên tử trong một PR gọn, kiểm thử 2 kết nối đầy đủ.
