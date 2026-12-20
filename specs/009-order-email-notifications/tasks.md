# Nhiệm vụ — Order Email Notifications

Thiết kế đã duyệt. Các nhiệm vụ dưới đây hoàn thành cục bộ.

## Giai đoạn 1 — Nền tảng

- [X] T001 Khóa MAIL-01–05 và hợp đồng provider trong `specs/009-order-email-notifications/contracts/order-email-worker.md`.
- [X] T002 Tạo bảng, index, ràng buộc và FORCE RLS/ACL trong `supabase/migrations/20261221100000_order_email_outbox.sql` theo [data-model.md](data-model.md) cho OrderEmailOutbox.id, OrderEmailOutbox.order_id, OrderEmailOutbox.status, OrderEmailOutbox.created_at, OrderEmailOutbox.template_version, OrderEmailOutbox.delivery_state, OrderEmailOutbox.attempt_count, OrderEmailOutbox.available_at, OrderEmailOutbox.lease_token, OrderEmailOutbox.lease_expires_at, OrderEmailOutbox.provider_binding, OrderEmailOutbox.payload_fingerprint, OrderEmailOutbox.first_send_at, OrderEmailOutbox.delivery_uncertain, OrderEmailOutbox.provider_message_id và OrderEmailOutbox.result_code.

## Giai đoạn 2 — US1 / Sự kiện trong giao dịch

- [X] T003 [US1] Viết kiểm tra EM-T01 về checkout, Seller, hủy, cạnh tranh, replay và rollback trong `supabase/tests/database/order_email_outbox_test.sql`.
- [X] T004 [US1] Thêm trigger enqueue, role ghi sự kiện và tra cứu enrollment pending trong `supabase/migrations/20261221100000_order_email_outbox.sql`.

## Giai đoạn 3 — US2 / Người nhận và quyền

- [X] T005 [US2] Viết EM-T02/05 về quyền theo lease, nguồn Auth và log trong `supabase/tests/database/order_email_outbox_test.sql` và `supabase/workers/order-email/worker_test.ts`.
- [X] T006 [US2] Tạo RPC resolve/prepare giới hạn event/lease và quyền Auth theo cột trong `supabase/migrations/20261221100000_order_email_outbox.sql`.
- [X] T007 [US2] Dựng template phiên bản hóa, khóa fingerprint và config OFF/fake ở `supabase/workers/order-email/worker.ts` và `supabase/workers/order-email/providers.ts`.

## Giai đoạn 4 — US3 / Gửi, retry và kết thúc

- [X] T008 [US3] Viết EM-T03/04 cho lease, crash, idempotency và thời hạn trong `supabase/tests/database/order_email_outbox_test.sql` và `supabase/workers/order-email/worker_test.ts`.
- [X] T009 [US3] Thêm claim/finish nguyên tử và reset lease trong `supabase/migrations/20261221100000_order_email_outbox.sql`; nối retry, phân loại và adapter trong `supabase/workers/order-email/worker.ts` và `supabase/workers/order-email/providers.ts`.

## Giai đoạn 5 — Nghiệm thu

- [X] T010 Đối chiếu rollback, no-send local, tính tương thích và ghi kết quả vào `specs/009-order-email-notifications/quickstart.md`.

T001 → T002 → US1 → US2/US3 → T010. Các RPC dùng chung lease nên hoàn chỉnh và kiểm thử migration như một đơn vị. Giữ provider thật OFF trong mọi kiểm thử.
