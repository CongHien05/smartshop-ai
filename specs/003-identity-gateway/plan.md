# Implementation Plan: Hồ sơ danh tính, Đăng ký Seller, Trang cửa hàng & Điểm vào API v1

**Branch**: `feat/backend-identity-gateway` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Input**: Đặc tả tính năng tại `/specs/003-identity-gateway/spec.md`

## Summary

Triển khai migration production RLS `#12` (`20261211180000_identity_shop_rls.sql`) mở quyền tối thiểu cho `app_writer` trên `app.profiles`, `app.user_roles` (chỉ `INSERT role = 'customer'` cho chính actor + `SELECT` vai trò của chính actor), `app.seller_applications` (chỉ `INSERT 'pending'` & `SELECT` của chính Customer) cùng 3 hàm allowlist mới (`app.ensure_profile()`, `app.update_profile(text)`, `app.submit_seller_application()` — nâng tổng allowlist local từ 17 lên 20 hàm) và view công khai `app.public_catalog_shops` thuộc `app_catalog_reader`. Trên lớp Edge, bổ sung `_shared/identity.ts`, mở rộng `_shared/catalog_access.ts` thêm `GET /shops/{id}`, hợp nhất toàn bộ 20 tuyến đã hoàn thiện qua `_shared/gateway.ts` vào hai điểm vào thật `supabase/functions/api-v1-public/index.ts` và `supabase/functions/api-v1-private/index.ts` (`T019`) với `verify_jwt` tắt cho public và bật cho private (13C.2) trong `supabase/config.jsonc`. Kiểm chứng 100% cục bộ trên PostgreSQL 17.12 + Deno 2.9.8 (bao gồm cạnh tranh 2 kết nối và hồi quy toàn bộ Public Catalog, Cart, Addresses, Checkout, Orders).

## Technical Context

**Language/Version**: TypeScript (Deno `2.9.8`), SQL / PL/pgSQL (PostgreSQL `17.12`)  
**Primary Dependencies**: `postgres` (`postgres.js` 3.4.10), Web Crypto API (`crypto.subtle`), Supabase Edge Runtime (`Deno.serve`)  
**Storage**: PostgreSQL 17 (`app` schema — ngoài Data API), RLS bắt buộc trên toàn bộ 16 bảng  
**Testing**: `psql` SQL RLS/ACL boundary tests (`identity_shop_rls_test.sql`) + `deno test` offline & 2-connection integration tests (`identity_gateway_access_test.ts`) + hồi quy toàn bộ suite hiện có  
**Target Platform**: Supabase Edge Functions (Deno) & PostgreSQL 17 (LOCAL verification trong Sprint 7; Hosted Cloud giữ NOT VERIFIED tới khi có cổng duyệt riêng)  
**Project Type**: Backend API service (`supabase/` — Backend Member B ONLY)  
**Performance Goals**: Keyset pagination `O(log N)` tận dụng index hiện có (`shops` PK, `products` index, `profiles` PK, `seller_applications_one_pending_per_customer_idx`); không giữ khóa giao dịch qua gọi mạng ngoài  
**Constraints**: Không sửa `apps/` (Frontend Member A); không đổi API v1.0 Approved; không sửa migration đã merge trên `main`; không dùng `service_role` để bypass RLS; không lộ bí mật  
**Scale/Scope**: 4 tuyến nghiệp vụ mới (`GET/PATCH /me`, `POST /seller-applications`, `GET /shops/{id}`) + 2 Edge entrypoints hợp nhất 20/38 tuyến P0 đã hoàn thiện (4 PUB + 16 Private) và giữ fail-closed cho 18 tuyến còn lại

## Constitution Check

*GATE: Đánh giá trước Phase 0 và kiểm tra lại sau Phase 1 — **PASS 8/8 nguyên tắc, 0 vi phạm**.*

| Nguyên tắc Hiến chương | Trước Phase 0 | Sau Phase 1 Design | Bằng chứng thiết kế |
|---|---|---|---|
| **I. Đặc tả trước khi viết mã** | PASS | PASS | Đã tạo `spec.md` + checklist chất lượng đạt 100%, `research.md`, `data-model.md`, `contracts/`, `quickstart.md` trước khi viết mã nguồn; dừng chờ Project Lead phê duyệt trước `$speckit-implement`. |
| **II. Bảo mật & phân quyền ngay từ thiết kế** | PASS | PASS | `app_runtime` giữ 15 barrier & 0 quyền bảng cơ sở; RLS khóa cứng `role = 'customer'` khi init, cấm tự cấp `seller`/`admin`, cấm đọc `reviewed_by`, view `public_catalog_shops` ẩn `owner_id`; private bật `verify_jwt` và vẫn dùng `_shared/auth.ts` xác minh JWT nghiêm ngặt. |
| **III. Toàn vẹn dữ liệu & giao dịch** | PASS | PASS | Khởi tạo `GET /me` và đăng ký `POST /seller-applications` an toàn cạnh tranh 2 kết nối qua `ON CONFLICT` và partial unique index `23505`; không ảnh hưởng luồng Checkout/Orders đã kiểm chứng. |
| **IV. AI tư vấn** | N/A | N/A | Ngoài phạm vi Sprint 7; `POST /ai/chat` giữ fail-closed `503` sau JWT trên `api-v1-private`. |
| **V. Đồng nhất đa nền tảng** | PASS | PASS | Tuân thủ tuyệt đối hợp đồng API v1.0 đã duyệt qua `router.ts` (`81/81` contract tests) cho cả Web và Expo. |
| **VI. Kiểm thử chức năng quan trọng** | PASS | PASS | Thiết kế đủ test cho mọi FR P0 mới (`FR-001..006`, `FR-013`, `T019`), gồm ca từ chối quyền, cạnh tranh 2 kết nối, sealed baseline và hồi quy 5 bộ test hiện có. |
| **VII. Ưu tiên MVP P0** | PASS | PASS | 100% nằm trong P0 (`UC-01`, `UC-02`, `UC-04`, `T019`); không đưa hạng mục P1 vào phạm vi. |
| **VIII. Truy vết yêu cầu** | PASS | PASS | Liên kết 2 chiều đầy đủ giữa SRS (`FR-001..006`, `FR-013`, `UC-01/02/04`), `IG-FR-01..06`, `SC-001..004`, `data-model.md`, `tasks.md`, mã nguồn và test. |

## Project Structure

### Documentation (this feature)

```text
specs/003-identity-gateway/
├── plan.md                                # Kế hoạch triển khai (tệp này)
├── spec.md                                # Đặc tả tính năng
├── research.md                            # Quyết định thiết kế Phase 0
├── data-model.md                          # Ràng buộc dữ liệu & RLS Phase 1
├── quickstart.md                          # Hướng dẫn kiểm chứng cục bộ
├── checklists/
│   └── requirements.md                    # Checklist chất lượng đặc tả
├── contracts/
│   └── identity-gateway-v1.md             # Hợp đồng 4 route mới + 2 Edge entrypoints
└── tasks.md                               # Danh sách nhiệm vụ ($speckit-tasks)
```

### Source Code (repository root — Backend Member B ONLY)

```text
supabase/
├── config.jsonc                           # verify_jwt theo API §2.1, public false và private true
├── migrations/
│   └── 20261211180000_identity_shop_rls.sql
├── functions/
│   ├── _shared/
│   │   ├── catalog_access.ts              # Bổ sung GET /shops/{id}
│   │   ├── cart.ts                        # Export thêm createCartHandlers (giữ nguyên createCartRouter)
│   │   ├── addresses.ts                   # Export thêm createAddressHandlers (giữ nguyên createAddressRouter)
│   │   ├── checkout.ts                    # Export thêm createCheckoutHandlers (giữ nguyên createCheckoutRouter)
│   │   ├── orders.ts                      # Export thêm createOrdersHandlers (giữ nguyên createOrdersRouter)
│   │   ├── identity.ts                    # Mới: createIdentityHandlers & createIdentityRouter
│   │   └── gateway.ts                     # Mới: createPublicGateway & createPrivateGateway + env config loader
│   ├── api-v1-public/
│   │   └── index.ts                       # Mới (T019): Edge entrypoint bề mặt công khai
│   └── api-v1-private/
│       └── index.ts                       # Mới (T019): Edge entrypoint bề mặt bảo vệ
└── tests/
    ├── database/
    │   ├── identity_shop_access_fixture.sql   # Fixture chỉ dữ liệu (0 role/policy tạm)
    │   └── identity_shop_rls_test.sql         # Kiểm chứng boundary, 20 allowlist, ACL, fail-closed
    └── edge/
        └── identity_gateway_access_test.ts    # JWT offline, sealed baseline, US1–US4, concurrency 2 kết nối
```

**Structure Decision**: Kế thừa trực tiếp cấu trúc `supabase/migrations/`, `supabase/functions/_shared/` và `supabase/tests/` của Backend Foundation & `002-checkout-orders`, chỉ bổ sung 2 thư mục Edge Function chuẩn Supabase (`api-v1-public`, `api-v1-private`) theo đúng `T019` và tuyệt đối không chạm vào `apps/`.

## Complexity Tracking

*Không có vi phạm Constitution Check nào cần giải trình.*
