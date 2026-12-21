# Sprint 19A · Đề nghị duyệt Order Email trên Hosted Test

**Chờ Project Lead.** Đích duy nhất `smartshop-ai-migration-test`, ref `fflaqgakytndxbmrhlkt`. Checkout đề nghị là checkpoint chứa bản sửa one-shot và tài liệu này, dựa trên `5e530d7` và redesign `24715c0`. Phạm vi gồm một lần áp migration #17 và một lần chạy worker thủ công. Worker và resolver hiện OFF. Scheduler toàn cục giữ Disabled trong và sau E2E.

## Candidate và bằng chứng

| Thành phần | Pin hoặc kết quả |
|---|---|
| Migration `20261221100000_order_email_outbox.sql` | SHA-256 LF `47f2c03445bbef6650977372136addc178580f46d6660cfd8a1f32ed4f3bcd31`. Blob Git và file hiện tại trùng. |
| `supabase/workers/order-email` | Git tree `58e5e0064a606eb5d25032d985b3353cbb717897`. Checkpoint này thêm guard one-shot và công cụ nhập vault. `supabase/functions` trùng RC Reviews `f2b8c114`; tái sử dụng hai Edge deployment hiện hành. |
| Hosted chỉ đọc | Executor postgres qua Session Pooler Test :5432 và CA ghim, TLS verify-full; CREATEROLE, SET ROLE app_owner và quyền INSERT journal đạt. CLI 3.4.0 `migration list` với URI giữ mật khẩu trong tiến trình trả exit 0. Đối chiếu journal 16 với checkout 17 bản xác nhận chỉ #17 pending, chưa có outbox hoặc login worker. Đã đối chiếu 4 tài khoản demo, 30 sản phẩm, 30 liên kết video và đơn/review Android 18C. |
| Auth Admin | Helper `getUserById` của candidate chạy trên Deno 2.9.8 với credential server đã duyệt cho probe chỉ đọc. Đúng ID Buyer synthetic, email đã xác minh, không có yêu cầu đổi email đang chờ. Credential production của resolver và provenance của inbox E2E còn chờ chốt. |
| Hành vi order email đã xác minh cục bộ | PostgreSQL 17.12 áp 17/17 migration, 2 nhóm SQL, 10/10 unit, 1/1 tích hợp PostgreSQL với Auth/provider giả và Deno lint. Bằng chứng bao phủ cả năm trạng thái, rollback, chống backfill, lease cạnh tranh, ACK thất lạc, Retry-After/5xx/timeout, cutoff và idempotency. [Bằng chứng Spec 009](../../specs/009-order-email-notifications/quickstart.md) |
| Bằng chứng bổ sung | Bốn ca guard one-shot đạt với mock, gồm trần sáu sự kiện, lệch claim/recipient, chế độ sender và dừng khi Resend yêu cầu retry. Kiểm kiểu/lint worker đạt. Script đã ghi và giải mã thành công dữ liệu giả trong vault tạm ACL riêng. |

## Quyết định và cấu hình còn thiếu

| Hạng mục | Cần duyệt/cung cấp |
|---|---|
| Bảo trì và phục hồi | Operator **ADMIN**, cửa sổ UTC, biện pháp đóng ghi của ứng dụng/Auth/Storage/job/admin và ngoại lệ cho đúng actor E2E sau migration. Duyệt backup mã hóa có bản sao độc lập và rehearsal cô lập, hoặc ngoại lệ một lần riêng cho #17. T011 Hosted hiện NOT VERIFIED; ngoại lệ Reviews không áp dụng. |
| Resend và người gửi | Lead đã tạo API key **Sending access**. Sender tạm ghim đúng `onboarding@resend.dev`, chỉ cho phép gửi đến email tài khoản Resend của Lead. Xác nhận trước khi chạy rằng khóa được cấp trong đúng tài khoản/team và dùng được với sender thử nghiệm. Nếu Resend trả 403, dừng ở sự kiện đó. [Giới hạn sender thử nghiệm](https://resend.com/docs/guides/neon-integration) |
| Người nhận | Chỉ inbox Resend đã xác minh của Lead, trùng chính xác với email của Buyer đã xác minh trên Hosted Test. Lead nhập inbox và khóa qua script vault bên dưới. Operator đối chiếu UUID Buyer, email Auth, `email_confirmed_at` và `new_email` trong bộ nhớ bằng Auth Admin trước khi đặt `ORDER_EMAIL_AUTH_VERIFICATION_REVIEWED=true`; chỉ ghi cờ đạt/trượt. Dùng đăng ký và xác minh thông thường nếu Buyer chưa tồn tại. [Auth Admin server-side](https://supabase.com/docs/reference/javascript/auth-admin-getuserbyid) |
| Vault, DSN và lease | Duyệt danh tính dịch vụ và vị trí vault. Sau #17, cấp đúng credential SCRAM cho login `app_order_email_worker` mới; role được migration tạo với PASSWORD NULL. Dùng DSN Session Pooler `app_order_email_worker.fflaqgakytndxbmrhlkt` ở :5432; Deno tin CA ghim và chỉ giữ TLS xác thực hostname. `ORDER_EMAIL_RESOLVER_TOKEN` và `ORDER_EMAIL_FINGERPRINT_KEY` là hai khóa hex 32 byte độc lập. Cấp qua kho DPAPI CurrentUser của từng danh tính Windows đã duyệt, không mang blob của ADMIN sang tài khoản khác. Chỉ resolver nhận `ORDER_EMAIL_AUTH_ADMIN_KEY`; chỉ worker nhận Resend key và fingerprint key. |
| Worker và scheduler | Duyệt host Windows cục bộ, cổng loopback và operator cho một lần chạy. Resolver chỉ egress tới Pooler và Auth Test, bind 127.0.0.1, kiểm token và lease trước Auth Admin. Worker chỉ egress tới Pooler, resolver và `api.resend.com:443`. Khóa scheduler toàn cục ở Disabled; sender này không phù hợp với khách hàng khác. Pin Deno/config/lock và dùng `--cached-only --frozen --no-prompt` cùng quyền tối thiểu. |

### Nhập vault trên máy ADMIN

Từ thư mục gốc candidate, chạy:

```powershell
powershell -NoProfile -File .\supabase\workers\order-email\Set-SmartShopResendTestVault.ps1
```

Script hỏi khóa và hai lần nhập inbox với ký tự được che, kiểm ACL và lưu chung một blob DPAPI CurrentUser `order-email-resend-test.dpapi` trong vault Test hiện có. Blob gắn với ref Test và sender đã ghim. Script không xuất các giá trị hoặc bật worker. Khi được duyệt, launcher chạy cùng Windows ADMIN, kiểm ACL rồi mở blob trong bộ nhớ. Chỉ nạp sender, inbox, API key và cờ `ORDER_EMAIL_ENABLED=true` vào môi trường riêng của tiến trình worker dùng cho một lượt. Không đặt cấu hình ở user/system scope hay đưa inbox vào argv, scheduler hoặc bản ghi phê duyệt.

## Trình tự đề nghị cho phép

1. **Tiền kiểm:** chốt cửa sổ/backup, inventory các fixture 18C và journal, giá trị CA ghim, executor postgres, `BEGIN READ ONLY`, `transaction_read_only=on` và `pg_stat_ssl.ssl=true`. Chỉ tiếp tục khi #17 là pending duy nhất và đúng hash. Dùng CLI 3.4.0 SHA-256 `8a8c5c9f630881ac2dc943236e3aa905d7336bd0e4ed3a978bad08d3def8c7aa`. Đề nghị **một** lệnh có `--yes`:

   ```powershell
   & $cli --workdir $root migration up "--remote=$sessionPoolerDsn" --yes
   ```

   `$root` là checkout sạch của candidate, và `$sessionPoolerDsn` là URI Test :5432 với `sslmode=verify-full`, CA ghim và user `postgres.fflaqgakytndxbmrhlkt`. URI trong argv không chứa mật khẩu. Nạp mật khẩu executor từ vault vào môi trường riêng của tiến trình CLI rồi xóa ngay. Không tái sử dụng bất kỳ quyền `--yes` cũ nào.
2. **Chạy OFF:** xác nhận chỉ journal 17 mới được thêm, outbox rỗng lúc đóng ghi, FORCE RLS, hai role definer NOLOGIN, worker chỉ bốn RPC và không có quyền đọc bảng/Auth trực tiếp. Kiểm Auth ACL và tương thích API Reviews/Checkout cũ với fixture hiện có. Sau khi được duyệt mới provision credential duy nhất cho worker role và cài hai launcher giới hạn quyền. Kiểm TLS và login worker trên host thực tế trước khi cho phép claim; không đổi Edge, policy hay cấu hình Auth.
3. **Một lượt real-email:** giữ đóng ghi ngoài đúng Buyer đã đối chiếu inbox và Seller A T010, shop `2d18a3a2-48a3-466b-aa95-ac2700cd1ffa`. Dùng một SKU thử riêng có tồn 2 và tối đa một địa chỉ synthetic. Ghim cutoff UTC trước đơn thử đầu tiên. Tạo đúng hai đơn COD, mỗi đơn một món: A pending → confirmed → shipping → delivered, B pending → cancelled. Replay đúng một confirm của A với cùng key và body trong bộ nhớ, xác minh cùng order ID và không phát sinh outbox thêm. Khi worker vẫn OFF, khóa ledger của đúng sáu event ID còn chờ, thuộc hai đơn và Buyer đã duyệt. Xác nhận không có event khác đủ điều kiện; dừng nếu không giữ được đóng ghi. Launcher đọc sender/inbox/key từ DPAPI, đặt `ORDER_EMAIL_PROVIDER=resend`, `ORDER_EMAIL_TEST_ONE_SHOT=true`, `ORDER_EMAIL_TEST_INBOX` và `ORDER_EMAIL_TEST_EVENT_IDS` chứa đúng sáu UUID, phân tách bằng dấu phẩy. Chạy resolver và worker thủ công đúng một lần. Guard chặn trước khi prepare nếu claim ngoài danh sách hoặc recipient không khớp, và dừng sau kết quả khác accepted. Giới hạn sáu yêu cầu provider, mỗi event tối đa một yêu cầu trong lượt.
4. **Nghiệm thu và kết thúc:** đối chiếu sáu trạng thái outbox accepted, sáu message ID khác nhau và đúng sáu email đến inbox, đúng tiêu đề và order ID. Idempotency kiểm bằng checkout replay, số event duy nhất, key ổn định `smartshop-order/<event-id>` và đối soát Resend/inbox. Retry, lease cũ và ACK thất lạc dùng bằng chứng provider giả đã có. Không chạy worker lần hai trong scope này. Khi có lỗi, pending retry, recipient lệch hoặc event bất ngờ, dừng ngay, để lease hết hạn tự nhiên nếu có và đối soát; không reset/requeue. Sau E2E, giữ hai cờ OFF và scheduler Disabled, giữ fixture thử và toàn bộ dữ liệu demo cũ. Bằng chứng chỉ lưu ID và kết quả đã lọc. [Resend idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys)

**Một phê duyệt:** xác nhận scope 1–4 cho đúng Test, operator/cửa sổ UTC và phương án backup, host chạy tay, sender `onboarding@resend.dev`, inbox/Buyer đã xác minh và việc giữ fixture thử. Scheduler toàn cục không nằm trong phạm vi bật.
