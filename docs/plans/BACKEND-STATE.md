# SmartShop AI — Backend Member B State & Handoff

> Nguồn trạng thái ngắn gọn cho phiên Antigravity mới (không thay thế tài liệu Approved trong `docs/` và `specs/`). Cập nhật sau mỗi sprint.

- **Cập nhật lần cuối:** 2026-12-11 (Sprint 6D — Order Management hoàn tất local, converged `002-checkout-orders` & merge `main`)
- **Branch chính:** `main` (đã merge trọn bộ `002-checkout-orders`: Sprint 6A Cart + 6B Addresses + 6C Checkout + 6D Orders)
- **Spec Kit đang hoạt động:** `specs/002-checkout-orders/` (`ORDER-003`: Cart → Address → Checkout → Orders — **100% LOCAL PASS**)
- **Phạm vi sở hữu:** Backend Member B ONLY (`supabase/`, `docs/`, `specs/`). Không chạm `apps/` (Frontend Member A).
- **Toolchain local đã xác minh:** PostgreSQL `17.12` (`%TEMP%\smartshop-t006-tools\pgsql\bin`), Deno `2.9.8` (WinGet `DenoLand.Deno`), Node `24.14.1`.

## 1. Tiến độ tổng quan

| Khối | Trạng thái | Ghi chú thực tế (phân biệt LOCAL / MOCK / HOSTED) |
|---|---|---|
| `T001–T010` (Env, 16 bảng P0, Seed) | **DONE** | Hosted PASS 5/5 migration đầu trên ref `fflaqgakytndxbmrhlkt` (PR #19). |
| `T011` (Recovery / Restore) | **PARTIAL / BLOCKED** | Runbook sẵn sàng; hosted restore bị chặn bởi gói Free (0 backup/PITR, đủ 2/2 slot active). |
| `T012–T013` (Access Matrix & RLS) | **PARTIAL** | Local: rào deny (`20261201215500`) + Public Catalog (`20261204150000`) + Cart + Addresses + Checkout + Orders (`20261211170000`). Còn **5** barrier `app_writer` và **15** barrier `app_runtime`. **Hosted NOT VERIFIED.** |
| `T014–T015` (`db.ts`, `auth.ts`) | **LOCAL PASS** | `db_context_test.ts` (9/9) + `auth_test.ts` (16/16) PASS local. **Hosted (`T016`) PENDING.** |
| `T017–T018` (`router.ts`, `http.ts`) | **DONE (OFFLINE)** | `contract_test.ts` (81/81) phủ đủ 38/38 route API v1.0. |
| `T019` (Edge entrypoints) | **PENDING** | Chưa có `api-v1-public/index.ts`, `api-v1-private/index.ts`, cờ `verify_jwt`. |
| `T020–T021` (Private Storage) | **PENDING** | Chưa có bucket private, `_shared/storage.ts`, signed URL thật. |
| **Public Catalog (3/7 PUB)** | **LOCAL PASS** | `GET /categories`, `/products`, `/products/{id}` qua `catalog_access.ts` (`8/8` PG local PASS). Thiếu `GET /shops/{id}` & dọn trùng `catalog.ts`. |
| **Buyer Cart (`GET/PUT /cart`)** | **DONE (LOCAL, merged `main`)** | Migration `20261211140000` + `cart.ts` (`c8ce591`). **Hosted NOT VERIFIED.** |
| **Buyer Addresses (`GET/POST/PATCH`)** | **DONE (LOCAL, merged `main`)** | Migration `20261211150000` + `addresses.ts` (`28a01af`). **Hosted NOT VERIFIED.** |
| **Checkout (`POST /checkout/quote`, `POST /checkout`)** | **DONE (LOCAL, merged `main`)** | Migration `20261211160000` + `quote_token.ts` + `checkout.ts` (`e24909c`). **Hosted NOT VERIFIED.** |
| **Orders (`GET/PATCH /orders`, `/seller/orders`)** | **DONE (LOCAL, merged `main`)** | Sprint 6D: `20261211170000` + `orders.ts` (`R07 Option A`) + concurrency 2 kết nối PASS local. **Hosted NOT VERIFIED.** |
| **Profile / Seller Catalog / Video / AI / Admin** | **PENDING** | Chưa triển khai. |

## 2. Quyết định kỹ thuật & Allowlist đã chốt (Local)

- **Public Catalog:** View `app.public_catalog_products` (`security_barrier=true, security_invoker=false`) thuộc `app_catalog_reader` (`NOLOGIN NOBYPASSRLS`).
- **Allowlist `EXECUTE` cho `app_runtime` (đúng 17 hàm `app_writer` `SECURITY DEFINER`, `search_path=pg_catalog, pg_temp`, `row_security=on`, đã khóa `ALTER DEFAULT PRIVILEGES FOR ROLE app_writer`):**
  - Cart (6A): `cart_has_buyer_access()`, `read_own_cart()`, `set_cart_quantity(uuid, integer)`.
  - Addresses (6B): `list_own_addresses(integer, timestamptz, uuid)`, `create_address(text, text, text)`, `update_address(uuid, jsonb)`.
  - Checkout (6C): `quote_checkout(uuid[], uuid, text)`, `register_checkout(uuid, bytea, smallint)`, `finalize_checkout(uuid, uuid[], uuid, text, text, uuid, jsonb)`, `read_checkout_result(uuid)`.
  - Orders (6D): `seller_has_shop_access()`, `list_buyer_orders(text, integer, timestamptz, uuid)`, `read_buyer_order(uuid)`, `cancel_buyer_order(uuid)`, `list_seller_orders(text, integer, timestamptz, uuid)`, `read_seller_order(uuid)`, `advance_seller_order(uuid, text)`.
  - 2 helper nội bộ `cart_writer_buyer_id()`, `seller_writer_shop_id()` là `SECURITY INVOKER`, bị từ chối với `app_runtime`/`PUBLIC`.
- **R07 APPROVED (Option A):** `GET /seller/orders` bỏ `shipping`; `GET /seller/orders/{id}` chỉ trả `shipping: { recipient_name, recipient_phone, address_text }` khi `status IN ('confirmed', 'shipping')`, còn `pending`/`delivered`/`cancelled` trả `shipping: null`.

## 3. Bằng chứng kiểm thử gần nhất (Sprint 6D — 2026-12-11)

- **Offline Deno 2.9.8 (`deno task test:foundation`):** `108 passed, 0 failed` (107 trước đó + 1 Orders JWT offline). `deno fmt --check` & `deno lint` PASS.
- **Local PostgreSQL 17.12 (`app_runtime` thật, 0 role fixture):**
  - `orders_access_test.ts` sealed baseline (10 migrations): `1 passed, 0 failed` (`503 SERVICE_UNAVAILABLE`).
  - `schema_test.sql` (11 migrations): `PASS|16|16|0|[]`.
  - `orders_rls_test.sql` (11 migrations): `O01–O02` PASS + live probe `O03` PASS.
  - `orders_access_test.ts` production RLS & 2-connection concurrency (11 migrations): `5 passed, 0 failed` (`TC-AUTH-07`, `R07 Option A`, `TC-ORDER-04`, `DB-CONC-03/04/05`).
  - Hồi quy trên DB 11 migration: `checkout_access_test.ts` (`7/7`) + `addresses_access_test.ts` (`7/7`) + `cart_access_test.ts` (`10/10`) PASS.
- **Hosted Supabase Cloud:** **NOT VERIFIED**.

## 4. Blockers & Quyết định còn mở

- **Trước Sprint Admin:** Chốt projection `GET /admin/users` (`R08`) và chữ ký `review_seller_application(uuid, text)`.
- **Hosted Gate:** Phê duyệt riêng trước khi áp dụng migration #6–#11, deploy `T019`, chạy `T016` hoặc diễn tập `T011`.

## 5. Nhiệm vụ tiếp theo

1. **Sprint 7 — Foundation Edge Gate (`T019`) + Identity (`/me`, `/seller-applications`) + `GET /shops/{id}`** (chạy đầy đủ quy trình `github/spec-kit`: `specify → clarify → plan → tasks → analyze → implement → converge`).
2. **Hosted Gate (`T016` / migration `#6–#11`)** khi Project Lead duyệt deploy môi trường thật.
