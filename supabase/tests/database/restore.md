# T011 · Runbook khôi phục Database Foundation

**Plan READY · Hosted rehearsal NOT VERIFIED.** Phạm vi là dữ liệu giả US1 và đúng 16 bảng P0. Nguồn đề xuất là Supabase Test `fflaqgakytndxbmrhlkt`. Đích phải là Supabase Dev/Test cách ly mới hoặc đã được duyệt riêng, có ref khác nguồn. Ref tích hợp `htzmsvkzbixhszmiuhuu` bị loại khỏi cả vai trò nguồn lẫn đích. [Task T011](../../../specs/001-backend-foundation/tasks.md) · [Hồ sơ T011](../../../docs/testing/backend-foundation-recovery.md)

## Chọn phương án

| Phương án | Khả năng và giới hạn |
| --- | --- |
| Backup logic | Tạo artifact từ một snapshot nhất quán. Đề xuất công cụ native tương thích PostgreSQL 17, danh sách đối tượng rõ ràng và bản sao dữ liệu `app` được mã hóa ngoài Git. Bản sao một database không gồm role cấp cluster. Byte Storage, cấu hình nền tảng và cơ chế phục hồi Auth cần kế hoạch riêng. |
| Restore | Nạp artifact tại một đích cách ly rồi so với manifest snapshot. Phương án mặc định cho diễn tập là dựng schema P0 bằng năm migration đã ghim, phục hồi dữ liệu từ bản sao logic theo quyền hạn và đối chiếu Auth tại đích. Restore từ Dashboard sang project mới cần gói trả phí và physical backup. |
| Pause & Rebuild | Giữ bằng chứng rồi pause Test lỗi nếu được duyệt riêng, xác nhận slot, tạo ref mới và dựng lại từ Git với fixture giả. Phương án này tạo trạng thái mới và có thể cấp UUID Auth mới. Tiêu chí restore từ snapshot của T011 vẫn chưa đạt nếu chỉ thực hiện nhánh này. |

T010 ghi nhận Test ở gói Free, không có mốc backup/PITR dùng được tại lần kiểm, và hai project active. T011 chưa kiểm lại Dashboard, quota hoặc quyền trên môi trường hiện tại. Tài liệu Supabase xác nhận project paused không chiếm slot Free active. Đề xuất bắt đầu bằng bản sao logic giới hạn và đích cách ly riêng sau phê duyệt. Nếu không có slot hoặc quyền, giữ diễn tập hosted **BLOCKED**. Local rehearsal vẫn có giá trị riêng khi được duyệt. [Bằng chứng T010](../../../docs/testing/backend-foundation-t010-hosted-readiness.md#preflight-project-cách-ly-ngày-30112026) · [Supabase Backups](https://supabase.com/docs/guides/platform/backups) · [Restore sang project mới](https://supabase.com/docs/guides/platform/clone-project) · [Quota Free](https://supabase.com/docs/guides/platform/billing-faq#how-many-free-projects-can-i-have) · [PostgreSQL pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html)

## Cổng phê duyệt

| Cổng | Project Lead xác nhận trước khi thao tác |
| --- | --- |
| R1 · Nguồn và snapshot | Ref Test, login đọc tối thiểu, thời điểm snapshot, phạm vi dữ liệu giả, yêu cầu bảo toàn UUID, RPO/RTO, thời hạn lưu, người được đọc và kho artifact mã hóa. Phê duyệt riêng lần xuất bản sao. |
| R2 · Đích cách ly | Ref mới khác nguồn và ref tích hợp, organization, quota/chi phí, Postgres/CLI tương thích, kết nối TLS và người vận hành. Tạo project, pause hoặc resume có phê duyệt riêng. |
| R3 · Dựng và nạp | Duyệt thứ tự từng bước, login ghi trên đúng đích, năm migration, cách tái lập Auth/role, checksum artifact và phạm vi nạp. Migration, tạo Auth fixture và nạp dữ liệu phải được duyệt rõ theo từng thao tác. |
| R4 · Nghiệm thu | Duyệt phạm vi đọc, rồi duyệt riêng các probe FK/CHECK/UNIQUE rollback, seed kiểm idempotency nếu cần, và mọi thao tác cần ghi khác. Duyệt riêng việc dọn artifact hoặc môi trường sau khi lưu bằng chứng. |

## Trình tự diễn tập sau phê duyệt

1. Ghi nguồn, đích dự kiến, UTC, commit, checksum năm migration, journal, schema và số đếm từng bảng. Giữ định danh Auth theo bí danh ngoài Git. Tạm dừng các tác vụ ghi fixture trong cửa sổ đã duyệt hoặc thu baseline và dữ liệu cùng snapshot. Chốt mục tiêu RPO/RTO theo mức mất dữ liệu và thời gian phục hồi chấp nhận được.
2. Xuất dữ liệu được phép vào artifact kèm manifest và SHA-256. Ghi rõ gồm dữ liệu `app`, thứ tự FK và baseline journal. Lập danh sách riêng role/grant, Auth, Storage và cấu hình nằm ngoài artifact. Kiểm danh sách đối tượng, quyền truy cập artifact, nguồn gốc và tính toàn vẹn trước khi truyền. Giữ thông tin xác thực và dữ liệu Auth nhạy cảm ngoài log và Git.
3. Xác minh ref, endpoint, TLS, DB và login của đích cùng baseline trống. Giữ cấu hình tích hợp, tác vụ định kỳ và đầu ra bên ngoài của đích bị cô lập. Chạy đúng năm migration đã duyệt để tạo role, owner, ACL, schema và journal ở đích. Đối chiếu journal đích với snapshot. Tránh nạp journal hoặc role toàn cụm chồng lên kết quả migration.
4. Xác minh UUID Auth trước khi nạp `profiles`. Nếu cần bảo toàn UUID, yêu cầu đường phục hồi Auth được Supabase hỗ trợ trên đích và xác minh đúng UUID trước khi nạp. Nếu Lead cho phép UUID mới với fixture giả, tạo tài khoản trên đích qua Auth, duyệt mapping một-một theo bí danh và chuyển toàn bộ tham chiếu danh tính liên quan trong artifact, gồm owner, buyer, customer, reviewer và audit actor. Không tiếp tục nếu còn UUID nguồn không được ánh xạ, mapping trùng hoặc quyền Auth chưa rõ. So snapshot đã chuẩn hóa theo mapping khi UUID thay đổi.
5. Review danh sách archive trước khi nạp. Bản sao logic dùng `pg_dump` và `pg_restore` tương thích với nguồn/đích, hoặc công cụ xuất/nạp đã review nếu cần đổi UUID. Chỉ nạp dữ liệu theo thứ tự FK vì schema, owner và ACL được tái tạo từ migration. Nạp theo transaction phù hợp, giữ constraint và trigger bảo vệ, dừng khi lỗi. Các luồng đặc quyền chỉ dùng theo quyền restore đã duyệt. Seed từ Git hoặc replay sau restore là phép kiểm riêng nếu được phê duyệt. Bằng chứng phục hồi phải đến từ dữ liệu đã nạp từ artifact.
6. Chạy nghiệm thu theo bảng dưới đây và lưu kết quả đã lọc. Nếu ref, hash, journal, Auth mapping, số đếm, ACL hoặc dữ liệu lệch, dừng và giữ đích cách ly. Nếu kết nối mất ở bước ghi, kiểm lại bằng đọc và trình duyệt trước lần chạy khác. Không tự reset, sửa journal hay chuyển sang ref khác.

## Tiêu chí nghiệm thu

| Mục | Kết quả phải có |
| --- | --- |
| Snapshot và journal | SHA-256 đúng manifest, dữ liệu khớp snapshot theo phạm vi đã duyệt. Journal đúng 5 version T004/T006/T007/T008/T009, đúng thứ tự và 0 version ngoài phạm vi. |
| Schema và ràng buộc | T005 16/16, `issue_count=0`, 0 bảng P1. Ca FK `23503`, CHECK `23514`, UNIQUE `23505` chạy riêng khi được duyệt, rollback và 0 dòng probe. |
| Auth và fixture | 5 tài khoản giả khớp bí danh, email xác nhận, UUID giữ nguyên hoặc mapping một-một được duyệt. Các FK Auth đúng và không có orphan. Với snapshot chuẩn T010, đủ 5 profiles, 7 role, 2 buyer, 2 shop, 2 hồ sơ approved và 2 audit. So owner, reviewer, actor/action/target/request ID và fingerprint với snapshot, chuẩn hóa nếu dùng UUID mới. |
| Owner, ACL và RLS | Schema, 16 bảng và index thuộc `app_owner`. RLS bật 16/16 ở baseline. Sáu cổng ACL, default ACL, membership và quyền ghi journal khớp T010. Data API chỉ expose `public`, `graphql_public`, loại `app`. |
| Bằng chứng | Lưu ref nguồn/đích và phương án, commit, hash artifact, UTC, RPO/RTO quan sát được, trạng thái từng mục và log đã lọc. Ghi phạm vi Auth, Storage và cấu hình chưa phục hồi. |

[Kiểm kê T005](schema_test.sql) · [Probe rollback](schema_constraints_test.sql) · [SQL hậu kiểm baseline](t010_postdeploy_readonly.sql) · [Spec BF-AC-01/08](../../../specs/001-backend-foundation/spec.md#tiêu-chí-thành-công-đo-được)
