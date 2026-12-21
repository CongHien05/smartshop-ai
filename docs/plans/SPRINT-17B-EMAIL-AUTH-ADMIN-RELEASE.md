# Migration 17 — Email outbox và Auth Admin resolver

**Trạng thái** Chốt cục bộ trên `codex/sprint-17b-email-auth-admin`, gốc `de1bfb27fcb214503ea9043ae3f274c418f2af32`. RC là commit chứa manifest này. Reviews-only RC `f2b8c114` đã nghiệm thu Hosted Test `fflaqgakytndxbmrhlkt`. Journal 16 là mốc phát hành dự kiến cần xác minh lại. Email và resolver giữ OFF. T011 recovery vẫn NOT VERIFIED.

| File ghim | SHA-256 LF |
|---|---|
| `supabase/migrations/20261221100000_order_email_outbox.sql` | `47f2c03445bbef6650977372136addc178580f46d6660cfd8a1f32ed4f3bcd31` |

SHA này thay pin bản cũ của `de1bfb27`. Không dùng checkout CRLF để áp dụng. Bằng chứng đã có: PostgreSQL 17.12 áp 17/17 migration; #17 chạy dưới role CREATEROLE không superuser và không quyền schema Auth. Hai nhóm SQL đạt; 10/10 unit, 1/1 tích hợp PostgreSQL với Auth/provider giả và Deno lint đạt. Entrypoint worker/resolver đã xác minh thoát khi OFF và không có quyền mạng. [Chi tiết](../../specs/009-order-email-notifications/quickstart.md).

## Điều kiện phát hành riêng

1. Duyệt đúng Test và RC, giữ nguyên hợp đồng Edge hiện hành. Chốt operator, cửa sổ đóng ghi, backup và diễn tập phục hồi hoặc ngoại lệ mới đúng phạm vi #17. Ngoại lệ Reviews-only đã dùng. Preflight chỉ đọc xác minh ref, journal 16 và #17 là duy nhất pending, SHA-256 từ checkout LF sạch. Xác minh CLI kết nối **trực tiếp bằng danh tính DB postgres** qua Session Pooler :5432, CA ghim và TLS verify-full, `session_user=current_user=postgres`. Executor cần CREATEROLE, SET ROLE app_owner và quyền journal hiện có. Cần phê duyệt riêng lệnh thay đổi Hosted, kể cả `--yes` nếu chạy unattended.
2. Sau migration, vẫn giữ worker/resolver và lịch tắt. Kiểm journal 17; trigger ghi cùng giao dịch đơn mới, outbox rỗng và không backfill trong cửa sổ đóng ghi; FORCE RLS, hai role definer NOLOGIN, worker không quyền bảng/Auth trực tiếp, bốn RPC nội bộ và quyền Edge/runtime cũ giữ nguyên. Xác nhận migration không thêm GRANT hoặc policy vào `auth.users`. Chưa có căn cứ redeploy hai Edge cho thay đổi này. Khi lỗi, dừng và kiểm lại journal/ACL chỉ đọc.
3. Duyệt host nội bộ và ACL secret. Chạy hai tiến trình Deno cùng máy, môi trường/định danh riêng. Resolver chỉ bind 127.0.0.1 và chỉ tiếp nhận event ID + lease có token hợp lệ. Chỉ resolver nhận credential Auth Admin đã duyệt, trỏ cùng project với DSN worker. Hai tiến trình dùng login `app_order_email_worker` đã cấp credential và TLS chứng thực; xác minh `pg_stat_ssl.ssl=t` trong môi trường chạy. Credential Auth Admin phạm vi rộng nên giữ trong kho của resolver, phân quyền tiến trình/egress riêng, chỉ gọi `getUserById`. Chưa cấp credential hoặc chạy job trên Hosted.

## Cấu hình và lịch đề xuất

| Phạm vi | Cấu hình cần chốt |
|---|---|
| Chung | `ORDER_EMAIL_DATABASE_URL` cho worker role trên đúng ref, TLS với CA đã duyệt. `ORDER_EMAIL_RESOLVER_URL` là `http://127.0.0.1:<port>/v1/order-email/recipient`. `ORDER_EMAIL_RESOLVER_TOKEN` là khóa ngẫu nhiên 32 byte dạng hex, chỉ chia sẻ worker/resolver qua vault. |
| Resolver | `ORDER_EMAIL_RESOLVER_ENABLED=false` mặc định, `ORDER_EMAIL_AUTH_PROJECT_URL` khớp ref. Chốt credential Admin hiện có cho `ORDER_EMAIL_AUTH_ADMIN_KEY` và người giữ. Kiểm provenance xác minh email của dữ liệu Auth và `new_email` trước khi duyệt `ORDER_EMAIL_AUTH_VERIFICATION_REVIEWED=true`. |
| Worker | `ORDER_EMAIL_ENABLED=false` mặc định. Duyệt Resend (`ORDER_EMAIL_PROVIDER=resend`), domain gửi và địa chỉ đã xác minh `ORDER_EMAIL_FROM`, token quyền gửi tối thiểu `ORDER_EMAIL_RESEND_API_KEY`, khóa HMAC hex riêng `ORDER_EMAIL_FINGERPRINT_KEY`, `ORDER_EMAIL_NOT_BEFORE` theo UTC tại lần bật thật. Adapter fake chỉ loopback. Provider thật phải giữ idempotency ít nhất 24 giờ. |

Đề xuất resolver là dịch vụ loopback do operator giám sát. Sau duyệt kích hoạt riêng, chạy job nội bộ mỗi phút, một phiên worker, bỏ qua tick nếu phiên trước còn chạy, watchdog 15 phút, tối đa 20 claim mỗi lượt. Duy trì lease 90 giây, timeout provider 20 giây, retry tối đa 6 lượt trong 12 giờ kể từ lần prepare đầu và bỏ sự kiện quá 24 giờ. Không tự replay unknown. Theo dõi độ sâu backlog và failed/unknown từ outbox. Định rõ ca gửi thử duy nhất, người nhận synthetic đã xác minh và giờ bật trước khi mở lịch. Việc chốt checkpoint không áp migration, nạp secret, bật resolver/email, gửi email hay push. [Hợp đồng worker](../../specs/009-order-email-notifications/contracts/order-email-worker.md).
