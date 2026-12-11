# SmartShop AI — Backend Member B State & Handoff

> Nguồn trạng thái ngắn gọn cho phiên Antigravity mới (không thay thế tài liệu Approved trong `docs/` và `specs/`). Cập nhật sau mỗi sprint.

- **Cập nhật lần cuối:** 2026-12-11 (Sprint 8 — `004-admin-governance` hoàn tất local, converged & merge `main`)
- **Branch chính:** `main` (đã merge `002-checkout-orders` + `003-identity-gateway` + `004-admin-governance`; **25/38** route P0 hoạt động cục bộ)
- **Spec Kit đang hoạt động:** `specs/004-admin-governance/` (chạy đủ vòng `github/spec-kit`: `specify → plan → tasks → analyze → implement → converge`)
- **Phạm vi sở hữu:** Backend Member B ONLY (`supabase/`, `docs/`, `specs/`). Không chạm `apps/` (Frontend Member A).
- **Toolchain local đã xác minh:** PostgreSQL `17.12` (`%TEMP%\smartshop-t006-tools\pgsql\bin`), Deno `2.9.8` (WinGet `DenoLand.Deno`), Node `24.14.1`.

## 1. Tiến độ tổng quan (25/38 route P0 đã có handler + RLS thật ở mức LOCAL)

| Khối | Trạng thái | Ghi chú thực tế (phân biệt LOCAL / MOCK / HOSTED) |
|---|---|---|
| `T001–T010` (Env, 16 bảng P0, Seed) | **DONE** | Hosted PASS 5/5 migration đầu trên ref `fflaqgakytndxbmrhlkt` (PR #19). |
| `T011` (Recovery / Restore) | **PARTIAL / BLOCKED** | Runbook sẵn sàng; hosted restore bị chặn bởi gói Free (0 backup/PITR, đủ 2/2 slot active). |
| `T012–T013` (Access Matrix & RLS) | **PARTIAL** | Local: 13 migration. Còn **1** barrier `app_writer` (`video_products`) và **15** barrier `app_runtime`. **Hosted NOT VERIFIED.** |
| `T014–T015` (`db.ts`, `auth.ts`) | **LOCAL PASS** | `db_context_test.ts` (9/9) + `auth_test.ts` (16/16) PASS local. **Hosted (`T016`) PENDING.** |
| `T017–T018` (`router.ts`, `http.ts`) | **DONE (OFFLINE)** | `contract_test.ts` (81/81) phủ đủ 38/38 route API v1.0. |
| `T019` (Edge entrypoints `api-v1-public` & `api-v1-private`) | **DONE (LOCAL, cập nhật 25/38)** | Nối 4 PUB + 21 Private thật; 13 route còn lại fail-closed `503`. **Hosted deploy NOT VERIFIED.** |
| `T020–T021` (Private Storage) | **PENDING** | Chưa có bucket private, `_shared/storage.ts`, signed URL thật. |
| **Public Catalog & Shop (4/7 PUB)** | **DONE (LOCAL, merged `main`)** | `GET /categories`, `/products`, `/products/{id}`, `/shops/{id}` (`7e3ae53`). |
| **Identity (`GET/PATCH /me`, `POST /seller-applications`)** | **DONE (LOCAL, merged `main`)** | Migration `20261211180000` + `identity.ts` (`7e3ae53`). |
| **Checkout & Orders (`002-checkout-orders`: 13/13 route)** | **DONE (LOCAL, merged `main`)** | Cart (`c8ce591`), Addresses (`28a01af`), Checkout (`e24909c`), Orders (`b1c48f9`). |
| **Admin Governance (`004-admin-governance`: 5/5 route)** | **DONE (LOCAL, merged `main`)** | Sprint 8: `20261211190000` + `admin.ts` + `app_role_reader` + `audit_logs` nguyên tử + `R08`. **Hosted NOT VERIFIED.** |
| **Seller Products (4) / Video (8) / AI Chat (1)** | **PENDING** | 13 tuyến P0 còn lại (fail-closed `503` trên gateway). |

## 2. Quyết định kỹ thuật & Allowlist đã chốt (Local)

- **Internal non-recursive role lookup:** `app_role_reader` (`NOLOGIN NOBYPASSRLS`, 0 bảng sở hữu) + `app.is_authenticated_admin()` (`SECURITY DEFINER`, `row_security=on`, chỉ cấp cho `app_writer`).
- **Public Views (`app_catalog_reader`):** `app.public_catalog_products` và `app.public_catalog_shops (id, name)` (đúng **15 cột `SELECT`** cho `app_runtime`).
- **Allowlist `EXECUTE` cho `app_runtime` (đúng 26 hàm `app_writer` `SECURITY DEFINER`, `search_path=pg_catalog, pg_temp`, `row_security=on`):**
  - Cart (3), Addresses (3), Checkout (4), Orders (7, `R07 Option A`), Identity (3), và **Admin (6)**: `admin_has_access()`, `list_admin_seller_applications(...)`, `review_seller_application(uuid, text, uuid)`, `list_admin_users(...)` (`R08`), `hide_content(text, uuid, uuid)`, `list_admin_orders(...)`.
  - 3 helper `SECURITY INVOKER` (`cart_writer_buyer_id`, `seller_writer_shop_id`, `admin_writer_actor_id`) + `is_authenticated_admin()` bị từ chối với `app_runtime`/`PUBLIC`.

## 3. Bằng chứng kiểm thử gần nhất (Sprint 8 — 2026-12-11)

- **Offline Deno 2.9.8:** `deno fmt --check`, `deno lint`, `deno check` 2 Edge entrypoints, và `deno task test:foundation` (`111 passed, 0 failed`) PASS.
- **Local PostgreSQL 17.12 (`app_runtime` thật, 0 role fixture):**
  - `admin_governance_access_test.ts` sealed baseline (12 migration): `1 passed, 0 failed` (`503 SERVICE_UNAVAILABLE`).
  - `schema_test.sql` (13 migration): `PASS|16|16|0|[]`.
  - `admin_governance_rls_test.sql` (13 migration): `G01–G02` PASS + live probe `G03` PASS.
  - `admin_governance_access_test.ts` (13 migration): `4 passed, 0 failed` (JWT + `TC-ADMIN-02` & đua 2 kết nối + `TC-ADMIN-01` + `R08` & Order Oversight).
  - Hồi quy đủ 6 bộ test trên DB 13 migration (`42/42` ca thực chạy): Identity/Gateway (`6/6`), Public Catalog (`7/7`), Orders (`5/5`), Checkout (`7/7`), Addresses (`7/7`), Cart (`10/10`) đều PASS.
- **Hosted Supabase Cloud:** **NOT VERIFIED**.

## 4. Blockers & Quyết định còn mở

- **R07 & R08:** Đã chốt xong toàn bộ.
- **Hosted Gate:** Phê duyệt riêng trước khi áp dụng migration `#6–#13`, deploy `T019`, chạy `T016` hoặc diễn tập `T011`.

## 5. Nhiệm vụ tiếp theo

1. **Sprint 9 (`005-seller-catalog-storage`):** 4 route Seller Products (`GET/POST /seller/products`, `POST /seller/products/{id}/image-upload-session`, `PATCH /seller/products/{id}`) + `T020–T021` Private Storage & signed URL + kiểm tra tồn cận hoàn kho `DB-CONC-02/05`.
2. **Sprint 10 (`006-video-ai`):** 8 route Video (`UC-09/10`) + `POST /ai/chat` (`UC-12`) để đạt **38 / 38 tuyến P0**.
