# T011 · Hồ sơ diễn tập khôi phục Foundation

**Plan READY · Hosted rehearsal NOT VERIFIED.** Hồ sơ này ghi phạm vi đã biết và các bằng chứng cần thu trong lần diễn tập được duyệt. [Runbook T011](../../supabase/tests/database/restore.md) · [Task T011 và BF-AC-01/08](../../specs/001-backend-foundation/tasks.md)

| Hạng mục | Trạng thái | Bằng chứng hoặc việc còn thiếu |
| --- | --- | --- |
| Dựng Foundation từ baseline trống | PASS, kế thừa T010 | Journal 5/5, T005 16/16, Auth fixture, seed/replay, DML rollback và ACL baseline của Supabase Test. [Nghiệm thu T010](backend-foundation-t010-hosted-readiness.md#nghiệm-thu-hosted-sau-pr-17) |
| Thử nghiệm restore cục bộ trước đây | PASS trong phạm vi đã ghi ở T010 | Có ghi nhận restore fixture sang DB khác cùng cluster PostgreSQL cục bộ. Bằng chứng này không xác minh Auth, quota hay restore sang một project Supabase độc lập. [Bằng chứng Phase B](backend-foundation-t010-hosted-readiness.md#bằng-chứng-phase-b-ngày-29112026) |
| Backup hiện tại, quota, đích và quyền | NOT VERIFIED | T010 từng ghi Free, không có backup/PITR dùng được và đủ hai slot active. Chưa xác nhận lại trạng thái hiện tại, chưa duyệt nguồn bản sao và ref đích cách ly. |
| Backup/restore snapshot trên Cloud | NOT VERIFIED | Chưa có artifact được duyệt, chưa có lần nạp dữ liệu từ bản sao sang đích Cloud riêng và chưa đo RPO/RTO. |
| Tính toàn vẹn sau restore | NOT VERIFIED | Chờ đối chiếu journal, catalog, Auth UUID/FK, fixture/audit, ownership, ACL/RLS và phạm vi Data API trên đích đã duyệt. |

**Quyết định cần Lead.** Duyệt R1/R2 trước để chọn snapshot logic chỉ gồm dữ liệu giả và ref cách ly khả dụng, chốt bảo toàn UUID hay ánh xạ lại, mục tiêu RPO/RTO và người giữ artifact. Nếu thiếu đích cách ly hoặc UUID bắt buộc giữ mà chưa có đường phục hồi được hỗ trợ, giữ hosted rehearsal **BLOCKED**. Pause & Rebuild dành cho khôi phục vận hành theo phê duyệt riêng.
