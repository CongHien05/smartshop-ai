# SmartShop AI — Backend Member B State & Handoff

> Nguồn trạng thái ngắn gọn cho phiên Antigravity mới (không thay thế tài liệu Approved trong `docs/` và `specs/`). Cập nhật sau mỗi sprint.

- **Cập nhật lần cuối:** 2026-12-11 (Sprint 7 — `003-identity-gateway` hoàn tất local, converged & merge `main`)
- **Branch chính:** `main` (đã merge `002-checkout-orders` + `003-identity-gateway`; **20/38** route P0 hoạt động cục bộ)
- **Spec Kit đang hoạt động:** `specs/003-identity-gateway/` (chạy đủ vòng `github/spec-kit`: `specify → plan → tasks → analyze → implement → converge`)
- **Phạm vi sở hữu:** Backend Member B ONLY (`supabase/`, `docs/`, `specs/`). Không chạm `apps/` (Frontend Member A).
- **Toolchain local đã xác minh:** PostgreSQL `17.12` (`%TEMP%\smartshop-t006-tools\pgsql\bin`), Deno `2.9.8` (WinGet `DenoLand.Deno`), Node `24.14.1`.

## 1. Tiến độ tổng quan (20/38 route P0 đã có handler + RLS thật ở mức LOCAL)

| Khối | Trạng thái | Ghi chú thực tế (phân biệt LOCAL / MOCK / HOSTED) |
|---|---|---|
| `T001–T010` (Env, 16 bảng P0, Seed) | **DONE** | Hosted PASS 5/5 migration đầu trên ref `fflaqgakytndxbmrhlkt` (PR #19). |
| `T011` (Recovery / Restore) | **PARTIAL / BLOCKED** | Runbook sẵn sàng; hosted restore bị chặn bởi gói Free (0 backup/PITR, đủ 2/2 slot active). |
| `T012–T013` (Access Matrix & RLS) | **PARTIAL** | Local: 12 migration. Còn **3** barrier `app_writer` (`audit_logs`, `video_products`, `videos`) và **15** barrier `app_runtime`. **Hosted NOT VERIFIED.** |
| `T014–T015` (`db.ts`, `auth.ts`) | **LOCAL PASS** | `db_context_test.ts` (9/9) + `auth_test.ts` (16/16) PASS local. **Hosted (`T016`) PENDING.** |
| `T017–T018` (`router.ts`, `http.ts`) | **DONE (OFFLINE)** | `contract_test.ts` (81/81) phủ đủ 38/38 route API v1.0. |
| `T019` (Edge entrypoints `api-v1-public` & `api-v1-private`) | **DONE (LOCAL, merged `main`)** | Sprint 7: `config.jsonc` (`verify_jwt: false`), `_shared/gateway.ts`, `api-v1-public/index.ts`, `api-v1-private/index.ts` nối 20/38 route thật + 18 route fail-closed `503`. **Hosted deploy NOT VERIFIED.** |
| `T020–T021` (Private Storage) | **PENDING** | Chưa có bucket private, `_shared/storage.ts`, signed URL thật. |
| **Public Catalog & Shop (4/7 PUB)** | **DONE (LOCAL, merged `main`)** | `GET /categories`, `/products`, `/products/{id}`, `/shops/{id}` qua `catalog_access.ts` + 2 view `app_catalog_reader`. |
| **Identity (`GET/PATCH /me`, `POST /seller-applications`)** | **DONE (LOCAL, merged `main`)** | Sprint 7: `20261211180000_identity_shop_rls.sql` + `_shared/identity.ts` + concurrency 2 kết nối PASS local. |
| **Checkout & Orders (`002-checkout-orders`: 13/13 route)** | **DONE (LOCAL, merged `main`)** | Cart (`c8ce591`), Addresses (`28a01af`), Checkout (`e24909c`), Orders (`b1c48f9`). **Hosted NOT VERIFIED.** |
| **Seller Catalog / Video / AI / Admin (18 route còn lại)** | **PENDING** | Chưa triển khai (fail-closed `503` trên gateway). |

## 2. Quyết định kỹ thuật & Allowlist đã chốt (Local)

- **Public Views (thuộc `app_catalog_reader` `NOLOGIN NOBYPASSRLS`, `security_barrier=true, security_invoker=false`):** `app.public_catalog_products` và `app.public_catalog_shops (id, name)`. `app_runtime` có đúng **15 cột `SELECT`** trên schema `app` (`categories` 3 cột + 2 view 12 cột).
- **Allowlist `EXECUTE` cho `app_runtime` (đúng 20 hàm `app_writer` `SECURITY DEFINER`, `search_path=pg_catalog, pg_temp`, `row_security=on`, đã khóa `ALTER DEFAULT PRIVILEGES FOR ROLE app_writer`):**
  - Cart (6A): `cart_has_buyer_access()`, `read_own_cart()`, `set_cart_quantity(uuid, integer)`.
  - Addresses (6B): `list_own_addresses(integer, timestamptz, uuid)`, `create_address(text, text, text)`, `update_address(uuid, jsonb)`.
  - Checkout (6C): `quote_checkout(uuid[], uuid, text)`, `register_checkout(uuid, bytea, smallint)`, `finalize_checkout(uuid, uuid[], uuid, text, text, uuid, jsonb)`, `read_checkout_result(uuid)`.
  - Orders (6D): `seller_has_shop_access()`, `list_buyer_orders(...)`, `read_buyer_order(uuid)`, `cancel_buyer_order(uuid)`, `list_seller_orders(...)`, `read_seller_order(uuid)` (`R07 Option A`), `advance_seller_order(uuid, text)`.
  - Identity (7): `ensure_profile()`, `update_profile(text)`, `submit_seller_application()`.
  - 2 helper nội bộ `cart_writer_buyer_id()`, `seller_writer_shop_id()` là `SECURITY INVOKER`, bị từ chối với `app_runtime`/`PUBLIC`.

## 3. Bằng chứng kiểm thử gần nhất (Sprint 7 — 2026-12-11)

- **Offline Deno 2.9.8:** `deno fmt --check`, `deno lint`, `deno check api-v1-public/index.ts api-v1-private/index.ts`, và `deno task test:foundation` (`110 passed, 0 failed`) PASS.
- **Local PostgreSQL 17.12 (`app_runtime` thật, 0 role fixture):**
  - `identity_gateway_access_test.ts` sealed baseline (11 migration): `1 passed, 0 failed` (`503 SERVICE_UNAVAILABLE`).
  - `schema_test.sql` (12 migration): `PASS|16|16|0|[]`.
  - `identity_shop_rls_test.sql` (12 migration): `I01–I02` PASS + live probe `I03` PASS.
  - `identity_gateway_access_test.ts` (12 migration): `6 passed, 0 failed` (env config + JWT + US1 concurrent `/me` + US2 2-conn apply + US3 `GET /shops/{id}` + US4 full E2E 20-route gateway).
  - Hồi quy 5 bộ test trên DB 12 migration: Public Catalog (`7/7`), Orders (`5/5`), Checkout (`7/7`), Addresses (`7/7`), Cart (`10/10`) đều PASS.
- **Hosted Supabase Cloud:** **NOT VERIFIED**.

## 4. Blockers & Quyết định còn mở

- **Trước Sprint Admin:** Chốt projection `GET /admin/users` (`R08`) và chữ ký `review_seller_application(uuid, text)`.
- **Hosted Gate:** Phê duyệt riêng trước khi áp dụng migration `#6–#12`, deploy `T019`, chạy `T016` hoặc diễn tập `T011`.

## 5. Nhiệm vụ tiếp theo

1. **Sprint 8 (chạy chuẩn Spec Kit `004-*`):**
   - **Hướng A (Khuyến nghị) — Admin Governance (`004-admin-governance`):** 5 route Admin (`GET/PATCH /admin/seller-applications`, `GET /admin/users`, `PATCH /admin/content/{id}/visibility`, `GET /admin/orders`) + `audit_logs` nguyên tử (cần chốt `R08`).
   - **Hướng B — Seller Catalog & Private Storage (`004-seller-catalog`, gồm `T020–T021`):** 4 route Seller Products + `_shared/storage.ts` + ảnh ký URL thật.
