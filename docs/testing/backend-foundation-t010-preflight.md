# Cổng triển khai Supabase T010 Phase A

**NO-GO tại mốc Phase A ngày 29/11/2026 (Asia/Bangkok).** Đã xác minh baseline Cloud bằng thao tác chỉ đọc và kiểm seed trên PostgreSQL cô lập. Tại thời điểm đó, cổng triển khai còn chờ xác nhận đích gắn nhãn `production`, role thực thi, dry-run, phương án khôi phục và phê duyệt riêng từng thao tác ghi. [Hồ sơ nghiệm thu và phê duyệt đóng T010](backend-foundation-t010-hosted-readiness.md#t010-closure-readiness) · [Quickstart BF-02](../../specs/001-backend-foundation/quickstart.md) · [Tasks](../../specs/001-backend-foundation/tasks.md)

## Bằng chứng chỉ đọc

| Hạng mục | Kết quả | Bằng chứng |
| --- | --- | --- |
| Git và CLI | PASS | Nhánh `chore/be-t010-cloud-preflight` sạch khi bắt đầu. PR #12 đã đưa T009 vào `main` tại `53ce194`. Năm migration đúng thứ tự và khớp `main`. CLI 3.4.0 xác thực `supabase/config.jsonc`. |
| Định danh đích | PASS | `projects list` trả `smartshop-ai-dev`, ref `htzmsvkzbixhszmiuhuu`, vùng `ap-south-1` (Mumbai), `ACTIVE_HEALTHY` và `linked=true`. |
| Kết nối và nhãn CLI | PASS cho đọc | `db query --read-only` vào database `postgres` thành công, dưới `supabase_read_only_user` với `transaction_read_only=on`. Máy chủ trả PostgreSQL `17.12` (`170012`). CLI định tuyến đích cấp project và hiển thị `production`. |
| Baseline và lịch sử | PASS | `pg_catalog` xác nhận schema `app`, ba role `app_owner`, `app_runtime`, `app_writer` và schema `supabase_migrations` đều chưa tồn tại. Bảng `supabase_migrations.schema_migrations` chưa có. Catalog trả 0 quan hệ thuộc `public` trong các loại bảng, view và foreign table đã kiểm. Kết quả phù hợp baseline dành cho lần áp dụng đầu. |
| Role migration dự kiến | PASS cho quyền quan sát được | Role `postgres` là LOGIN, có `CREATEROLE` và quyền `CREATE` trên database, với `rolsuper=false`. `auth.users(id)` là PK kiểu UUID. `postgres` có `USAGE` trên `auth`, `REFERENCES` trên `auth.users(id)` và `SELECT` trên hai cột `id`, `email`. Danh tính của phiên migration tương lai vẫn cần xác nhận. |
| Membership, ownership và ACL | NOT VERIFIED sau áp dụng | Hiện chưa có schema, đối tượng hoặc default ACL của `app_owner` để so sánh. T004 dự kiến cấp membership `SET TRUE` và `INHERIT TRUE` cho role chạy migration. Sau khi áp dụng, đối chiếu bằng chứng theo role thực thi và kiểm lại ACL/RLS. |
| Data API và drift | PASS cho exposure | `config diff` xác nhận hosted expose `public` và `graphql_public`, khớp Git. So sánh cấu hình trả 11 mục `remote_only`, 0 `update`, 0 `local_only`. Các mục thuộc Auth (8), DB pooler (2) và Storage vector (1). |
| Preview migration | NOT VERIFIED | Đối chiếu catalog với Git cho thấy năm migration dự kiến chưa áp dụng. CLI có preview được mô tả trong tài liệu. Phase A cấm lệnh `db push`, bao gồm việc gọi lệnh cùng cờ dry-run. |
| Backup và recovery | NO-GO | `backups list` trả 0 bản sao lưu, PITR tắt và không có mốc backup vật lý sớm nhất hoặc mới nhất. Chưa có điểm khôi phục hoặc đích Cloud cách ly được duyệt. |

Lịch sử được kiểm qua SQL đọc catalog. Cách này tránh đường kết nối CLI có thể cần role đăng nhập tạm. Đối chiếu Data API dùng bản sao cấu hình cục bộ có một giá trị giả để buộc `config diff` trả trường `api.schemas` của remote. Kết quả Auth và pooler chỉ ghi nhóm khác biệt. [CLI về đích và chế độ đọc](https://supabase.com/docs/guides/local-development/local-and-hosted-projects) · [Management API về read-only query](https://supabase.com/docs/reference/api/v1-read-only-query) · [CLI về config diff](https://supabase.com/docs/reference/cli/supabase-config-diff)

## Rà soát chuỗi migration

| Migration | Phụ thuộc và điểm cần kiểm |
| --- | --- |
| `20261128180238_foundation_schema_roles.sql` | T004 cần PostgreSQL 16+ cho tùy chọn membership, `CREATEROLE`, `CREATE` trên database và baseline chưa có tên trùng. Tạo roles và schema, đặt quyền mặc định từ chối cho bảng, sequence và function của `app_owner`. |
| `20261129150817_foundation_identity.sql` | T006 tạo bảng dưới `app_owner`. FK Auth được thêm bằng role đăng nhập có membership kế thừa và quyền tham chiếu đã có. Guard yêu cầu phiên bắt đầu bằng role đăng nhập. Index duy nhất từng phần giới hạn một hồ sơ Seller `pending` trên mỗi Customer. |
| `20261129152232_foundation_catalog.sql` | T007 phụ thuộc `profiles`. FK, CHECK và UNIQUE tạo nền cho shop và catalog, gồm đích FK ghép `products(id, shop_id)`. |
| `20261129153024_foundation_orders.sql` | T008 phụ thuộc danh tính và catalog. FK ghép giữ cùng buyer và shop. Ràng buộc của `checkout_requests` kiểm hạn replay và cấu trúc hash. |
| `20261129153925_foundation_media_audit.sql` | T009 phụ thuộc shop, sản phẩm và hồ sơ. FK ghép chặn gắn sản phẩm xuyên shop. CHECK giữ trạng thái video, metadata và cặp action/target audit trong phạm vi duyệt. |

Chạy nguyên từng file trong transaction để `SET LOCAL ROLE` có hiệu lực. PostgreSQL 17.12 cô lập đã áp dụng chuỗi với role không phải superuser và kiểm đủ 16 bảng, owner, ACL mặc định, RLS đã bật và các ràng buộc. Ca gây lỗi SQL sau DDL T009 đã hoàn tác các đối tượng của T009 và giữ 13 bảng đã commit trước đó. Khi lỗi trên hosted, dừng, đối chiếu phiên bản trong history và baseline trước khi quyết định cách tiếp tục.

## Seed và recovery

### Xác minh đích và toàn vẹn audit

Seed cũ chỉ so cặp UUID–email nên có thể ghi vào một bản sao database. Replay chỉ chèn audit khi chèn hồ sơ mới, vì vậy có thể commit nếu phê duyệt đã tồn tại mà mất audit. Hai ca lỗi đã được tái hiện trong lần review cục bộ.

[`bootstrap.ts`](../../supabase/tests/fixtures/bootstrap.ts) chạy trên Node 24 và khởi động một tiến trình `psql` duy nhất. Runner so SHA-256 của manifest với giá trị do Backend Lead duyệt và chuyển riêng qua kênh tin cậy. Manifest cố định mode, database, database OID, role và port. SHA-256 nhận diện đúng nội dung đã được duyệt. Việc duyệt thuộc quy trình vận hành của B.

Manifest dùng các trường `mode`, `database`, `databaseOid` (số nguyên), `role`, `port` (số nguyên) và một trường định danh theo mode. Hosted thêm `caPath` tuyệt đối và `caSha256` chữ thường của file CA. File fixture riêng chứa đúng năm cặp bí danh–UUID gồm `admin`, `buyer_a`, `buyer_b`, `seller_a` và `seller_b`. Giữ cả hai file ngoài Git.

```powershell
node supabase/tests/fixtures/bootstrap.ts $TrustedPsqlPath $TargetManifestPath $ApprovedTargetSha256 $FixtureIdsPath
```

- **Local** dùng TCP loopback `127.0.0.1` và so `systemIdentifier` của cluster thử.
- **Hosted** chỉ dùng endpoint trực tiếp `db.<projectRef>.supabase.co:5432`, được dựng từ ref đã duyệt. libpq bắt buộc `sslmode=verify-full` và dùng file CA có SHA-256 khớp manifest đã duyệt. Runner loại override kết nối như `PGHOSTADDR`, `PGSERVICE` và `PGOPTIONS`. B cung cấp mật khẩu cho libpq qua passfile riêng theo đúng host, port, database và role. Runner không xuất passfile, connection string hoặc stderr thô.
- [`seed.sql`](../../supabase/seed.sql) đối chiếu tên và OID của database, role đăng nhập và role hiệu dụng, TCP port, trạng thái ghi và recovery trên chính phiên chạy seed. Hosted còn kiểm tra TLS đang bật trên backend hiện tại. Driver xác thực hostname của endpoint trước khi truyền SQL. Các kiểm tra SQL bổ sung xác minh database bên trong kết nối, vì PostgreSQL không có cột catalog chuẩn để chứng minh Supabase project ref. Chạy trực tiếp file SQL thiếu input thì dừng.
- Kiểm đích, đối chiếu đúng năm UUID–email thử thuộc `example.test`, ghi ứng dụng, đối chiếu audit và commit diễn ra trong cùng một transaction `SERIALIZABLE` trên một kết nối. `ON_ERROR_STOP` dừng phiên khi lỗi. Khi kết nối lỗi và chưa rõ commit, B kiểm dữ liệu trước khi quyết định chạy lại.
- Mỗi phê duyệt fixture có `request_id` tổng hợp ổn định. Replay yêu cầu đúng một audit khớp `actor_id`, `action`, `target_type`, `target_id` và `request_id`. Thiếu, sai hoặc trùng sự kiện trả `T010_AUDIT_DRIFT` và rollback. Fixture được tạo bằng bản seed cũ có thể mang `request_id` ngẫu nhiên. Cần review riêng trạng thái đó trước khi xử lý.

Đường kết nối hosted và quyền seed trên hosted vẫn **NOT VERIFIED**. Nếu endpoint trực tiếp, TLS, database OID, role hoặc quyền seed chưa xác minh được, giữ NO-GO. Trước khi seed trên Cloud, B xác nhận ref và đường TCP trực tiếp qua Dashboard, định danh database và role bootstrap bằng kiểm tra chỉ đọc, chuẩn bị manifest và xác nhận hash riêng. B phê duyệt việc tạo Auth fixture, cấp quyền bootstrap nếu cần và chạy seed riêng sau khi áp dụng migration. Role cần đọc `auth.users(id, email)` và có quyền hiệu dụng phù hợp dưới RLS. Role backend `app_runtime` không dùng cho seed. [Supabase direct connection](https://supabase.com/docs/guides/database/connecting-to-postgres) · [PostgreSQL TLS](https://www.postgresql.org/docs/17/libpq-ssl.html)

### Kiểm thử và khôi phục

| Ca chạy trên PostgreSQL 17.12 cô lập | Kết quả |
| --- | --- |
| Tạo fixture và replay nguyên vẹn | PASS. Kiểm 5 hồ sơ, 7 vai trò, 2 shop, 2 quyết định và 2 audit. Đã đối chiếu UUID, vai trò từng người, chủ shop, quyết định và đủ năm trường audit. Snapshot dữ liệu trước và sau replay trùng khớp. |
| Sai đích hoặc không xác minh được | PASS. Database thứ hai có cùng Auth UUID–email bị chặn trước DML. Đã thử hash sai, mode sai, cluster ID sai, chạy SQL thiếu input, dùng `app_runtime`, giả lập input hosted trên phiên không TLS và dùng role mặc định chỉ đọc. |
| Audit lệch | PASS. Đã thử thiếu audit, sai actor, action, target ID, target type, request ID và trùng sự kiện. Mỗi ca giữ nguyên dữ liệu trước lần chạy lỗi, kể cả một dòng được xử lý trước khi phát hiện drift. |
| Auth UUID sai hoặc lỗi giữa transaction | PASS. Đã thử UUID sai cú pháp, trùng và không khớp Auth. Lỗi mô phỏng khi chèn shop thứ hai rollback cả hồ sơ, vai trò, shop, quyết định và audit. |
| Hồi quy | PASS. Role T004, DML T005 với shop do seed tạo, identity T006, catalog T007, orders T008 và media/audit T009. T005 inventory đạt 16/16 với `issue_count = 0`. |
| Hosted direct TLS, migration, seed và recovery | NOT VERIFIED. Kiểm tra Cloud ở bảng trên là bằng chứng preflight chỉ đọc. |

`pg_dump` và `pg_restore` đã phục hồi schema `app` và Auth fixture vào database cục bộ khác trong cùng cluster, dùng các role hiện có. Bản phục hồi giữ nguyên snapshot seed và đạt T005 16/16. Ưu tiên một project Dev/Test cách ly cho lần thử migration hosted đầu tiên. Ref mới, baseline, cấu hình, quyền và phương án khôi phục cần được duyệt riêng. Khi cân nhắc `smartshop-ai-dev`, B cần có điểm khôi phục dùng được và chốt phạm vi Auth UUID, roles/ACL và lịch sử migration. Backup database có thể giữ metadata Storage. Khôi phục tệp Storage cần phương án riêng. [Supabase Database Backups](https://supabase.com/docs/guides/platform/backups) · [Restore to a new project](https://supabase.com/docs/guides/platform/clone-project)

## Checklist GO/NO-GO

- [x] Đúng nhánh, T009 đã vào `main`, SQL đã merge khớp nguồn và thứ tự đã kiểm.
- [x] Đọc đúng project ref, máy chủ, baseline và lịch sử. Data API giữ `app` ngoài danh sách expose.
- [x] Kiểm chuỗi DDL, lỗi transaction, bộ kiểm hồi quy và seed/restore cục bộ.
- [x] Kiểm từ chối sai đích trước DML, audit lệch và replay nguyên vẹn trên database cô lập.
- [ ] **CRITICAL** — B ghi nhận ý nghĩa của nhãn `production` và xác nhận phạm vi Dev/Test được phép ghi cho đúng ref. Dừng khi CLI hiện ref hoặc branch khác, hoặc tác động đến môi trường tích hợp chưa được xác nhận.
- [ ] **HIGH** — Chốt người vận hành, role đăng nhập DB, quyền tạo role/schema, quyền tham chiếu Auth, và đường thực thi dùng transaction. Xác nhận lại baseline và history sát thời điểm chạy. Dừng nếu có schema, role hoặc phiên bản bất ngờ.
- [ ] **HIGH** — Duyệt preview migration trên đúng đích ở phiên được phép và đối chiếu các file dự kiến. Dừng nếu danh sách khác Git hoặc bao gồm bước Vault, seed hay config ngoài phạm vi review.
- [ ] **HIGH** — Chốt điểm khôi phục, phương thức và đích Cloud Dev/Test cách ly. Dừng khi chưa có cách xác minh khôi phục hoặc chưa rõ tác động lên dữ liệu ngoài schema `app`.
- [ ] **HIGH** — B phê duyệt riêng thao tác áp dụng migration, tạo năm tài khoản Auth thử, nạp seed và chạy SQL kiểm thử có ghi. Thông báo Thành viên A nếu ảnh hưởng tích hợp. Cấp quyền hoặc thao tác backup/restore cần xác nhận riêng nếu được chọn.
- [ ] **HIGH** — Trước seed hosted, duyệt manifest và xác nhận đường kết nối trực tiếp với TLS xác thực hostname, database OID, role và quyền hiệu dụng dưới RLS cho đúng đích.
- [ ] **MEDIUM** — Rà 11 khác biệt cấu hình và ghi nhận tác động của Auth/pooler lên fixture. Sau áp dụng, đối chiếu history, owner, ACL, RLS và T005 với 16 bảng cùng các ca FK/CHECK/UNIQUE trên đích đã duyệt.
