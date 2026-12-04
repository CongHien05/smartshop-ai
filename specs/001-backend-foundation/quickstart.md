# Hướng dẫn kiểm chứng — Backend Foundation Cloud-first

**Trạng thái** — Phạm vi được duyệt là `smartshop-ai-dev` (Mumbai). Hồ sơ T001 ghi bằng chứng CLI và quyền xem project. Quyền ghi Cloud cùng các ca DB, JWT, RLS, Supavisor, gateway, Storage và khôi phục vẫn **NOT VERIFIED**.

## 1. Chuẩn bị CLI và config

1. B ghi phê duyệt theo Hiến chương I, phiên bản và phạm vi Dev/Test trong hồ sơ T001. Dùng Node 24 và pin Supabase CLI **3.4.0**. Khi đã được phép tải gói lần đầu, kiểm `npx --package=supabase@3.4.0 -- supabase --version`. Lệnh này có thể tải gói qua npm. Ghi đầu ra `3.4.0`, giữ pin cho mọi lệnh bên dưới. [Cài CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) · [Release 3.4.0](https://github.com/supabase/cli/releases/tag/v3.4.0)
2. T002 quản lý duy nhất `supabase/config.jsonc` trong Git. `project_id` là định danh cấu hình cục bộ. Đích Cloud được xác nhận theo ref riêng ở mục 2. `app` nằm ngoài Data API và cấu hình này không đặt redirect Auth hay khai báo Edge Functions. Từ gốc repository, chạy `npx supabase@3.4.0 config validate` để kiểm cú pháp và schema cục bộ. Bỏ tùy chọn `--resolve-env` để tránh đọc `.env`. [Định dạng cấu hình](https://supabase.com/docs/guides/local-development/cli/config-formats) · [Tham chiếu `config validate`](https://supabase.com/docs/reference/cli/supabase-config#supabase-config-validate)
3. T003 kiểm ignore cho env thật và metadata link Supabase, như `supabase/.temp/`, trước khi link hoặc lưu cấu hình thật. Tách quyền CLI/Dashboard, migration/bootstrap và runtime. Runtime nghiệp vụ chỉ dùng `app_runtime` theo Database Design, còn `service_role` giới hạn ở tác vụ server được duyệt. A chỉ nhận cấu hình công khai cho Web/Expo và tài khoản Auth giả qua kênh được phép.

## 2. Xác nhận đích và xem trước migration

Ở T001, B đối chiếu project ref và quyền xem project bằng `projects list` trong phiên được phép. Bước này không cần link hoặc chờ ignore của T003. Cần cả phê duyệt tính năng và quyền đúng đích trước thao tác thay đổi remote. Chỉ link sau khi T003 kiểm ignore và B xác nhận đích/quyền. Kiểm lịch sử và preview ở mốc migration được phép. Dùng giá trị project ref đã xác nhận trong phiên, tránh đưa giá trị nhạy cảm vào lệnh, output ghi log hoặc Git. Không dùng quyền Production.

Khối dưới dành cho mốc sau T003, khi đã xác nhận đích và quyền.

```powershell
if ($DevProjectRef -cne 'htzmsvkzbixhszmiuhuu') { throw 'Chỉ được dùng smartshop-ai-dev đã xác nhận' }
npx supabase@3.4.0 link --project-ref $DevProjectRef
npx supabase@3.4.0 migration list "--remote=$DevProjectRef"
npx supabase@3.4.0 db push --dry-run --skip-vault "--remote=$DevProjectRef"
```

- `$DevProjectRef` là ref đã được B và người có quyền xác nhận cho `smartshop-ai-dev`. So kết quả `projects list` và đích hiển thị với Dashboard. `link` ghi metadata ở checkout và dùng quyền hiện có. Dừng nếu CLI hiển thị đích khác, quyền thiếu hoặc lịch sử lệch Git.
- CLI v3 chọn local theo mặc định cho lệnh hỗ trợ local. Với lệnh Cloud, chỉ định `--remote=<ref>` tường minh. Cú pháp `link --project-ref` giữ nguyên. Dùng dry-run để xem migration dự kiến. Với đợt áp dụng schema đã được duyệt, giữ `--skip-vault` và để seed trong thao tác riêng. Giữ xác nhận của người vận hành, tránh các tùy chọn hoặc biến môi trường tự trả lời đồng ý. [Chuyển sang CLI v3](https://supabase.com/docs/guides/local-development/cli/migrating-to-v3) · [Tham chiếu lệnh migration và dry-run](https://supabase.com/docs/reference/cli/supabase-config)
- Ở các task migration đã mở, tạo file nguồn theo Git bằng `npx supabase@3.4.0 migration new <ten_migration>`, rồi review SQL theo Database §4/§6–8. Kiểm thứ tự FK, 16 bảng P0, grants, người sở hữu, tác động và phương án khôi phục. Đối chiếu lịch sử và chạy dry-run sau khi file SQL đã được review. Nếu cần kiểm thử thực thi SQL trước đợt áp dụng chính, chỉ dùng đích thử cách ly đã được phép thao tác.
- Dry-run xác nhận danh sách dự kiến. Ràng buộc SQL, policy, thời gian thực thi và khôi phục cần bằng chứng riêng. Trước lần ghi được duyệt, B xác nhận project/ref, người có quyền, commit/migration, backup/khôi phục và phạm vi dữ liệu, rồi xác nhận riêng thao tác. Quy trình này không dùng reset remote tự động, sửa lịch sử migration tự động hoặc seed tự động kèm đợt áp dụng.

## 3. Kiểm chứng ngoại tuyến và trên Cloud Dev/Test

1. Từ gốc repository, chạy `deno task --config supabase/functions/deno.json test:foundation`. T002 dùng Deno 2.9.8 để chạy smoke test và xác nhận điểm chạy ngoại tuyến. Bộ kiểm tìm ca trong `supabase/tests/edge`, dùng gói đã có trong cache, và chỉ cấp quyền đọc cấu hình cùng thư mục fixture. Các task sau bổ sung ca fixture/mock theo phạm vi được duyệt. [Tham chiếu `deno task`](https://docs.deno.com/runtime/reference/cli/task/)
2. Sau khi áp dụng migration và bootstrap giả riêng đã được duyệt ở T010, xác minh thiết lập từ đích trống, đúng 16 bảng P0, FK/CHECK/UNIQUE và fixture theo vai trò. T011 diễn tập khôi phục từ bản sao lưu DB/seed riêng trên đích Cloud Dev/Test cách ly đã duyệt. Trước ca thử, B xác nhận phương thức khôi phục không phụ thuộc Docker và cách giữ dữ liệu giả, khóa ngoại Auth cùng quyền DB. `supabase db dump` của CLI dùng container. Khôi phục từ Dashboard sang project mới cần gói trả phí có physical backups và quyền riêng. Đối chiếu lại dữ liệu và ràng buộc. Thiếu đích, phương thức hoặc quyền thì giữ BF-AC-01 **NOT VERIFIED**. [Tham chiếu db dump](https://supabase.com/docs/reference/cli/supabase-config#supabase-db-dump) · [Điều kiện khôi phục từ Dashboard](https://supabase.com/docs/guides/platform/clone-project)
3. T016 kiểm JWT thật, TTL Dev/Test, TLS và Supavisor transaction mode qua role hạn quyền. Kiểm ca chặn schema `app` qua Data API, ngữ cảnh thiếu/sai, hai tài khoản và Guest qua commit/rollback. T019 ghi riêng ca gateway và handler. T021 kiểm quyền private Storage, đối tượng khác shop, hết hạn, ghi đè và cache. Xác nhận riêng phạm vi test có ghi trước khi chạy.
4. Ca đăng xuất đầy đủ thuộc feature tài khoản. Foundation ghi JWT trước/sau hạn và xác nhận cấu hình Dev/Test. Kiểm phạm vi `scope: 'local'` với phiên bản SDK trước khi triển khai đăng xuất.

Sprint 1 dùng Deno 2.9.6. Nạp gói đã pin một lần bằng `deno cache --config supabase/functions/deno.json --frozen supabase/tests/edge/auth_test.ts supabase/tests/edge/db_context_test.ts`, sau đó chạy `test:foundation` ngoại tuyến như trên.

Để chạy thêm test giao dịch, dùng cụm PostgreSQL 17 tạm với DB `smartshop_t014_context_test` trên `127.0.0.1`. Tạo role nền `anon`, `authenticated`, `service_role` và bảng giả `auth.users(id uuid primary key)`. Áp dụng sáu migration nền theo thứ tự, mỗi migration trong một transaction, rồi cấp mật khẩu thử cho `app_runtime`. Truyền DSN loopback của role này qua `SMARTSHOP_T014_TEST_DB_URL` và chạy `deno task --config supabase/functions/deno.json test:sprint1:db`.

## 4. Web và Expo

1. B cung cấp cấu hình công khai, vai trò thử, ma trận, fixture và kết quả trực tiếp theo T022. A xác nhận trình duyệt, Android và môi trường iOS. Chạy ca tích hợp khi handler Approved và adapter tương ứng sẵn sàng.
2. T023 dùng cùng dữ liệu, vai trò và ca qua Edge, Web và Android (ít nhất một PUB, một bảo vệ, một lỗi). So status, body nghiệp vụ, mã lỗi và ý nghĩa header. Ghi riêng bản dựng và ca iOS thực chạy.
3. T024 lưu mã ca, đích, commit, phiên bản, vai trò, kỳ vọng và kết quả đã lọc. Ca chưa thực hiện ghi **NOT VERIFIED**. Loại DSN, khóa, JWT, URL ký và dữ liệu riêng tư khỏi bằng chứng.

[Tiêu chí BF-AC-01–08](spec.md#tiêu-chí-thành-công-đo-được) · [Hợp đồng và mẫu](contracts/api-v1.md) · [Tasks](tasks.md)
