# Sprint 12D.2 · Chuẩn bị triển khai Hosted Test

**19/12/2026 · REVIEW · NO-GO** · P0 freeze 21/12. Chỉ cho Test `fflaqgakytndxbmrhlkt`. Development ngoài phạm vi. Mỗi cổng cần Lead phê duyệt riêng trước khi thực hiện. Lệnh trong tài liệu là đề xuất cho người vận hành, chưa chạy trong 12D.2. Không dán cả tài liệu vào shell. Dừng tại lỗi đầu tiên, thiếu đầu vào, lệch ref, hash hoặc phạm vi. Chỉ ghi giờ UTC, version, mã lỗi, số đếm, hash và kết quả đã lọc. Không bật trace, không lưu request, token, URL ký, DSN hay nội dung dòng dữ liệu trong biên bản.

Theo [checkpoint](BACKEND-STATE.md), [kế hoạch 006](../../specs/006-video-ai/plan.md), [Q5](../../specs/006-video-ai/contracts/q5-review.md), [DB §8](../database/DATABASE-DESIGN-v1.0.md), [API §2–3 và §12](../api/API-DESIGN-v1.0.md) và [kiến trúc](../architecture/SYSTEM-ARCHITECTURE-v1.0.md). Giữ nguyên Spec Kit và các hợp đồng. Không khởi tạo lại dự án. Xem [T010](../testing/backend-foundation-t010-hosted-readiness.md), [T011](../../supabase/tests/database/restore.md), [hồ sơ recovery](../testing/backend-foundation-recovery.md), [hướng dẫn 11B](../testing/video-ai-hosted-readiness.md) và [bằng chứng 12C.1](../testing/video-ai-provider.md). Khi có xung đột, dừng để Lead quyết định.

- **Antigravity cung cấp, Lead duyệt**. Preflight chỉ đọc PASS, PG 17.12, TLS verify-full, ACL passfile đạt. Journal đúng #1–5, 16 bảng app, T010 lịch sử đạt. Bucket/object/policy Storage đều 0. Categories/products rỗng. Giữ nguyên Auth, identity, seller và audit. Không có ghi Hosted. Không xác minh lại trong sprint này.
- **Local**. 38/38 handler và 15 migration, 11C và Q5 đạt. Q1 PA-1 lấy mẫu payload có giới hạn. Q3 Upstash thật đạt 12/12. Q4/T019 độc lập đạt 32/32 ở 12C.1. Không chạy lại. Không dùng phê duyệt provider cũ. Storage thật và T023 còn mở.
- **Chặn**. Thiếu pg_dump, chưa diễn tập restore, chưa xác nhận cơ chế publishable key và cờ JWT riêng, chưa có seed danh mục được duyệt. Không có bằng chứng Hosted cho #6–15. Không triển khai một phần để kịp deadline.

## Công cụ và quy ước

Kiểm tra phiên bản và trợ giúp cục bộ. Windows PowerShell 5.1.19041.6456, PowerShell 7.7.0 trong Codex runtime, Git 2.53.0.windows.2, Node 24.14.1, npm 11.11.0, Deno 2.9.8. Dùng PowerShell 7 riêng, không có transcript. Trong `%TEMP%\smartshop-t006-tools\pgsql\bin` có psql, pg_restore, initdb, createdb, pg_ctl 17.12. Không thấy pg_dump hoặc pg_dumpall trong PATH, bộ này hay các vị trí đã kiểm. Sau khi duyệt, lấy bộ [PostgreSQL Windows](https://www.postgresql.org/download/windows/) 17 đầy đủ từ nguồn tin cậy, xác minh chữ ký/hash, đặt `$bin` là thư mục đã duyệt. Không cần dump toàn cluster. Không dùng binary tạm chưa xác minh cho backup.

Supabase CLI 3.4.0 có trong cache npm, chạy được `--version` và `--help`, không có trên PATH. Giữ phiên bản đã dùng ở T010. Kiểm checksum binary theo nguồn phát hành trước khi dùng. Nếu cache mất, sau duyệt dùng `npx.cmd supabase@3.4.0 --version` trong môi trường công cụ riêng hoặc [Scoop trên Windows](https://supabase.com/docs/guides/local-development/cli/getting-started), kiểm lại version và flags. Không dùng npm global, không chạy init/link. Không thấy Scoop, Docker, ffmpeg, ffprobe, gh hoặc pwsh trên PATH. `--use-api` tránh Docker cho bundle. Docker và FFmpeg chỉ cần nếu lựa chọn quy trình Storage local/kiểm codec tương ứng. Git CLI và giao diện PR đủ cho G1.

```powershell
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true  # PowerShell 7.7
$root = (git rev-parse --show-toplevel)
Set-Location -LiteralPath $root
$ref = 'fflaqgakytndxbmrhlkt'
$cli = Join-Path $env:LOCALAPPDATA 'npm-cache/_npx/451c0091d66c5e16/node_modules/@supabase/cli-windows-x64/bin/supabase.exe'
if ((& $cli --version).Trim() -ne '3.4.0') { throw 'CLI version' }
& $cli functions deploy --help
& $cli migration up --help
& $cli secrets set --help
foreach ($tool in 'psql','pg_dump','pg_restore','initdb','createdb','pg_ctl') {
  & (Join-Path $bin "$tool.exe") --version
}
```

Các biến PowerShell bắt đầu bằng $ là tham số vận hành, không phải tên secret Edge. Dùng đúng thư mục gốc, công cụ và tài khoản đã duyệt. Không dùng `SUPABASE_YES`, `--yes`, `--debug` hoặc project liên kết ngầm.

## G1 · Git và release candidate

Điểm xuất phát `feat/backend-video-api` tại `07c86aa216e7f15405fe7415dfae44a53e6b98aa`. HEAD và ref cục bộ `origin/main` lệch 0/0, không thấy xung đột với baseline này. Không có ref tracking cục bộ cùng tên nhánh feature. **Độ mới remote chưa xác minh**, chưa fetch. Trước tài liệu này có 0 staged, 5 M, 32 mục ??, tổng 37. Thư mục `specs/006-video-ai/` là một mục ?? chứa 11 file. Có 47 file thực gồm 8 SRC (3 M + 5 mới), 1 SQL, 22 TEST (1 M + 21 mới), 11 SPEC và 5 DOC (1 M + 4 mới). Thêm DOC NEW cho 12D.2 thành **48 file**. Hai MP4 là fixture có chủ đích. Không ghi nhận file tạm/sinh ra cần loại hoặc file cấm trong 37 mục.

Đã quét cả file chưa theo dõi và byte hai MP4 theo mẫu key, private key, JWT, URI chứa mật khẩu, chuỗi dài và gán literal. Không phát hiện thông tin xác thực sử dụng được. Hai JWT giả trong `ai_chat_test.ts` và fixture Q30 của bộ câu hỏi cần đối chiếu theo dòng nếu scanner cảnh báo. Các DSN runner là biểu thức nội suy mật khẩu tạm. Không miễn quét cả thư mục. Không đưa vào Git bất kỳ .env thật, token, passfile, private key, CA/manifest riêng của người vận hành, bản dump, UUID mapping, log, link ký, metadata .temp/.branches, cache, build hoặc file media khác. Quét mẫu không chứng minh tuyệt đối không có bí mật.

### Danh sách cho phép

```text
DOC ?? docs/plans/AGENT-HANDOFF.md
DOC ?? docs/testing/video-ai-hosted-readiness.md
DOC ?? docs/testing/video-ai-platform.md
DOC ?? docs/testing/video-ai-provider.md
DOC M docs/plans/BACKEND-STATE.md
DOC NEW docs/plans/SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md
SPEC ?? specs/006-video-ai/checklists/requirements.md
SPEC ?? specs/006-video-ai/checklists/security.md
SPEC ?? specs/006-video-ai/contracts/q5-review.md
SPEC ?? specs/006-video-ai/contracts/video-db.md
SPEC ?? specs/006-video-ai/data-model.md
SPEC ?? specs/006-video-ai/plan.md
SPEC ?? specs/006-video-ai/quickstart.md
SPEC ?? specs/006-video-ai/research.md
SPEC ?? specs/006-video-ai/review.md
SPEC ?? specs/006-video-ai/spec.md
SPEC ?? specs/006-video-ai/tasks.md
SQL ?? supabase/migrations/20261218120000_video_ai_rls.sql
SRC ?? supabase/functions/_shared/ai_chat.ts
SRC ?? supabase/functions/_shared/public_videos.ts
SRC ?? supabase/functions/_shared/seller_videos.ts
SRC ?? supabase/functions/_shared/video_quota.ts
SRC ?? supabase/functions/_shared/video_storage.ts
SRC M supabase/functions/_shared/checkout.ts
SRC M supabase/functions/_shared/gateway.ts
SRC M supabase/functions/_shared/seller_products.ts
TEST ?? supabase/tests/database/run_local_pg_11c.ps1
TEST ?? supabase/tests/database/video_ai_concurrency.ps1
TEST ?? supabase/tests/database/video_ai_local.ps1
TEST ?? supabase/tests/database/video_ai_logic.sql
TEST ?? supabase/tests/database/video_ai_logic_test.sql
TEST ?? supabase/tests/database/video_ai_q5_acl_test.sql
TEST ?? supabase/tests/database/video_ai_q5_roles_test.sql
TEST ?? supabase/tests/database/video_ai_rls_test.sql
TEST ?? supabase/tests/edge/_video_test_helpers.ts
TEST ?? supabase/tests/edge/ai_chat_test.ts
TEST ?? supabase/tests/edge/ai_eval_t019_test.ts
TEST ?? supabase/tests/edge/public_videos_test.ts
TEST ?? supabase/tests/edge/redis_q3_live_test.ts
TEST ?? supabase/tests/edge/seller_videos_test.ts
TEST ?? supabase/tests/edge/video_ai_access_test.ts
TEST ?? supabase/tests/edge/video_q1_storage_acceptance_test.ts
TEST ?? supabase/tests/edge/video_quota_test.ts
TEST ?? supabase/tests/edge/video_storage_http_test.ts
TEST ?? supabase/tests/fixtures/ai_eval_30_queries_vi.json
TEST ?? supabase/tests/fixtures/real_h264_aac_faststart.mp4
TEST ?? supabase/tests/fixtures/real_h264_aac_tailmoov.mp4
TEST M supabase/tests/edge/identity_gateway_access_test.ts
```

**Chặn trước commit**. Kiểm tra `git diff --no-index --check` phát hiện dòng trống cuối file trong `specs/006-video-ai/{contracts/q5-review.md,contracts/video-db.md,plan.md,spec.md}` và `supabase/tests/database/run_local_pg_11c.ps1`. `git diff --check` hiện không xét các file untracked. Xin duyệt xử lý định dạng riêng trước khi stage, sau đó kiểm lại index. Không tự sửa tài liệu đã duyệt.

Chỉ sau duyệt tích hợp. Đối chiếu với danh sách được Lead duyệt độc lập. Một commit nguyên tử cho thay đổi liên quan nhau. Không stage bằng wildcard. Dừng nếu remote tiến lên, nhánh remote cùng tên đã phân kỳ, phát hiện file lạ, nội dung khác review, lỗi whitespace, marker xung đột hoặc bí mật. Không reset/clean, không tự rebase hoặc force-push.

```powershell
git fetch origin
if ((git branch --show-current) -cne 'feat/backend-video-api' -or
    (git rev-parse HEAD) -ne '07c86aa216e7f15405fe7415dfae44a53e6b98aa' -or
    (git rev-parse origin/main) -ne (git rev-parse HEAD) -or
    (git diff --cached --name-only)) { throw 'Git baseline' }
if (git branch -r --list origin/feat/backend-video-api) { throw 'Review remote feature ref before proceeding' }
$book = 'docs/plans/SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md'
$rc = @(Get-Content -Encoding utf8 $book | ForEach-Object {
  if ($_ -match '^(SRC|SQL|TEST|SPEC|DOC) (M|\?\?|NEW) (\S+)$') { $Matches[3] }
})
$actual = @(git diff --name-only HEAD) + @(git ls-files --others --exclude-standard)
if ($rc.Count -ne 48 -or (Compare-Object $rc $actual -CaseSensitive)) { throw 'RC paths' }
git --literal-pathspecs add -- $rc
git diff --cached --check
git diff --cached --stat
if (Compare-Object $rc @(git diff --cached --name-only) -CaseSensitive) { throw 'Index' }
# Sau review index và duyệt commit
git commit -m "feat(backend): complete video commerce and grounded shopping AI with acceptance evidence"
git rev-parse HEAD
# Chỉ sau duyệt push, rồi mở PR review riêng vào main
git push -u origin HEAD:refs/heads/feat/backend-video-api
```

Ghi SHA RC đã duyệt và kết quả review. Merge cần quyết định riêng. Nếu phải lùi, dùng PR revert đã duyệt, không thay lịch sử, không coi revert Git là rollback DB. Các cổng sau dùng checkout RC sạch riêng với `core.autocrlf=false` và SHA đã chốt, không dùng worktree hiện tại.

## Manifest migration · G2–G3

Đọc tệp SQL thực tế. SHA-256 cột gốc tính trên byte Windows hiện tại, cột LF dùng cho checkout phát hành. #6–14 có CRLF trong working tree và LF trong Git. #15 hiện là LF chưa theo dõi. Không sửa SQL để khớp hash.

| # | File | SHA-256 gốc | SHA-256 LF của RC | Phụ thuộc và thay đổi |
|---:|---|---|---|---|
| 6 | 20261201215500_foundation_rls.sql | 5C474054714FF121DAF31366DA9075518D93C2154ECE3D6A222CABE8B159EC62 | 081989A313573A1BEC357417EB479C4D48E0375D845B0CA40C3DF1278C520A25 | #5 · 16 bảng RLS thuộc app_owner, chưa có policy/hàm · thêm 16 barrier runtime và writer |
| 7 | 20261204150000_public_catalog_read.sql | C8C5CE95AE1F88253AB622BA568702CFCD7AC4E534FFFB5BEF684494DAC24159 | 727B029DF1A8A6C7871DBD62A0255A016E3D222EC4777A6B1CD41547B0984720 | #6 · app_catalog_reader, view public_catalog_products, đọc categories theo Guest |
| 8 | 20261211140000_buyer_cart_rls.sql | 18F086F94C53AAE456C143825BB784ED9723FD8D6F9A0FB3652733A52C493B64 | F2AF2845B97C34B8A4A7912B3D8836CBF94634E9DF652CFFE1124B891AE6F2D3 | #7 · Cart, bỏ barrier categories, 3 hàm runtime |
| 9 | 20261211150000_buyer_addresses_rls.sql | 58585257D5CB5F7C98F1ADE4BBC1F1DDA858FE3CB7622901A54F827F38EAAC33 | CB5287BD717596513D6CE990AC9A186DECADE366B378D601E2888DDC9EA5CF3A | #8 · Addresses, thêm 3 hàm, tổng 6 |
| 10 | 20261211160000_buyer_checkout_rls.sql | D3354CEAD79F58CFE32AC231217C89AFBED9273722A8FF0A3A5D9AE5A0B2D150 | FA7B7214436691FBAADF7EDBC9F2F385DC9791E72C9E0A682C096F94D85851DB | #9 · Checkout, thêm 4 hàm, tổng 10 |
| 11 | 20261211170000_orders_management_rls.sql | 755F2899FADAE9C063AD365F81AAD50FD154474948F4763CF10E0764BC3672DC | 13894EE35497B8B3D9CC7C91170D1805654F3E78B9C39A242C9FD97AD5423F5F | #10 · Orders Buyer/Seller, thêm 7 hàm, tổng 17 |
| 12 | 20261211180000_identity_shop_rls.sql | 4D7274C4B2BA15BB6031BFE7BDA9500E0A61638EFD21A3CDC3F2F0D0199A5BEA | 081B6FD831895DDCAB77810FA71F49B8B6E5BFAE5CCB403D0B6A20BAB32C564A | #11 · Identity và view public_catalog_shops, tổng 20 |
| 13 | 20261211190000_admin_governance_rls.sql | E76ED754C4F684B13F992561F5B9E52C581E09354C106F4B9BA5966850B45964 | 20C643B36DFE8EB65855DF8E33BC7DF528FE00A22E5E0287C3D201C4209DB8C1 | #12 · app_role_reader, admin, audit, tổng 26 |
| 14 | 20261211200000_seller_catalog_storage_rls.sql | 2DEA98453877CC604C212BDF21305B76BD31170F2984008B44038E32F4868ACD | 39F55A7749EADF1E154C6053A0160FB848E9E84764B275540F05FE33318A5544 | #13 · trigger bảo vệ moderation, ảnh và sản phẩm, tổng 32 |
| 15 | 20261218120000_video_ai_rls.sql | 8B2AC70C63FC21E66E26489ED77F882FC1F1F27C841A8D7E1AB242999DB98F6E | 8B2AC70C63FC21E66E26489ED77F882FC1F1F27C841A8D7E1AB242999DB98F6E | #14 · trigger videos, video_products, 7 Seller + 3 Guest, tổng 42 |

Đối chiếu byte thực của RC với cột LF và cả 5 hash nền đã ghim tại T010. Dừng nếu khác, không tự chuẩn hóa đầu vào khi kiểm. Mốc 15 file không cho phép version chen giữa.

```powershell
if (!$approvedSha -or (git rev-parse HEAD) -cne $approvedSha -or
    (git status --porcelain --untracked-files=all)) { throw 'RC' }
$files = @(Get-ChildItem supabase/migrations -File -Filter '*.sql' | Sort-Object Name)
$approvedText = @'
20261128180238_foundation_schema_roles.sql AFFA2A0F44F4DA892FA2E20AA20C167A29197804033DD8540F5937F9E0CDF34C
20261129150817_foundation_identity.sql 979A8CDB55B78A12AA92DC5DF7CC83BCBCDFE57ABF9FECB1913B80C49E8189F4
20261129152232_foundation_catalog.sql 02A7F7E656E78C6CB2F754D1359F899379515D46802E509F0C5B3F679C9044D7
20261129153024_foundation_orders.sql 38E23005D14222C4AE30FD0E537558ADEE42035B55E62525AE8C1D5FE0F53568
20261129153925_foundation_media_audit.sql 7E5F1AF3F08DC63E0B892D3CA96C5121F3F4C87004DB7842BC8B6AED74B31468
20261201215500_foundation_rls.sql 081989A313573A1BEC357417EB479C4D48E0375D845B0CA40C3DF1278C520A25
20261204150000_public_catalog_read.sql 727B029DF1A8A6C7871DBD62A0255A016E3D222EC4777A6B1CD41547B0984720
20261211140000_buyer_cart_rls.sql F2AF2845B97C34B8A4A7912B3D8836CBF94634E9DF652CFFE1124B891AE6F2D3
20261211150000_buyer_addresses_rls.sql CB5287BD717596513D6CE990AC9A186DECADE366B378D601E2888DDC9EA5CF3A
20261211160000_buyer_checkout_rls.sql FA7B7214436691FBAADF7EDBC9F2F385DC9791E72C9E0A682C096F94D85851DB
20261211170000_orders_management_rls.sql 13894EE35497B8B3D9CC7C91170D1805654F3E78B9C39A242C9FD97AD5423F5F
20261211180000_identity_shop_rls.sql 081B6FD831895DDCAB77810FA71F49B8B6E5BFAE5CCB403D0B6A20BAB32C564A
20261211190000_admin_governance_rls.sql 20C643B36DFE8EB65855DF8E33BC7DF528FE00A22E5E0287C3D201C4209DB8C1
20261211200000_seller_catalog_storage_rls.sql 39F55A7749EADF1E154C6053A0160FB848E9E84764B275540F05FE33318A5544
20261218120000_video_ai_rls.sql 8B2AC70C63FC21E66E26489ED77F882FC1F1F27C841A8D7E1AB242999DB98F6E
'@
$approved = $approvedText.Trim() -split '\r?\n'
$seen = @($files | ForEach-Object { $_.Name + ' ' + (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash })
if ($files.Count -ne 15 -or ($seen -join '|') -cne ($approved -join '|')) { throw 'Migration manifest' }
```

## G2 · Backup và chứng minh khôi phục

**Chưa sẵn sàng.** Cần Lead duyệt R1/R2 theo T011, người giữ bản sao, quyền đọc toàn bộ app và journal, mốc ngừng ghi, nơi lưu mã hóa và bản thứ hai, retention, RPO/RTO và đích diễn tập riêng. Không đoán quyền từ login. Không dùng tài khoản runtime để dump. Giữ nguyên mọi fixture. Chỉ mở kết nối sau duyệt. Người vận hành cấp `$pass`, `$cert`, `$vault` là đường dẫn tuyệt đối ngoài repo. Dùng passfile chỉ một dòng đúng Test, CA đã ghim T010 và ACL chỉ cho operator. `$vault` là volume mã hóa không đồng bộ, đã khóa ACL. Không dùng Downloads, thư mục repo hay TEMP.

### Kết nối quản trị riêng cho G2/G3

Dùng phiên sạch, đã chạy khối kiểm manifest và công cụ. Xác minh lại hash CA, passfile ACL, executor, TLS, cửa sổ bảo trì và snapshot khi được phép. Dừng nếu có ghi đồng thời kể cả Auth, tài khoản không đọc đủ hàng, có dấu hiệu sửa fixture hay schema lạ. Không in dữ liệu Auth. Lưu đầu ra nhạy cảm chỉ trong vùng bảo mật.

```powershell
if ($ref -cne 'fflaqgakytndxbmrhlkt' -or !(Test-Path -LiteralPath $pass -PathType Leaf) -or
    (Get-FileHash -LiteralPath $cert).Hash -ne '700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7') { throw 'Target/CA' }
Get-ChildItem Env:PG* | ForEach-Object { Remove-Item -LiteralPath ('Env:' + $_.Name) }
Remove-Item Env:SUPABASE_YES -ErrorAction SilentlyContinue
$env:PGPASSFILE=$pass
$env:PGSSLROOTCERT=$cert
$env:PGSSLMODE='verify-full'
$env:PGGSSENCMODE='disable'
$env:PGCONNECT_TIMEOUT='5'
$testHost="db.$ref.supabase.co"
$dbArgs=@('-w','-h',$testHost,'-p','5432','-U','postgres','-d','postgres')
$psql=Join-Path $bin 'psql.exe'
$pgRestore=Join-Path $bin 'pg_restore.exe'
function Read-TestCatalog([string]$sql) {
  & $psql @dbArgs -X -qAt -v ON_ERROR_STOP=1 -c "BEGIN READ ONLY; SET LOCAL statement_timeout='15s'; $sql; ROLLBACK;"
}
Read-TestCatalog "SELECT current_database(),session_user,current_user,ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()"
$journal='SELECT version FROM supabase_migrations.schema_migrations ORDER BY version'
function Assert-TestJournal([int]$count) {
  $actualVersions=@(Read-TestCatalog $journal)
  $expectedVersions=@($files[0..($count-1)] | ForEach-Object { $_.Name.Split('_')[0] })
  if (($actualVersions -join ',') -cne ($expectedVersions -join ',')) { throw 'Journal drift' }
}
Assert-TestJournal 5
Read-TestCatalog "SELECT rolname,rolcanlogin,rolsuper,rolbypassrls,rolcreaterole FROM pg_roles WHERE rolname LIKE 'app_%' OR rolname=current_user ORDER BY 1"
Read-TestCatalog "SELECT count(*),count(*) FILTER (WHERE relrowsecurity),count(*) FILTER (WHERE relowner='app_owner'::regrole) FROM pg_class WHERE relnamespace='app'::regnamespace AND relkind='r'"
```

Kỳ vọng login và role hiệu dụng `postgres`, TLS bật, 16/16/16. Đối chiếu fingerprint bằng đúng truy vấn `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY` ở [T010, phần sau T005](../testing/backend-foundation-t010-hosted-readiness.md) có `AS snapshot_sha256`. Lưu nguyên truy vấn đã review vào `$fixtureCheck` ngoài repo. Chạy `& $psql @dbArgs -X -v ON_ERROR_STOP=1 -f $fixtureCheck` trước dump, sau dump và sau G3. Mốc T010 là categories/products 0/0, profiles/roles/shops/approved/audit 5/7/2/2/2. Nếu khác dữ liệu hiện tại, dừng để xác nhận, không ghi đè. Kiểm thêm mapping Auth, trạng thái xác nhận và toàn bộ số hàng 16 bảng. Không dùng lại script pre-seed T010 hoặc probe DML trên baseline này.

### Artifact trước migration

```powershell
$backup=Join-Path $vault ('smartshop-test-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $backup | Out-Null
$sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
icacls.exe $backup /inheritance:r /grant:r ("*"+$sid+':(OI)(CI)F')
icacls.exe $backup
# Dừng nếu ACL không đúng hoặc volume chưa mã hóa
$archive=Join-Path $backup 'app-journal.dump'
& (Join-Path $bin 'pg_dump.exe') @dbArgs -Fc --schema=app --schema=supabase_migrations --lock-wait-timeout=5s --file=$archive
& $pgRestore --list $archive | Set-Content -Encoding utf8 (Join-Path $backup 'toc.txt')
& $pgRestore --exit-on-error --file=NUL $archive
$ids=Join-Path $backup 'fixture-ids.csv'
& $psql @dbArgs -X -qAt -v ON_ERROR_STOP=1 -o $ids -c 'COPY (SELECT u.id FROM auth.users u JOIN app.profiles p ON p.id=u.id ORDER BY u.id) TO STDOUT WITH CSV'
if (@(Get-Content -LiteralPath $ids).Count -ne 5) { throw 'Auth fixture drift' }
$roleSql=@'
SELECT rolname,rolcanlogin,rolinherit,rolsuper,rolbypassrls,rolcreatedb,rolcreaterole,rolreplication
FROM pg_roles WHERE rolname IN ('app_runtime','app_writer','app_owner','app_catalog_reader','app_role_reader') ORDER BY 1;
SELECT roleid::regrole,member::regrole,admin_option,inherit_option,set_option FROM pg_auth_members
WHERE roleid IN (SELECT oid FROM pg_roles WHERE rolname LIKE 'app_%')
   OR member IN (SELECT oid FROM pg_roles WHERE rolname LIKE 'app_%') ORDER BY 1,2;
'@
& $psql @dbArgs -X -qAt -v ON_ERROR_STOP=1 -o (Join-Path $backup 'roles.txt') -c $roleSql
Read-TestCatalog $journal | Set-Content (Join-Path $backup 'versions.txt')
$inventorySql=@'
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT format('SELECT %L, count(*) FROM %I.%I',relname,'app',relname)
FROM pg_class WHERE relnamespace='app'::regnamespace AND relkind='r'
ORDER BY relname COLLATE "C"
\gexec
ROLLBACK;
'@
$inventorySql | & $psql @dbArgs -X -qAt -v ON_ERROR_STOP=1 -o (Join-Path $backup 'rows.txt') -f -
$hashes=Get-ChildItem -LiteralPath $backup -File | Get-FileHash -Algorithm SHA256
$hashes | Select-Object Hash,@{n='File';e={Split-Path -Leaf $_.Path}} |
  Export-Csv -NoTypeInformation -Path (Join-Path $backup 'SHA256.csv')
```

Duy trì ngừng ghi suốt lúc lấy artifact phụ vì các kết nối khác snapshot. Lưu hash manifest đã ký/duyệt ở kho độc lập với bản sao, mã hóa cả khi chuyển và lúc lưu. Kiểm danh sách TOC đủ schema, dữ liệu của 16 bảng, ràng buộc, owner, ACL/default ACL, RLS và journal. Không bỏ qua lỗi quyền, cảnh báo thiếu dependency hay thiếu hàng. Archive logic không chứa role cluster, mật khẩu, cấu hình nền tảng, Auth đầy đủ, session, secret Edge, object Storage hoặc PITR. File UUID chỉ để dựng FK giả cục bộ. Không dump toàn bộ auth.users, không ghi trực tiếp Auth Hosted. Cần đường khôi phục Auth được duyệt và phương án bảo toàn hoặc ánh xạ UUID riêng nếu mất project. Không tuyên bố T011 Hosted PASS bằng diễn tập này.

### Phục hồi xác minh tại local, phiên PowerShell riêng

Không kế thừa biến PG Hosted. Dùng máy cách ly, ổ mã hóa, PG17, scratch mới, không trùng cổng. `$backup` là bản sao đã đối chiếu manifest với kho độc lập. Nạp lại schema từ đúng #1–5, chỉ nạp dữ liệu app vào đó. Giữ bản gốc ACL/DDL và history để đối chiếu, không ghi journal giả. Không sử dụng runner 11C vì runner dựng đủ 15 migration và fixture khác.

```powershell
Get-ChildItem Env:PG* | ForEach-Object { Remove-Item -LiteralPath ('Env:' + $_.Name) }
foreach ($entry in Import-Csv (Join-Path $backup 'SHA256.csv')) {
  if ($entry.File -ne (Split-Path -Leaf $entry.File) -or
      (Get-FileHash -LiteralPath (Join-Path $backup $entry.File)).Hash -ne $entry.Hash) { throw 'Integrity' }
}
$archive=Join-Path $backup 'app-journal.dump'
$data=Join-Path $vault ('restore-'+[guid]::NewGuid().ToString('N'))
$port=55473
$localArgs=@('-h','127.0.0.1','-p',"$port",'-U','postgres','-d','postgres')
$localPsql=Join-Path $bin 'psql.exe'
$env:PGPASSFILE=$localOnlyPassfile  # đường dẫn riêng cho 127.0.0.1, đúng cổng và mật khẩu nhập ở initdb
$ctl=Join-Path $bin 'pg_ctl.exe'
& (Join-Path $bin 'initdb.exe') -D $data -U postgres -E UTF8 --locale=C -A scram-sha-256 -W
& $ctl -D $data -l "$data/restore.log" -o "-h 127.0.0.1 -p $port" -w start
try {
  $serverDir=& $localPsql @localArgs -X -At -c 'SHOW data_directory'
  if ((Resolve-Path $serverDir).Path -ne (Resolve-Path $data).Path) { throw 'Scratch mismatch' }
  & $localPsql @localArgs -X -v ON_ERROR_STOP=1 -c 'CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN; CREATE ROLE authenticator NOLOGIN; CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);'
  Get-Content -LiteralPath (Join-Path $backup 'fixture-ids.csv') |
    & $localPsql @localArgs -X -v ON_ERROR_STOP=1 -c '\copy auth.users(id) FROM STDIN WITH CSV'
  foreach ($file in $files[0..4]) {
    & $localPsql @localArgs -X -v ON_ERROR_STOP=1 -1 -f $file.FullName
  }
  & (Join-Path $bin 'pg_restore.exe') @localArgs --exit-on-error --single-transaction --data-only --schema=app $archive
  # Khai báo lại $inventorySql từ khối chỉ đọc ở trên, không chạy lệnh Hosted
  $restoredRows=@($inventorySql | & $localPsql @localArgs -X -qAt -v ON_ERROR_STOP=1 -f -)
  if ($restoredRows.Count -ne 16 -or (Compare-Object (Get-Content (Join-Path $backup 'rows.txt')) $restoredRows)) { throw 'Row counts' }
  & $localPsql @localArgs -X -v ON_ERROR_STOP=1 -f $fixtureCheck
  & $localPsql @localArgs -X -At -c 'SELECT count(*) FROM app.profiles p LEFT JOIN auth.users u ON u.id=p.id WHERE u.id IS NULL'
} finally { & $ctl -D $data -m fast -w stop }
```

Trong phiên local, chỉ dùng phần khai báo công cụ, manifest file RC và biến đường dẫn được duyệt. Dùng passfile loopback riêng được bảo vệ cho psql và pg_restore sau khi initdb, không dùng passfile Test. Đối chiếu toàn bộ số hàng, fingerprint T010, ownership, default ACL, membership, FK mồ côi = 0, RLS 16/16, so history lưu riêng với 5 version Git. Lưu RPO/RTO đo được và xác nhận bản sao thứ hai đọc được. Cách ly hoặc hủy scratch theo retention đã duyệt. Lỗi thì niêm phong artifact, dừng G3, không phục hồi lên nguồn. Nếu không có phương án phục hồi đáp ứng yêu cầu Lead thì vẫn NO-GO.

## G3 · Áp dụng #6–15 sau duyệt riêng

Trước khi ghi, yêu cầu G1–2 đạt, chỉ một executor, ngừng các writer, không có migration song song, CLI 3.4.0 đã kiểm, kết nối direct Test như G2, RC sạch, journal đúng 5/5 và schema chưa lệch. Dùng SQL chỉ đọc kiểm `pg_has_role(current_user,'app_owner','SET')`, quyền CREATEROLE, quyền quản trị membership app_writer và role được tạo, INSERT journal, không có role reader trùng. #6 đòi 16 bảng RLS, không policy, hàm hay grant dữ liệu ngoài baseline. Không tự cấp quyền để vượt guard. Cần duyệt Hosted rõ ràng cho #15 dù Q5 local đạt.

Đọc tĩnh cả 10 file cho thấy mỗi file cần một transaction với `SET LOCAL ROLE`, DO kiểm baseline và đổi quyền theo thứ tự. Không thấy điều khiển transaction cấp ngoài hoặc DDL buộc chạy ngoài transaction. #7 và #13 tạo role. #8–15 thiết lập rồi thu hẹp hoặc thu hồi membership. Mọi file trả về `SET LOCAL ROLE NONE` trước khi kết thúc, một số còn GRANT/REVOKE dưới login gốc. Phải xác minh quyền tiếp tục GRANT sau khi #11 REVOKE. Không suy từ local superuser ra quyền Hosted.

```powershell
Assert-TestJournal 5
$ca=[uri]::EscapeDataString($cert.Replace('\','/'))
$target="postgresql://postgres@db.fflaqgakytndxbmrhlkt.supabase.co:5432/postgres?sslmode=verify-full&sslrootcert=$ca"
& $cli --workdir "$root" migration up "--remote=$target"
Assert-TestJournal 15
Read-TestCatalog "SELECT count(*) FROM pg_proc WHERE pronamespace='app'::regnamespace AND has_function_privilege('app_runtime',oid,'EXECUTE')"
Read-TestCatalog "SELECT count(*) FILTER (WHERE 'app_runtime'::regrole=ANY(polroles)),count(*) FILTER (WHERE 'app_writer'::regrole=ANY(polroles)) FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid WHERE c.relnamespace='app'::regnamespace AND polname='t013_pending_verified_context'"
Read-TestCatalog "SELECT count(*) FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid WHERE c.relnamespace='app'::regnamespace AND a.attnum>0 AND NOT a.attisdropped AND has_column_privilege('app_runtime',c.oid,a.attnum,'SELECT')"
Read-TestCatalog "SELECT count(*) FROM pg_class WHERE relnamespace='app'::regnamespace AND relkind='r' AND (has_table_privilege('app_runtime',oid,'INSERT,UPDATE,DELETE,TRUNCATE') OR has_any_column_privilege('app_runtime',oid,'INSERT,UPDATE'))"
& $psql @dbArgs -X -v ON_ERROR_STOP=1 -f $fixtureCheck
```

Đối chiếu version và hash trước khi mở prompt. Chỉ xác nhận đúng danh sách #6–15 trên Test, không Vault, seed hoặc đích khác. CLI 3.4.0 quản lý journal theo từng file như [T010](../testing/backend-foundation-t010-hosted-readiness.md). `psql -1 -f` không tự ghi journal, chỉ dùng khi dựng lại schema cách ly. Không trộn hai đường chạy. Không dùng `--include-all`, `migration repair`, `db reset` hoặc sửa history thủ công. Sau chạy, yêu cầu 15 version theo thứ tự, 42 EXECUTE đúng chữ ký, barrier 15/0, SELECT 15 cột, DML 0, RLS và ownership 16/16, role runtime không membership, trigger moderation/video đúng, schema app vẫn ngoài Data API. So sánh danh sách hàm và ACL với [Q5](../../supabase/tests/database/video_ai_q5_acl_test.sql) bằng truy vấn catalog chỉ đọc. Không chạy nguyên script fixture trên Hosted.

**Hỏng một phần**. Không bảo đảm nguyên tử giữa 10 file. Mất kết nối, timeout, 42501, sai checksum, journal, grants hoặc fixture đều dừng, giữ đóng traffic và dừng seed/deploy. Ghi version, thời gian, SQLSTATE, SHA và trạng thái đã lọc. Dùng `Read-TestCatalog $journal` và catalog để xác định commit cuối, không đoán từ exit code. Nếu #6–k đã commit thì chúng còn hiệu lực. Đối chiếu diff role, policy, owner và object của k và k+1. Chỉ sau điều tra và duyệt mới, nếu journal là tiền tố khớp schema, thay `Assert-TestJournal 5` bằng số k đã duyệt, kiểm lại hash và chỉ xác nhận k+1–15 trong prompt. Nếu lệch hoặc trạng thái chưa rõ, không retry. Chọn bản sửa tiến có review riêng hoặc khôi phục sang đích cách ly, đối chiếu mapping, quyền, history, dữ liệu phát sinh và duyệt chuyển đích. Không chạy down SQL tự soạn, không xóa role/bảng, không restore đè nguồn.

## G4 · Runtime và secrets

Chỉ sau G3, phê duyệt xoay/cấp thông tin xác thực, xác nhận người giữ khóa và cách quay lui. Đối chiếu [gateway.ts](../../supabase/functions/_shared/gateway.ts), [auth.ts](../../supabase/functions/_shared/auth.ts), [db.ts](../../supabase/functions/_shared/db.ts) và [quy định secrets](https://supabase.com/docs/guides/functions/secrets). Checklist tên, không chứa giá trị.

| Nguồn | Tên | Kiểm soát |
|---|---|---|
| Nền tảng cấp | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Cả hai adapter Storage cần URL và service key. Giữ nội bộ để ký, đọc và kiểm tra media. Không dùng làm DB runtime. Kiểm tính sẵn có của legacy key, không tự bật lại. |
| Nền tảng, không dùng thay runtime | `SUPABASE_DB_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_PUBLISHABLE_KEYS`, `SUPABASE_SECRET_KEYS` | Không dùng DSN đặc quyền hay anon JWT thay publishable key. Các map JSON số nhiều không được gateway đọc. |
| Chặn private | `SUPABASE_PUBLISHABLE_KEY` | Tên số ít được đọc trực tiếp, bắt buộc khớp định dạng publishable trong createAuthVerifier. Prefix SUPABASE_ dành riêng, không set bằng custom secrets. |
| Tự cấp | `SMARTSHOP_DB_URL` | Bắt buộc đặt rõ cho cả hai entrypoint, tránh fallback vào URL mặc định của nền tảng. |
| Tự cấp | `SMARTSHOP_CURSOR_SECRET`, `SMARTSHOP_QUOTE_SECRET`, `SMARTSHOP_IMAGE_TOKEN_SECRET` | Cursor dùng chung cả hai, hai khóa sau cho private. Tách ba khóa ngẫu nhiên có entropy cao, mỗi khóa tối thiểu 32 ký tự sau trim. Image có fallback quote trong mã, không dựa vào đó khi triển khai. |
| Tự cấp | `SMARTSHOP_ALLOWED_ORIGINS`, `SMARTSHOP_PROJECT_REF`, `SMARTSHOP_MEDIA_BUCKET` | CSV origin chính xác của Web đã duyệt, không wildcard. Ref tùy chọn phải trùng Test, nếu bỏ sẽ trích từ URL. Bucket tùy chọn có mặc định theo G5. |
| Tự cấp | `SMARTSHOP_REDIS_REST_URL`, `SMARTSHOP_REDIS_REST_TOKEN`, `SMARTSHOP_REDIS_KEY_PREFIX` | HTTPS Test, quyền EVAL, namespace Test riêng, mã nối thêm ref. Thiếu URL/token dẫn đến 503 trên ba scope. Không chạy lại Q3. |
| Tự cấp | `SMARTSHOP_GEMINI_API_KEY`, `SMARTSHOP_GEMINI_MODEL`, `SMARTSHOP_GEMINI_BASE_URL` | Giữ model đã nghiệm thu, URL override tùy chọn nên bỏ. Thiếu key/model thì AI đóng an toàn. Không đưa cờ benchmark lên Edge. Không cấp quyền gọi thật trong cổng này. |

**Chặn cần quyết định.** Tài liệu 11B ghi publishable key là khuyến nghị nhưng loader truyền chuỗi rỗng khi thiếu và auth từ chối, entrypoint cache handler 503. Xác nhận nền tảng thực sự cấp tên số ít bằng kiểm tra hiện diện đã duyệt. Nếu chỉ có [map số nhiều](https://supabase.com/docs/guides/functions/secrets), dừng và xin thay đổi loader riêng có review và kiểm thử. Không tự thêm tên biến hoặc dùng service key thế chỗ.

Kết nối quản trị G2 riêng. Chỉ sau duyệt thay mật khẩu, mở `& $psql @dbArgs -X -v ON_ERROR_STOP=1` và chạy tương tác, không đặt password trong SQL hoặc command line.

```text
SET password_encryption = 'scram-sha-256';
\password app_runtime
\q
```

Runtime dùng Supavisor transaction host của Test, 6543, username dạng `app_runtime.<ref>`, database postgres. Encode password trong URI bằng kho bí mật. Không query/fragment. Driver TLS xác minh chứng chỉ, `prepare:false`, `max:1`, `max_pipeline:1`. Xác nhận qua phiên pooler riêng với passfile runtime, CA đúng host và verify-full, không in DSN.

```powershell
# Phiên con với PGSSLMODE=verify-full, PGSSLROOTCERT và PGPASSFILE riêng cho pooler Test
& $psql -X -w -h $approvedTestPooler -p 6543 -U "app_runtime.$ref" -d postgres -v ON_ERROR_STOP=1 -c "BEGIN READ ONLY; SELECT current_user,session_user,current_setting('row_security'),rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user; ROLLBACK;"
```

Kỳ vọng app_runtime cả hai, on, false, false. Dừng khi chain TLS, identity, isolation hoặc quyền sai. Cấp các tên custom qua Dashboard Test → Edge Functions → Secrets, từng giá trị từ vault, không đưa vào argv. Chỉ nếu Lead duyệt tệp tạm ngoài Git có ACL và mã hóa, dùng `& $cli --workdir $root secrets set "--remote=$ref" --env-file $approvedEphemeralFile`. Kiểm tên trong Dashboard, không hiển thị giá trị. Secret theo project ảnh hưởng function đang chạy. Khi lỗi, ngừng traffic, phối hợp phục hồi phiên bản trước trong vault hoặc xoay đồng bộ theo phê duyệt. Chữ ký cũ có thể mất hiệu lực, handler cache có thể cần rollout mới.

## G5 · Bucket private

Yêu cầu G4 đạt, phê duyệt tạo bucket và quyền quản trị Storage riêng, không nới policy. Kiểm Test, giới hạn project và baseline 0. Dùng Dashboard Test → Storage → New bucket hoặc lệnh SDK dưới đây trong công cụ quản trị có sẵn đã xác nhận trỏ đúng Test. Không ghi SQL trực tiếp vào storage.buckets. `admin` là client quản trị đã duyệt trong bộ nhớ, không phải client Web/Mobile.

```js
const { error } = await admin.storage.createBucket("smartshop-media", {
  public: false,
  fileSizeLimit: 50000000,
  allowedMimeTypes: ["image/jpeg", "image/png", "video/mp4"]
})
if (error) throw new Error("Stop: bucket creation")
```

```powershell
Read-TestCatalog "SELECT id,public,file_size_limit,allowed_mime_types FROM storage.buckets WHERE id='smartshop-media'"
Read-TestCatalog "SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND roles && ARRAY['public','anon','authenticated']::name[]"
```

Kỳ vọng một bucket private đúng 50.000.000 byte, đúng ba MIME, 0 policy trực tiếp cho client. Ảnh tối đa 5.000.000 byte ở API, MP4 H.264/AAC tối đa 60 giây. Chỉ ký theo object sau kiểm tra quyền, không overwrite, phiên nghiệp vụ 30 phút, URL đọc 300 giây. Sai cấu hình hoặc bucket đã có thì dừng, không upsert hoặc xóa bucket. Giữ private, cô lập object và xin duyệt khắc phục.

## G6 · Hai Edge Functions

Điều kiện G1–5, quyền triển khai riêng, token quản trị tối thiểu do operator cấp an toàn, lưu version và bundle trước đó nếu có. Xác nhận Data API chỉ public/graphql_public, không expose app. `supabase/config.jsonc` có project_id local, không dùng chọn đích. Kiểm resolution import `postgres` và `@supabase/supabase-js` từ `supabase/functions/deno.json` và lock đã duyệt. Dừng nếu CLI không bundle được hoặc cần thêm file cấu hình.

**C1 · 13C.2 đã duyệt cục bộ.** Theo [API §2.1](../api/API-DESIGN-v1.0.md), [001](../../specs/001-backend-foundation/contracts/api-v1.md) và [003](../../specs/003-identity-gateway/contracts/identity-gateway-v1.md), kiểm tra config của RC và lệnh bên dưới trước khi xin duyệt triển khai riêng. Chỉ public được dùng `--no-verify-jwt`. Sau triển khai phải xác minh cờ hiệu lực public false, private true và kiểm tra G8. Dừng nếu lệch, không tắt xác thực để xử lý lỗi.

```powershell
& $cli --workdir $root functions deploy api-v1-public "--remote=$ref" --use-api --no-verify-jwt --import-map supabase/functions/deno.json
# Đối chiếu ref, SHA, trạng thái và quyền trước function tiếp theo
& $cli --workdir $root functions deploy api-v1-private "--remote=$ref" --use-api --import-map supabase/functions/deno.json
& $cli --workdir $root functions list "--remote=$ref"
```

Ghi phiên bản active và cờ JWT cho đúng 2 tên. Không prune, không deploy tất cả. Hai lần deploy không nguyên tử. Nếu lần hai lỗi thì chặn client, xin duyệt redeploy bundle trước từ SHA đã ghim với cấu hình tương thích DB. Không có version cũ thì cô lập endpoint và xin quyết định. Redeploy không lùi migration, policy, dữ liệu hoặc secrets.

## G7 · Seed danh mục

**Chặn vì chưa có artifact được duyệt.** Yêu cầu G6, phê duyệt dữ liệu giả, SQL, hash, executor, shop/owner, ảnh thật và đường dẫn private, số hàng mong đợi và phương án gỡ theo ID. `supabase/seed.sql` và `bootstrap.ts` thuộc fixture T010, không replay. Không dùng fixture T019 hoặc access test. Khi có file SQL riêng được review, không chứa lệnh transaction, meta-command hoặc thao tác ngoài phạm vi, chạy trên kết nối direct Test đã xác nhận. Không cấp quyền mới.

```powershell
Assert-TestJournal 15
if (!$approvedSeedHash -or (Get-FileHash -LiteralPath $approvedSeed).Hash -ne $approvedSeedHash) { throw 'Seed' }
& $psql @dbArgs -X -w -v ON_ERROR_STOP=1 --single-transaction -f $approvedSeed
Read-TestCatalog 'SELECT (SELECT count(*) FROM app.categories),(SELECT count(*) FROM app.products),(SELECT count(*) FROM app.product_images)'
& $psql @dbArgs -X -v ON_ERROR_STOP=1 -f $fixtureCheck
```

SQL phải tự kiểm precondition, kiểm số hàng trước commit, không đụng identity/seller/audit, không phá FK. Sau seed chỉ so hash identity và số đếm fixture, danh mục theo manifest mới. Không công khai sản phẩm thiếu ảnh hợp lệ. Nếu cần upload ảnh để seed, xin phép ghi object riêng trước, không lấy quyền từ G9. Lỗi sau commit cần bù theo ID đã duyệt và kiểm object mồ côi. Không truncate hay xóa rộng.

## G8 · Hosted smoke và bảo mật

Chỉ sau G7 và phê duyệt Hosted smoke Test với tài khoản tổng hợp. Không gọi endpoint AI, checkout, cấp upload hoặc route phát sinh Redis trong smoke này. Dùng PowerShell 7, chỉ in mã trả về. `$publishable`, `$sellerJwt` và `$buyerJwt` do operator lấy từ phiên Test trong bộ nhớ, không đưa giá trị vào history. Không thử GET /me tự động vì có thể tạo profile.

```powershell
$edge="https://$ref.supabase.co/functions/v1"
$pub="$edge/api-v1-public"
$priv="$edge/api-v1-private"
function Confirm-EdgeStatus([string]$uri,[int]$expected,[string]$jwt='') {
  if (!$uri.StartsWith("$edge/")) { throw 'Target' }
  $h=@{apikey=$publishable}
  if ($jwt) { $h.Authorization="Bearer $jwt" }
  $r=Invoke-WebRequest -Uri $uri -Headers $h -MaximumRedirection 0 -SkipHttpErrorCheck
  if ($r.StatusCode -ne $expected) { throw "HTTP $($r.StatusCode)" }
  $r.StatusCode
}
Confirm-EdgeStatus "$pub/categories" 200
Confirm-EdgeStatus "$pub/products" 200
Confirm-EdgeStatus "$pub/videos/feed" 200
Confirm-EdgeStatus "$priv/seller/videos" 401
Confirm-EdgeStatus "$priv/seller/videos" 401 'invalid'
Confirm-EdgeStatus "$priv/seller/videos" 403 $buyerJwt
Confirm-EdgeStatus "$priv/seller/videos" 200 $sellerJwt
```

Đối chiếu thêm mã lỗi API, request ID, cache, origin Web đúng/sai, quyền chéo shop và kết quả public với seed theo [ma trận truy cập](../testing/backend-foundation-access-matrix.md). Ghi riêng T016 khi đủ bằng chứng. 5xx, sai quyền, sai body hoặc lộ dữ liệu thì ngừng rollout, cô lập traffic và xử lý theo G4–6. Không suy PASS toàn bộ 38 tuyến từ smoke.

## G9 · Supabase Storage thật

Yêu cầu G8, tài khoản Seller Test có sản phẩm active, tệp thật và quota, quyền ghi object, metadata, dọn theo ID và gọi Redis riêng. Thiếu bất kỳ quyền nào thì dừng. Dùng [quy trình TUS của Member A](../testing/video-ai-platform.md) trong client đã review. Các lệnh sau dùng chung phiên G8, file và product ID đã duyệt. Không log response body, header hay URL ký.

```powershell
$headers=@{apikey=$publishable;Authorization="Bearer $sellerJwt"}
function Invoke-SellerMedia([string]$method,[string]$suffix,[hashtable]$body) {
  Invoke-RestMethod -Method $method -Uri "$priv/seller/videos$suffix" -Headers $headers -MaximumRedirection 0 -ContentType 'application/json' -Body ($body | ConvertTo-Json -Compress)
}
$grant=(Invoke-SellerMedia POST '/upload-session' @{content_type='video/mp4';size_bytes=(Get-Item -LiteralPath $media).Length}).data
$videoId=[guid]$grant.video_id
# Dừng tại đây cho đến khi hoàn tất bước TUS bên dưới
$ready=(Invoke-SellerMedia POST '' @{video_id=$videoId}).data
if ($ready.upload_status -ne 'ready') { throw 'Media verification' }
$published=(Invoke-SellerMedia PATCH "/$videoId" @{product_ids=@($productId);is_public=$true}).data
$play=(Invoke-RestMethod -Uri "$pub/videos/$videoId/playback" -Headers @{apikey=$publishable} -MaximumRedirection 0).data
if (([uri]$play.url).Scheme -ne 'https' -or ([uri]$play.url).Host -ne "$ref.supabase.co") { throw 'Signed host' }
$part=Invoke-WebRequest -Uri $play.url -Headers @{Range='bytes=0-1023'} -MaximumRedirection 0
if ($part.StatusCode -ne 206 -or $part.RawContentLength -ne 1024) { throw 'Range' }
```

Trao đổi TUS giữa V1 và V2, chỉ trên origin Storage Test đã xác nhận. Tách bucketName và objectName từ query của grant, URL-decode một lần rồi base64 UTF-8 từng giá trị metadata. Không sửa đích, không chuyển bearer của người dùng sang URL ký.

```http
POST /storage/v1/upload/resumable
Tus-Resumable: 1.0.0
Upload-Length: <file bytes>
Upload-Metadata: bucketName <base64>,objectName <base64>,contentType <base64>
x-signature: <in-memory grant>
x-upsert: false

HEAD <validated Location>
Tus-Resumable: 1.0.0
x-signature: <same grant>

PATCH <validated Location>
Tus-Resumable: 1.0.0
Upload-Offset: <confirmed offset>
Content-Type: application/offset+octet-stream
x-signature: <same grant>

<next 6 MiB chunk or final remainder>
```

Dùng Location trả về sau 201, kiểm offset sau gián đoạn, PATCH 204 đến đủ byte. Đối chiếu Content-Range, ETag, tua, từ chối đổi path/ghi đè, đọc private trực tiếp, sai MIME, phiên 30 phút và signed playback 300 giây. Kiểm ảnh riêng qua `POST /seller/products/{id}/image-upload-session` JPEG/PNG và hạn 5 MB. Chưa có script E2E Hosted tự động. Nếu CDN đổi host, lỗi scope, verifier hoặc Range thì dừng, giữ private, xin duyệt ẩn và dọn đúng ID. Xóa metadata không thu hồi tức thì URL đã ký hay tự xóa object.

## G10 · Member A Web/Mobile

Sau G9 và phê duyệt tích hợp riêng trên checkout của Member A. Giao mapping API §2.1, apikey công khai, Bearer qua phiên riêng, CORS, CSRF và refresh token. Không đưa secret backend ra client. Chỉ khi có dependencies sẵn và ref Test đã kiểm, Member A chạy `npm.cmd --prefix apps/web run dev`. Kiểm proxy bằng `(Invoke-WebRequest -Uri "$approvedWebOrigin/api/v1/products" -MaximumRedirection 0).StatusCode` sau khi xác nhận origin Web được duyệt. Checkout này chỉ có apps/web. Yêu cầu Member A cung cấp SHA và lệnh Expo chính xác. Nếu checkout Expo đã ghim và có dependencies, chạy `npx.cmd --offline expo start --android` tại root mobile. Không cài tự động. Kiểm cùng seed và ID giữa client, trạng thái chờ/rỗng/lỗi, đăng nhập và phát. Thiếu mapping, sai môi trường hoặc lỗi quyền thì dừng và quay lại cấu hình client trước. Không thay contract backend.

## G11 · T023 và quyết định phát hành

Chỉ sau G10, có thiết bị, mạng, tải, mẫu, tài khoản và kế hoạch đo được phê duyệt. Member A mở đúng build Web/Android của G10, ghi SHA, thiết bị, tốc độ mạng, số mẫu và kết quả đã lọc vào [phiếu platform](../testing/video-ai-platform.md). Nếu dùng iOS, chạy `npx --offline expo start --ios` trên máy macOS tương thích có simulator và checkout đã duyệt. Ghi riêng build, smoke và luồng thật. Lệnh khởi động không phải nghiệm thu. Dùng telemetry client cho mốc yêu cầu phát → frame đầu, tách ký link và seek. Đo thời gian server danh sách/chi tiết loại mạng client. Sau khi có bộ số đo đã duyệt, tính riêng từng nền tảng và loại phép đo.

```powershell
function Measure-P95Ms([double[]]$samples) {
  if (!$samples.Count) { throw 'Missing samples' }
  $sorted=@($samples | Sort-Object)
  $sorted[[int][math]::Ceiling(0.95*$sorted.Count)-1]
}
Measure-P95Ms $listMs
Measure-P95Ms $detailMs
Measure-P95Ms $firstFrameMs
```

Theo [SC2 và SC4](../../specs/006-video-ai/spec.md), P95 danh sách và chi tiết <1.000 ms, frame đầu <3.000 ms, 100% ca biên quota/lỗi/thử lại đúng, so Web và Android, iOS ghi riêng. Không thay số liệu bằng P95 T019 hoặc chỉ tính ca thành công mà bỏ lỗi. Thiếu mẫu, sai quyền hoặc vượt ngưỡng thì giữ T023 mở, dừng phát hành và cô lập build lỗi. Không tự rollback dữ liệu. Lead quyết định GO riêng khi có đủ bằng chứng.

## Phụ lục 13C.1 · Đề xuất để duyệt, chưa thực thi

### A1/A2 · G2 và T011

Dùng bộ PostgreSQL 17.12 đã xác minh tại `D:\PostgreSQL\bin`. Kiểm tra chỉ đọc 13C.1 trả False cho đường dẫn đề xuất trong LOCALAPPDATA. Chưa xác minh mã hóa, ACL hoặc bản thứ hai. Không suy quyền từ ACL passfile. Lead chỉ định một người vận hành và một người kiểm chứng biên bản đã lọc. Chọn hai kho ngoài Git, TEMP và thư mục đồng bộ, trên hai thiết bị độc lập. Bản thứ hai ngoại tuyến, mã hóa riêng, khóa khôi phục cất tách biệt. Chỉ operator có quyền truy cập dữ liệu, tắt kế thừa, không có ACE cho nhóm rộng. Dừng nếu quyền sở hữu, liên kết thư mục hoặc trạng thái đồng bộ chưa rõ.

Lệnh chỉ đọc cho operator trên từng máy sau khi có kho. Chạy từng dòng trong cùng Windows PowerShell, dùng ổ cục bộ đã duyệt. Đối chiếu SID, chủ sở hữu, mọi ACE và thuộc tính đường dẫn cha. Yêu cầu FullyEncrypted, 100%, ProtectionStatus On. Nếu thiếu quyền đọc, nhờ quản trị viên xác nhận, không tự thay đổi cấu hình.

~~~powershell
$vault = Read-Host 'Đường dẫn tuyệt đối của kho đã duyệt'; if ($vault -notmatch '^[A-Za-z]:[\\/]' -or !(Test-Path -LiteralPath $vault -PathType Container)) { throw 'Kho chưa sẵn sàng' }; [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
Get-BitLockerVolume -MountPoint ([IO.Path]::GetPathRoot($vault)) -ErrorAction Stop | Select-Object MountPoint,VolumeStatus,EncryptionPercentage,ProtectionStatus,EncryptionMethod
$a = Get-Acl -LiteralPath $vault -ErrorAction Stop; $a | Select-Object Owner,AreAccessRulesProtected; $a.Access | Select-Object IdentityReference,FileSystemRights,AccessControlType,IsInherited,InheritanceFlags,PropagationFlags
$d = Get-Item -LiteralPath $vault -Force -ErrorAction Stop; while ($d) { $d | Select-Object FullName,Attributes,LinkType; $d = $d.Parent }
~~~

**Đề nghị R1.** RPO tối đa 24 giờ khi Test có ghi, thêm snapshot ngay trước từng đợt thay đổi với mục tiêu mất 0 giao dịch đã xác nhận trong cửa sổ đóng ghi. RTO 4 giờ từ lúc tuyên bố sự cố đến nghiệm thu ứng dụng trên đích có sẵn. Giữ 7 bản ngày và bản trước phát hành 14 ngày hoặc đến khi nghiệm thu nếu muộn hơn. Sau duyệt hủy cả hai bản hết hạn bằng quy trình xóa an toàn theo thiết bị hoặc hủy khóa riêng của bản đó, ghi biên bản. Không xóa khóa dùng chung.

Đóng ghi ứng dụng, Auth, tác vụ nền và thay đổi schema. Đối chiếu đúng Test, TLS, login đọc đủ, journal #1–5, 16 bảng và fixture theo G2. Dùng cùng snapshot nhất quán cho app và bằng chứng journal theo G2. Nếu có ghi chen vào thì dừng. Manifest bảo mật gồm UTC, ref, SHA, phiên bản công cụ, danh sách đối tượng, số dòng, dấu vân tay fixture, chính sách UUID, kích thước và SHA-256 từng tệp. Giữ hash manifest độc lập. Xác minh cả hai bản trước khi mở ghi và trước khi phục hồi. Lệnh đối chiếu từng tệp với manifest đã xác thực sau khi được phép có bản sao:

~~~powershell
$file = Read-Host 'Tệp cần kiểm'; $expected = Read-Host 'SHA-256 đã duyệt'; if ($expected -notmatch '^[0-9a-f]{64}$' -or (Get-FileHash -LiteralPath $file -Algorithm SHA256 -ErrorAction Stop).Hash -ne $expected) { throw 'Sai SHA-256' }
~~~

**R2–R4.** Duyệt ref Hosted cách ly khác cả nguồn và dự án tích hợp, quota, phí, TLS và phiên bản. Theo [T011](../../supabase/tests/database/restore.md), dựng #1–5 đúng hash, tái lập role và Auth giả giữ UUID, dừng nếu cần ánh xạ chưa duyệt. Nạp dữ liệu app đúng thứ tự FK. Đối chiếu journal với migration đã dựng, không chép đè lịch sử. So số dòng, hash, 5 UUID, ownership, seller, audit, FK/CHECK/UNIQUE, RLS 16/16, ACL và ca từ chối. Chỉ chạy probe ghi có rollback sau duyệt riêng. Đạt khi không có sai lệch, không tác động nguồn và đo được RPO/RTO trong ngưỡng. Diễn tập local không đóng T011 Hosted.

Bản logic không phục hồi đầy đủ Auth, mật khẩu, phiên, role và bí mật cluster, byte Storage, secrets Edge hoặc cấu hình nền tảng. Cần quy trình riêng cho tái đăng nhập, cấp lại bí mật, sao chép object và cấu hình. Không giả định có backup quản lý hay PITR trên Test. [Giới hạn backup Supabase](https://supabase.com/docs/guides/platform/backups).

Ước tính cho fixture nhỏ khi đã có quyền và đích sẵn sàng, 30–60 phút sao lưu và xác minh, 1–3 giờ diễn tập. Nếu mỗi bộ chiếm S, dành ít nhất 9S mỗi kho cho 7 bản ngày, 1 bản phát hành và 1 bản tạm, cộng thêm S mỗi bản giữ lâu. Dự kiến 0 chi phí tăng thêm nếu đã có thiết bị và slot miễn phí, nếu thiếu phải báo giá và duyệt trước. Chưa đo dung lượng hay thời gian thật.

### D2 · G1 trước phát hành

Bằng chứng cũ 15/15 trong Git, 1/15 trên đĩa Windows. Chỉ chạy sau khi Lead duyệt SHA cuối, đường dẫn mới ngoài repo và quyền tạo bản sao riêng. Dùng Windows PowerShell từ gốc nguồn, từng dòng cùng phiên, dừng ngay khi lỗi. Lấy 15 dòng chuẩn từ khối approvedText G1 đã duyệt ở trên tại nguồn tin cậy, không lấy từ bản sao cần kiểm. Không đổi cấu hình Git dùng chung.

~~~powershell
$ErrorActionPreference = 'Stop'; $src = (Get-Location).Path; $sha = Read-Host 'SHA phát hành đã duyệt'; $rc = Read-Host 'Thư mục RC tuyệt đối chưa tồn tại'; if ($sha -cnotmatch '^[0-9a-f]{40}$' -or $rc -notmatch '^[a-zA-Z]:[\\/]' -or (Test-Path -LiteralPath $rc) -or [IO.Path]::GetFullPath($rc).StartsWith(($src + '\'),[StringComparison]::OrdinalIgnoreCase)) { throw 'SHA hoặc đường dẫn RC' }
$manifest = @(Get-Content -LiteralPath 'docs/plans/SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md' | Where-Object { $_ -cmatch '^[0-9]{14}_[a-z0-9_]+\.sql [0-9A-F]{64}$' }); if ($manifest.Count -ne 15) { throw 'Manifest G1' }
git clone --no-local --no-checkout -- $src $rc; if ($LASTEXITCODE) { throw 'Clone RC' }
git -C $rc -c core.autocrlf=false -c core.eol=lf checkout --detach $sha; if ($LASTEXITCODE) { throw 'Checkout RC' }
$head = git -C $rc rev-parse HEAD; if ($LASTEXITCODE -or $head -cne $sha) { throw 'HEAD' }; $dirty = git -C $rc status --porcelain --untracked-files=all; if ($LASTEXITCODE -or $dirty) { throw 'RC chưa sạch' }
$files = @(Get-ChildItem -LiteralPath (Join-Path $rc 'supabase\migrations') -File -Force -Filter '*.sql' | Sort-Object Name); $actual = @($files | ForEach-Object { $_.Name + ' ' + (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash }); if ($files.Count -ne 15 -or ($actual -join '|') -cne ($manifest -join '|')) { throw 'Sai tên, thứ tự hoặc byte migration' }
$cli = Read-Host 'Đường dẫn tuyệt đối supabase.exe'; $pin = Read-Host 'SHA-256 binary đã duyệt độc lập'; if ($pin -notmatch '^[a-f0-9]{64}$' -or (Get-FileHash -LiteralPath $cli -Algorithm SHA256).Hash -ne $pin) { throw 'Sai binary CLI' }; $v = & $cli --version; if ($LASTEXITCODE -or "$v".Trim() -cne '3.4.0') { throw 'Sai phiên bản CLI' }
~~~

Cần pin SHA-256 của chính binary đúng kiến trúc từ [bản phát hành CLI 3.4.0](https://github.com/supabase/cli/releases/tag/v3.4.0). Nếu chỉ công bố hash gói nén, người kiểm chứng độc lập phải kiểm gói trước, giải nén riêng, tính và duyệt hash binary trước lệnh cuối. Thiếu pin thì dừng. Không chuẩn hóa byte khi kiểm, không sửa SQL hoặc manifest để vượt cổng.

### D3 · G7 chỉ là đề xuất

Sau G6, yêu cầu Lead duyệt nguồn dữ liệu giả do nhóm cung cấp, tên, slug duy nhất, mô tả, thuộc tính JSON object, giá VND nguyên dương, tồn nguyên dương, mốc UTC, shop hiện hữu và chủ shop có hồ sơ Seller approved còn hiệu lực. Không tự gán shop hoặc danh tính. Chốt các UUID đề xuất sau khi kiểm không trùng:

| Đối tượng | UUID đề xuất | Kết quả |
| --- | --- | --- |
| app.categories | 13c10000-0000-4000-8000-000000000001 | 1 dòng, tên khác rỗng, slug chữ thường không dấu và số ngăn bằng gạch nối, is_active |
| app.products | 13c10000-0000-4000-8000-000000000002 | 1 dòng thuộc shop và danh mục trên, tên khác rỗng, active, moderation_hidden_at NULL |
| app.product_images | 13c10000-0000-4000-8000-000000000003 | 1 dòng thuộc sản phẩm trên, position 0 |

Chỉ dùng ảnh nhóm sở hữu hoặc có giấy phép cho phép lưu và hiển thị. Lưu bằng chứng nguồn, tác giả, giấy phép, MIME thực, kích thước, SHA-256 và đường dẫn duy nhất trong smartshop-media riêng tư theo mẫu `shops/<shop_uuid>/products/13c10000-0000-4000-8000-000000000002/<object_uuid>.jpg` hoặc .png. Chốt UUID object và phần mở rộng sau duyệt ảnh. Cần duyệt ghi riêng và xác minh object trước khi công khai.

Sau khi duyệt dữ liệu mới soạn SQL riêng, chốt byte LF, SHA-256 SQL và manifest gồm các giá trị cố định, quyền ảnh, hash ảnh, số dòng trước/sau, executor và kế hoạch gỡ. Duyệt hash manifest độc lập. Sau duyệt thực thi riêng, theo G7 dùng direct Test, journal 15, psql -X -w -v ON_ERROR_STOP=1 --single-transaction. Không cấp quyền runtime. Kiểm fingerprint fixture trước và sau. Chỉ thêm khi cả ba dòng chưa có, tạo sản phẩm draft, gắn ảnh rồi chuyển active trong cùng giao dịch. Nếu đã khớp hoàn toàn thì không ghi, lệch một phần, xung đột ID/slug/path, sai số đếm hoặc phát sinh audit thì rollback. Không replay bootstrap, T010, T019 hay fixture kiểm thử.

G8 kiểm Guest thấy đúng danh mục, sản phẩm còn hàng và ảnh hợp lệ, đối chiếu không đổi identity, seller, shop, audit. Khi gỡ phải duyệt riêng, kiểm lại hash và tham chiếu mới, dừng nếu dữ liệu đã đổi. Chỉ gỡ dòng do lần chạy tạo theo ID ảnh, sản phẩm, danh mục theo thứ tự đó, sau đó gỡ đúng object đã tạo nếu không còn tham chiếu và kiểm tra mồ côi. Không xóa theo prefix.

### C1 · Đã duyệt cục bộ, chờ nghiệm thu Hosted

Quyết định 13C.2 của Project Lead và nhóm thay thế đề xuất 13C.1. Đã đồng bộ 003, config, hướng dẫn video-ai và G6 theo API §2.1 và 001 BF-SR-02. Chưa triển khai.

[Relay Supabase](https://supabase.com/docs/guides/functions/auth-headers) hỗ trợ HS256 và khóa bất đối xứng nhưng API key có thể qua relay. Giữ getClaims, kiểm claims, quyền nghiệp vụ từ DB, role runtime và RLS. Trên Test cần xác minh khóa ký thực, Guest 200, chỉ API key hoặc JWT thiếu, sai cú pháp, giả, hết hạn, sai dự án đều 401 trước DB nghiệp vụ, Buyer vào Seller 403, Seller hợp lệ 200, chặn chéo shop. Kiểm [OPTIONS](https://supabase.com/docs/guides/functions/cors) không JWT, origin được phép và bị chặn, header CORS cả khi lỗi. Phân biệt 401 relay trước handler với JSON Edge UNAUTHENTICATED, kiểm chuẩn hóa phía client theo API, request_id, X-Request-Id và cache khi áp dụng. Chưa có bằng chứng Hosted.

## Ước lượng và bàn giao

Ước lượng công sức tuần tự sau khi đủ công cụ, quyền và đầu vào, không phải SLA. G1 30–60 phút, G2 60–120 phút, G3 30–60 phút, G4–6 45–90 phút, G7–8 30–60 phút, G9 60–120 phút, G10–11 2–4 giờ. Tổng 6 giờ 15 phút đến 12 giờ 30 phút. Riêng cửa sổ G3–8 khoảng 1 giờ 45 phút đến 3 giờ 30 phút. Chưa tính thời gian chờ duyệt, xử lý JWT, bổ sung công cụ, sửa lỗi hoặc đích recovery. Chưa có RTO đo thực tế. Không hứa kịp freeze bằng cách bỏ cổng.

Ưu tiên tiếp theo là Lead quyết định JWT và publishable key, chỉ định người giữ bản sao, duyệt công cụ và review danh sách RC. Không dùng tài liệu này làm quyền thực thi. P1 007/008 chưa được phê duyệt.
