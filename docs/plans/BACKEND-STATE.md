# SmartShop AI — Backend Member B State & Handoff

> Nguồn trạng thái ngắn gọn cho phiên Antigravity mới (không thay thế tài liệu Approved trong `docs/` và `specs/`). Cập nhật sau mỗi sprint.

- **Cập nhật lần cuối:** 2026-12-11 (Sprint 9 — `005-seller-catalog-storage` hoàn tất local, converged & merge `main`)
- **Branch chính:** `main` (đã merge `002-checkout-orders` + `003-identity-gateway` + `004-admin-governance` + `005-seller-catalog-storage`; **29/38** route P0 hoạt động cục bộ)
- **Spec Kit đang hoạt động:** `specs/005-seller-catalog-storage/` (chạy đủ vòng `github/spec-kit`: `specify → plan → tasks → analyze → implement → converge`)
- **Phạm vi sở hữu:** Backend Member B ONLY (`supabase/`, `docs/`, `specs/`). Không chạm `apps/` (Frontend Member A).
- **Toolchain local đã xác minh:** PostgreSQL `17.12` (`%TEMP%\smartshop-t006-tools\pgsql\bin`), Deno `2.9.8` (WinGet `DenoLand.Deno`), Node `24.14.1`.

## 1. Tiến độ tổng quan (29/38 route P0 đã có handler + RLS thật ở mức LOCAL)

| Khối | Trạng thái | Ghi chú thực tế (phân biệt LOCAL / MOCK / HOSTED) |
|---|---|---|
| `T001–T010` (Env, 16 bảng P0, Seed) | **DONE** | Hosted PASS 5/5 migration đầu trên ref `fflaqgakytndxbmrhlkt` (PR #19). |
| `T011` (Recovery / Restore) | **PARTIAL / BLOCKED** | Runbook sẵn sàng; hosted restore bị chặn bởi gói Free (0 backup/PITR, đủ 2/2 slot active). |
| `T012–T013` (Access Matrix & RLS) | **PARTIAL** | Local: 14 migration. Còn **1** barrier `app_writer` (`video_products`) và **15** barrier `app_runtime`. **Hosted NOT VERIFIED.** |
| `T014–T015` (`db.ts`, `auth.ts`) | **LOCAL PASS** | `db_context_test.ts` (9/9) + `auth_test.ts` (16/16) PASS local. **Hosted (`T016`) PENDING.** |
| `T017–T018` (`router.ts`, `http.ts`) | **DONE (OFFLINE)** | `contract_test.ts` (81/81) phủ đủ 38/38 route API v1.0. |
| `T019` (Edge entrypoints `api-v1-public` & `api-v1-private`) | **DONE (LOCAL, cập nhật 29/38)** | Nối 4 PUB + 25 Private thật (+ ký ảnh công khai qua `resolve_public_product_image_path`); 9 route còn lại fail-closed `503`. **Hosted deploy NOT VERIFIED.** |
| `T020–T021` (Private Storage) | **DONE (OFFLINE `T020`) / LOCAL PASS (`T021`)** | `_shared/storage.ts` (HMAC `image_token`, magic bytes JPEG/PNG, 5 MB, no-overwrite, TTL 30m/5m) + `storage_test.ts` PASS. **Hosted bucket `smartshop-media` NOT VERIFIED.** |
| **Public Catalog & Shop (4/7 PUB)** | **DONE (LOCAL, merged `main`)** | `GET /categories`, `/products`, `/products/{id}`, `/shops/{id}` (`7e3ae53`). |
| **Identity (`GET/PATCH /me`, `POST /seller-applications`)** | **DONE (LOCAL, merged `main`)** | Migration `20261211180000` + `identity.ts` (`7e3ae53`). |
| **Checkout & Orders (`002-checkout-orders`: 13/13 route)** | **DONE (LOCAL, merged `main`)** | Cart (`c8ce591`), Addresses (`28a01af`), Checkout (`e24909c`), Orders (`b1c48f9`). |
| **Admin Governance (`004-admin-governance`: 5/5 route)** | **DONE (LOCAL, merged `main`)** | Migration `20261211190000` + `admin.ts` + `app_role_reader` + `audit_logs` nguyên tử (`08be422`). |
| **Seller Products & Storage (`005-seller-catalog-storage`: 4/4 route)** | **DONE (LOCAL, merged `main`)** | Sprint 9: `20261211200000` + `storage.ts` + `seller_products.ts` + trigger bảo vệ `moderation_hidden_at` & cột danh mục + `DB-CONC-02/05`. **Hosted NOT VERIFIED.** |
| **Video (8) / AI Chat (1)** | **PENDING** | 9 tuyến P0 cuối cùng (fail-closed `503` trên gateway). |

## 2. Quyết định kỹ thuật & Allowlist đã chốt (Local)

- **Internal non-recursive role lookup:** `app_role_reader` (`NOLOGIN NOBYPASSRLS`, 0 bảng sở hữu) + `app.is_authenticated_admin()` (`SECURITY DEFINER`, `row_security=on`, chỉ cấp cho `app_writer`).
- **Defense-in-depth Trigger (`app_owner`):** `products_protect_moderation_hidden_at_trg` (`BEFORE UPDATE` trên `app.products`) chặn cả (1) non-Admin sửa hoặc Admin gỡ `moderation_hidden_at` và (2) Buyer permissive UPDATE policy sửa cột danh mục (`name/category_id/price_amount/description/attributes/status`) của shop khác.
- **Public Views (`app_catalog_reader`):** `app.public_catalog_products` và `app.public_catalog_shops (id, name)` (đúng **15 cột `SELECT`** cho `app_runtime`).
- **Allowlist `EXECUTE` cho `app_runtime` (đúng 32 hàm `SECURITY DEFINER`, `search_path=pg_catalog, pg_temp`, `row_security=on`):**
  - Cart (3), Addresses (3), Checkout (4), Orders (7, `R07 Option A`), Identity (3), Admin (6, `R08`), và **Seller Catalog & Storage (6)**: `list_seller_products(...)`, `create_seller_product(...)`, `assert_seller_product_owner(uuid)`, `update_seller_product(uuid, jsonb, jsonb)`, `resolve_seller_product_image_path(uuid, uuid)` (thuộc `app_writer`) + `resolve_public_product_image_path(uuid, uuid)` (Guest-only, thuộc `app_catalog_reader`).
  - 3 helper `SECURITY INVOKER` + `is_authenticated_admin()` bị từ chối với `app_runtime`/`PUBLIC`.

## 3. Bằng chứng kiểm thử gần nhất (Sprint 9 — 2026-12-11)

- **Offline Deno 2.9.8:** `deno fmt --check`, `deno lint`, `deno check` 2 Edge entrypoints, và `deno task test:foundation` (`115 passed, 0 failed`, bao gồm `storage_test.ts` `T020` + Seller JWT offline) PASS.
- **Local PostgreSQL 17.12 (`app_runtime` thật, 0 role fixture):**
  - `seller_products_access_test.ts` sealed baseline (13 migration): `1 passed, 0 failed` (cả 4 route Seller trả `503 SERVICE_UNAVAILABLE`).
  - `schema_test.sql` (14 migration): `PASS|16|16|0|[]`.
  - `seller_catalog_rls_test.sql` (14 migration): `S01–S02` PASS + live probe `S03` PASS (đã phát hiện & vá kẽ hở permissive-OR Buyer/Seller trên `app.products` ngay lúc test).
  - `seller_products_access_test.ts` (14 migration): `3 passed, 0 failed` (JWT offline + `TC-AUTH-06`/`TC-PROD-01` trọn vòng Storage/Public signing/revocation + 2-kết-nối `DB-CONC-02` & `DB-CONC-05`).
  - Hồi quy đủ **7 bộ test trước** trên DB 14 migration (`46/46` ca thực chạy): Admin (`4/4`), Identity/Gateway (`6/6`), Public Catalog (`7/7`), Orders (`5/5`), Checkout (`7/7`), Addresses (`7/7`), Cart (`10/10`) đều PASS.
- **Hosted Supabase Cloud:** **NOT VERIFIED**.

## 4. Blockers & Quyết định còn mở

- **Hosted Gate:** Phê duyệt riêng trước khi áp dụng migration `#6–#14`, tạo bucket private `smartshop-media`, deploy `T019`, chạy `T016` hoặc diễn tập `T011`.

## 5. Nhiệm vụ tiếp theo

1. **Sprint 10 (`006-video-ai`):** 8 route Video (`UC-09/10`, nâng barrier cuối cùng `video_products` cho `app_writer`) + `POST /ai/chat` (`UC-12`, trợ lý tư vấn sản phẩm công khai, timeout/fallback an toàn) để hoàn thiện **38 / 38 tuyến P0** ở mức LOCAL!
