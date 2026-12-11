# SmartShop AI — Backend Member B State & Handoff

> Nguồn trạng thái ngắn gọn cho phiên Antigravity mới (không thay thế tài liệu Approved trong `docs/` và `specs/`). Cập nhật sau mỗi sprint.

- **Cập nhật lần cuối:** 2026-12-11 (Sprint 6A — Buyer Cart Production RLS hoàn tất local & merge vào `main`)
- **Branch chính:** `main` (vừa merge `feat/backend-cart-mvp`, trước đó là PR #21 `4db9a41`)
- **Phạm vi sở hữu:** Backend Member B ONLY (`supabase/`, `docs/`, `specs/`). Không chạm `apps/` (Frontend Member A).
- **Toolchain local đã xác minh:** PostgreSQL `17.12` (`%TEMP%\smartshop-t006-tools\pgsql\bin`), Deno `2.9.8` (WinGet `DenoLand.Deno`), Node `24.14.1`.

## 1. Tiến độ tổng quan

| Khối | Trạng thái | Ghi chú thực tế (phân biệt LOCAL / MOCK / HOSTED) |
|---|---|---|
| `T001–T010` (Env, 16 bảng P0, Seed) | **DONE** | Hosted PASS 5/5 migration đầu trên ref `fflaqgakytndxbmrhlkt` (PR #19). |
| `T011` (Recovery / Restore) | **PARTIAL / BLOCKED** | Runbook sẵn sàng; hosted restore bị chặn bởi gói Free (0 backup/PITR, đủ 2/2 slot active). |
| `T012–T013` (Access Matrix & RLS) | **PARTIAL** | Local: rào deny 16 bảng (`20261201215500`) + Public Catalog Guest (`20261204150000`) + Buyer Cart RLS (`20261211140000`). Còn 9 bảng giữ barrier cho `app_writer` và 15 bảng cho `app_runtime`. **Hosted NOT VERIFIED.** |
| `T014–T015` (`db.ts`, `auth.ts`) | **LOCAL PASS** | `db_context_test.ts` (9/9) + `auth_test.ts` (16/16) PASS local. **Hosted (`T016`) PENDING.** |
| `T017–T018` (`router.ts`, `http.ts`) | **DONE (OFFLINE)** | `contract_test.ts` (81/81) phủ đủ 38/38 route API v1.0. |
| `T019` (Edge entrypoints) | **PENDING** | Chưa có `api-v1-public/index.ts`, `api-v1-private/index.ts`, cờ `verify_jwt`. |
| `T020–T021` (Private Storage) | **PENDING** | Chưa có bucket private, `_shared/storage.ts`, signed URL thật. |
| **Public Catalog (3/7 PUB)** | **LOCAL PASS** | `GET /categories`, `/products`, `/products/{id}` qua `catalog_access.ts` (`8/8` PG local PASS). Thiếu `GET /shops/{id}` & dọn trùng `catalog.ts`. |
| **Buyer Cart (`GET/PUT /cart`)** | **DONE (LOCAL)** | Sprint 6A migration `20261211140000_buyer_cart_rls.sql` + `cart.ts` + `cart_access_test.ts` + `cart_rls_test.sql`. **Hosted NOT VERIFIED.** |
| **Address / Checkout / Orders** | **PENDING** | Chưa triển khai (bắt đầu từ Sprint 6B). |
| **Profile / Seller / Video / AI / Admin** | **PENDING** | Chưa triển khai. |

## 2. Quyết định kỹ thuật & Allowlist đã chốt (Local)

- **Public Catalog:** View `app.public_catalog_products` (`security_barrier=true, security_invoker=false`) thuộc `app_catalog_reader` (`NOLOGIN NOBYPASSRLS`); không lộ `storage_path`, `owner_id`, `stock_quantity` thô.
- **Buyer Cart (`20261211140000_buyer_cart_rls.sql`):**
  - `EXECUTE` allowlist cho `app_runtime`: `app.cart_has_buyer_access()`, `app.read_own_cart()`, `app.set_cart_quantity(uuid, integer)` (`app_writer`, `SECURITY DEFINER`, `search_path=pg_catalog, pg_temp`, `row_security=on`).
  - Helper nội bộ `app.cart_writer_buyer_id()` là `SECURITY INVOKER` (không cấp `EXECUTE` cho `app_runtime`/`PUBLIC`).
  - Đã khóa `ALTER DEFAULT PRIVILEGES FOR ROLE app_writer REVOKE ALL ON FUNCTIONS/TABLES/SEQUENCES ...`.
  - RLS `app.products` cho `app_writer` thu hẹp: sản phẩm không công khai chỉ đọc được nếu đang có trong chính `app.cart_items` của actor.
  - Giữ nguyên `cart.ts` (2 DB transaction/request) vì gộp xuống 1 mà không đổi `router.ts` sẽ làm yếu fail-closed authz-before-validation.

## 3. Bằng chứng kiểm thử gần nhất (Sprint 6A — 2026-12-11)

- **Offline Deno 2.9.8 (`deno task test:foundation`):** `104 passed, 0 failed` (`auth` 16 + `contract` 81 + `db_context` 2 + `smoke` 1 + `public_catalog` 3 + `cart_access` 1 JWT). `deno fmt --check` PASS.
- **Local PostgreSQL 17.12 (`app_runtime` thật, 0 role fixture):**
  - `db_context_test.ts` (6 migrations): `9 passed, 0 failed` (7 PG + 2 offline).
  - `public_catalog_access_test.ts` (7 migrations): `8 passed, 0 failed`.
  - `cart_access_test.ts` sealed baseline (7 migrations): `1 passed, 0 failed` (`503 SERVICE_UNAVAILABLE`).
  - `schema_test.sql` (8 migrations): `PASS|16|16|0|[]`.
  - `cart_rls_test.sql` (8 migrations): `T01–T05` PASS + live `app_writer` default-priv & narrowed `products` RLS probe PASS.
  - `cart_access_test.ts` production RLS (8 migrations): `10 passed, 0 failed` (1 JWT + 9 PG gồm Buyer A/B, Seller-as-Buyer, Admin 403, giỏ đa Seller, concurrency khóa giỏ cha, rollback, ACL).
- **Hosted Supabase Cloud:** **NOT VERIFIED**.

## 4. Blockers & Quyết định còn mở

- **T012 `NEEDS DECISION`:** Chốt projection `GET /seller/orders/{id}` (shipping tối thiểu, `R07`), `GET /admin/users` (`R08`), và allowlist chữ ký cho Address/Checkout/Orders/Seller/Admin (`R13`).
- **API §12.1:** Chốt TTL `quote_token` trước khi làm Phase D (Checkout).
- **Hosted Gate:** Cần phê duyệt riêng trước khi áp dụng migration #6–#8, deploy `T019`, chạy `T016` hoặc diễn tập `T011`.

## 5. Nhiệm vụ tiếp theo

1. **Sprint 6B — Phase C (Address API):** Chạy Spec Kit (`specs/002-address-checkout-orders/` hoặc `002-addresses/`) → duyệt allowlist `list_own_addresses` / `create_address` / `update_address` → migration RLS `app_writer` + handler + tests PG 17 & Deno.
2. **Sprint 6C — Phase D (Checkout Quote & Checkout Transaction)** → **Sprint 6D — Phase E (Order Management)** → **Foundation Gate (`T019` + `T016`)**.
