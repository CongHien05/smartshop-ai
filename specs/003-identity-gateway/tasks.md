---
description: "Danh sách nhiệm vụ triển khai cho tính năng 003-identity-gateway (Sprint 7)"
---

# Tasks: Hồ sơ danh tính, Đăng ký Seller, Trang cửa hàng & Điểm vào API v1

## Sprint 13C.2 · Đồng bộ xác thực theo phê duyệt của Project Lead và nhóm

- [X] C1 · API §2.1, §6, 001 BF-SR-02, 003 T001/T019. Đồng bộ hợp đồng, kế hoạch, nghiên cứu, config và hướng dẫn G6. Kiểm tra cờ, Guest, JWT, quyền, CORS, B1/D1 và bộ Edge ngoại tuyến. [Bằng chứng cục bộ](../../docs/plans/BACKEND-STATE.md#sprint-13c2).
- [ ] C1 Hosted · Chờ kiểm tra relay, khóa ký, lỗi 401, CORS và quyền thực trên Hosted theo G8 của runbook 12D.2 (001 T016).

## Sprint 13C.1 · Sửa cấu hình cục bộ theo phê duyệt của Lead

Đối chiếu API §2.1, 001 BF-SR-02, T014/T015, 003 T001/T019 và 006 T022. Giới hạn ở khởi tạo trong `supabase/functions/_shared/gateway.ts`. Kiểm thử qua hai loader thật trong `supabase/tests/edge/identity_gateway_access_test.ts`, chạy lại auth, db_context và bộ Edge ngoại tuyến. Giữ nguyên hợp đồng, cờ JWT và quyền DB. C1 cần nhóm duyệt riêng.

- [X] B1 · Chọn khóa công khai mặc định từ từ điển, chỉ dùng biến đơn khi thiếu biến số nhiều. Kiểm tra cấu hình hợp lệ, thiếu, sai kiểu, mâu thuẫn và đặc quyền, bảo đảm lỗi 503 không lộ khóa.
- [X] D1 · Buộc cả hai loader dùng SMARTSHOP_DB_URL và createRuntimePool. Kiểm tra thiếu URL, chỉ có URL nền tảng, sai role, ghi đè TLS, tùy chọn pool và bảo vệ giao dịch.

Bằng chứng 13C.1 trong [BACKEND-STATE](../../docs/plans/BACKEND-STATE.md#sprint-13c1). Năm ca B1/D1 đạt ngoại tuyến. Chưa xác minh kết nối TLS, role hay giao dịch trên Hosted.

**Input**: Tài liệu thiết kế tại `/specs/003-identity-gateway/`  
**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/identity-gateway-v1.md](contracts/identity-gateway-v1.md), [quickstart.md](quickstart.md)

**Tests**: Bắt buộc theo Hiến chương VI (kiểm thử phân quyền, cạnh tranh 2 kết nối, sealed baseline và hồi quy trên PostgreSQL 17.12 + Deno 2.9.8).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Có thể chạy song song (tệp khác nhau, không phụ thuộc nhiệm vụ chưa xong)
- **[Story]**: Gắn nhãn câu chuyện người dùng (`[US1]`, `[US2]`, `[US3]`, `[US4]`) trong các phase câu chuyện
- Mọi đường dẫn tính từ thư mục gốc repository (phạm vi Backend Member B ONLY)

---

## Phase 1: Setup (Chuẩn bị cấu hình & nhánh)

**Purpose**: Chuẩn bị cấu hình Edge Functions và rà ranh giới baseline trước khi thêm migration `#12`.

- [x] T001 Khai báo hai điểm vào trong `supabase/config.jsonc` theo `contracts/identity-gateway-v1.md`. Từ 13C.2, `verify_jwt` giữ `false` cho `api-v1-public` và chuyển sang `true` cho `api-v1-private`.

---

## Phase 2: Foundational (Migration RLS, Grants, View công khai & Allowlist)

**Purpose**: Tạo nền tảng bảo mật PostgreSQL (migration `#12`) chặn mọi truy cập trái phép trước khi cài đặt các handler Edge.

**⚠️ CRITICAL**: Không viết handler nghiệp vụ US1–US4 trước khi hoàn thành migration `#12` và bài kiểm thử boundary SQL.

- [x] T002 Tạo migration `supabase/migrations/20261211180000_identity_shop_rls.sql` gồm precondition guard baseline 11 migration (17 hàm allowlist), gỡ barrier `app_writer` chỉ trên `app.profiles` và `app.seller_applications` (giữ nguyên 15 barrier `app_runtime`, còn 3 barrier `app_writer`), cấp quyền cột tối thiểu & RLS cho `profiles.id`, `profiles.display_name`, `profiles.updated_at`, `user_roles.user_id`, `user_roles.role`, `seller_applications.id`, `seller_applications.customer_id`, `seller_applications.status`, `seller_applications.reviewed_by`, `seller_applications.reviewed_at` theo [data-model.md](data-model.md), tạo 3 hàm `app_writer` `SECURITY DEFINER` (`app.ensure_profile()`, `app.update_profile(text)`, `app.submit_seller_application()`), và tạo view `app.public_catalog_shops` thuộc `app_catalog_reader` chiếu `shops.id`, `shops.name` (kiểm tra `shops.owner_id` nội bộ) theo [data-model.md](data-model.md)
- [x] T003 [P] Tạo fixture chỉ chứa dữ liệu (0 role/policy/hàm tạm, kế thừa `orders_access_fixture.sql`, bổ sung Auth user chưa khởi tạo profile và Customer có đơn `rejected`) tại `supabase/tests/database/identity_shop_access_fixture.sql`
- [x] T004 [P] Tạo bộ kiểm thử SQL boundary, ACL, default privilege, đúng 20 hàm allowlist, view `app.public_catalog_shops` và ca fail-closed/chống leo thang vai trò tại `supabase/tests/database/identity_shop_rls_test.sql`

**Checkpoint**: Migration `#12` cài đặt sạch trên PostgreSQL 17.12, `schema_test.sql` đạt 16/16 và `identity_shop_rls_test.sql` PASS dưới login thật `app_runtime`.

---

## Phase 3: User Story 1 — Xem và cập nhật hồ sơ cá nhân (`GET/PATCH /me`) (Priority: P1) 🎯 MVP

**Goal**: Cho phép người dùng xác thực đọc hồ sơ (tự khởi tạo idempotent với role `customer` cho tài khoản mới, không leo thang tài khoản Admin-only) và cập nhật `display_name`.

**Independent Test**: Chạy ca JWT offline, sealed baseline `503`, khởi tạo đồng thời 2 kết nối `GET /me`, Admin-only giữ nguyên `["admin"]`, `PATCH /me` hợp lệ/rỗng/trường lạ và cô lập user A/B.

- [x] T005 [US1] Triển khai `createIdentityHandlers` cho `GET /me` và `PATCH /me` (tuân thủ `profiles.id`, `profiles.display_name`, `profiles.updated_at`, `user_roles.user_id`, `user_roles.role` trong [data-model.md](data-model.md) và `contracts/identity-gateway-v1.md`) cùng `createIdentityRouter` tại `supabase/functions/_shared/identity.ts`

**Checkpoint**: US1 hoạt động và kiểm thử độc lập đạt 100%.

---

## Phase 4: User Story 2 — Khách hàng gửi đơn đăng ký Seller (`POST /seller-applications`) (Priority: P1)

**Goal**: Cho phép Customer chưa là Seller tạo tối đa một yêu cầu `pending`, chặn gửi trùng đồng thời (`409 APPLICATION_PENDING`), chặn Seller hiện hữu (`409 ALREADY_SELLER`) và Admin/Roleless (`403 FORBIDDEN`).

**Independent Test**: Đua 2 kết nối `POST /seller-applications` đồng thời (đúng 1 `201`, 1 `409 APPLICATION_PENDING`), nộp lại sau `rejected` (`201`), Seller (`409 ALREADY_SELLER`), Admin/Roleless (`403`).

- [x] T006 [US2] Bổ sung handler `POST /seller-applications` vào `createIdentityHandlers` (tuân thủ `seller_applications.id`, `seller_applications.customer_id`, `seller_applications.status`, `seller_applications.reviewed_by`, `seller_applications.reviewed_at` trong [data-model.md](data-model.md) và ánh xạ `P0S01 → ALREADY_SELLER`, `P0S02 → APPLICATION_PENDING`) tại `supabase/functions/_shared/identity.ts`

**Checkpoint**: US1 + US2 hoạt động độc lập và chống tranh chấp đồng thời 100%.

---

## Phase 5: User Story 3 — Trang cửa hàng công khai (`GET /shops/{id}`) (Priority: P2)

**Goal**: Cung cấp trang cửa hàng công khai theo ngữ cảnh Guest trả `{ shop: { id, name }, products: { items, next_cursor } }`, ẩn sản phẩm nháp/ẩn/bị kiểm duyệt, tồn thô và `owner_id`.

**Independent Test**: Truy vấn Guest tới shop hợp lệ (nhiều sản phẩm + phân trang + con trỏ chéo shop `400`), shop rỗng sản phẩm (`200` rỗng), shop có chủ không phải Seller hoặc không tồn tại (`404`).

- [x] T007 [P] [US3] Bổ sung handler `"GET /shops/{id}"` truy vấn `app.public_catalog_shops` và `app.public_catalog_products` theo phân trang keyset gắn phạm vi shop (tuân thủ `shops.id`, `shops.name`, `shops.owner_id` trong [data-model.md](data-model.md)) tại `supabase/functions/_shared/catalog_access.ts`

**Checkpoint**: Đủ 4/7 route PUB (Categories, Products, Product Detail, Shop) hoạt động dưới Guest context.

---

## Phase 6: User Story 4 — Điểm vào hợp nhất `api-v1-public` và `api-v1-private` (`T019`) (Priority: P1)

**Goal**: Nối toàn bộ 20 tuyến đã hoàn thiện (4 PUB + 16 Private) vào hai điểm vào Edge tách biệt, giữ nguyên khả năng chạy độc lập các `create*Router` cũ và fail-closed `503` cho 18 tuyến chưa triển khai.

**Independent Test**: Chạy kiểm thử end-to-end qua `createPublicGateway` & `createPrivateGateway` (Guest → `/me` → Cart → Addresses → Checkout → Orders → Seller Orders), kiểm CORS/preflight, tách bề mặt `404`, tuyến chưa mở `503` sau JWT, và thiếu env fail-closed.

- [x] T008 [P] [US4] Export bổ sung `createCartHandlers` (giữ nguyên `createCartRouter`) tại `supabase/functions/_shared/cart.ts`
- [x] T009 [P] [US4] Export bổ sung `createAddressHandlers` (giữ nguyên `createAddressRouter`) tại `supabase/functions/_shared/addresses.ts`
- [x] T010 [P] [US4] Export bổ sung `createCheckoutHandlers` (giữ nguyên `createCheckoutRouter`) tại `supabase/functions/_shared/checkout.ts`
- [x] T011 [P] [US4] Export bổ sung `createOrdersHandlers` (giữ nguyên `createOrdersRouter`) tại `supabase/functions/_shared/orders.ts`
- [x] T012 [US4] Tạo bộ hợp nhất `createPublicGateway`, `createPrivateGateway` và trình nạp cấu hình môi trường fail-closed tại `supabase/functions/_shared/gateway.ts` (phụ thuộc T005–T011)
- [x] T013 [P] [US4] Tạo điểm vào Edge bề mặt công khai (`basePath: "/api-v1-public"`) tại `supabase/functions/api-v1-public/index.ts` (phụ thuộc T012)
- [x] T014 [P] [US4] Tạo điểm vào Edge bề mặt bảo vệ (`basePath: "/api-v1-private"`) tại `supabase/functions/api-v1-private/index.ts` (phụ thuộc T012)
- [x] T015 [US4] Viết bộ kiểm thử tích hợp, cạnh tranh 2 kết nối, sealed baseline và luồng gateway hợp nhất end-to-end cho US1–US4 tại `supabase/tests/edge/identity_gateway_access_test.ts` (phụ thuộc T003, T004, T013, T014)

**Checkpoint**: Cả 2 điểm vào Edge và 20 tuyến đã hoàn thiện chạy thông suốt trên PostgreSQL 17.12 + Deno 2.9.8.

---

## Phase 7: Polish, Kiểm chứng toàn cục & Tài liệu bàn giao

**Purpose**: Chạy trọn bộ kiểm thử, hồi quy toàn hệ thống, rà bảo mật/bí mật và cập nhật tài liệu trạng thái.

- [x] T016 Chạy đầy đủ kịch bản `specs/003-identity-gateway/quickstart.md`: `deno fmt --check`, `deno lint`, `deno task test:foundation`, sealed baseline (11 migration), `schema_test.sql` + `identity_shop_rls_test.sql` + `identity_gateway_access_test.ts` (12 migration), và hồi quy 5 bộ test hiện có (`public_catalog_access_test.ts`, `cart_access_test.ts`, `addresses_access_test.ts`, `checkout_access_test.ts`, `orders_access_test.ts`) + secret scan
- [x] T017 [P] Cập nhật allowlist cục bộ (**20 hàm**), view `app.public_catalog_shops` và bằng chứng local Sprint 7 (ghi rõ Hosted NOT VERIFIED) tại `docs/testing/backend-foundation-access-matrix.md` và `docs/plans/BACKEND-STATE.md`
- [x] T018 Chạy `$speckit-converge` đối chiếu toàn bộ mã nguồn với `specs/003-identity-gateway/` và dừng báo cáo PR-ready chờ Project Lead duyệt commit/merge

---

## Dependencies & Execution Order

### Phase Dependencies
- **Phase 1 (Setup)** → **Phase 2 (Foundational)** (chặn toàn bộ US1–US4).
- Sau Phase 2: **US1 (`T005`)** → **US2 (`T006`)**; **US3 (`T007`)** và các refactor `[P]` của **US4 (`T008..T011`)** có thể thực hiện song song.
- **US4 (`T012`)** chờ `T005..T011`; `T013` và `T014` song song sau `T012`; `T015` kiểm chứng toàn bộ US1–US4.
- **Phase 7 (`T016..T018`)** chạy sau khi hoàn tất toàn bộ US1–US4.

### Parallel Opportunities
- `T003` & `T004` (fixture & SQL boundary test) song song sau `T002`.
- `T007`, `T008`, `T009`, `T010`, `T011` song song (5 tệp độc lập).
- `T013` & `T014` (2 điểm vào Edge) song song sau `T012`.

### Implementation Strategy
- **MVP Scope:** Phase 1 + Phase 2 + Phase 3 (`GET/PATCH /me`) là lát cắt chạy được nhỏ nhất; Sprint 7 hoàn thiện trọn gói US1–US4 để mở khóa tích hợp Frontend Member A qua 2 điểm vào `api-v1-public` và `api-v1-private`.
