# Implementation Plan: Quản trị hệ thống, Xét duyệt Seller, Kiểm duyệt nội dung & Nhật ký kiểm toán

**Branch**: `feat/backend-admin-governance` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Input**: Đặc tả tính năng tại `/specs/004-admin-governance/spec.md`

## Summary

Triển khai migration production RLS `#13` (`20261211190000_admin_governance_rls.sql`) gồm role kiểm vai trò không đệ quy `app_role_reader` (`NOLOGIN NOBYPASSRLS`) cùng helper nội bộ `app.is_authenticated_admin()`, mở quyền cột tối thiểu cho `app_writer` trên `seller_applications`, `shops`, `products`, `videos`, `profiles`, `orders` và quyền chỉ thêm mới (`INSERT` duy nhất) trên `app.audit_logs`, kèm 6 hàm allowlist `SECURITY DEFINER` mới (nâng allowlist `app_runtime` từ 20 → 26 hàm; giữ nguyên 15 barrier `app_runtime` và còn 1 barrier `app_writer` là `video_products`). Triển khai `_shared/admin.ts` cho đủ 5 tuyến Admin P0 (`GET/PATCH /admin/seller-applications`, `GET /admin/users` theo `R08`, `PATCH /admin/content/{id}/visibility`, `GET /admin/orders`) và nối trực tiếp vào `createPrivateGateway` (`_shared/gateway.ts`), nâng độ bao phủ Edge Gateway lên **25 / 38 tuyến P0**. Kiểm chứng đầy đủ cục bộ trên PostgreSQL 17.12 + Deno 2.9.8 (gồm `TC-ADMIN-01`, `TC-ADMIN-02`, đua 2 kết nối và hồi quy đủ 6 bộ test trước đó).

## Technical Context

**Language/Version**: TypeScript (Deno `2.9.8`), SQL / PL/pgSQL (PostgreSQL `17.12`)  
**Primary Dependencies**: `postgres` (`postgres.js` 3.4.10), Web Crypto API (`crypto.subtle`)  
**Storage**: PostgreSQL 17 (`app` schema ngoài Data API, RLS bắt buộc 16/16 bảng)  
**Testing**: `psql` SQL RLS/ACL boundary (`admin_governance_rls_test.sql`) + `deno test` offline, sealed baseline, 2-connection concurrency (`admin_governance_access_test.ts`) + hồi quy 6 bộ test hiện có  
**Target Platform**: Supabase Edge Functions & PostgreSQL 17 (LOCAL verification; Hosted Cloud giữ NOT VERIFIED)  
**Project Type**: Backend API service (`supabase/` — Backend Member B ONLY)  
**Performance Goals**: Keyset pagination `O(log N)` tận dụng `seller_applications_queue_idx`, `orders_created_at_idx`, `orders_shop_created_at_idx`; khóa hàng ngắn (`FOR UPDATE`) chỉ trên 1 đơn hoặc 1 nội dung đích  
**Constraints**: Không sửa `apps/`; không đổi API v1.0 Approved; không sửa migration đã merge trên `main`; không dùng `BYPASSRLS`/`service_role`; `audit_logs` chỉ ghi nguyên tử trong hàm nghiệp vụ và cấm `SELECT`/`UPDATE`/`DELETE` từ runtime/writer; không lộ email/Auth hay `shipping`  
**Scale/Scope**: 5 tuyến Admin P0 + 1 migration `#13` + nối gateway (`25 / 38` tuyến P0 hoạt động cục bộ)

## Constitution Check

*GATE: Đánh giá trước Phase 0 và sau Phase 1 — **PASS 8/8 nguyên tắc, 0 vi phạm**.*

| Nguyên tắc Hiến chương | Trước Phase 0 | Sau Phase 1 Design | Bằng chứng thiết kế |
|---|---|---|---|
| **I. Đặc tả trước khi viết mã** | PASS | PASS | Hoàn tất `spec.md`, checklist chất lượng, `research.md`, `data-model.md`, `contracts/`, `quickstart.md` trước khi viết mã; dừng trình Lead duyệt trước `$speckit-implement`. |
| **II. Bảo mật & phân quyền ngay từ thiết kế** | PASS | PASS | Kiểm tra Admin không đệ quy qua `app_role_reader` (`NOBYPASSRLS`); RLS cấm chèn `role = 'admin'`, cấm unhide, cấm đọc/sửa/xóa `audit_logs`; `R08` không lộ email/Auth; `GET /admin/orders` không lộ `shipping`. |
| **III. Toàn vẹn dữ liệu & giao dịch** | PASS | PASS | Duyệt Seller (status + role `seller` + 1 shop + 1 audit) và ẩn nội dung (flag + 1 audit) thực hiện nguyên tử trong một transaction PostgreSQL dưới khóa `FOR UPDATE`; idempotent khi lặp. |
| **IV. AI tư vấn** | N/A | N/A | Ngoài phạm vi Sprint 8; sản phẩm bị Admin ẩn tự động bị loại khỏi tập công khai mà AI sẽ truy vấn sau này. |
| **V. Đồng nhất đa nền tảng** | PASS | PASS | Tuân thủ đúng hợp đồng `router.ts` (`81/81` contract tests) cho cả Web Admin và Mobile. |
| **VI. Kiểm thử chức năng quan trọng** | PASS | PASS | Thiết kế đủ `TC-ADMIN-01`, `TC-ADMIN-02`, đua 2 kết nối xét duyệt, từ chối non-Admin, kiểm audit bất biến, sealed baseline và hồi quy 6 bộ test trước. |
| **VII. Ưu tiên MVP P0** | PASS | PASS | 100% thuộc P0 (`FR-007`, `FR-036..FR-038`); không đưa thống kê P1 (`FR-039`) vào phạm vi. |
| **VIII. Truy vết yêu cầu** | PASS | PASS | Liên kết 2 chiều đủ giữa `FR-007`, `FR-036..038`, `UC-02/14/15`, `BR-001/002/010`, `TC-ADMIN-01/02`, `R08`, `AG-FR-01..06`, `SC-001..004`, `data-model.md` và `tasks.md`. |

## Project Structure

### Documentation (this feature)

```text
specs/004-admin-governance/
├── plan.md                                # Kế hoạch triển khai (tệp này)
├── spec.md                                # Đặc tả tính năng
├── research.md                            # Quyết định thiết kế Phase 0
├── data-model.md                          # Ràng buộc dữ liệu & RLS Phase 1
├── quickstart.md                          # Hướng dẫn kiểm chứng cục bộ
├── checklists/
│   └── requirements.md                    # Checklist chất lượng đặc tả
├── contracts/
│   └── admin-governance-v1.md             # Hợp đồng 5 route Admin & nối Gateway
└── tasks.md                               # Danh sách nhiệm vụ ($speckit-tasks)
```

### Source Code (repository root — Backend Member B ONLY)

```text
supabase/
├── migrations/
│   └── 20261211190000_admin_governance_rls.sql
├── functions/
│   └── _shared/
│       ├── admin.ts                       # Mới: createAdminHandlers & createAdminRouter (5 tuyến Admin)
│       └── gateway.ts                     # Nối authorize('A') + createAdminHandlers vào createPrivateGateway
└── tests/
    ├── database/
    │   ├── admin_governance_access_fixture.sql  # Fixture chỉ dữ liệu (pending apps + ready video)
    │   └── admin_governance_rls_test.sql        # Kiểm chứng boundary, 26 allowlist, app_role_reader, ACL
    └── edge/
        └── admin_governance_access_test.ts      # JWT offline, sealed baseline, TC-ADMIN-01/02, R08, 2-conn race
```

**Structure Decision**: Kế thừa trọn vẹn cấu trúc đã chốt từ `001-backend-foundation`, `002-checkout-orders`, `003-identity-gateway`; mở rộng `_shared/gateway.ts` để gắn 5 tuyến Admin mà không ảnh hưởng bất kỳ tuyến đã hoạt động nào.

## Complexity Tracking

*Không có vi phạm Constitution Check nào cần giải trình.*
