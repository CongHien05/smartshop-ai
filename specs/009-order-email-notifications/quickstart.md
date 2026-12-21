# Kịch bản nghiệm thu sau duyệt

| Ca | Kỳ vọng |
|---|---|
| EM-T01 / MAIL-01–02 | Checkout thật dùng fixture local, checkout replay và rollback, Seller tiến confirmed → shipping → delivered; đơn thứ hai hủy hợp lệ. Chính xác một hàng cho mỗi trạng thái phát sinh. Đối chiếu response, tổng tiền và tồn kho. |
| EM-T02 / MAIL-03/05 | Buyer thiếu xác minh/đang đổi email bị skip. Thay email hoặc template sau timeout không gửi lại payload khác. Email trong request hoặc hồ sơ giao hàng không kiểm soát người nhận. |
| EM-T03 / MAIL-04 | Hai worker claim cạnh tranh; worker chết sau accept; provider giả lưu cùng idempotency key, chỉ một lần gửi. Lease hết hạn, worker cũ ACK thất bại. |
| EM-T04 / MAIL-02/04 | Thử 429 có Retry-After, 5xx, timeout, lỗi vĩnh viễn và hết hạn bằng đồng hồ giả. Đơn đã commit không đổi; unknown dừng đúng hạn. |
| EM-T05 / MAIL-05 | Guest, Customer, Seller, Admin và app_runtime không truy cập worker RPC hay outbox trực tiếp. Worker không đọc được email theo ID tùy ý. Log/metric không chứa địa chỉ, payload hay token. |

Dữ liệu tổng hợp trên PostgreSQL loopback, provider giả và fetch giả. Không liên hệ Hosted hoặc provider thật.

## Kết quả

- PostgreSQL 17.12: 17/17 migration. Hai nhóm SQL đạt, gồm checkout/replay, tiến trạng thái/hủy, rollback, tồn kho, Auth, cutoff, lease và retry.
- Deno: 6/6 unit và 1/1 tích hợp PostgreSQL thật với adapter giả. Hai worker cạnh tranh, mất ACK sau provider accept, khóa provider thay đổi, đơn lịch sử, email đang đổi và hết hạn đều được kiểm tra.
- Deno lint đạt. Worker và resolver thoát ở mặc định OFF mà không cấp quyền mạng. Redesign Auth Admin có 10/10 unit và 1/1 tích hợp local. Migration #17 áp dụng dưới role không phải superuser, không có quyền schema Auth. Hai nhóm SQL xác minh ACL và hành vi đơn như trước.

Từ `supabase/functions`, với `ORDER_EMAIL_ENABLED` chưa đặt, chạy:

```powershell
deno run --config ./deno.json --cached-only --frozen --no-prompt --allow-env=ORDER_EMAIL_ENABLED ../workers/order-email/main.ts
deno run --config ./deno.json --cached-only --frozen --no-prompt --allow-env=ORDER_EMAIL_RESOLVER_ENABLED ../workers/order-email/resolver.ts
deno test --cached-only --frozen --no-prompt ../workers/order-email/worker_test.ts ../workers/order-email/resolver_test.ts
```

Ca tích hợp `worker_db_test.ts` yêu cầu database scratch `smartshop_email_test` trên 127.0.0.1 với fixture đơn cũ nạp trước migration 17, hai DSN riêng `SMARTSHOP_EMAIL_WORKER_TEST_URL` và `SMARTSHOP_EMAIL_OBSERVER_TEST_URL`. Không dùng dữ liệu hoặc credential Hosted.
