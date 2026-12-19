# SmartShop AI — Backend Member B State & Handoff

> Nguồn trạng thái ngắn gọn cho phiên Antigravity mới (không thay thế tài liệu Approved trong `docs/` và `specs/`). Cập nhật sau mỗi sprint.

<a id="sprint-13c4"></a>

## Sprint 13C.4 · Ngoại lệ có điều kiện đã duyệt, Hosted NO-GO

Project Lead và nhóm duyệt thay điều kiện snapshot bảo vệ, bản thứ hai, retention, diễn tập snapshot và đo RPO/RTO tại G2 bằng bằng chứng T010 cùng quy trình tái tạo đã kiểm chứng. Chỉ một đợt #6–15 của smartshop-ai-migration-test (`fflaqgakytndxbmrhlkt`), chỉ khi xác nhận toàn bộ dữ liệu là fixture tái lập được. Chấp nhận rủi ro mất trạng thái ngoài fixture và ánh xạ lại UUID Auth. Nếu phát hiện dữ liệu khác, dừng, không vận dụng ngoại lệ. Không áp dụng cho người dùng thật, Development, Production hay đợt sau. Không miễn các cổng khác, không cho phép kết nối hoặc ghi. T011 Hosted vẫn NOT VERIFIED.

**A2 chưa đạt.** Ghim nguồn tại `90afaedb0b5374679f07f0a304f4f21a9f2d8a26`, gồm năm migration đầu trong manifest G1, `supabase/seed.sql`, `supabase/tests/fixtures/bootstrap.ts`, T005 và [bằng chứng T010](../testing/backend-foundation-t010-hosted-readiness.md#L390). Nguồn tạo năm tài khoản giả theo vai trò, hai chủ shop và hai quyết định duyệt có audit. Giữ ánh xạ Auth ở kho riêng. Trên đích trống đã duyệt, dựng #1–5, xác minh schema, tạo Auth giả, lập manifest đích cùng ánh xạ mới rồi mới nạp fixture theo T010 sau duyệt riêng. Kiểm 16 bảng, FK, ACL/RLS, quan hệ và số đếm. Nếu UUID hoặc thời điểm thay đổi, đối chiếu theo tên fixture và khóa nghiệp vụ, lập fingerprint đích mới, không ép hash trùng nguồn. Không chạy bootstrap trên nguồn. T010 ghi hai slot đã dùng, chưa xác nhận slot hoặc ref cách ly mới. Bộ local T006 chỉ là ứng viên, chưa chứng minh đích sẵn sàng. Dừng G2 đến khi có đích, kết quả kiểm và nghiệm thu quy trình.

### Lệnh A2 chỉ đọc chờ Lead duyệt

Chạy từng dòng trong cùng phiên PowerShell riêng tại gốc repo sạch bằng ADMIN. Đóng ghi cả Auth và ứng dụng khi kiểm cuối, xác nhận đúng ref trong Dashboard và tệp T010 đã bảo vệ. Không bật trace, không nhập bí mật. Dừng ngay khi lỗi. Dòng cuối chỉ chạy báo cáo chỉ đọc T010 có chứa T005, tuyệt đối không chạy schema_constraints_test.sql. Không có lệnh sao lưu hay ghi DB.

~~~powershell
$ErrorActionPreference='Stop'; $d=Read-Host 'Thư mục bảo vệ T010 (đường dẫn tuyệt đối)'; if ($d -notmatch '^[A-Za-z]:[\\/]') {throw 'Đường dẫn'}; $ca=Join-Path $d 'supabase-root-2021.crt'; $pass=Join-Path $d 'seed-test.pgpass'; $ids=Join-Path $d 'fixture-ids.json'; $psql='D:\PostgreSQL\bin\psql.exe'; $server='db.fflaqgakytndxbmrhlkt.supabase.co'; if ((Get-FileHash -LiteralPath $ca -Algorithm SHA256).Hash -ne '700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7') {throw 'CA'}
$me=[Security.Principal.WindowsIdentity]::GetCurrent().User; if ($me -ne [Security.Principal.NTAccount]::new($env:COMPUTERNAME,'ADMIN').Translate([Security.Principal.SecurityIdentifier])) {throw 'Operator'}; foreach($f in @($pass,$ids)) { $a=Get-Acl -LiteralPath $f; $r=@($a.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])); if (($a.GetOwner([Security.Principal.SecurityIdentifier]) -ne $me) -or !$r.Count -or @($r | Where-Object {$_.IdentityReference -ne $me}).Count -or ((Get-Item -LiteralPath $f -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {throw 'ACL'} }; $lines=@([IO.File]::ReadAllLines($pass)); if($lines.Count -ne 1 -or !$lines[0].StartsWith($server+':5432:postgres:postgres:',[StringComparison]::Ordinal)){throw 'Passfile'}; $lines=$null
$pin='90afaedb0b5374679f07f0a304f4f21a9f2d8a26'; $doc=@(git show ($pin+':docs/testing/backend-foundation-t010-hosted-readiness.md')); if($LASTEXITCODE -or $doc[392] -notmatch '^BEGIN ISOLATION' -or $doc[410] -notmatch 'AS snapshot_sha256;' -or $doc[411] -ne 'ROLLBACK;'){throw 'T010'}; git diff --exit-code --quiet $pin -- supabase/tests/database/t010_postdeploy_readonly.sql supabase/tests/database/schema_test.sql; if($LASTEXITCODE){throw 'T005'}
$m=Get-Content -LiteralPath $ids -Raw | ConvertFrom-Json; $names=@('admin','buyer_a','buyer_b','seller_a','seller_b'); $u=@($names | ForEach-Object {[guid]::ParseExact($m.$_,'D').ToString('D')}); if(@($u | Sort-Object -Unique).Count -ne 5 -or $u -contains [guid]::Empty.ToString()){throw 'UUID'}; $pairs=(0..4 | ForEach-Object {"('"+$u[$_]+"'::uuid,'t010-"+$names[$_].Replace('_','-')+"')"}) -join ','
Get-ChildItem Env:PG* | ForEach-Object {Remove-Item -LiteralPath ('Env:'+$_.Name)}; $env:PGPASSFILE=$pass; $env:PGSSLROOTCERT=$ca; $env:PGSSLMODE='verify-full'; $env:PGGSSENCMODE='disable'; $env:PGCONNECT_TIMEOUT='5'; $env:PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=15000 -c lock_timeout=3000'; $db=@('-X','-w','-qAt','-v','ON_ERROR_STOP=1','-h',$server,'-p','5432','-U','postgres','-d','postgres')
$gate="SELECT current_setting('transaction_read_only')='on' AND session_user='postgres' AND current_user=session_user AND current_database()='postgres' AND inet_server_port()=5432 AND (SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AND (SELECT string_agg(version,',' ORDER BY version) FROM supabase_migrations.schema_migrations)='20261128180238,20261129150817,20261129152232,20261129153024,20261129153925' AND (SELECT count(*)=16 AND bool_and(relrowsecurity AND relowner='app_owner'::regrole) FROM pg_class WHERE relnamespace='app'::regnamespace AND relkind IN ('r','p'));"
$auth="WITH f(id,n) AS (VALUES $pairs) SELECT (SELECT count(*) FROM auth.users)=5 AND (SELECT count(*) FROM auth.users a JOIN f USING(id) JOIN app.profiles p USING(id) WHERE a.email=f.n||'@example.test' AND a.email_confirmed_at IS NOT NULL AND a.deleted_at IS NULL)=5 AND (SELECT count(*) FROM app.shops s JOIN f ON f.id=s.owner_id JOIN app.seller_applications x ON x.customer_id=s.owner_id JOIN app.user_roles r ON r.user_id=s.owner_id AND r.role='seller' WHERE f.n IN ('t010-seller-a','t010-seller-b') AND x.status='approved' AND x.reviewed_by=(SELECT id FROM f WHERE n='t010-admin'))=2 AND (SELECT count(*) FROM app.seller_applications)=2;"
$empty="SELECT NOT EXISTS (SELECT FROM app.addresses UNION ALL SELECT FROM app.carts UNION ALL SELECT FROM app.cart_items UNION ALL SELECT FROM app.checkout_requests UNION ALL SELECT FROM app.orders UNION ALL SELECT FROM app.order_items UNION ALL SELECT FROM app.product_images UNION ALL SELECT FROM app.videos UNION ALL SELECT FROM app.video_products UNION ALL SELECT FROM storage.objects) AND NOT EXISTS (SELECT FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind IN ('r','p','m','f'));"
$sql=($doc[392..395]+@($gate,$auth,$empty)+$doc[396..411]) -join ' '; $out=@($sql | & $psql @db -f - 2>$null); if($LASTEXITCODE -or ($out -join '/') -cne 't/t/t/0|0|5|7|2|2|2|e13a87e2707312117c1e322795806cbaa311a2d46365e6242dce695d50a89e4a'){throw 'Dừng A2, không in dữ liệu'}; 'A2: TLS, journal, UUID, quan hệ, số đếm và hash khớp'
& $psql @db -f supabase/tests/database/t010_postdeploy_readonly.sql; if($LASTEXITCODE){throw 'T005/T010'}
~~~

Đọc cả báo cáo cuối. Yêu cầu journal PASS 5/5, T005 16/16, 0 lỗi, app_owner, RLS 16/16, đúng quyền baseline, không policy ngoài dự kiến, không grant mặc định ngoài owner. Kiểm Data API, không có schema nghiệp vụ bổ sung, Auth ngoài fixture hay object cần giữ. SQL kiểm 16 bảng app, Auth, storage.objects và chặn bảng public bất thường, không chứng minh nguồn gốc mọi dữ liệu nền tảng. Nếu không đủ quyền hoặc chưa rõ nguồn gốc, giữ BLOCKED. Đóng phiên sau kiểm tra.

### D2 · Chỉ đóng gói sau phê duyệt

Dùng SHA của commit chứa mục này khi đã xác nhận trùng upstream. CLI Windows x64 3.4.0 có SHA-256 `8A8C5C9F630881AC2DC943236E3AA905D7336BD0E4ED3A978BAD08D3DEF8C7AA`. SHA-512 của gói cache trùng lock và [metadata npm](https://registry.npmjs.org/@supabase%2fcli-windows-x64/3.4.0), byte binary khớp thành viên package/bin/supabase.exe. Chưa có chữ ký độc lập của nhà phát hành. Không dùng byte CRLF hiện tại để triển khai. Xin duyệt xuất riêng 15 blob Git vào thư mục đóng gói trống, không tạo checkout. Chỉ sử dụng sau khi kiểm lại hash, ghim CLI và duyệt đúng đường dẫn đầu vào G3.

~~~powershell
$ErrorActionPreference='Stop'; $rc=Read-Host 'SHA checkpoint đã đối chiếu remote'; if($rc -cnotmatch '^[0-9a-f]{40}$' -or (git rev-parse HEAD) -cne $rc -or (git status --porcelain --untracked-files=all)){throw 'RC'}; $rows=@(git show ($rc+':docs/plans/SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md') | Where-Object {$_ -cmatch '^[0-9]{14}_[a-z0-9_]+\.sql [0-9A-F]{64}$'}); $files=@(git ls-tree -r --name-only $rc -- supabase/migrations | Where-Object {$_ -match '\.sql$'}); if($rows.Count -ne 15 -or $files.Count -ne 15){throw 'Manifest'}
$dest=Read-Host 'Thư mục đóng gói trống đã duyệt ngoài repo'; if($dest -notmatch '^[a-zA-Z]:[\\/]' -or !(Test-Path -LiteralPath $dest -PathType Container) -or (Get-ChildItem -LiteralPath $dest -Force) -or (Get-Item -LiteralPath $dest).FullName.StartsWith((Get-Location).Path,[StringComparison]::OrdinalIgnoreCase)){throw 'Đích'}; for($i=0;$i -lt 15;$i++){ $name,$hash=$rows[$i].Split(' '); if($files[$i] -cne ('supabase/migrations/'+$name)){throw 'Tên hoặc thứ tự'}; $file=Join-Path $dest $name; $pi=[Diagnostics.ProcessStartInfo]::new('git',('cat-file blob '+$rc+':'+$files[$i])); $pi.UseShellExecute=$false; $pi.RedirectStandardOutput=$true; $stream=[IO.File]::Open($file,'CreateNew','Write','None'); try{$proc=[Diagnostics.Process]::Start($pi); $proc.StandardOutput.BaseStream.CopyTo($stream); $proc.WaitForExit()}finally{$stream.Dispose()}; if($proc.ExitCode -ne 0 -or (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -cne $hash){throw 'Sai byte RC'} }; if(@(Get-ChildItem -LiteralPath $dest -Force).Count -ne 15){throw 'Sai số tệp'}
~~~

### D3 · Đề xuất G7 chưa thực thi

Đề nghị dùng cặp seller_a và T010 Shop A từ seed đã nghiệm thu. Sau G3 kiểm lại chủ sở hữu, quyền Seller, approved và đúng một shop. Dùng ba UUID cố định trong [phụ lục 13C.1](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md#L536). Đề xuất dữ liệu giả do nhóm duyệt gồm danh mục “Dụng cụ học tập”, slug `t010-dung-cu-hoc-tap`, sản phẩm “Sổ tay thử nghiệm”, 25000 VND, tồn 10, thuộc tính JSON rỗng, không bị ẩn, một ảnh JPEG vị trí 0 do nhóm tự chụp và xác nhận quyền. Chưa có ảnh được duyệt. Chốt UUID object, MIME, SHA-256 và đường dẫn private theo phụ lục trước upload. Kiểm ID, slug, đường dẫn, vị trí và hash trước khi ghi. Chỉ thêm khi cả bộ vắng, khớp hoàn toàn thì không ghi, lệch một phần phải dừng. Theo G7 tạo draft, gắn ảnh rồi active trong một giao dịch được duyệt. Đối chiếu tăng 1/1/1, Guest thấy sản phẩm còn hàng và ảnh, fingerprint identity/seller/shop/audit không đổi. Dọn sau duyệt theo đúng ID ảnh, sản phẩm, danh mục và object do lần chạy tạo, dừng nếu có tham chiếu hoặc thay đổi.

**P0** giữ toàn bộ lộ trình 13C–17. B chuẩn bị dữ liệu tái lập độc lập với G7, so sánh độ phổ biến, TF-IDF với độ tương đồng cosine, SVD và mô hình lai, lưu mô hình và số liệu đo độc lập, tích hợp backend cùng Research Lab trên Web/Mobile. Chưa triển khai ML. Ước tính 19–37 giờ theo giả định 13C.3, chưa gồm chờ duyệt, tìm đích, dữ liệu thiếu, sửa lỗi và xét phát hành.


<a id="sprint-13c3-min"></a>

## Sprint 13C.3 · Phương án tối thiểu cho Test, chờ duyệt

Lead hoãn Google Drive và loại việc cài công cụ mã hóa, bật BitLocker hoặc sửa bảo mật hệ thống khỏi phiên này. Các lệnh tạo kho bên dưới chỉ là lịch sử. Chưa miễn G2, chưa cho phép tạo dump rõ, kết nối hoặc ghi Hosted. Không có commit checkpoint mới hay quyền ghi Git. Giữ 11 tệp sửa trên feat/fullstack-integration tại 90afaedb0b5374679f07f0a304f4f21a9f2d8a26.

### Phân biệt tái tạo demo và phục hồi dữ liệu

- [Hiến chương](../../.specify/memory/constitution.md#L111), [NFR-015](../SRS-SmartShop-AI-v1.1.md#L139), [thiết kế DB](../database/DATABASE-DESIGN-v1.0.md#L947) và [BF-AC-01](../../specs/001-backend-foundation/spec.md#L123) yêu cầu hướng dẫn và thử phục hồi DB/seed, kiểm bảng, ràng buộc và fixture. Không bắt buộc lưu dump rõ. [T010](../testing/backend-foundation-recovery.md) đã ghi dựng từ trắng trên Test, journal 5/5, 16/16 bảng và phục hồi fixture sang DB khác cùng cụm local. Chỉ dùng bằng chứng trong phạm vi đó.
- [T011](../../specs/001-backend-foundation/tasks.md#L26) vẫn NOT VERIFIED. [Runbook phục hồi](../../supabase/tests/database/restore.md) phân biệt dựng mới và khôi phục snapshot trên Cloud cách ly. [G2–G3](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md#L169) hiện yêu cầu bản sao bảo vệ, bản thứ hai kiểm được, diễn tập và G1–2 đạt trước #6–15. Nếu giữ nguyên, dùng snapshot nhất quán được mã hóa ngay khi lưu, kiểm hash, bản độc lập và diễn tập theo G2, rồi nghiệm thu T011 riêng. Chưa đủ điều kiện. Không có bằng chứng hiện tại về backup quản lý hoặc PITR.

**Một quyết định đề nghị Lead và nhóm duyệt, chưa có hiệu lực.** Chỉ cho một đợt #6–15 trên smartshop-ai-migration-test có toàn dữ liệu giả tái tạo được, cho phép thay điều kiện snapshot, bản thứ hai, retention, diễn tập snapshot và đo RPO/RTO của A2/G2 bằng bằng chứng T010 và kiểm chứng khả năng dựng lại dưới đây. Cho phép xét G3 sau khi G1 và điều kiện thay thế đạt, giữ T011 mở. Chấp nhận mất trạng thái ngoài bộ fixture nếu có sự cố và khả năng đổi UUID Auth theo ánh xạ đã duyệt. Không cam kết phục hồi theo thời điểm, RPO 24 giờ hay RTO 4 giờ. Không áp dụng cho dữ liệu thật, môi trường khác hoặc đợt sau. Không miễn bảo mật, đóng ghi hay quyền thực thi từng bước. Nếu không duyệt, G3 tiếp tục bị chặn.

### Trình tự thực hiện sau từng phê duyệt

1. A2 (30–60 phút kiểm tra, chưa gồm diễn tập Cloud). Ghim SHA của #1–5, supabase/seed.sql, supabase/tests/fixtures/bootstrap.ts và truy vấn kiểm T010. Chỉ lưu hash, số đếm, quan hệ và hướng dẫn đã lọc. Xác nhận đích dựng lại khả dụng, quyền và quota. Xin duyệt riêng preflight chỉ đọc đúng Test, TLS verify-full, khóa ghi cả Auth và ứng dụng trước lần kiểm cuối. So journal, T005, 16 bảng, 5 Auth, owner/shop, hai hồ sơ seller approved, hai audit và fingerprint T010. Kiểm toàn bộ bảng còn lại, object và phụ thuộc UUID. Dừng nếu có dữ liệu không tái tạo được, lệch baseline, thiếu đích hoặc chưa duyệt ánh xạ. Nếu sự cố, cô lập nguồn, xin duyệt đích trống riêng, dựng #1–5, tạo Auth giả, nạp fixture đã duyệt đúng đích mới, kiểm FK, ràng buộc, owner, ACL, RLS 16/16 và fingerprint đã đối chiếu ánh xạ. Không replay trên nguồn. Ghi kết quả và thời gian thực, không tự đóng T011.
2. D2/G1 (30–60 phút). Sau duyệt Git, ghim SHA phát hành sạch, checkout LF biệt lập theo phụ lục 13C.1, kiểm tên, thứ tự và SHA-256 byte thực 15/15 cùng pin CLI 3.4.0. D3 chuẩn bị đồng thời trong thời gian chờ (30–60 phút), chốt shop approved hiện hữu, một danh mục, một sản phẩm còn hàng, một ảnh có quyền, ID, hash và cách gỡ. Chưa ghi dữ liệu.
3. 13D (3–6 giờ). Chỉ khi G1 và G2 được chấp nhận, duyệt Q5 và executor, chạy #6–15 tuần tự, kiểm journal, ACL/RLS, role và TLS. Duyệt bucket riêng, secrets và hai Edge Function theo C1. G7 duyệt object và seed riêng. G8 kiểm Guest, JWT, Buyer/Seller, chéo shop, CORS và lỗi relay, không gọi AI hay tuyến ghi Redis. G9 kiểm Storage thật khi được phép.
4. Sprint 14 (2–4 giờ cho tích hợp và kiểm tra ban đầu). Web và Android cùng Test, kiểm phiên, proxy, catalogue, quyền, playback và T023. Chưa tính sửa lỗi phát sinh.
5. Sprint 15–16 (ước tính 12–24 giờ nếu có dữ liệu tương tác hợp lệ và môi trường sẵn). Xin giao đặc tả Spec Kit ngay trong thời gian chờ Hosted. B chốt nguồn và quyền dữ liệu, ánh xạ ID, chia tập huấn luyện/đánh giá độc lập, so độ phổ biến, TF-IDF, SVD và mô hình lai, lưu cấu hình, mô hình, chỉ số và bằng chứng tái lập. Một sản phẩm G7 không đủ huấn luyện hoặc đánh giá. Tích hợp backend, frontend, AI Research Lab và E2E. A tiếp tục UI/UX. Sprint 17 rà soát và xét PR #22 riêng.

Ước lượng công sức tuần tự khoảng 19–37 giờ trước rà soát phát hành, chưa tính chờ duyệt, chuẩn bị dữ liệu nếu chưa có, khắc phục lỗi hoặc phục hồi Cloud. Hạn 21/12/2026 có rủi ro. Chưa thực thi các bước trên.

<a id="sprint-13c3"></a>

## Sprint 13C.3 · G2 bị chặn trước khi tạo kho

Lead là operator duy nhất, đã xác nhận tài khoản Windows ADMIN. RPO 24 giờ, mục tiêu không mất giao dịch trong thời gian đóng ghi đã duyệt. RTO 4 giờ khi có đích phù hợp. Giữ 7 bản ngày và bản trước phát hành ít nhất 14 ngày. Mục tiêu không tăng chi phí.

- **A · BLOCKED.** Bảy công cụ pg_dump, pg_restore, psql, initdb, pg_ctl, createdb, postgres trên ổ D trả 17.12. Ổ C và D là NTFS, còn khoảng 61,8 và 104,4 GiB tại thời điểm kiểm tra, chưa đối chiếu kích thước snapshot. Get-BitLockerVolume và manage-bde -status đều bị từ chối, kể cả phiên ADMIN ngoài sandbox. Có cipher và Protect-CmsMessage. DisableEncryption bằng 0 nhưng không tìm thấy chứng chỉ còn hạn kèm khóa riêng theo bộ lọc EFS/CMS của ADMIN. Chưa xác minh được phương thức mã hóa archive độc lập có thể phục hồi. Không tự bật mã hóa.
- **B · REVIEW.** Thư mục cha SmartShopAI là thư mục thường, owner ADMIN, tắt kế thừa và chỉ có một ACE Allow FullControl cho ADMIN. Backups chưa tồn tại. Đã dựng thử một quy tắc ACL trong bộ nhớ, chưa áp dụng. Không suy ACL kho từ thư mục cha.
- **C · BLOCKED.** Chưa kết nối smartshop-ai-migration-test, chưa xác nhận lại cửa sổ đóng ghi, TLS verify-full, session chỉ đọc, journal #1–5 và fixture. Chờ duyệt lệnh cụ thể sau B. Phạm vi dự kiến chỉ schema app và journal. Chưa có archive, dung lượng, SHA-256, TOC hoặc manifest. Không bao gồm phục hồi Auth đầy đủ, byte Storage, mật khẩu role, bí mật Edge hoặc cấu hình nền tảng.
- **D · BLOCKED.** Lead xác nhận đích riêng tư Google Drive / My Drive / SmartShopAI-Backups. Chỉ Lead tải thủ công archive đã mã hóa và kiểm SHA-256. Không truy cập tài khoản hay tải tự động. Sau khi tải, Lead tải lại bản mã vào kho được bảo vệ với tên khác để so SHA-256 với bản mã gốc. Chưa kiểm chứng bản thứ hai. BitLocker không bảo vệ tệp sau khi chép ra ngoài volume.
- **E · BLOCKED.** Đường dẫn share do pg_config trên ổ D trả về thiếu postgres.bki và tệp mẫu. Bộ T006 trong %LOCALAPPDATA%\Temp\smartshop-t006-tools\pgsql có postgres.bki, postgresql.conf.sample, pg_hba.conf.sample và SHA-256 của initdb.exe, postgres.exe, pg_ctl.exe khớp từng tệp trên ổ D. Cần xác minh nguồn bộ dữ liệu khởi tạo trước khi dùng. Recovery13C3 chưa tồn tại, cổng 55433 không có listener tại lúc kiểm tra. Chưa tạo cluster, chưa phục hồi hoặc đo RTO. Phải duyệt riêng đường dẫn, cổng, DB và lệnh chạy loopback SCRAM. T011 Hosted vẫn mở.

### Lệnh B chờ Lead duyệt

Chỉ kiểm tra trạng thái BitLocker bằng dòng thứ hai trước. Sau khi có bằng chứng và duyệt riêng, dùng Windows PowerShell 5.1 nâng quyền đúng ADMIN trên máy đã xác nhận. Chạy từng dòng cùng phiên, dừng ngay khi lỗi. Chỉ tạo thư mục con mới cùng DACL tắt kế thừa. Không sửa quyền thư mục cha. Nếu C chưa được bảo vệ, dừng để chọn kho mã hóa khác hoặc xin phê duyệt phương án riêng.

~~~powershell
$ErrorActionPreference='Stop'; $v='C:\Users\ADMIN\AppData\Local\SmartShopAI\Backups'; $sid=[Security.Principal.NTAccount]::new($env:COMPUTERNAME,'ADMIN').Translate([Security.Principal.SecurityIdentifier]); if ([Security.Principal.WindowsIdentity]::GetCurrent().User -ne $sid -or (Test-Path -LiteralPath $v)) { throw 'Sai tài khoản hoặc kho đã tồn tại' }; $p=Get-Item -LiteralPath (Split-Path $v) -Force; if (!$p.PSIsContainer -or ($p.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Thư mục cha không hợp lệ' }
$bl=Get-BitLockerVolume -MountPoint 'C:' -ErrorAction Stop; if ($bl.VolumeStatus -ne 'FullyEncrypted' -or $bl.ProtectionStatus -ne 'On' -or $bl.EncryptionPercentage -ne 100) { throw 'Chưa xác minh mã hóa' }; $bl | Select-Object MountPoint,VolumeStatus,ProtectionStatus,EncryptionPercentage,EncryptionMethod
$acl=[System.Security.AccessControl.DirectorySecurity]::new(); $acl.SetOwner($sid); $acl.SetAccessRuleProtection($true,$false); $acl.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow')); if (Test-Path -LiteralPath $v) { throw 'Kho đã tồn tại' }; [void][IO.Directory]::CreateDirectory($v,$acl)
$a=Get-Acl -LiteralPath $v; $r=@($a.GetAccessRules($true,$true,[System.Security.Principal.SecurityIdentifier])); if (!$a.AreAccessRulesProtected -or $a.GetOwner([System.Security.Principal.SecurityIdentifier]) -ne $sid -or $r.Count -ne 1 -or $r[0].IdentityReference -ne $sid -or $r[0].IsInherited -or $r[0].AccessControlType -ne 'Allow' -or $r[0].FileSystemRights -ne 'FullControl' -or $r[0].InheritanceFlags -ne 'ContainerInherit,ObjectInherit' -or $r[0].PropagationFlags -ne 'None') { throw 'ACL không đạt' }; icacls.exe $v
$bl=Get-BitLockerVolume -MountPoint 'C:' -ErrorAction Stop; if ($bl.VolumeStatus -ne 'FullyEncrypted' -or $bl.ProtectionStatus -ne 'On' -or $bl.EncryptionPercentage -ne 100) { throw 'Chưa xác minh mã hóa' }; $bl | Select-Object MountPoint,VolumeStatus,ProtectionStatus,EncryptionPercentage,EncryptionMethod
~~~

Chưa có quyền ghi dữ liệu nhạy cảm. Giữ HEAD và 11 tệp chưa stage như cuối 13C.2. Chỉ hai checkpoint thay đổi thêm. A2 chưa đóng, D2/D3 vẫn chờ duyệt riêng.

<a id="sprint-13c2"></a>

## Sprint 13C.2 · C1 đạt cục bộ · Hosted NO-GO

Project Lead và nhóm xác nhận duyệt C1. Giữ nhánh và SHA của 13C.1, bảo toàn sáu tệp đã sửa, bổ sung năm tệp vào diff. [003](../../specs/003-identity-gateway/tasks.md) đồng bộ hợp đồng, kế hoạch, nghiên cứu và nhiệm vụ theo API §2.1, §6 và 001 BF-SR-02. [Nguồn Supabase](../../specs/003-identity-gateway/research.md#L34). Cờ trong supabase/config.jsonc là public false và private true. G6 bỏ cờ tắt kiểm tra JWT private. Đã sửa hướng dẫn video-ai. Không thay đổi handler, B1/D1, role, RLS hay migration.

**Bằng chứng ngoại tuyến.** Từ supabase/functions chạy các lệnh dưới đây. Bộ tập trung 108 đạt, 0 lỗi, 10 bỏ qua, 0 lọc, 3 giây. Bộ Edge có giao nhau, 138 đạt, 0 lỗi, 74 bỏ qua, 0 lọc, 14 giây. Kiểm tra kiểu 0,64 giây. Cả ba exit 0.

~~~powershell
deno test --cached-only --frozen --no-prompt --allow-read=../config.jsonc,../tests/fixtures ../tests/edge/auth_test.ts ../tests/edge/contract_test.ts ../tests/edge/identity_gateway_access_test.ts ../tests/edge/orders_access_test.ts ../tests/edge/storage_test.ts
deno task test:foundation
deno check --cached-only --frozen api-v1-public/index.ts api-v1-private/index.ts ../tests/edge/identity_gateway_access_test.ts
~~~

Kiểm tra bổ sung qua stdin bằng Deno, gateway thật, JWT fixture và DB mô phỏng, exit 0 trong 2,57 giây. Thiếu JWT, chỉ apikey, sai cú pháp, giả chữ ký, hết hạn và sai ref đều trả 401 UNAUTHENTICATED với 0 lượt truy cập DB. Guest /categories 200, Buyer /seller/videos 403, Seller 200. T017 kiểm 31 tuyến, T018 kiểm CORS/OPTIONS, T020 từ chối token ảnh chéo shop. Ca phân quyền đơn hàng chéo shop cần DB thật đã bị bỏ qua. Không suy kết quả relay hay RLS thật từ mô phỏng.

Kiểm định dạng năm tệp ban đầu exit 1 (1,22 giây) do CRLF. Đã định dạng config. Kiểm lại config, gateway và tệp kiểm thử đạt, hai index.ts khớp kết quả Deno sau khi so từng dòng trong bộ nhớ (exit 0, tổng 0,97 giây). Hai index.ts trên đĩa giữ CRLF. Cần xác minh trên RC LF.

**Chờ duyệt riêng** A2, D2, D3 và từng cổng G1–G11. Test vẫn #1–5. Sau G6 kiểm cờ và khóa ký thật, relay, 401 trước DB, chuẩn hóa lỗi, OPTIONS và origin, Guest, Buyer, Seller và chéo shop theo G8/T016. Chưa có bằng chứng Hosted mới.

### Quyết định sản phẩm P0 · Hệ thống gợi ý sản phẩm

Lead đã duyệt yêu cầu học thuật bắt buộc, chờ đặc tả Spec Kit và triển khai. B chuẩn bị dữ liệu và quy trình huấn luyện tái lập, so sánh độc lập mô hình cơ sở theo độ phổ biến, lọc nội dung bằng TF-IDF và độ tương đồng, lọc cộng tác bằng phân rã ma trận SVD và mô hình lai. Lưu mô hình, kết quả so sánh và bằng chứng thí nghiệm. B tích hợp backend và frontend để hiển thị gợi ý sản phẩm thực và kết nối AI Research Lab. Tận dụng FairFeed, IntentPilot và giao diện gợi ý hiện hữu nếu phù hợp. A tiếp tục UI/UX. Xếp hạng video cá nhân hóa và gói sản phẩm giới hạn ngân sách là mở rộng có điều kiện. Không huấn luyện hoặc tinh chỉnh LLM.

| Sprint | Phạm vi còn lại đến hạn mục tiêu 21/12/2026 |
| --- | --- |
| 13C | Hoàn tất điều kiện backend và Hosted |
| 13D | Triển khai Hosted sau phê duyệt |
| 14 | Tích hợp frontend và backend |
| 15 | Huấn luyện và đánh giá mô hình gợi ý |
| 16 | Tích hợp gợi ý và kiểm tra E2E cuối |
| 17 | Rà soát phát hành và xét hợp nhất PR #22 |

<a id="sprint-13c1"></a>

## Sprint 13C.1 · Hoàn tất B1/D1 cục bộ · Hosted NO-GO

Nhánh `feat/fullstack-integration`, HEAD `90afaedb0b5374679f07f0a304f4f21a9f2d8a26`. Sáu tệp sửa chưa stage gồm hai checkpoint AGENT-HANDOFF.md, BACKEND-STATE.md đã có thay đổi từ trước, [runbook 12D.2](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md), [tasks 003](../../specs/003-identity-gateway/tasks.md), [gateway.ts](../../supabase/functions/_shared/gateway.ts) và [identity_gateway_access_test.ts](../../supabase/tests/edge/identity_gateway_access_test.ts). Không thay đổi PR nháp #22.

- B1 chọn default từ SUPABASE_PUBLISHABLE_KEYS, kiểm mọi giá trị công khai, chỉ dùng biến đơn khi thiếu biến số nhiều, từ chối xung đột hoặc lỗi cấu hình. Giữ xác thực và 503.
- D1 cả hai loader chỉ dùng SMARTSHOP_DB_URL và createRuntimePool. Không sửa db.ts, quyền, giao dịch, RLS, TLS hay cấu hình kiểm thử DB riêng.
- A1 dùng lại công cụ 17.12. A2 kiểm tra đường dẫn kho đề xuất trả False. D2 kiểm cú pháp lệnh và xác nhận bộ lọc đọc đủ 15 dòng manifest, chưa tạo RC. D3 mới đề xuất ba UUID. Xem phụ lục 13C.1 trong runbook.

**Kiểm thử từ supabase/functions.** Sandbox chặn khởi chạy Deno lần đầu. Lượt Deno đầu chạy được có 1 đạt, 4 lỗi, 7 lọc (48 ms, exit 1) do Postgres.js đọc PGSSLNEGOTIATION. Cô lập process.env trong các ca tạo pool và khôi phục ở finally, không cấp thêm quyền. Sửa định dạng tệp kiểm thử sau fmt --check exit 1. Kết quả cuối, các tập có giao nhau:

| Bộ | Đạt | Lỗi | Bỏ qua | Lọc | Thời gian Deno | Exit |
| --- | ---: | ---: | ---: | ---: | --- | ---: |
| B1/D1 | 5 | 0 | 0 | 7 | 38 ms | 0 |
| auth, db_context, identity_gateway_access | 25 | 0 | 12 | 0 | 620 ms | 0 |
| Edge test:foundation | 138 | 0 | 74 | 0 | 7 s | 0 |

~~~powershell
deno test --cached-only --frozen --no-prompt --allow-read=../config.jsonc,../tests/fixtures --filter="/^(B1|D1)/" ../tests/edge/identity_gateway_access_test.ts
deno test --cached-only --frozen --no-prompt --allow-read=../config.jsonc,../tests/fixtures ../tests/edge/auth_test.ts ../tests/edge/db_context_test.ts ../tests/edge/identity_gateway_access_test.ts
deno task test:foundation
deno check --cached-only --frozen api-v1-public/index.ts api-v1-private/index.ts ../tests/edge/identity_gateway_access_test.ts
deno fmt --check _shared/gateway.ts ../tests/edge/identity_gateway_access_test.ts
~~~

Kiểm tra kiểu và định dạng exit 0. Chỉ có bằng chứng ngoại tuyến, gồm request trong bộ nhớ, fixture ký và mô phỏng. Không có lượt HTTP loopback, PostgreSQL thật, Redis, Gemini hay Hosted mới. Không suy từ pool.options ra phiên TLS thật.

**Cổng còn mở.** Nhóm xem xét C1 trước khi sửa 003/config và hướng dẫn triển khai. Lead chốt R1/R2, SHA và pin CLI, shop và quyền ảnh. Xin duyệt từng thao tác G1–G11, kiểm RC, sao lưu và diễn tập cách ly trước #6–15, sau đó kiểm runtime, Storage, Edge, catalogue, smoke, tích hợp và T023. Không dùng lệnh private cũ khi C1 còn mở. Hạn P0 21/12/2026.

<a id="sprint-13c"></a>

## Cuối phiên chiều 19/12/2026 · Sprint 13B–13C · Hosted NO-GO

**Git đã xác minh.** `feat/fullstack-integration` tại `90afaedb0b5374679f07f0a304f4f21a9f2d8a26`, cây làm việc sạch trước checkpoint. PR nháp #22 giữ nguyên. Các mốc Git và tình trạng công cụ bên dưới từ 12D.2 trở về trước là lịch sử.

**13B đã được Lead nghiệm thu.** Web và Mobile khởi động thủ công thành công. Web TypeScript exit 0, ESLint 0 lỗi/20 cảnh báo, production build exit 0 và 56/56 trang. Mobile TypeScript, ESLint và Expo web export đều exit 0. Lead xác nhận Git toàn vẹn. Chưa có nghiệm thu tích hợp Hosted.

### 13C · Kết quả xác minh

- **A · Công cụ đạt, recovery còn mở.** `D:\PostgreSQL\bin` có `pg_dump`, `pg_restore`, `psql`, `initdb`, `createdb` và `pg_ctl` 17.12, khớp phiên bản Test theo preflight. Chữ ký EnterpriseDB của hai công cụ dump/restore hợp lệ. Bộ tạm thiếu `pg_dump`. Không cần cài thêm. Chưa xác nhận thư mục đề xuất `%LOCALAPPDATA%\SmartShopAI\Backups` tồn tại hoặc có ACL riêng cho operator. Kiểm tra BitLocker bị từ chối quyền. ACL passfile đã đạt ở preflight trước chỉ áp dụng cho passfile. Chưa backup hoặc diễn tập. Bản sao logic app và journal không bao gồm Auth đầy đủ, role cluster, object Storage hay cấu hình nền tảng. Diễn tập local chưa đủ đóng [T011 Hosted](../../supabase/tests/database/restore.md#L19).
- **B · Publishable key.** [gateway.ts:383–384](../../supabase/functions/_shared/gateway.ts#L383) chỉ đọc `SUPABASE_PUBLISHABLE_KEY`. [auth.ts:34–49](../../supabase/functions/_shared/auth.ts#L34) bắt buộc khóa hợp lệ. Thiếu khóa khiến [entrypoint private](../../supabase/functions/api-v1-private/index.ts#L10) lưu handler trả 503. [Supabase](https://supabase.com/docs/guides/functions/secrets) tài liệu hóa dictionary JSON `SUPABASE_PUBLISHABLE_KEYS` và dành riêng prefix `SUPABASE_`. Chưa kiểm tra biến thực tế trên Test.
- **C · JWT.** [API §2.1](../api/API-DESIGN-v1.0.md#L35) và [001 BF-SR-02](../../specs/001-backend-foundation/spec.md#L105) yêu cầu private `true`. [003 contract](../../specs/003-identity-gateway/contracts/identity-gateway-v1.md#L26) và [config.jsonc](../../supabase/config.jsonc#L9) đặt cả hai `false`. [Router](../../supabase/functions/_shared/router.ts#L470) vẫn buộc xác thực private qua [getClaims và kiểm tra claims](../../supabase/functions/_shared/auth.ts#L60), rồi kiểm quyền nghiệp vụ. [Relay Supabase](https://supabase.com/docs/guides/functions/auth-headers) hỗ trợ khóa bất đối xứng nhưng cũng có thể cho API key đi qua. Chưa xác minh signing key, CORS hoặc lỗi 401 trước handler trên Test.
- **F1 · Pool DB.** [Gateway:266–273,352–362,377–403](../../supabase/functions/_shared/gateway.ts#L266) dùng `openRuntimePool` ở cả hai điểm vào, `max: 5`, cho phép fallback `SUPABASE_DB_URL`, không đặt rõ kiểm tra chứng chỉ TLS. [createRuntimePool](../../supabase/functions/_shared/db.ts#L16) đã kiểm role, ép TLS và giới hạn pool/pipeline ở 1 theo [DB §8](../database/DATABASE-DESIGN-v1.0.md#L658). Kiểm tra role trong giao dịch vẫn tồn tại.
- **F2 · Checksum Windows.** 15/15 blob tại HEAD khớp [manifest LF](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md#L141). Với `core.autocrlf=true`, #1–14 trên đĩa dùng CRLF, chỉ #15 khớp LF. Cả 10 tệp #6–15 khớp cột Windows. Kiểm tra RC trên checkout này sẽ dừng.
- **Hồi quy ngoại tuyến.** Deno chạy các ca chọn lọc trong `auth_test.ts`, `identity_gateway_access_test.ts` và `db_context_test.ts` với dependency đã cache, không cấp quyền mạng. 20 passed, 0 failed, 1 ignored, 11 filtered out, exit 0. Không kết nối Hosted, chạy lại Q3/Q4 hay thay đổi implementation.

### Đề xuất và quyết định chờ duyệt

| ID | Đề xuất trình Lead | Trạng thái |
|---|---|---|
| A1 | Dùng bộ PostgreSQL 17.12 đã xác minh trên ổ D | Chờ Lead |
| A2 | Chốt R1/R2, kho mã hóa, ACL, người giữ, bản thứ hai, thời hạn lưu, RPO/RTO, UUID Auth và đích cách ly | Chờ Lead |
| B1 | Đọc khóa `default` trong dictionary, chỉ dùng biến số ít local khi thiếu dictionary. Từ chối cấu hình sai, mâu thuẫn hoặc khóa đặc quyền | Chờ Lead |
| C1 | Giữ public `false`, chuyển private sang `true`, giữ xác thực handler. Đồng bộ 003, config và hướng dẫn deploy, kiểm tra relay, CORS, 401 và quyền | Chờ Lead và nhóm xem xét |
| D1 | Dùng `createRuntimePool` cho cả hai loader, bắt buộc `SMARTSHOP_DB_URL`, bỏ fallback và kiểm thử role/TLS | Chờ Lead |
| D2 | Chuẩn bị checkout RC riêng với `core.autocrlf=false`, ghim SHA, kiểm 15/15 hash trước khi dùng. Giữ nguyên SQL và manifest | Chờ Lead |
| D3 | Chuẩn bị seed catalogue riêng để review, gồm shop, ảnh, số hàng, hash và cách gỡ theo ID | Chờ Lead |

### Ma trận triển khai sau 13C

Các dòng tham chiếu thuộc [runbook 12D.2](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md). Mỗi cổng cần duyệt riêng. Preflight Test được Lead chấp nhận là bằng chứng Hosted gần nhất.

| Cổng | Kết luận | Điều kiện còn thiếu | Dòng |
|---|---|---|---|
| G1 · Git/RC | FIX | Checkout LF, 15/15 hash và xác minh checksum binary CLI 3.4.0 | 13–15, 124–166 |
| G2 · Backup/recovery | BLOCKED | A1/A2, snapshot, manifest và bằng chứng khôi phục cách ly | 169–286 |
| G3 · Migration #6–15 | BLOCKED | G2, journal đúng #1–5, quyền executor, duyệt Q5 Hosted và đối chiếu ACL sau chạy | 288–309 |
| G4 · DB runtime/secrets | FIX | B1/D1, kiểm TLS và role qua pooler, xác nhận secrets và khóa Storage | 311–343 |
| G5 · Bucket private | BLOCKED | Duyệt tạo `smartshop-media`, 50.000.000 byte, JPEG/PNG/MP4, không cấp policy trực tiếp cho client | 345–363 |
| G6 · Edge Functions | REVIEW | C1, hồi quy và kiểm bundle. Tạm giữ lệnh deploy private cũ có `--no-verify-jwt` | 365–378 |
| G7 · Catalogue | BLOCKED | D3 và duyệt thực thi riêng. Không replay T010/T019 | 380–392 |
| G8 · Smoke/bảo mật | BLOCKED | G7, tài khoản Test, ma trận Guest/JWT/vai trò/chéo shop, không gọi AI hay tuyến ghi Redis | 394–419 |
| G9 · Storage thật | BLOCKED | Duyệt object, metadata, Redis và dọn theo ID. Kiểm TUS/resume, Range 206, TTL, MIME và chống ghi đè | 421–465 |
| G10 · FE–BE | BLOCKED | Kiểm Web/Android trên cùng Test và seed, phiên, proxy, quyền và playback | 467–469 |
| G11 · T023 | BLOCKED | Đo P95, frame đầu, ca lỗi và thử lại, bằng chứng từng nền tảng, quyết định phát hành | 471–490 |

**Tiếp theo · Sprint 13C.1 — Approved Local Blocker Remediation.** Chỉ bắt đầu phần local sau khi Lead xác nhận phạm vi. Tuân thủ Spec Kit, cập nhật tài liệu được duyệt trước implementation. Chưa cấp quyền backup, restore, thay đổi Hosted, gọi provider, commit hay push. Hạn chốt P0 ngày 21/12/2026.

## Sprint 12D.2 · 19/12/2026 · REVIEW · Hosted NO-GO

[Runbook và manifest phát hành](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md) là kế hoạch chờ duyệt. Không có thay đổi mã, quyền, migration, Git index, dịch vụ hay Hosted. Giữ nguyên kết quả đã nghiệm thu và preflight do Antigravity cung cấp. Chưa chạy cổng nào.

- Git tại `07c86aa` trùng `origin/main` cục bộ, remote chưa kiểm độ mới. 37 mục ban đầu tương ứng 47 tệp, thêm runbook thành 48 tệp. Kiểm riêng 5 tệp chưa theo dõi có dòng trống cuối trước khi commit. Không stage tự động.
- Đã lập danh sách #6–15 và SHA-256 bản Windows/bản LF. Chỉ journal #1–5 của Test đã được xác nhận. Công cụ có Supabase CLI 3.4.0 trong cache npm và PostgreSQL 17.12 thiếu `pg_dump`. Chưa có bản sao và diễn tập đạt G2.
- Lead cần chốt `verify_jwt` private giữa API §2.1 và 003/config, cùng cách cấp `SUPABASE_PUBLISHABLE_KEY` số ít mà auth yêu cầu. Không đặt custom secret với prefix dành riêng. Còn thiếu seed danh mục đã duyệt, Storage thật, Web/Mobile và T023. Tiếp theo chỉ review G1 và điều kiện G2, chưa cấp quyền thực thi.

## Chốt phiên 19/12/2026 · Trước Sprint 12D.2

**Project Lead đã nghiệm thu Sprint 12C.1. Hosted Deployment vẫn NO-GO.** Dùng mục này và [SESSION RESTORE PROMPT](AGENT-HANDOFF.md) để tiếp tục. Các trạng thái theo sprint bên dưới được giữ làm lịch sử. Phiên chốt chỉ tổng hợp bằng chứng có sẵn và ghi nhận Git.

| Phạm vi | Kết quả đã nghiệm thu |
| --- | --- |
| Local và Q5 | 38/38 handler (7 public, 31 private), 15 migration PostgreSQL 17.12, SCRAM `app_runtime`, RLS 16 bảng. 42 quyền EXECUTE, 15 cột SELECT, 0 DML trực tiếp, 15/0 barrier runtime/writer. [Hồi quy 11C](../../specs/006-video-ai/quickstart.md) đạt, foundation 131 PASS, 72 ignored, 3 HTTP loopback PASS, runner PG exit 0. |
| Q1 PA-1 local | Kiểm toàn bộ cấu trúc bắt buộc và lấy mẫu H.264 đầu/giữa/cuối trong 8 Range, 2.000.000 byte, 5 giây. Tệp trên 2 MB có thể hỏng ngoài vùng đọc. Chưa chứng minh giải mã trọn luồng hoặc phát trên thiết bị. |
| [Q3 và Q4](../testing/video-ai-provider.md) | Upstash Test thật đạt 12/12 qua HTTP local. Gemini 12C dừng do 503 ở Q10, 9 thành công và 22 chưa chạy. Giữ riêng kết quả đó. |
| 12C.1 · T019/SC3 PASS | Lượt mới từ Q01, `gemini-3.5-flash-lite` Free Tier, 32/32 ca, 15 answered, 17 no_match, 17 generation. 15/15 ID đúng, sai giá 0/15, sai tồn 0/15, 15/15 link đúng. 0 vi phạm riêng tư quan sát được, 0 lỗi nhà cung cấp, 0 timeout, giỏ và đơn đều 0 → 0. |
| Đo lường 12C.1 | 5.772 token. P50/P95 Gemini 692/1.317 ms trên 17 lượt và gateway local 596/873 ms trên 32 POST. T023 vẫn mở. |

### Hosted Test · Bằng chứng do Antigravity cung cấp, Project Lead đã duyệt

Preflight chỉ đọc **PASS** cho Supabase migration Test `fflaqgakytndxbmrhlkt`. PostgreSQL 17.12, TLS `verify-full` đạt, ACL passfile đã siết và được duyệt. Journal có đúng 5 migration foundation đầu tiên, #6–15 mới áp dụng local. Có 16 bảng ứng dụng, T010 lịch sử đạt. Storage có 0 bucket, 0 object, 0 policy. Categories và products rỗng. **Giữ nguyên fixture identity và seller.** Antigravity báo không có thay đổi Hosted. Codex không kết nối xác minh lại. Development ngoài phạm vi.

### Đề xuất tiếp theo · Sprint 12D.2 Deployment Preparation

Chưa bắt đầu. Chuẩn bị tích hợp Git và release candidate, kế hoạch sao lưu và khôi phục đã kiểm chứng, Supabase CLI/toolchain, thông tin xác thực và secrets runtime. Cần phê duyệt rõ cho migration #6–15, bucket private `smartshop-media`, deploy Edge Functions và seed danh mục. Còn nghiệm thu Storage thật, T023 về nền tảng, phát video, thiết bị và hiệu năng, cùng tích hợp Web/Mobile của Member A. Ưu tiên P0. Feature 007 AI Video Copilot và 008 Hybrid Video Feed chỉ là đề xuất P1, chưa duyệt triển khai.

- **Cập nhật lần cuối:** 2026-12-19 · Sprint 12C.1 · **Q3 PASS, Q4/T019 ACCEPT** · [Ma trận và số liệu §6](../testing/video-ai-provider.md). Giữ Q1 PA-1 local, 38/38 handler và 15 migration.
- **Branch chính:** `main` (`07c86aa`: đã merge `002-checkout-orders` + `003-identity-gateway` + `004-admin-governance` + `005-seller-catalog-storage`; `29/38` route). Nhánh hội tụ local `feat/backend-video-api` đạt **38/38** route P0 trên PostgreSQL 17.12 local cô lập (15 migrations).
- **Spec Kit đang hoạt động:** [006-video-ai](../../specs/006-video-ai/plan.md). Migration #15 (Q5) và toàn bộ 9 handler 006 (`V1–V8` + `A1 POST /ai/chat`) đã hội tụ và PASS trên PostgreSQL local cô lập (`app_runtime` SCRAM). [Bàn giao agent](AGENT-HANDOFF.md).
- **Phạm vi sở hữu:** Backend Member B ONLY (`supabase/`, `docs/`, `specs/`). Không chạm `apps/` (Frontend Member A).
- **Toolchain local đã xác minh:** PostgreSQL `17.12` (`%TEMP%\smartshop-t006-tools\pgsql\bin`), Deno `2.9.8` (WinGet `DenoLand.Deno`), Node `24.14.1`.

## 1. Tiến độ tổng quan (38/38 route P0 đã có handler + RLS thật ở mức LOCAL PostgreSQL #15)

| Khối | Trạng thái | Ghi chú thực tế (phân biệt LOCAL / MOCK / HOSTED) |
|---|---|---|
| `T001–T010` (Env, 16 bảng P0, Seed) | **DONE** | Hosted PASS 5/5 migration đầu trên ref `fflaqgakytndxbmrhlkt` (PR #19). |
| `T011` (Recovery / Restore) | **PARTIAL / BLOCKED** | Runbook sẵn sàng; hosted restore bị chặn bởi gói Free (0 backup/PITR, đủ 2/2 slot active). |
| `T012–T013` (Access Matrix & RLS) | **PARTIAL** | Nhánh 006 local có 15 migration, **0** barrier chặn toàn bộ cho `app_writer` và **15** barrier `app_runtime`. RLS vẫn bật trên 16 bảng. **Hosted NOT VERIFIED.** |
| `T014–T015` (`db.ts`, `auth.ts`) | **LOCAL PASS** | `db_context_test.ts` (9/9) + `auth_test.ts` (16/16) PASS local. **Hosted (`T016`) PENDING.** |
| `T017–T018` (`router.ts`, `http.ts`) | **DONE (OFFLINE)** | `contract_test.ts` (81/81) phủ đủ 38/38 route API v1.0. |
| `T019` (Edge entrypoints `api-v1-public` & `api-v1-private`) | **DONE (LOCAL 38/38)** | Nối đủ **7/7 PUB** + **31/31 Private** (`38/38` handler). Production `loadPrivateGatewayFromEnv` đóng an toàn (`503`) cho hạn mức khi thiếu `SMARTSHOP_REDIS_REST_URL`/`TOKEN` (không dùng memory limiter ở production) và chỉ bật Gemini khi có `SMARTSHOP_GEMINI_API_KEY` + `SMARTSHOP_GEMINI_MODEL`. **Hosted deploy NOT VERIFIED.** |
| `T020–T021` (Private Storage) | **DONE (OFFLINE `T020`) / LOCAL PASS (`T021`)** | `_shared/storage.ts` (HMAC `image_token`, magic bytes JPEG/PNG, 5 MB, no-overwrite, TTL 30m/5m) + `storage_test.ts` PASS. **Hosted bucket `smartshop-media` NOT VERIFIED.** |
| **Public Catalog & Shop (4/7 PUB)** | **DONE (LOCAL, merged `main`)** | `GET /categories`, `/products`, `/products/{id}`, `/shops/{id}` (`7e3ae53`). |
| **Identity (`GET/PATCH /me`, `POST /seller-applications`)** | **DONE (LOCAL, merged `main`)** | Migration `20261211180000` + `identity.ts` (`7e3ae53`). |
| **Checkout & Orders (`002-checkout-orders`: 13/13 route)** | **DONE (LOCAL, merged `main`)** | Cart (`c8ce591`), Addresses (`28a01af`), Checkout (`e24909c`), Orders (`b1c48f9`). |
| **Admin Governance (`004-admin-governance`: 5/5 route)** | **DONE (LOCAL, merged `main`)** | Migration `20261211190000` + `admin.ts` + `app_role_reader` + `audit_logs` nguyên tử (`08be422`). |
| **Seller Products & Storage (`005-seller-catalog-storage`: 4/4 route)** | **DONE (LOCAL, merged `main`)** | Sprint 9: `20261211200000` + `storage.ts` + `seller_products.ts` + trigger bảo vệ `moderation_hidden_at` & cột danh mục + `DB-CONC-02/05`. **Hosted NOT VERIFIED.** |
| **Video Commerce (`006-video-ai` `V1–V8`: 8/8 route)** | **LOCAL PG #15 + HTTP PASS (Storage/Quota mock)** | Migration #15 + `seller_videos.ts`, `public_videos.ts`, `video_storage.ts`, `video_quota.ts`. Đạt HTTP + PG `app_runtime` thật (`upload → verify MP4 → link → publish`, Guest `feed/playback/products`, Admin hide, Q6, 2-conn concurrency). **Redis thật PASS riêng ở 12C. Supabase Storage TUS/Range thật và Hosted NOT VERIFIED.** |
| **AI Shopping Assistant (`006-video-ai` `A1`: 1/1 route)** | **LOCAL PG #15 + LIVE GEMINI PASS** | `ai_chat.ts` (`POST /ai/chat`), quyền `C` và truy vấn Guest tham số hóa trên `app.public_catalog_products` và `app.categories` (0 thêm DB grant), lọc PII, chống prompt injection, hậu kiểm ID thuộc tập ứng viên, đọc lại giá/tồn/trạng thái từ PG trước khi trả, timeout 8s (`504 AI_TIMEOUT`). **Redis thật PASS riêng ở 12C. Gemini thật đạt 32/32 ca tại 12C.1. Hosted chưa triển khai.** |

## 2. Quyết định kỹ thuật & Allowlist đã chốt (Local)

- **Internal non-recursive role lookup:** `app_role_reader` (`NOLOGIN NOBYPASSRLS`, 0 bảng sở hữu) + `app.is_authenticated_admin()` (`SECURITY DEFINER`, `row_security=on`, chỉ cấp cho `app_writer`).
- **Defense-in-depth Triggers (`app_owner`):** `products_protect_moderation_hidden_at_trg` trên `app.products` và `videos_protect_update_trg` trên `app.videos` bảo vệ cột bất biến, chuyển trạng thái `upload_status`, thời hạn và tách biệt cột kiểm duyệt Admin với Seller.
- **Public Views (`app_catalog_reader`):** `app.public_catalog_products` và `app.public_catalog_shops (id, name)` (đúng **15 cột `SELECT`** cho `app_runtime`, được tái sử dụng nguyên trạng cho truy xuất ứng viên của `POST /ai/chat`).
- **Allowlist `EXECUTE` cho `app_runtime` (đúng 42 hàm `SECURITY DEFINER`, `search_path=pg_catalog, pg_temp`, `row_security=on`):**
  - Cart (3), Addresses (3), Checkout (4), Orders (7, `R07 Option A`), Identity (3), Admin (6, `R08`), và **Seller Catalog & Storage (6)**: `list_seller_products(...)`, `create_seller_product(...)`, `assert_seller_product_owner(uuid)`, `update_seller_product(uuid, jsonb, jsonb)`, `resolve_seller_product_image_path(uuid, uuid)` (thuộc `app_writer`) + `resolve_public_product_image_path(uuid, uuid)` (Guest-only, thuộc `app_catalog_reader`).
  - Q5 thêm 7 hàm Seller thuộc `app_writer` và 3 hàm Guest thuộc `app_catalog_reader` theo [10 chữ ký được duyệt](../../specs/006-video-ai/contracts/q5-review.md). Hai helper video và trigger INVOKER không cấp `EXECUTE` cho runtime.
  - 3 helper nền `SECURITY INVOKER` + `is_authenticated_admin()` bị từ chối với `app_runtime`/`PUBLIC`.

## 3. Bằng chứng kiểm thử

### Sprint 10E · 18/12/2026 · Hội tụ Edge + PostgreSQL #15 local cô lập (`feat/backend-video-api`)

- **Kiểm tra tĩnh & Offline (`exit 0`):** `deno check` 2 entrypoint, `deno lint` (45 tệp, 0 lỗi), và `deno task test:foundation` (`127 passed, 0 failed, 69 ignored`).
- **Media & Quota Hardening (Phase B):** Bộ xác minh `verifyMp4Video` kiểm tra tệp MP4 H.264+AAC đa chunk thật (`real_h264_aac_faststart.mp4`, `real_h264_aac_tailmoov.mp4`), `co64`, đối chiếu thời lượng `mvhd`/`tkhd`/`mdhd`/`stts`, toàn bộ bảng mẫu `stsc`/`stsz`/`stco` nằm trọn trong `mdat`, framing NAL H.264 mẫu đầu, ngân sách đọc Range `<= 8,5 MB` và timeout `5s` (lỗi Range/timeout trả `503 MEDIA_UNAVAILABLE`). `video_quota.ts` bổ sung `createFailClosedQuotaStore` cho production khi thiếu Redis và `createRedisRestQuotaStore` (atomic Lua `EVAL` qua HTTPS).
- **Tích hợp HTTP Gateway + PostgreSQL 17.12 `#15` (`app_runtime` SCRAM, `exit 0`):** `video_ai_access_test.ts` đạt `1/1` ca JWT offline, `1/1` ca sealed `#14` (`8/8` tuyến Video đóng `503`), và `2/2` ca HTTP `Deno.serve` + PG `#15` thật cho cả `V1–V8` (upload → finalize đồng thời 2 kết nối → rollback liên kết sai → publish → Guest feed/playback/products với ảnh `005` → Q6 ẩn sản phẩm → Admin hide `004` ghi đúng 1 audit và chặn `V6/V7/V8` + chặn Seller mở lại → hết hạn `410` / từ chối codec `422` bền vững / xóa mềm `204` lặp) lẫn `POST /ai/chat` (cận giá nghiêm ngặt `< 300.000`, mở đúng `/products/{id}`, cập nhật/loại ứng viên khi Seller đổi giá hoặc tồn trên kết nối thứ hai trong lúc chờ LLM).
- **Hồi quy trên cluster 15 migrations (`exit 0`, không cộng trùng với ca offline):** Chạy lại trọn bộ SQL Q5 (`schema_test` `PASS|16|16|0|[]`, `video_ai_q5_acl_test.sql` `42` hàm / `15` barrier runtime / `0` DML, `video_ai_q5_roles_test.sql`, `video_ai_rls_test.sql`, `video_ai_logic_test.sql`), ca HTTP E2E của `public_videos_test.ts`, và các ca DB/sealed của 8 bộ `*_access_test.ts` trước đó (`Cart` 9 DB + 1 sealed, `Addresses` 6 DB + 1 sealed, `Checkout` 5 DB + 1 sealed, `Orders` 4 DB + 1 sealed, `Identity/Gateway` 4 DB + 1 sealed, `Admin` 3 DB + 1 sealed, `Seller Products` 2 DB + 1 sealed, `Public Catalog` 4 runtime `GET/DENY`) đều `0 failed`. [Chi tiết lệnh chạy](../../specs/006-video-ai/quickstart.md).
- **Chưa kiểm chứng tại mốc 10E (xem cập nhật 12C ở §4):** Redis thật (Q3), Gemini Flash thật & bộ 30 câu `T019` (Q4), Supabase Storage TUS/Range thật, đo P95 & thiết bị Web/Android/iOS (`T023`), và toàn bộ Hosted Supabase Cloud.

### Sprint 10B · 18/12/2026 · local cô lập

- Project Lead duyệt [Q5](../../specs/006-video-ai/contracts/q5-review.md) chỉ cho PostgreSQL local cô lập. [Migration #15](../../supabase/migrations/20261218120000_video_ai_rls.sql) thêm 8 policy, chỉ bỏ writer khỏi barrier video_products, thêm trigger bảo vệ cập nhật video và giữ kiểm duyệt 004. Không thêm quyền runtime trên bảng hoặc cột.
- [Runner](../../supabase/tests/database/video_ai_local.ps1) PostgreSQL 17.12 loopback, đăng nhập SCRAM app_runtime trực tiếp có đối chiếu pg_stat_activity, exit 0, tự dừng và dọn cluster. T009, S01–S02 nền 005, S02 sau #15 và schema trước/sau đạt. [ACL](../../supabase/tests/database/video_ai_q5_acl_test.sql) khớp 42 chữ ký, owner, cấu hình definer, 15 cột đọc, 0 direct DML, 15/0 barrier runtime/writer.
- [Kiểm quyền](../../supabase/tests/database/video_ai_rls_test.sql) đạt 40/40 từ chối trực tiếp, 3/3 non-Admin, kiểm context rollback và commit. [Kiểm riêng writer/reader](../../supabase/tests/database/video_ai_q5_roles_test.sql) chặn vượt cột, quyền chéo của Admin kiêm Seller, gỡ kiểm duyệt và lộ đường dẫn. Audit đúng một lần.
- [Luồng runtime](../../supabase/tests/database/video_ai_logic_test.sql) đạt cô lập Seller, terminal và expiry, thay tập nguyên tử, rollback, Guest, Q6, phân trang, moderation và xóa mềm. [Cạnh tranh](../../supabase/tests/database/video_ai_concurrency.ps1) đạt 5/5, đã quan sát chờ khóa thực. [Chi tiết và lệnh chạy](../../specs/006-video-ai/quickstart.md).
- Chưa kiểm chứng Storage, MP4 thực, Redis, Gemini, 9 handler, P95, thiết bị hoặc Hosted của 006. Số liệu Sprint 9 bên dưới giữ làm mốc lịch sử.

### Sprint 9 · 11/12/2026

- **Offline Deno 2.9.8:** `deno fmt --check`, `deno lint`, `deno check` 2 Edge entrypoints, và `deno task test:foundation` (`115 passed, 0 failed`, bao gồm `storage_test.ts` `T020` + Seller JWT offline) PASS.
- **Local PostgreSQL 17.12 (`app_runtime` thật, 0 role fixture):**
  - `seller_products_access_test.ts` sealed baseline (13 migration): `1 passed, 0 failed` (cả 4 route Seller trả `503 SERVICE_UNAVAILABLE`).
  - `schema_test.sql` (14 migration): `PASS|16|16|0|[]`.
  - `seller_catalog_rls_test.sql` (14 migration): `S01–S02` PASS + live probe `S03` PASS (đã phát hiện & vá kẽ hở permissive-OR Buyer/Seller trên `app.products` ngay lúc test).
  - `seller_products_access_test.ts` (14 migration): `3 passed, 0 failed` (JWT offline + `TC-AUTH-06`/`TC-PROD-01` trọn vòng Storage/Public signing/revocation + 2-kết-nối `DB-CONC-02` & `DB-CONC-05`).
  - Hồi quy đủ **7 bộ test trước** trên DB 14 migration (`46/46` ca thực chạy): Admin (`4/4`), Identity/Gateway (`6/6`), Public Catalog (`7/7`), Orders (`5/5`), Checkout (`7/7`), Addresses (`7/7`), Cart (`10/10`) đều PASS.
- **Hosted Supabase Cloud:** **NOT VERIFIED**.

## 4. Blockers & Quyết định còn mở

- **Q3** Upstash Test thật + HTTP local PASS ở 12C, không chạy lại. **Q4** PostgreSQL 17.12 SCRAM #15 + HTTP local + Gemini Free Tier thật đạt 32/32 ở 12C.1, 17 generation, 15/15 ID và link đúng, sai giá/tồn 0/30, 0 lỗi. Lần 12C dừng vì 503 tại Q10 được giữ riêng ở §5 của bằng chứng.
- **Hosted Gate:** Phê duyệt riêng trước khi áp dụng migration `#6–#15`, tạo bucket private `smartshop-media`, deploy `T019`, chạy `T016` hoặc diễn tập `T011`.

## 5. Nhiệm vụ tiếp theo

1. Giữ kết quả T019 đã đạt. Quyền một lượt 12C.1 đã dùng hết. Lead báo Hosted read-only preflight PASS, triển khai chưa duyệt. Không truy cập Hosted trong 12C.1.
2. Phối hợp Frontend Member A đo P95, kiểm thử phát video/tua trên Web, Android và ghi riêng iOS (`T023` → `docs/testing/video-ai-platform.md`).
3. Chỉ hợp nhất nhánh và áp dụng lên Hosted sau khi có phê duyệt cổng Hosted riêng.


## Sprint 11C · Recovery, release review

- Baseline 38/38 handler local, 15 migration giữ nguyên; Q5 local kiểm lại đúng 42 EXECUTE, 15/0 barriers runtime/writer, 15 cột SELECT, 0 direct DML trên login SCRAM app_runtime.
- Foundation 131 PASS/72 ignored, check 2 entrypoint và lint 47 file PASS; 3 ca HTTP loopback PASS. PostgreSQL 17.12 runner exit 0: 20 ca còn thiếu evidence (7 Context, 10 Catalog, 3 Catalog access), sealed #14 1, HTTP #15 Video/AI 2, T019 1 và 7 nhóm hồi quy #15 (33). [Lệnh và báo cáo](../../specs/006-video-ai/quickstart.md).
- H01/M01/M02: index stsd, overlap xuyên track, NAL framing mọi video sample trong giới hạn Q1 8 Range/2 MB/5s. Strong ETag, If-Match, strict Content-Range, bounded streaming. Ba reproduction được chặn ở local. H01/M02 còn chặn nghiệm thu media lớn thực tế khi vượt ngân sách, trả 503; chưa chứng minh full bitstream decode.
- H02/M04: structured intent có kiểm soát, generic catalog labels, không gửi raw question/free text catalog. Lọc trước cap ứng viên, đọc lại ID/giá/tồn. T019 PG #15 + mock provider 32 câu, 15/15 ID và link, 0/30 claim sai, 0 lỗi. Gemini thật chưa chạy.
- H03: `upload_url` chứa bucketName/objectName có URL-encode để tạo TUS metadata, không thêm trường API; mock HTTP scope/overwrite/resume/expiry PASS. M03: Redis TIME, atomic EVAL, TTL, pseudonymous HMAC keys, đủ 3 scope, fail closed; mock local PASS. M05 evidence đã bổ sung, L01 Q5 artifact đồng bộ.
- Local regression PASS. Hosted **NO-GO**: Q1 acceptance tệp thiết bị lớn và T023, Storage thật, Q3 Redis, Q4 Gemini, Hosted preflight/cổng triển khai riêng. Không có Cloud write hay thay đổi quyền/migration trong 11C.

## Sprint 12A & 12A.1 · Media & Storage Acceptance + Q1 PA-1 Closure (19/12/2026)

- **Quyết định Q1 (`PA-1 APPROVED` — Đã đóng blocker `503` cho video hợp lệ dung lượng lớn ở mức Local):**
  - Technical Lead phê duyệt `PA-1` ([review.md](../../specs/006-video-ai/review.md)): giữ nguyên 100% kiểm tra bắt buộc cấu trúc container/bảng mẫu + lấy mẫu payload H.264 đa điểm (đầu · giữa · cuối) tính từ bảng mẫu `stbl` trong đúng ngân sách `8 Range / 2.000.000 B / 5s` tại `supabase/functions/_shared/video_storage.ts`.
  - Kết quả đo thực tế (`video_q1_storage_acceptance_test.ts`):
    - **Small (`1.331 B` & `1,92 MB / 59,9s`, fast-start & tail-moov `co64`):** `PASS (200 ready)` — `2` Range reqs, `<= 1,92 MB` đọc, kiểm 100% `1.797` video samples.
    - **Medium (`12,5 MB / 30,0s`, fast-start & tail-moov):** `PASS (200 ready)` — `4` / `6` Range reqs, `~217,7 KB` đọc (`< 1 ms`, heap Δ `<= +242 KiB`).
    - **Near-limit (`49,95 MB / 59,9s`, fast-start & tail-moov `co64`):** `PASS (200 ready)` — `4` / `6` Range reqs, `~430,6 KB` đọc (`21,5%` trần `2 MB`, `< 1 ms`, heap Δ `<= +451 KiB`), đạt trọn luồng `V1 -> HTTP TUS (chunk 6 MB) -> V2 (200 ready)` trên HTTP Loopback.
    - **Invariants & H01 (`CLOSED LOCAL` cho cấu trúc + vùng lấy mẫu; giới hạn tồn dư đã công bố):** Từ chối `422 MEDIA_INVALID` mọi sai phạm `> 50 MB`, `> 60s`, `hvc1`, giả mạo `stts`, sai `stco`, `H01-R1` (`stsc 999`), `H01-R2` (overlap xuyên track), và `H01-R3` tại vùng lấy mẫu đầu (`#2`), giữa (`#898/#900`) và cuối (`#1796`) trên tệp `49,95 MB`. Đổi `ETag` giữa các Range, Range ngắn/sai `Content-Range` hoặc cạn ngân sách đều đóng an toàn `503 MEDIA_UNAVAILABLE` (không bao giờ trả `ready` khi hết ngân sách).
    - **Residual limitation:** Lỗi hỏng byte payload nằm ngoài vùng sample đầu/giữa/cuối trên tệp `> 2 MB` không nằm trong phạm vi đọc `<= 2 MB` (không tuyên bố full bitstream decode; hướng cải tiến sau MVP: Dedicated Media Processing Worker).
- **Storage & Phân tách Mức Bằng chứng:**
  - `Mock Storage`: `PASS MOCK`.
  - `HTTP Loopback Storage` (`Deno.serve` + `createSupabaseVideoStorageAdapter` thật): `PASS LOCAL` (9/9 mục TUS/resume/scope/overwrite/30m-vs-2h expiry/private bucket/signed playback/HTTP `206` + tệp `49,95 MB`).
  - `Real Local Supabase Storage`: `BLOCKED` (máy host thiếu `docker`, `supabase` CLI, `ffmpeg`/`ffprobe`).
  - `Actual Device Playable Media` (`T023`) & `Hosted Supabase Storage`: `NOT VERIFIED` (chờ cổng Hosted & phối hợp Member A).
- **Targeted Verification (`exit 0`):** `deno check` (9 tệp), `deno lint` (9 tệp), targeted offline (`11 passed, 0 failed, 3 ignored`), targeted HTTP loopback (`8 passed, 0 failed`), và `git diff --check` (`0` lỗi). Không sửa Redis, Gemini, AI Chat, Checkout, Gateway, SQL hay quyền DB.
