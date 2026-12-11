# SmartShop AI — Backend Member B State & Handoff

> Nguồn trạng thái ngắn gọn cho phiên Antigravity mới (không thay thế tài liệu Approved trong `docs/` và `specs/`). Cập nhật sau mỗi sprint.

- **Cập nhật lần cuối:** 2026-12-11 (Sprint 6C — Checkout Quote & Transaction hoàn tất local & merge `main`)
- **Branch chính:** `main` (đã merge Sprint 6A Cart + Sprint 6B Addresses + Sprint 6C Checkout)
- **Spec Kit đang hoạt động:** `specs/002-checkout-orders/` (`ORDER-003`: Cart → Address → Checkout → Orders)
- **Phạm vi sở hữu:** Backend Member B ONLY (`supabase/`, `docs/`, `specs/`). Không chạm `apps/` (Frontend Member A).
- **Toolchain local đã xác minh:** PostgreSQL `17.12` (`%TEMP%\smartshop-t006-tools\pgsql\bin`), Deno `2.9.8` (WinGet `DenoLand.Deno`), Node `24.14.1`.

## 1. Tiến độ tổng quan

| Khối | Trạng thái | Ghi chú thực tế (phân biệt LOCAL / MOCK / HOSTED) |
|---|---|---|
| `T001–T010` (Env, 16 bảng P0, Seed) | **DONE** | Hosted PASS 5/5 migration đầu trên ref `fflaqgakytndxbmrhlkt` (PR #19). |
| `T011` (Recovery / Restore) | **PARTIAL / BLOCKED** | Runbook sẵn sàng; hosted restore bị chặn bởi gói Free (0 backup/PITR, đủ 2/2 slot active). |
| `T012–T013` (Access Matrix & RLS) | **PARTIAL** | Local: rào deny (`20261201215500`) + Public Catalog (`20261204150000`) + Cart (`20261211140000`) + Addresses (`20261211150000`) + Checkout (`20261211160000`). Còn **5** barrier `app_writer` và **15** barrier `app_runtime`. **Hosted NOT VERIFIED.** |
| `T014–T015` (`db.ts`, `auth.ts`) | **LOCAL PASS** | `db_context_test.ts` (9/9) + `auth_test.ts` (16/16) PASS local. **Hosted (`T016`) PENDING.** |
| `T017–T018` (`router.ts`, `http.ts`) | **DONE (OFFLINE)** | `contract_test.ts` (81/81) phủ đủ 38/38 route API v1.0. |
| `T019` (Edge entrypoints) | **PENDING** | Chưa có `api-v1-public/index.ts`, `api-v1-private/index.ts`, cờ `verify_jwt`. |
| `T020–T021` (Private Storage) | **PENDING** | Chưa có bucket private, `_shared/storage.ts`, signed URL thật. |
| **Public Catalog (3/7 PUB)** | **LOCAL PASS** | `GET /categories`, `/products`, `/products/{id}` qua `catalog_access.ts` (`8/8` PG local PASS). Thiếu `GET /shops/{id}` & dọn trùng `catalog.ts`. |
| **Buyer Cart (`GET/PUT /cart`)** | **DONE (LOCAL, merged `main`)** | Migration `20261211140000_buyer_cart_rls.sql` + `cart.ts` (`c8ce591`). **Hosted NOT VERIFIED.** |
| **Buyer Addresses (`GET/POST/PATCH`)** | **DONE (LOCAL, merged `main`)** | Migration `20261211150000_buyer_addresses_rls.sql` + `addresses.ts` (`28a01af`). **Hosted NOT VERIFIED.** |
| **Checkout (`POST /checkout/quote`, `POST /checkout`)** | **DONE (LOCAL, merged `main`)** | Sprint 6C: `20261211160000_buyer_checkout_rls.sql` + `quote_token.ts` + `checkout.ts` + concurrency 2 kết nối PASS local. **Hosted NOT VERIFIED.** |
| **Orders (`GET/PATCH /orders`, `/seller/orders`)** | **PENDING** | Sprint 6D — chờ Lead chốt `R07` (projection shipping trên `GET /seller/orders/{id}`). |
| **Profile / Seller / Video / AI / Admin** | **PENDING** | Chưa triển khai. |

## 2. Quyết định kỹ thuật & Allowlist đã chốt (Local)

- **Public Catalog:** View `app.public_catalog_products` (`security_barrier=true, security_invoker=false`) thuộc `app_catalog_reader` (`NOLOGIN NOBYPASSRLS`).
- **Allowlist `EXECUTE` cho `app_runtime` (đúng 10 hàm `app_writer` `SECURITY DEFINER`, `search_path=pg_catalog, pg_temp`, `row_security=on`, đã khóa `ALTER DEFAULT PRIVILEGES FOR ROLE app_writer`):**
  - Cart (Sprint 6A): `app.cart_has_buyer_access()`, `app.read_own_cart()`, `app.set_cart_quantity(uuid, integer)`.
  - Addresses (Sprint 6B): `app.list_own_addresses(integer, timestamptz, uuid)`, `app.create_address(text, text, text)`, `app.update_address(uuid, jsonb)`.
  - Checkout (Sprint 6C): `app.quote_checkout(uuid[], uuid, text)`, `app.register_checkout(uuid, bytea, smallint)`, `app.finalize_checkout(uuid, uuid[], uuid, text, text, uuid, jsonb)`, `app.read_checkout_result(uuid)`.
  - Helper nội bộ `app.cart_writer_buyer_id()` là `SECURITY INVOKER`, bị từ chối với `app_runtime`/`PUBLIC`.
- **Tham số & invariant Checkout (Sprint 6C):** `quote_token` HMAC-SHA256 TTL **5 phút (300s)**, `Retry-After` = **2 giây**, `replay_until` = **24 giờ** (`interval '24 hours'`), `request_hash` SHA-256 chuẩn hóa (`hash_version = 1`, độc lập thứ tự `cart_item_ids`). `register_checkout` đọc MVCC `SELECT` trước `INSERT ... ON CONFLICT DO NOTHING` để tránh block chờ `xmax` khi Tx 2 đang giữ `FOR UPDATE NOWAIT`. `finalize_checkout` trừ kho `app.products` trước khi xóa `app.cart_items` (khớp RLS thu hẹp `writer_checkout_products_stock_update`).

## 3. Bằng chứng kiểm thử gần nhất (Sprint 6C — 2026-12-11)

- **Offline Deno 2.9.8 (`deno task test:foundation`):** `107 passed, 0 failed` (105 trước đó + 2 Checkout unit/JWT offline). `deno fmt --check` & `deno lint` PASS.
- **Local PostgreSQL 17.12 (`app_runtime` thật, 0 role fixture):**
  - `checkout_access_test.ts` sealed baseline (9 migrations): `1 passed, 0 failed` (`503 SERVICE_UNAVAILABLE`).
  - `schema_test.sql` (10 migrations): `PASS|16|16|0|[]`.
  - `checkout_rls_test.sql` (10 migrations): `K01–K02` PASS + live probe `K03` (thu hẹp `UPDATE stock_quantity` trên `app.products`) PASS.
  - `checkout_access_test.ts` production RLS & 2-connection concurrency (10 migrations): `7 passed, 0 failed` (2 offline + 5 PG/concurrency gồm `TC-ORDER-01/02/03/05/07/08`, `AC-UC06-06`, `DB-CONC-01/06/07/08`).
  - Hồi quy trên DB 10 migration: `addresses_access_test.ts` (`7 passed, 0 failed`) + `cart_access_test.ts` (`10 passed, 0 failed`).
- **Hosted Supabase Cloud:** **NOT VERIFIED**.

## 4. Blockers & Quyết định còn mở

- **Trước Sprint 6D (Orders):** Chốt projection `shipping` tối thiểu trên `GET /seller/orders/{id}` (`R07`) và `GET /admin/users` (`R08` cho sprint Admin sau).
- **Hosted Gate:** Phê duyệt riêng trước khi áp dụng migration #6–#10, deploy `T019`, chạy `T016` hoặc diễn tập `T011`.

## 5. Nhiệm vụ tiếp theo

1. **Sprint 6D — Phase E (Order Management):** `GET /orders`, `GET /orders/{id}`, `PATCH /orders/{id}/cancel`, `GET /seller/orders`, `GET /seller/orders/{id}`, `PATCH /seller/orders/{id}/status` + `DB-CONC-03/04/05`, `TC-ORDER-04`, `TC-AUTH-07`.
2. **Foundation Gate:** `T019` (Edge entrypoints) + `T016` (Hosted security verification khi có môi trường).
