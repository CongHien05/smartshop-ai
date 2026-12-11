# Công việc triển khai — `002-checkout-orders` (`ORDER-003`)

**Đầu vào** — [spec.md](spec.md) · [plan.md](plan.md)

## Sprint 6A — Buyer Cart (`GET/PUT /cart`)
- [x] CO-T001 **B** Migration production Buyer Cart RLS & allowlist (`20261211140000_buyer_cart_rls.sql`), handler `cart.ts`, kiểm thử PG 17.12 & Deno 2.9.8 (`cart_rls_test.sql`, `cart_access_test.ts`), merge `main` tại `c8ce591`. **Hosted NOT VERIFIED.**

## Sprint 6B — Phase C: Address API (`GET/POST /addresses`, `PATCH /addresses/{id}`)
- [x] CO-T002 **B** Tạo migration `supabase/migrations/20261211150000_buyer_addresses_rls.sql` cho RLS `app.addresses`, grants cột tối thiểu cho `app_writer` (không `DELETE`, không `UPDATE customer_id`), và 3 hàm allowlist `list_own_addresses`, `create_address`, `update_address`. **AC** `CO-AC-01`.
- [x] CO-T003 **B** Triển khai `supabase/functions/_shared/addresses.ts` (`createAddressRouter`) dùng `withActorTransaction`, HMAC cursor, ánh xạ lỗi `400/401/403/404/503`. **AC** `CO-AC-01`.
- [x] CO-T004 **B** Viết fixture chỉ chứa dữ liệu (`addresses_access_fixture.sql`), bộ test SQL `addresses_rls_test.sql` và Deno Edge `addresses_access_test.ts` (0 role fixture tạm); chạy đầy đủ trên PostgreSQL 17.12 + Deno 2.9.8 gồm sealed baseline, production RLS và hồi quy Cart + Public Catalog + `test:foundation`. **AC** `CO-AC-01`.
- [x] CO-T005 **B** Cập nhật allowlist và bằng chứng local vào `docs/testing/backend-foundation-access-matrix.md` và `docs/plans/BACKEND-STATE.md`; rà lint/fmt/secret scan trước PR.

## Sprint 6C — Phase D: Checkout Quote & Checkout Transaction *(TTL `quote_token` = 5 phút, `Retry-After` = 2 giây, `replay_until` = 24 giờ)*
- [x] CO-T006 **B** Module ký `quote_token` (`_shared/quote_token.ts`, HMAC-SHA256 TTL 5 phút) + hàm `computeCheckoutRequestHash` (`hash_version = 1`, độc lập thứ tự `cart_item_ids`).
- [x] CO-T007 **B** Migration production RLS & giao dịch (`20261211160000_buyer_checkout_rls.sql`): `quote_checkout`, `register_checkout`, `finalize_checkout`, `read_checkout_result`, khóa cố định 5 bước, thu hẹp quyền `UPDATE (stock_quantity, updated_at)` trên `app.products`.
- [x] CO-T008 **B** Handler `_shared/checkout.ts` + fixture chỉ dữ liệu (`checkout_access_fixture.sql`) + SQL boundary (`checkout_rls_test.sql`) + bộ test cạnh tranh 2 kết nối (`checkout_access_test.ts`: `DB-CONC-01/06/07/08`, `TC-ORDER-01/02/03/05/07/08`, `AC-UC06-06`) và hồi quy Address/Cart trên PG 17.12 + Deno 2.9.8. **AC** `CO-AC-02`. **Hosted NOT VERIFIED.**

## Sprint 6D — Phase E: Order Management *(Đã chốt `R07 Option A`: Seller `shipping` chỉ cho `confirmed`/`shipping`)*
- [x] CO-T009 **B** Migration production RLS & 7 hàm allowlist (`20261211170000_orders_management_rls.sql`): `seller_has_shop_access`, `list_buyer_orders`, `read_buyer_order`, `cancel_buyer_order`, `list_seller_orders`, `read_seller_order` (`R07 Option A`), `advance_seller_order`, kèm RLS hoàn kho thu hẹp cho sản phẩm ẩn/moderation trong đơn `pending` của Buyer.
- [x] CO-T010 **B** Handler `_shared/orders.ts` + fixture chỉ dữ liệu (`orders_access_fixture.sql`) + SQL boundary (`orders_rls_test.sql`) + bộ test cạnh tranh 2 kết nối (`orders_access_test.ts`: `DB-CONC-03/04/05`, `TC-ORDER-04`, `TC-AUTH-07`, `R07 Option A`) và hồi quy Checkout/Addresses/Cart trên PG 17.12 + Deno 2.9.8. **AC** `CO-AC-03`. **Hosted NOT VERIFIED.**
