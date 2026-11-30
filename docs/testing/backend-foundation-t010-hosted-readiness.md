# T010 Phase B · Supabase hosted readiness

**30/11/2026 (Asia/Bangkok) · Cloud Schema Deployment PASS · Post-deployment Verification PASS.** Phạm vi PASS gồm năm migration và các kết quả nghiệm thu catalog bên dưới. T010 còn mở cho Auth fixture, seed và kiểm thử ràng buộc trên Test. T011 tiếp tục theo dõi diễn tập khôi phục riêng. [Quickstart BF-02](../../specs/001-backend-foundation/quickstart.md) · [Tasks](../../specs/001-backend-foundation/tasks.md) · [Bằng chứng Phase A](backend-foundation-t010-preflight.md)

## Nghiệm thu hosted sau PR #17

Bằng chứng do Project Lead cung cấp cho `smartshop-ai-migration-test`, ref `fflaqgakytndxbmrhlkt`.

| Hạng mục | Kết quả | Bằng chứng |
| --- | --- | --- |
| Cloud Schema Deployment | **PASS** | Supabase CLI 3.4.0 áp dụng T004, T006, T007, T008 và T009. Journal 5/5 PASS. |
| Post-deployment Verification | **PASS trong phạm vi đã báo cáo** | T005 `schema_test.sql` PASS, 16/16 bảng, `issue_count=0`. Schema owner `app_owner`, 0 bảng hoặc index sai owner, 16/16 bảng bật RLS, 6/6 ACL gate PASS và default ACL có 0 grant ngoài owner. Phiên có `TLS=true`. Transaction nghiệm thu `READ ONLY` kết thúc bằng `ROLLBACK`. |
| Membership và quyền journal | **PASS** | `executor_can_set_owner=true`, `executor_inherits_owner=true`, `executor_journal_insert=true`, `app_owner_journal_insert=false`. |
| Data API exposure sau deployment | **Chưa xác nhận lại** | Trước apply, chỉ expose `public` và `graphql_public`. Đối chiếu lại Dashboard hoặc `config diff` chỉ đọc trên ref Test, rồi ghi kết quả vào bằng chứng hậu kiểm. |
| Auth fixture, seed và T005 DML | **PENDING** | Chờ phê duyệt và bằng chứng riêng trên Test. RLS nghiệp vụ và ca JWT thuộc T012–T016. |

### Điều kiện đóng T010

1. Phê duyệt riêng việc tạo năm tài khoản Auth giả, lấy UUID thực từ Auth trên đúng ref Test và đối chiếu ánh xạ ngoài Git. Chốt manifest và hash, CA mà runner bootstrap tin cậy, role và quyền seed, rồi phê duyệt lần chạy bootstrap/seed riêng. Ghi bằng chứng đủ vai trò, ít nhất hai người mua và hai shop. Đối chiếu 5 profiles, 7 bản ghi vai trò, 2 shop, 2 phê duyệt và 2 audit theo runbook, gồm quan hệ UUID/chủ shop và replay.
2. Phê duyệt riêng các ca DML T005 trên fixture Test. Ghi kết quả FK `23503`, CHECK `23514` và UNIQUE `23505`, xác nhận rollback và không còn hàng thử. PASS của `schema_test.sql` đã đáp ứng phần kiểm kê catalog.
3. Hoàn tất bằng chứng dựng từ baseline trống và rà cấu hình, log, fixture cùng các đầu ra có sẵn theo BF-AC-02. Chỉ ghi nhận đạt trong phạm vi đã kiểm và loại bỏ bí mật hoặc dữ liệu nhạy cảm khỏi bằng chứng. Phần diễn tập restore riêng của BF-AC-01 thuộc T011. [T010 và T011](../../specs/001-backend-foundation/tasks.md) · [Tiêu chí BF-AC-01/02](../../specs/001-backend-foundation/spec.md#tiêu-chí-thành-công-đo-được)

### Thứ tự thực hiện Backend

1. **Hoàn tất T010**, sau đó chạy **T011** và US2 song song khi đủ fixture và quyền. T011 chuẩn bị quy trình native, xác nhận đích khôi phục cách ly và mốc backup có thể dùng, rồi xin duyệt riêng cho diễn tập DB/seed. Kiểm lại UUID và FK Auth, dữ liệu seed, journal, owner, ACL và T005 16/16. Ghi hướng dẫn tại `supabase/tests/database/restore.md` và bằng chứng local tại `docs/testing/backend-foundation-recovery.md`. Pause & Rebuild từ Git phục vụ dựng lại. Bằng chứng restore DB/seed trên đích riêng vẫn chờ.
2. **T012 → T013.** Viết ma trận Guest, Customer, Seller và Admin, gồm ca chéo buyer/shop, thiếu hoặc sai ngữ cảnh, truy cập cột ngoài phạm vi và ghi trực tiếp. Sau review, triển khai policy từ chối mặc định, grants đọc tối thiểu và allowlist `EXECUTE` cho `app_runtime`. Hàm ghi được duyệt dùng `SECURITY DEFINER` dưới `app_writer` hạn quyền, cố định `search_path` và vẫn chịu RLS. Giữ schema `app` ngoài Data API.
3. **T014 và T015 song song → T016.** Gắn UUID đã xác minh hoặc Guest tường minh vào ngữ cảnh cục bộ trên cùng transaction Supavisor. Edge xác minh chữ ký, issuer, audience, expiry và UUID `sub`, rồi kiểm role và sở hữu từ dữ liệu server. Trên Dev/Test đã duyệt, kiểm JWT thật, hai tài khoản/hai shop và Guest qua commit/rollback, với mục tiêu 0 ca lẫn ngữ cảnh.
4. **T017/T018 ngoại tuyến → T019** sau T014/T015. Giữ 38 cặp method/path của API v1.0, gồm 7 PUB theo ngữ cảnh Guest và 31 route bảo vệ có JWT. Chuẩn bị ca bàn giao `GET /products`, `GET /me` và lỗi `401/403/404`, đối chiếu status, body, header và quyền. **T020/T021** kiểm Storage riêng, sau đó **T022** bàn giao bằng chứng và **T023** do A chủ trì đối chiếu Edge, Web và Expo. **T024** tổng hợp kết quả theo AC. [API Design v1.0 Approved](../api/API-DESIGN-v1.0.md) · [Thứ tự và phụ thuộc](../../specs/001-backend-foundation/tasks.md#phụ-thuộc-và-thứ-tự-thực-hiện)

## Bằng chứng cổng thực thi trước khi áp dụng sau PR #17

- GitHub `main` và checkout đã kiểm tại `eb79a748d9e03993e5ec23350f3dc0ba6f076e73`. Năm migration khớp SHA-256 đã duyệt. Thư mục migrations chỉ có đúng năm file, kể cả khi kiểm file ngoài Git. Cấu hình `supabase/config.jsonc` khớp bản đã review và không khai Vault. Truy vấn chỉ đọc trên ref Test xác nhận `vault.secrets` có 0 dòng.
- psql preflight trực tiếp trên `db.fflaqgakytndxbmrhlkt.supabase.co:5432` trả PostgreSQL 17.12, `session_user=current_user=postgres`, TLS `verify-full` với CA đã đối chiếu fingerprint, `read_only=on`, `executor_gate=PASS`, `baseline_gate=PASS`. Schema `app` và migration journal chưa tồn tại. Data API bật, expose đúng `public` và `graphql_public`.
- CLI 3.4.0 `db query --read-only` đã chứng minh cùng đường kết nối dự kiến. CLI chọn `custom Postgres` với hostname Test, cổng 5432, role đăng nhập và hiệu dụng đều là `postgres`, TLS bật và journal vắng. Kiểm tra dừng trước thao tác ghi. [Định tuyến query CLI 3.4.0](https://github.com/supabase/cli/blob/v3.4.0/apps/cli/src/commands/db/query/query.handler.ts)

## Review triển khai sau PR #16

GitHub `main` ở `cde697ef35aee2e05bb62e4579467d1db27d3fd3`. PR #16 thay tài liệu và thêm SQL preflight. Năm migration và cấu hình Supabase giữ nguyên, với checksum bên dưới. psql và CLI 3.4.0 đã kiểm trên kết nối trực tiếp của ref Test với CA Supabase, `verify-full`, `session_user=current_user=postgres` và `read_only=on`. Trong lần preflight hosted gần nhất, PostgreSQL `17.12`, executor và baseline PASS. Schema `app`, schema migration và journal đều vắng. Data API bật, expose đúng `public` và `graphql_public`.

Dashboard xác nhận organization dùng Free. CLI thấy cả `smartshop-ai-migration-test` và `smartshop-ai-dev` active trong cùng organization. Hai project chiếm hai slot Free. Dashboard hiển thị nút **Pause project** cho Test. Theo hướng đã chọn, khi cần recovery, thu bằng chứng khi Test còn truy cập được, xin duyệt pause đúng ref lỗi, rồi kiểm trạng thái `PAUSED` và slot đã giải phóng trước khi xin duyệt tạo project mới. Project paused không tính quota và mất truy cập trong thời gian pause. Nếu pause thất bại hoặc slot chưa giải phóng, dừng để Lead quyết định. Ref tích hợp `htzmsvkzbixhszmiuhuu` nằm ngoài phạm vi. [Supabase Billing FAQ](https://supabase.com/docs/guides/platform/billing-faq#how-many-free-projects-can-i-have) · [Project Settings](https://supabase.com/dashboard/project/fflaqgakytndxbmrhlkt/settings/general)

Recovery A dựng lại schema, roles, owner, ACL và journal từ Git trên một ref mới. Backup/PITR của Test vẫn vắng. Nếu cần phục hồi trạng thái cũ hoặc giữ UUID Auth, Lead cần phương án backup/restore có mốc và đã diễn tập. Trước khi duyệt apply, Lead chốt người vận hành và thời gian khôi phục chấp nhận được theo hướng Pause & Rebuild.

## Preflight project cách ly ngày 30/11/2026

| Hạng mục | Trạng thái | Bằng chứng |
| --- | --- | --- |
| Định danh | PASS | Supabase CLI 3.4.0 và Dashboard khớp tên `smartshop-ai-migration-test` và ref `fflaqgakytndxbmrhlkt`. CLI trả `ap-northeast-2` (Seoul), `ACTIVE_HEALTHY`, `linked=false` và image DB `17.12.0.002`. Dashboard hiển thị gói Free và endpoint trực tiếp `db.fflaqgakytndxbmrhlkt.supabase.co:5432`. [Dashboard test](https://supabase.com/dashboard/project/fflaqgakytndxbmrhlkt) |
| Phiên kiểm catalog | PASS | `db query --read-only` trả `current_user=session_user=supabase_read_only_user`, `transaction_read_only=on`, PostgreSQL `17.12` (`170012`), database `postgres`, OID `5`, `pg_is_in_recovery()=false`. |
| Baseline và history | PASS cho lần đầu | Vắng schema `app`, ba role ứng dụng, schema `supabase_migrations` và journal. Số bảng `app` và quan hệ `public` theo catalog đều bằng 0. Ba role nền `anon`, `authenticated`, `service_role` đều có. Đối chiếu journal vắng với `main` tại `a1a97c9` cho ra 5 migration dự kiến theo đúng thứ tự ở dưới. |
| Quyền ứng viên `postgres` | PASS theo catalog | `LOGIN`, `CREATEROLE`, mặc định `INHERIT`, `CREATE` trên database và `USAGE` trên `auth` đều có, `rolsuper=false`. `auth.users(id)` là PK kiểu UUID, ứng viên có `REFERENCES(id)` và `SELECT(id,email)`. |
| Login và membership thực tế | PASS cho login psql | Project Lead xác nhận `session_user=current_user=postgres` trên kết nối trực tiếp tới project test. Xác minh membership `SET TRUE, INHERIT TRUE`, owner và quyền ghi journal sau lần áp dụng được duyệt. |
| Data API | PASS cho exposure | Dashboard xác nhận bật Data API và tắt tự động expose bảng mới. `config diff` xác nhận `public` và `graphql_public` khớp Git. Bản cấu hình repo có 11 mục `remote_only` gồm Auth (8), DB/pooler (2) và Storage (1), với 0 mục cập nhật. [Data API Settings](https://supabase.com/dashboard/project/fflaqgakytndxbmrhlkt/integrations/data_api/settings) |
| Kết nối trực tiếp và TLS | PASS cho phiên psql | Project Lead báo phiên trực tiếp đã xác thực với `tls=true` và `executor_gate=PASS`. Trong lần thử trước, kho CA hệ thống báo `certificate verify failed`. Dùng CA từ Database Settings với `sslmode=verify-full` đã tới bước xác thực. Dashboard khi preflight hiển thị Enforce SSL đang tắt và chưa có giới hạn IP. [Database Settings](https://supabase.com/dashboard/project/fflaqgakytndxbmrhlkt/database/settings) |
| Backup/PITR | NO-GO | Dashboard hiển thị Free và `No backups`. CLI trả `backups=null`, `physical_backup_data={}`, `pitr_enabled=false`, `walg_enabled=true`. Chưa ghi nhận điểm khôi phục sử dụng được. |
| Replay cục bộ | PASS | CLI 3.4.0 `migration up` trên PostgreSQL 17.12 mới ở loopback, role `postgres` đăng nhập trực tiếp và `rolsuper=false`. Journal 5/5, T005 trả `PASS\|16\|16\|0\|[]`, ca quyền T004 đạt và PostgreSQL tạm đã dừng. |

## Cổng triển khai cuối

### Phê duyệt của Project Lead

1. **APPROVAL 1 · Recovery A — Pause & Rebuild, duyệt hướng xử lý có điều kiện.** Chỉ áp dụng cho `smartshop-ai-migration-test` (`fflaqgakytndxbmrhlkt`), với dữ liệu giả được phép bỏ. Khi không thể tiếp tục an toàn, dừng, giữ bằng chứng, rồi trình duyệt riêng việc pause Test lỗi. Kiểm slot Free đã giải phóng trước khi trình duyệt riêng việc tạo đích mới. Lần dựng lại có thể sinh UUID Auth mới và bỏ dữ liệu phát sinh. Phương án không bao gồm xóa hoặc reset project.
2. **APPROVAL 2 · Migration Preview chỉ đọc.** Được phép đối chiếu Git, catalog quyền, baseline và journal. CLI dry-run chỉ nằm trong phạm vi nếu chứng minh được từ đầu đến cuối không ghi journal, không tạo login tạm và không sửa metadata. Lần này dùng SQL catalog và Git. Phê duyệt này không bao gồm áp dụng migration.

### Bằng chứng preflight hosted trước khi áp dụng

**Executor PASS qua psql trực tiếp · Baseline PASS · Preview PASS.** Project Lead đã cung cấp lần chạy đầu tiên của `t010_executor_preflight.sql` trên ref `fflaqgakytndxbmrhlkt`. Đã chạy lại file bằng psql trực tiếp với `sslmode=verify-full`, CA Supabase và passfile cục bộ. Hai cổng tiếp tục PASS.

- `session_user=postgres`, `current_user=postgres`, PostgreSQL `17.12` và `tls=true`.
- `role_can_create_role=true`, `database_create=true`, `auth_schema_usage=true`, `auth_id_references=true`.
- `executor_gate=PASS`, `baseline_gate=PASS`. Schema `app` và bảng journal `supabase_migrations.schema_migrations` chưa tồn tại.
- Lần chạy của Lead có cảnh báo vì lệnh bên ngoài đã mở `BEGIN`. Lần kiểm lại dùng trực tiếp `psql -f`, để script tự quản lý `BEGIN READ ONLY` và `ROLLBACK`. Kết quả `read_only=on`.
- Kiểm kê cùng endpoint bằng `postgres` trong transaction chỉ đọc. Có 0 Auth users, 0 Storage buckets, 0 Storage objects, 0 role ứng dụng và 0 quan hệ `public` thuộc phạm vi kiểm. Có quyền SELECT toàn bảng và RLS không lọc phiên đếm Auth/Storage. Schema `app`, schema migration và bảng journal đều vắng, nên chưa có version đã áp dụng. Phạm vi nghiệp vụ được kiểm không có dữ liệu cần giữ.
- CLI 3.4.0 `db query --read-only` qua URL trực tiếp của ref test, passfile và CA Supabase trả `session_user=current_user=postgres`, TLS bật, `read_only=on`, cổng `5432` và journal vắng. Lệnh dùng đường kết nối URL tường minh. `config diff` chỉ đọc xác nhận Data API bật và chỉ expose `public`, `graphql_public`.
- `projects list` xác nhận tên/ref test, Seoul, `ACTIVE_HEALTHY` và `linked=false`. `backups list` tiếp tục trả `backups=null`, `physical_backup_data={}`, `pitr_enabled=false`. Danh sách CLI thấy hai project active. Giới hạn Free là hai project active theo phạm vi Owner/Admin, vì vậy slot thay thế chưa được xác nhận. [Supabase Billing FAQ](https://supabase.com/docs/guides/platform/billing-faq#how-many-free-projects-can-i-have)

Script preflight đã được chạy trên PostgreSQL 17.12 cô lập với TLS. Trường hợp đủ quyền đạt cả hai cổng. Thiếu `REFERENCES` chặn executor. Có sẵn schema `app` chặn baseline. Bằng chứng journal 5/5, T005 16/16 và role lifecycle của CLI 3.4.0 vẫn là kết quả cục bộ.

### Xác minh executor trên Windows

1. Mở project test ở Dashboard. Đối chiếu ref `fflaqgakytndxbmrhlkt`, **Connect → Direct connection** và lấy CA từ **Database Settings → SSL configuration → Download certificate**. Chuẩn bị một thư mục riêng dưới `%LOCALAPPDATA%`, ngoài repo và thư mục đồng bộ. Trong **Properties → Security → Advanced**, bỏ các quyền thừa kế rộng và chỉ giữ quyền cho tài khoản Windows chạy psql cùng các principal quản trị bắt buộc. Có thể dùng `icacls <đường-dẫn>` để xem ACL của thư mục và passfile. [Database Settings](https://supabase.com/dashboard/project/fflaqgakytndxbmrhlkt/database/settings)
2. Lưu CA tên `supabase-root.crt`. Dùng trình soạn thảo cục bộ tạo `pgpass.conf` trong cùng thư mục, chỉ cho đúng host, port, database và user ở dòng dưới. Thay placeholder bằng mật khẩu hiện có của project test ngay trong trình soạn thảo. Trong mật khẩu, escape `:` thành `\:` và `\` thành `\\`. Giữ passfile ngoài Git, chat, command line và terminal output. [libpq passfile](https://www.postgresql.org/docs/17/libpq-pgpass.html)

   ```text
   db.fflaqgakytndxbmrhlkt.supabase.co:5432:postgres:postgres:<mật-khẩu-test>
   ```

3. Mở PowerShell mới tại repo root. Ví dụ dùng thư mục `%LOCALAPPDATA%\SmartShopAI\T010`. Điền biến đường dẫn nếu dùng thư mục khác.

   ```powershell
   $t010PrivateDir = Join-Path $env:LOCALAPPDATA 'SmartShopAI/T010'
   Remove-Item Env:PGHOSTADDR,Env:PGSERVICE,Env:PGSERVICEFILE,Env:PGPASSWORD,Env:PGOPTIONS -ErrorAction SilentlyContinue
   $env:PGPASSFILE = Join-Path $t010PrivateDir 'pgpass.conf'
   $env:PGSSLROOTCERT = Join-Path $t010PrivateDir 'supabase-root.crt'
   if (!(Test-Path -LiteralPath $env:PGPASSFILE -PathType Leaf) -or
       !(Test-Path -LiteralPath $env:PGSSLROOTCERT -PathType Leaf)) {
     throw 'BLOCKED: thiếu passfile hoặc CA Supabase'
   }
   $env:PGSSLMODE = 'verify-full'
   $env:PGGSSENCMODE = 'disable'
   $env:PGCONNECT_TIMEOUT = '8'
   psql -X -w -v ON_ERROR_STOP=1 --host=db.fflaqgakytndxbmrhlkt.supabase.co `
     --port=5432 --username=postgres --dbname=postgres `
     --file=supabase/tests/database/t010_executor_preflight.sql
   if ($LASTEXITCODE -ne 0) { throw 'BLOCKED: phiên psql không hoàn tất' }
   ```

4. Yêu cầu đúng một dòng với `executor_gate=PASS` và `baseline_gate=PASS`. Kiểm `session_user=current_user=postgres`, `read_only=on`, TLS, `CREATEROLE`, database `CREATE`, `USAGE` trên `auth` và `REFERENCES` trên PK UUID `auth.users(id)`. Exit 0 của psql chỉ xác nhận câu SQL chạy được. Nếu trượt kiểm tra hoặc thiếu thông tin xác thực, giữ BLOCKED. Dùng đúng endpoint trực tiếp trong suốt bước này và dừng khi có đề xuất pooler hoặc login tạm. [SQL preflight](../../supabase/tests/database/t010_executor_preflight.sql) · [PostgreSQL TLS](https://www.postgresql.org/docs/17/libpq-ssl.html)

### Phương án recovery cần Project Lead duyệt

| Phương án | Phạm vi và điều kiện |
| --- | --- |
| **A. Dựng lại trên project cách ly mới · đề xuất cho Free** | Chỉ phù hợp khi Lead xác nhận toàn bộ dữ liệu test và fixture có thể bỏ. Kiểm slot Free trước khi duyệt provisioning riêng nếu cần recovery. Sau khi tạo, xác nhận ref mới trước khi cho phép áp dụng migration. Giữ project lỗi để kiểm journal và thu bằng chứng. Trên project mới, xác minh baseline và executor, tái tạo role/owner/ACL từ chuỗi Git bằng login mới của đích, rồi kiểm journal đúng 5 version và T005 16/16. Khi Auth/seed được duyệt, tạo lại fixture, lấy UUID mới từ Auth, lưu ánh xạ và chạy lại ca FK/audit. Lịch sử trên đích mới được sinh từ lần migration mới. |
| **B. Backup logic và diễn tập restore** | Chọn nếu cần giữ trạng thái hoặc UUID. Trước migration, chốt snapshot, đối tượng và đích restore cách ly. Dùng công cụ native với TLS đã xác minh và chỉ lưu artifact đã bảo vệ. `pg_dump` một database không lưu các role cấp cluster và không sao lưu byte Storage. Lập kế hoạch riêng cho role/owner/ACL, UUID Auth và mapping, journal cùng snapshot, và tệp Storage nếu có. Diễn tập trên đích riêng rồi kiểm FK Auth, inventory, quyền và history trước khi dùng làm phương án recovery. |

Recovery A có đường giải phóng slot qua pause Test lỗi. Xác nhận slot thực tế sau pause. Dựng lại từ Git tái tạo schema, roles, owner, ACL và journal. Giữ dữ liệu hoặc UUID từ một mốc trước đó cần phương án backup và restore riêng. Pause, tạo đích và migration trên ref thay thế cần phê duyệt riêng. [Supabase Backups](https://supabase.com/docs/guides/platform/backups) · [Quota Free](https://supabase.com/docs/guides/platform/billing-faq) · [PostgreSQL pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html)

### Checklist triển khai và phê duyệt

- [x] **1. Xác nhận project, executor psql và baseline.** Lead đã xác nhận hai cổng PASS trên ref `fflaqgakytndxbmrhlkt`.
- [x] **2. Chọn Recovery A — Pause & Rebuild.** Lead xác nhận dữ liệu giả có thể bỏ. Chốt người vận hành và thời gian khôi phục trước apply. Nếu lỗi, xin duyệt pause Test và tạo đích theo từng bước, rồi xác minh và xin duyệt riêng cho ref mới.
- [x] **3. Duyệt và thực hiện preview chỉ đọc.** Năm version và SHA-256 khớp GitHub `main` tại `eb79a74`. Kiểm hosted xác nhận journal vắng.
- [x] **4. Cloud Schema Deployment — PASS.** Project Lead xác nhận đã áp dụng đúng năm migration và journal trên ref Test.
- [x] **5. Post-deployment Verification — PASS trong phạm vi đã báo cáo.** Journal 5/5, T005 16/16, `issue_count=0`, owner, RLS bật, ACL, membership và quyền INSERT journal đạt theo bảng nghiệm thu hosted.
- [ ] **5a. Xác nhận lại Data API exposure sau deployment.** Kiểm chỉ đọc trên ref Test và yêu cầu danh sách chỉ gồm `public`, `graphql_public`.
- [ ] **6. Duyệt tạo Auth fixture.** Lead phê duyệt riêng năm tài khoản giả. Đối chiếu ref và ánh xạ UUID do Auth trên đích trả về.
- [ ] **7. Duyệt seed.** Lead phê duyệt riêng manifest, CA cho bootstrap, role seed, SHA-256 và fixture đã đối chiếu. Kiểm kho CA trên máy chạy bootstrap.
- [ ] **8. Kiểm constraints, ACL, RLS và audit.** Kiểm catalog chỉ đọc, rồi xin duyệt ca DML dù có rollback. Kiểm FK/CHECK/UNIQUE, ACL/RLS, 5 profiles, 7 role, 2 shop, 2 phê duyệt và 2 audit. Đối chiếu actor, action, target và request ID khi replay.

## Bằng chứng Phase B ngày 29/11/2026

| Hạng mục | Trạng thái | Bằng chứng |
| --- | --- | --- |
| Git và CLI | PASS | PR #13 đã vào `main` tại `ba678b1`. Seed, bootstrap, config, T004 và T006 khớp `main`. T007–T009 chỉ thêm bước trả role ở cuối. CLI 3.4.0 xác thực `supabase/config.jsonc` trong Phase B. |
| Project hiện tại | PASS cho đọc | `projects list` trả `smartshop-ai-dev`, ref `htzmsvkzbixhszmiuhuu`, `ap-south-1`, `ACTIVE_HEALTHY`. Truy vấn catalog trả PostgreSQL **17.12**, `transaction_read_only=on`, role `supabase_read_only_user`, chưa có schema `app`, ba role ứng dụng hoặc bảng lịch sử migration. `backups list` trả 0 backup, PITR tắt và không có mốc backup vật lý mới nhất. |
| Kết nối trực tiếp | PASS cho DNS/TCP của project hiện tại | Từ máy kiểm, endpoint trực tiếp có bản ghi IPv6 và bắt tay TCP cổng 5432 thành công. TLS, xác thực DB và quyền của kết nối trực tiếp tới project mới vẫn **NOT VERIFIED**. |
| Project cách ly và quota | BLOCKED | Phiên CLI hiện tại không thấy project có tên đề xuất. Chưa có ref mới được xác nhận. Kết quả `orgs list` chưa xác định được plan hoặc số slot Free còn lại. |
| PostgreSQL và seed cục bộ | PASS | PostgreSQL 17.12 áp dụng được năm file qua `psql` theo transaction từng file. T005 inventory **16/16, `issue_count=0`**. Các bộ kiểm T004–T009, seed lần đầu, replay, từ chối sai đích trước DML, audit lệch, rollback và restore fixture sang database khác trong cùng cluster đều đạt. |
| Executor CLI và migration journal | PASS cục bộ | CLI 3.4.0 `migration up` trên PostgreSQL 17.12 mới tại `127.0.0.1:54322` áp dụng đúng năm file trong working tree bằng login role không phải superuser. Exit 0, journal 5/5, T005 16/16 và `issue_count=0`. |
| Duyệt preview, backup và thao tác hosted | BLOCKED | Thiếu đích, role thực thi đã xác nhận, preview được duyệt, điểm khôi phục và phê duyệt từng thao tác ghi. Seed, Auth fixture và restore hosted giữ **NOT VERIFIED**. |

## Đề xuất tạo project cách ly ngày 29/11/2026

Mục này lưu bối cảnh trước provisioning. Project thực tế ở Seoul theo kết quả preflight ngày 30/11/2026.

1. Backend Lead chọn organization được phép trong [Supabase Dashboard](https://supabase.com/dashboard/projects). Xác nhận tài khoản có quyền tạo project ở organization, kiểm tra plan, quota Free, compute, add-on và chi phí hiển thị trước khi xác nhận. Có thể đối chiếu phần Billing của organization khi quyền liệt kê project không cung cấp số slot.
2. Chọn **New project**, nhập `smartshop-ai-migration-test`, chọn **South Asia (Mumbai)** / `ap-south-1` nếu Dashboard cho phép, và đặt mật khẩu database riêng theo quy trình quản lý secrets đã duyệt. Nếu Mumbai không khả dụng hoặc Dashboard yêu cầu nâng gói, dừng ở màn hình xác nhận để B quyết định.
3. Sau provisioning, ghi tên, ref mới, organization, vùng, trạng thái, gói và người chịu trách nhiệm. Mở **Connect → Direct connection** để xác nhận endpoint. Giữ ref và credentials tách biệt với `smartshop-ai-dev`. Project thử chỉ dùng fixture tổng hợp và không gắn vào frontend, CI tích hợp hoặc ứng dụng hiện tại.
4. Lưu bằng chứng trước khi thử migration. CLI có thể hiện `production` cho đích cấp project. Đối chiếu ref trong Dashboard và lệnh, rồi ghi nhận mục đích Dev/Test, phạm vi tác động và nhãn CLI trong phê duyệt. Mọi lệnh phải chọn ref cách ly tường minh. Ref `htzmsvkzbixhszmiuhuu` nằm ngoài phạm vi ghi.

Supabase Free cấp tối đa hai project Free đang hoạt động trên các organization nơi tài khoản giữ quyền Owner hoặc Admin. Project paused không tính vào quota này. Paid plan tính theo organization. Giá tham khảo tại ngày rà soát là Pro từ **25 USD/tháng**, có **10 USD compute credit** mỗi organization trả phí, và compute cho project bổ sung từ khoảng **10 USD/tháng**, tính theo giờ. IPv4 trực tiếp, PITR và add-on có thể phát sinh chi phí riêng. Chi phí thực tế, quyền tạo, quota và năng lực cấp vùng của organization được chọn vẫn **NOT VERIFIED**. [Billing FAQ](https://supabase.com/docs/guides/platform/billing-faq) · [Bảng giá](https://supabase.com/pricing) · [Regions](https://supabase.com/docs/guides/platform/regions) · [Access Control](https://supabase.com/docs/guides/platform/access-control)

Supabase công bố PostgreSQL 17 là mặc định của Platform. Đích mới ưu tiên PostgreSQL 17.x để so sánh với 17.12. Sau khi tạo, lấy version và image thực tế từ metadata và SQL. Nếu khác major, chạy lại bộ kiểm cô lập trên phiên bản tương ứng và xin duyệt trước khi dùng kết quả hosted làm bằng chứng. [Supabase về mặc định PostgreSQL 17](https://supabase.com/changelog/46080-self-hosted-supabase-upgrading-from-pg-15-to-17-breaking-change)

## Baseline và quyền trên đúng đích mới

- Chạy `projects list`, `db query --read-only`, `config diff --exit-code` và `backups list` theo ref mới đã duyệt. Kiểm `current_setting('server_version_num')`, `current_database()`, OID từ `pg_database`, schema `app`, ba role ứng dụng và `to_regclass('supabase_migrations.schema_migrations')`. Nếu journal đã có, chỉ đọc `version` theo thứ tự. Kết quả thiếu quyền đọc journal phải được ghi là **NOT VERIFIED**.
- Đích chạy từ trắng cần vắng schema `app` và ba role ứng dụng, journal không tồn tại hoặc không có dòng, cùng các role Supabase mà T004 dùng. Kiểm `auth.users(id)` là PK UUID. Đối chiếu Data API đã bật theo phạm vi thiết kế và `app` ở ngoài exposed schemas. Ghi riêng drift ở Auth, pooler và Storage nếu khác bản Phase A. So mức tương đồng cần thiết gồm PostgreSQL major, Auth catalog, role và default ACL, Data API, TLS, đường kết nối và network restrictions. SMTP, media và tích hợp JWT chưa thuộc ca migration này.
- Role migration dự kiến là role DB đăng nhập được B xác nhận, ứng viên `postgres` của project cách ly. Kiểm **trên đúng đích** thuộc tính `CREATEROLE`, `CREATE` trên database, `USAGE` trên schema `auth`, `REFERENCES` trên `auth.users(id)` và quyền đối với migration journal nếu journal đã tồn tại. Khi kiểm qua Management API, chỉ coi `has_*_privilege` là bằng chứng catalog cho role được chỉ định. Dùng kết nối trực tiếp được phép và SQL chỉ đọc để so `session_user`, `current_user` và TLS của phiên dự kiến. T006 yêu cầu hai danh tính này trùng nhau khi bắt đầu.
- T004 cấp membership `SET TRUE` và `INHERIT TRUE` cho role migration. Các quyền hiệu dụng này, owner của đối tượng, ACL mặc định và RLS cần kiểm lại sau áp dụng. Tách role bootstrap khỏi runtime. B phải duyệt quyền bootstrap hiệu dụng để đọc `auth.users(id,email)` và ghi đúng các bảng fixture trong `app` dưới cấu hình RLS thực tế.

Các lệnh đọc dưới đây cố định project test đã xác nhận. Chạy truy vấn `version` riêng khi catalog xác nhận journal tồn tại và phiên có quyền đọc.

```powershell
$IsolatedRef = 'fflaqgakytndxbmrhlkt'
if ($IsolatedRef -cne 'fflaqgakytndxbmrhlkt') {
  throw 'Cần ref cách ly đã được xác nhận'
}
npx supabase@3.4.0 db query "--remote=$IsolatedRef" --read-only "SELECT current_setting('server_version_num') AS server_version_num, current_setting('transaction_read_only') AS read_only, to_regnamespace('app') AS app_schema, to_regclass('supabase_migrations.schema_migrations') AS journal"
npx supabase@3.4.0 config diff "--remote=$IsolatedRef" --exit-code
npx supabase@3.4.0 backups list "--remote=$IsolatedRef"
```

`config diff --exit-code` trả 2 khi có khác biệt. Chỉ giữ bằng chứng đã lọc, gồm trạng thái, đường dẫn khóa cấu hình và giá trị exposure phù hợp.

## Preview và áp dụng sau phê duyệt

### Sửa lỗi ghi journal của CLI 3.4.0

Trước bản sửa, T007–T009 giữ `SET LOCAL ROLE app_owner` đến hết transaction. CLI gửi DDL và câu ghi journal trong cùng batch, nên với login DB thông thường PostgreSQL kiểm ACL journal dưới `app_owner` và trả `42501`. Bản sửa thêm `SET LOCAL ROLE NONE;` sau DDL cuối của mỗi file để CLI ghi journal dưới login role. Các câu tạo bảng, index, ràng buộc, RLS và quyền vẫn như cũ. T006 đã dùng cùng cơ chế trước khi thêm FK Auth. [CLI v3.4.0 về migration batch](https://github.com/supabase/cli/blob/v3.4.0/apps/cli/src/command-internal/migration-apply.ts) · [Đường áp dụng của push](https://github.com/supabase/cli/blob/v3.4.0/apps/cli/src/command-internal/db-push-core.ts)

Hồi quy T004–T009 và ca DML T005 đều đạt sau lần chạy CLI. Đã kiểm 16 bảng và các index thuộc `app_owner`, 16 bảng bật RLS, quyền mặc định và membership `SET`/`INHERIT` của login role. ACL Auth khớp trước và sau. Login role ghi được journal và `app_owner` vẫn không có quyền đó. Ca âm trên cluster sạch khác chỉ bỏ bước trả role của T007 trong bản sao tạm. CLI tái hiện `42501` tại câu ghi journal, rollback T007 và giữ đúng T004/T006 cùng 3 bảng identity.

Đây là thay đổi có kiểm soát đối với ba migration đã merge, dựa trên preflight cho thấy project hiện tại chưa có journal hay schema `app`. Backend Lead cần duyệt diff và mã băm mới. Trước khi áp dụng lên ref cách ly, xác nhận baseline và lịch sử trên chính ref đó. Nếu bất kỳ version đã sửa nào đã được ghi ở đích, dừng để review lịch sử và phương án xử lý.

Login tạm `cli_login_*` vẫn là rủi ro khi trỏ CLI bằng project ref. Source CLI cho thấy đường này đặt `SET SESSION ROLE postgres`, trong khi guard T006 yêu cầu `current_user = session_user`. Kết nối trực tiếp đã PASS preflight và Project Lead báo journal hosted 5/5 sau khi áp dụng. [CLI v3.4.0 về login tạm](https://github.com/supabase/cli/blob/v3.4.0/apps/cli/src/command-internal/db-connection.sql-pg.layer.ts) · [Guard T006](../../supabase/migrations/20261129150817_foundation_identity.sql)

### Thứ tự thao tác

1. Ghi ref, commit, mã băm năm file, đường kết nối/role, baseline và điểm khôi phục trước đợt thay đổi. Xác nhận phạm vi chỉ chạy schema và các bản ghi migration history tương ứng.
2. Preview **chỉ đọc** so timestamp trong Git với catalog và journal. Trước apply, journal vắng và cả năm file ở trạng thái pending. Với lần dựng lại từ baseline trống, dừng nếu history lệch, có version lạ, khoảng trống hoặc đối tượng đứng ngoài history. CLI có `--dry-run`, nhưng đường phân giải bằng project ref có thể tạo login tạm khi thiếu credentials. Preflight dùng `db query --read-only` qua URL tường minh, kiểm catalog bằng psql và đối chiếu Git. [CLI v3.4.0 về kết nối](https://github.com/supabase/cli/blob/v3.4.0/apps/cli/src/command-internal/db-config.layer.ts) · [CLI v3.4.0 về dry-run](https://github.com/supabase/cli/blob/v3.4.0/apps/cli/src/command-internal/db-push-core.ts) · [CLI v3.4.0 về SQL chỉ đọc](https://github.com/supabase/cli/blob/v3.4.0/apps/cli/src/commands/db/query/query.handler.ts)
3. Sau phê duyệt ghi và xử lý mọi điểm chặn của executor, áp dụng theo thứ tự dưới đây. Dùng một quy trình chuẩn có migration journal, transaction cho từng file và role chạy đã được chứng minh trên bản thử. Không tự chèn journal, áp SQL qua Dashboard, cấp quyền journal cho `app_owner` hoặc chạy seed trong cùng đợt. Vai trò migration tạo ở T004 thuộc phạm vi schema đã duyệt.
4. Khi kết thúc đợt áp dụng, kiểm history có đúng năm version và chạy lại kiểm kê, owner, ACL, RLS trên đúng ref trước khi sang Auth/seed. Không chuyển sang seed nếu còn sai lệch.

Ngày 30/11/2026, năm blob khớp giữa GitHub `main`, `main` local và working tree tại baseline `eb79a748d9e03993e5ec23350f3dc0ba6f076e73`. SHA-256 bên dưới tính trên byte blob Git (LF). Working tree Windows dùng CRLF và cho cùng checksum sau khi chuẩn hóa LF.

| Thứ tự | Migration | SHA-256 | Trạng thái hosted | Điều cần đối chiếu |
| --- | --- | --- | --- | --- |
| T004 | `20261128180238_foundation_schema_roles.sql` | `affa2a0f44f4da892fa2e20aa20c167a29197804033dd8540f5937f9e0cdf34c` | Đã áp dụng | CREATEROLE, CREATE, role và schema chưa trùng, membership và default ACL. |
| T006 | `20261129150817_foundation_identity.sql` | `979a8cdb55b78a12aa92dc5df7cc83bcbcdfe57abf9fecb1913b80c49e8189f4` | Đã áp dụng | Ba bảng dưới `app_owner`, FK tới Auth dùng quyền của login role sau `SET LOCAL ROLE NONE`. |
| T007 | `20261129152232_foundation_catalog.sql` | `02a7f7e656e78c6cb2f754d1359f899379515d46802e509f0c5b3f679c9044d7` | Đã áp dụng | Bốn bảng phụ thuộc profiles, gồm khóa ghép sản phẩm. |
| T008 | `20261129153024_foundation_orders.sql` | `38e23005d14222c4ae30fd0e537558adee42035b55e62525ae8c1d5fe0f53568` | Đã áp dụng | Sáu bảng, FK cùng buyer/shop, thời hạn replay và snapshot. |
| T009 | `20261129153925_foundation_media_audit.sql` | `7e5f1af3f08dc63e0b892d3ca96c5121f3f4c87004db7842bc8b6aed74b31468` | Đã áp dụng | Ba bảng, FK ghép cùng shop, tính hợp lệ của media và audit. |

### Lệnh đã duyệt cho lần áp dụng đầu tiên

**Lưu để đối chiếu. Lần áp dụng đầu tiên đã hoàn tất.** Quy trình đã duyệt dùng Supabase CLI `3.4.0`, login `postgres`, database `postgres`, direct endpoint `db.fflaqgakytndxbmrhlkt.supabase.co:5432` và `sslmode=verify-full`. Checkout tại `eb79a74` đã kiểm đúng năm checksum, với `supabase/config.jsonc` đã review và cấu hình Vault trống. CA từ **Database Settings → Download certificate** có CN `Supabase Root 2021 CA`, fingerprint SHA-256 `80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA`. Dùng passfile và CA riêng theo quy trình ở trên. [Database Settings](https://supabase.com/dashboard/project/fflaqgakytndxbmrhlkt/database/settings)

```powershell
$root = git rev-parse --show-toplevel
if ($LASTEXITCODE -ne 0 -or
    (git -C $root rev-parse HEAD) -cne 'eb79a748d9e03993e5ec23350f3dc0ba6f076e73' -or
    (git -C $root status --porcelain --untracked-files=all)) {
  throw 'Cần checkout sạch đúng commit đã review'
}
if (!$env:PGPASSFILE -or !$env:PGSSLROOTCERT -or
    !(Test-Path -LiteralPath $env:PGPASSFILE -PathType Leaf) -or
    !(Test-Path -LiteralPath $env:PGSSLROOTCERT -PathType Leaf)) {
  throw 'Cần passfile và CA của Supabase Test'
}
Remove-Item Env:SUPABASE_YES,Env:PGHOSTADDR,Env:PGSERVICE,Env:PGSERVICEFILE,Env:PGPASSWORD,Env:PGOPTIONS -ErrorAction SilentlyContinue
$ca = [uri]::EscapeDataString($env:PGSSLROOTCERT.Replace('\', '/'))
$target = "postgresql://postgres@db.fflaqgakytndxbmrhlkt.supabase.co:5432/postgres?sslmode=verify-full&sslrootcert=$ca"
npx supabase@3.4.0 --workdir "$root" migration up "--remote=$target"
```

Khi được phê duyệt, dùng phiên tương tác và đối chiếu prompt với hostname test và danh sách đúng năm file trước khi xác nhận. Dừng nếu prompt có Vault, nếu TLS/login/ref/version/exposure đổi, nếu baseline hoặc journal khác preview, hoặc nếu checksum lệch. Khi áp dụng lỗi hoặc mất kết nối, dừng và lưu ref, commit, checksum, version đang chạy, SQLSTATE, thời gian và trạng thái journal/schema/roles/owner/ACL đã lọc. Các kiểm tra sau lỗi dùng thao tác chỉ đọc. [CLI v3.4.0 migration up](https://github.com/supabase/cli/blob/v3.4.0/apps/cli/src/commands/migration/up/up.handler.ts)

### Phạm vi phê duyệt migration

Project Lead phê duyệt có điều kiện một lần áp dụng năm migration T004, T006, T007, T008 và T009 cùng journal tương ứng trên Supabase Test `fflaqgakytndxbmrhlkt`. Guard chuyển sang `eb79a748d9e03993e5ec23350f3dc0ba6f076e73` sau khi kiểm lại cả năm checksum. Người vận hành là Project Lead / Backend Lead. Dữ liệu thử có thể bỏ và Recovery A có thể sinh UUID mới. Dừng và lưu bằng chứng nếu có sai lệch, timeout, mất kết nối hoặc lỗi. Pause, tạo đích thay thế, tạo Auth fixture và seed cần phê duyệt riêng.

### Nghiệm thu sau áp dụng bằng thao tác chỉ đọc

Sau một lần triển khai đã được duyệt, dùng psql với cùng passfile và CA như preflight. Chạy từ checkout có bộ kiểm tra, trước Auth fixture, seed hoặc thay đổi quyền tiếp theo.

```powershell
$env:PGSSLMODE = 'verify-full'
$env:PGGSSENCMODE = 'disable'
psql -X -w -v ON_ERROR_STOP=1 --host=db.fflaqgakytndxbmrhlkt.supabase.co `
  --port=5432 --username=postgres --dbname=postgres `
  --file=supabase/tests/database/t010_postdeploy_readonly.sql
```

Yêu cầu `journal_gate=PASS` và 5 version đúng thứ tự, T005 16/16 với `issue_count=0`, schema và bảng/index thuộc `app_owner`, 16/16 bảng bật RLS và chưa có policy. Kiểm cả quyền executor ghi journal, `app_owner` không được INSERT journal, ACL sáu role đều PASS, PUBLIC không có quyền trên schema và ba nhóm default ACL có 0 grant ngoài owner. Script và T005 chỉ đọc catalog trong `REPEATABLE READ READ ONLY` và kết thúc bằng `ROLLBACK`. Đọc giá trị các cổng trong output vì psql có thể exit 0 khi truy vấn trả `FAIL` hoặc `BLOCKED`. Đối chiếu thêm Dashboard hoặc `config diff` chỉ đọc để xác nhận exposed schemas chính xác `public`, `graphql_public`. [SQL nghiệm thu](../../supabase/tests/database/t010_postdeploy_readonly.sql) · [Data API Settings](https://supabase.com/dashboard/project/fflaqgakytndxbmrhlkt/integrations/data_api/settings)

### Manifest Auth fixture cho Supabase Test

Danh sách khớp [seed.sql](../../supabase/seed.sql). Các vai trò nghiệp vụ được seed vào `app.user_roles`. Supabase Auth cấp UUID cho từng tài khoản và Backend xác định quyền từ dữ liệu server. [API Design v1.0 §3](../api/API-DESIGN-v1.0.md#3-xác-thực-và-phân-quyền) · [Database Design v1.0 §4.1–4.4](../database/DATABASE-DESIGN-v1.0.md)

| Bí danh | Email giả | Tên hồ sơ | Vai trò sau seed | Shop sau seed |
| --- | --- | --- | --- | --- |
| `admin` | `t010-admin@example.test` | T010 Admin | `admin` | — |
| `buyer_a` | `t010-buyer-a@example.test` | T010 Buyer A | `customer` | — |
| `buyer_b` | `t010-buyer-b@example.test` | T010 Buyer B | `customer` | — |
| `seller_a` | `t010-seller-a@example.test` | T010 Seller A | `customer`, `seller` | T010 Shop A |
| `seller_b` | `t010-seller-b@example.test` | T010 Seller B | `customer`, `seller` | T010 Shop B |

Sau phê duyệt tạo Auth, mở **Authentication → Users** trên Dashboard có ref chính xác `fflaqgakytndxbmrhlkt`. Kiểm danh sách email trước khi tạo. Nếu email đã có hoặc lần tạo trước không rõ kết quả, đối chiếu danh tính ở đúng project và dừng khi có sai lệch. Tạo tài khoản trực tiếp bằng Dashboard. Nếu dùng Auth Admin SDK, chạy ở server trusted trỏ đến `https://fflaqgakytndxbmrhlkt.supabase.co` với thông tin xác thực riêng của Test và `email_confirm: true` cho fixture đã duyệt. Giữ mật khẩu và khóa trong kho secrets. Auth fixture được tạo ngoài transaction seed. [Supabase Auth Admin createUser](https://supabase.com/docs/reference/javascript/auth-admin-createuser)

Lấy UUID từ Dashboard hoặc `data.user.id` do Admin SDK trả. Đối chiếu từng cặp email–UUID bằng truy vấn chỉ đọc vào `auth.users(id,email)` qua endpoint trực tiếp của Test. Cần đúng năm UUID khác nhau và khớp từng email. Lưu file `fixture-ids.json` ngoài repo. Mẫu dưới đây chỉ là cấu trúc. Thay đủ năm giá trị `null` bằng UUID dạng chuỗi trước khi review lần seed.

```json
{
  "admin": null,
  "buyer_a": null,
  "buyer_b": null,
  "seller_a": null,
  "seller_b": null
}
```

### Kế hoạch seed và chặn nhầm đích

1. Trước khi duyệt seed, xác nhận đúng ref Test trong Dashboard, journal 5/5, T005 16/16 và Data API vẫn chỉ expose `public`, `graphql_public`. Dùng `db.fflaqgakytndxbmrhlkt.supabase.co:5432` với TLS `verify-full` và passfile chỉ có entry của Test. Kiểm bằng phiên chỉ đọc tên database, OID, `session_user=current_user`, TLS và quyền của role seed trên `auth.users(id,email)` cùng các bảng ứng dụng cần đọc/chèn dưới RLS. Runner hiện dùng `sslrootcert=system`. Bằng chứng psql dùng CA chỉ định riêng chưa xác minh được cấu hình CA của runner. Dừng nếu CA hoặc quyền hiệu dụng chưa đạt. [Bootstrap](../../supabase/tests/fixtures/bootstrap.ts) · [Bằng chứng Phase A](backend-foundation-t010-preflight.md)
2. Lưu `target-manifest.json` ngoài repo với đúng sáu trường. Dùng `mode="hosted"`, `projectRef="fflaqgakytndxbmrhlkt"`, `database="postgres"`, `port=5432`, `databaseOid` là số nguyên từ phiên kiểm sát giờ chạy và `role` là login role seed đã duyệt. Lead đối chiếu ref và SHA-256 của byte file qua kênh riêng. Không dùng ref tích hợp `htzmsvkzbixhszmiuhuu`. Chỉ gọi runner qua psql có đường dẫn tuyệt đối sau phê duyệt.

   ```powershell
   node supabase/tests/fixtures/bootstrap.ts $TrustedPsqlPath $TargetManifestPath $ApprovedTargetSha256 $FixtureIdsPath
   ```

3. Bootstrap ghim hostname theo ref, xác thực CA/hostname, bỏ override kết nối và chạy một phiên `SERIALIZABLE`. SQL kiểm database/OID, role, port, TLS và từng cặp Auth UUID–email. UUID Auth là `profiles.id`, `user_roles.user_id` và, với hai Seller, là `shops.owner_id`. `shops.id` là ID độc lập do DB tạo. Hai hồ sơ Seller dùng UUID của Seller làm `customer_id` và UUID Admin làm `reviewed_by`.
4. Đối chiếu kết quả theo năm bí danh. Yêu cầu **5 profiles, 7 dòng vai trò, 2 buyer riêng biệt, 2 shop với hai Seller khác nhau, 2 hồ sơ approved và 2 audit**. Mỗi audit khớp Admin, `approve_seller`, `seller_application`, ID hồ sơ và `request_id` ổn định trong seed. Kiểm cả tập role và tên hồ sơ vì seed bỏ qua dòng profile/role đã tồn tại khi trùng khóa. [Seed và giá trị audit kỳ vọng](../../supabase/seed.sql)
5. Chỉ replay trong phạm vi phê duyệt, với cùng ref, manifest/hash, commit seed và ánh xạ UUID. So snapshot đã lọc trước/sau, gồm ID shop, vai trò, approval và audit. Khi có drift hoặc kết quả commit chưa rõ, dừng và đọc lại dữ liệu trước khi đề xuất chạy lại. Seed trả `T010_AUDIT_DRIFT` nếu thiếu, trùng hoặc sai audit. Các ca sai UUID, audit bị sửa và lỗi giữa transaction đã được thử cục bộ theo Phase A. [Kiểm thử replay và rollback](backend-foundation-t010-preflight.md)

### Kế hoạch DML acceptance và phê duyệt

- Sau seed, lấy `shops.id` của shop giả đã đối chiếu chủ sở hữu. Kiểm lại hostname Test, TLS `verify-full` và role DML đã duyệt. Chạy [schema_constraints_test.sql](../../supabase/tests/database/schema_constraints_test.sql) trong một phiên trực tiếp độc lập, đặt `smartshop_test.synthetic_shop_id` trên phiên đó và bật `ON_ERROR_STOP=1`. Ghi bằng chứng dòng đối chứng hợp lệ, FK sai danh mục `23503`, CHECK sai tên/JSON/giá/tồn/trạng thái `23514`, UNIQUE slug `23505`, thông báo `T005 PASS` và `ROLLBACK`. Kiểm lại chỉ đọc để xác nhận không còn hàng probe và fixture/audit giữ nguyên. [Hướng dẫn T005](backend-foundation-database-inventory.md)
- Nghiệm thu audit hosted bằng đối chiếu hai sự kiện sau seed và snapshot sau replay đã duyệt. Ca chủ động gây drift audit hoặc lỗi giữa transaction dùng PostgreSQL cô lập theo Phase A. Nếu cần đưa ca ghi bổ sung lên Test, trình Lead duyệt riêng dữ liệu, phạm vi và rollback.
- Xin Project Lead duyệt riêng từng thao tác ghi trên **ref Test** gồm tạo năm Auth fixture, cấp hoặc chỉnh quyền seed nếu phát hiện cần, chạy bootstrap/seed lần đầu, replay seed và chạy DML T005 dù rollback. Mọi xử lý sửa/xóa fixture sau lỗi cần phê duyệt riêng. Kiểm catalog, UUID và snapshot chỉ đọc có thể dùng để chuẩn bị các cổng.

## Backup, recovery và triển khai một phần

- Recovery A dùng commit đã ghim và baseline trống để dựng lại trên ref cách ly mới. Nếu yêu cầu chuyển sang bảo toàn trạng thái cũ, Lead phải duyệt riêng mốc backup, phạm vi và diễn tập restore. Bản sao logic cần xử lý role cấp cluster, mapping UUID Auth, owner, ACL và history. Tệp Storage cần bản sao riêng. [Supabase Database Backups](https://supabase.com/docs/guides/platform/backups) · [PostgreSQL pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html)
- Dashboard **Restore to a new project** cần gói trả phí và nguồn có physical backup. PITR là add-on riêng. Việc dựng lại từ Git trên đích trống thuộc T010. Diễn tập restore DB/seed sang đích cách ly được ghi tại T011. [Supabase Restore to a new project](https://supabase.com/docs/guides/platform/clone-project)
- Khi lỗi, mất kết nối hoặc thời gian thực thi vượt phạm vi duyệt, dừng toàn bộ chuỗi và seed. Lưu đã lọc version đang chạy, SQLSTATE, giờ và ref. Kiểm lại history, schema, roles, ownership và ACL bằng truy vấn chỉ đọc. Các file trước có thể vẫn đã commit. Journal có thể được tạo dù file đầu lỗi.
- Mốc đối chiếu số bảng nghiệp vụ theo prefix là T004 = 0, T006 = 3, T007 = 7, T008 = 13, T009 = 16. Nếu prefix và đối tượng khớp, chỉ xem xét chạy tiếp phần còn thiếu sau khi xử lý nguyên nhân, làm lại preview và được B duyệt. Nếu lệch giữa schema và history, giữ NO-GO và chọn phương án khôi phục đã duyệt hoặc chuyển sang đích thử mới. Không chạy lại mù, reset hoặc sửa migration history.
- Sau restore, kiểm đúng ref khác nguồn, version, FK Auth, dữ liệu fixture, ACL/RLS, history và T005 16/16 với 0 sai lệch. Kiểm cả số bản ghi và các quan hệ. Ghi thời gian và điểm khôi phục đã dùng.

## Checklist Phase B ngày 29/11/2026

- [x] Kiểm nhánh, PR #13, config, năm migration và hồi quy PostgreSQL 17.12 cục bộ.
- [x] Đối chiếu chỉ đọc project hiện tại và xác định tên project thử chưa xuất hiện trong phiên CLI.
- [x] CLI 3.4.0 đạt journal 5/5 và T005 16/16 cục bộ. Ca âm T007 tái hiện `42501`.
- [ ] B phê duyệt tạo project cách ly, organization, plan, chi phí, vùng và ghi ref được xác nhận.
- [ ] Kiểm baseline, version, Data API, quyền và danh tính thực thi thực tế trên project mới.
- [ ] Backend Lead duyệt bản sửa journal T007–T009 và mã băm mới trước lần áp dụng hosted đầu tiên.
- [ ] Duyệt preview và đường chạy có journal hoạt động đúng với role được chọn.
- [ ] Xác nhận điểm backup, phương án recovery và đích khôi phục riêng.
- [ ] Phê duyệt riêng các bước tạo project, thay đổi cấu hình/cấp quyền nếu cần, backup/restore, áp dụng migrations, tạo Auth fixture, seed và ca thử có ghi.
- [ ] Sau áp dụng, hoàn tất journal, T005 16/16, ACL/RLS và kết quả fixture trên đích đã duyệt.
