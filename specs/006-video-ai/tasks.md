# Nhiệm vụ 006-video-ai

Theo [spec](spec.md), [plan](plan.md) và [Q5](contracts/q5-review.md). Đường dẫn từ gốc repo, trừ tài liệu tương đối trong 006. Dấu x chỉ xác nhận phạm vi ghi rõ trên dòng. Q5 được Project Lead duyệt riêng cho PostgreSQL local cô lập. Kết quả T020–T021 dùng đăng nhập app_runtime trực tiếp sau migration #15.

## Pha 1 · Chuẩn bị

- [x] T001 Codex giữ baseline và ghi quyết định Q1–Q6 trong review.md, kiểm phạm vi [spec.md](spec.md) AC01–16.
- [x] T002 Codex hoàn thành plan.md, research.md, data-model.md, quickstart.md và rà 13 mục checklists/security.md theo SC1–SC4.

## Pha 2 · Nền dùng chung

- [x] T003 Codex bàn giao V1–V8, A1, lỗi, quyền và phân công trong contracts/video-db.md và contracts/q5-review.md theo AC13, AC16.
- [x] T004 Codex tái lập cluster tạm, kiểm hồi quy media, schema, 005 và quyền đóng #14 bằng supabase/tests/database/video_ai_local.ps1 (AC13, TC-AUTH-07).
- [x] T005 [P] Antigravity kiểm hai instance trước khi viết bộ đếm trong supabase/tests/edge/video_quota_test.ts (AC15, TC-006-LIMIT).
- [x] T006 Antigravity nối hạn mức theo [data-model.md](data-model.md) `Quota.actor`, `Quota.window` trong supabase/functions/_shared/video_quota.ts và seller_products.ts, sau T005. Production entrypoint đóng an toàn (`503`) khi thiếu cấu hình Redis; có sẵn `createRedisRestQuotaStore` (Lua `EVAL`), chỉ bật hạ tầng thật khi Q3 được duyệt riêng.

## Pha 3 · US1 Seller đăng và quản lý (P0)

Mẫu A/B độc lập theo quickstart. Từ phiên đến phát hành và xóa, không ghi sai chủ hoặc ghi nửa chừng.

- [x] T007 [P] [US1] Codex viết ca âm, lặp, thay tập, moderation, rollback trong supabase/tests/database/video_ai_logic_test.sql (FR-023, FR-024, FR-027, FR-037, AC01–04, AC07, AC11–13, TC-006-MEDIA, TC-VIDEO-01, TC-006-OWNER).
- [x] T008 [P] [US1] Antigravity viết ca TUS, biên MP4 (gồm file MP4 H.264+AAC đa chunk thật, fast-start & moov cuối, `co64`, `stts`/`stsc`/`stsz`/`stco`, NAL framing, Range lỗi, timeout & giới hạn bộ nhớ), xác thực và lỗi trên supabase/tests/edge/seller_videos_test.ts theo AC01–04, AC11, AC15, AC16, TC-PLAT-01.
- [x] T009 [US1] Codex viết logic INVOKER S1–S5 tại supabase/tests/database/video_ai_logic.sql sau T007 theo [data-model.md](data-model.md) `videos.id`, `videos.shop_id`, `videos.storage_path`, `videos.upload_expires_at`, `videos.upload_status`, `videos.size_bytes`, `videos.duration_ms`, `videos.content_type` (AC01–02, AC11).
- [x] T010 [US1] Codex viết S6–S7 trong supabase/tests/database/video_ai_logic.sql theo [data-model.md](data-model.md) `videos.caption`, `videos.is_public`, `videos.published_at`, `videos.moderation_hidden_at`, `videos.deleted_at`, `video_products.video_id`, `video_products.product_id`, `video_products.shop_id` (AC03–04, AC07, AC12).
- [x] T011 [US1] Codex đo cạnh tranh finalize hai kết nối, kiểm rollback và fixture trong supabase/tests/database/video_ai_concurrency.ps1 qua video_ai_local.ps1 sau T010 và T015 (AC02, AC12, TC-006-LINK).
- [x] T012 [US1] Antigravity triển khai V1–V5 sau T008 tại supabase/functions/_shared/seller_videos.ts và video_storage.ts theo [data-model.md](data-model.md) `Page.cursor`, `Page.limit`, Q1–Q2 và AC01–04, AC11–16. Đạt mock và PostgreSQL #15 local (Storage & Q3 dùng adapter local khi chờ duyệt hạ tầng).

## Pha 4 · US2 Guest xem và mở sản phẩm (P0)

Từ fixture public có sẵn, xác minh thẻ, quyền cấp mới và danh sách rỗng sau khi ẩn sản phẩm.

- [x] T013 [US2] Codex thêm ca Guest, kênh sai, trang, Q6, ẩn và khóa phát trong supabase/tests/database/video_ai_logic_test.sql sau T007 (FR-022, FR-025, FR-026, AC05–07, AC14, TC-AUTH-06, TC-006-PLAY).
- [x] T014 [P] [US2] Antigravity viết test V6–V8, byte range, TTL, đua ẩn giữa chừng và ảnh trong supabase/tests/edge/public_videos_test.ts (AC05–07, AC14, TC-VIDEO-02).
- [x] T015 [US2] Codex thêm G1–G3 trong supabase/tests/database/video_ai_logic.sql sau T010, T013 theo Q6 và [data-model.md](data-model.md) `Page.cursor`, `Page.limit` (AC05–07, AC14).
- [x] T016 [US2] Antigravity nối V6–V8 sau T014 tại supabase/functions/_shared/public_videos.ts, dùng quyền ký lại và ảnh 005, giữ đúng ID, không rò khóa (AC05–07, AC16).

## Pha 5 · US3 AI có căn cứ (P0)

Dùng danh mục 005 riêng. Trả đúng sản phẩm tiếng Việt, phân biệt không khớp, hết quota và timeout.

- [x] T017 [P] [US3] Antigravity viết ca dương, âm, prompt injection, ID bịa, đổi giá, lọc PII, quota 6/60s và timeout 8s trong supabase/tests/edge/ai_chat_test.ts (FR-030, FR-031, FR-032, FR-033, FR-034, AC08–10, AC15–16, TC-AI-01, TC-AI-02, TC-006-INTENT, TC-006-ERROR).
- [x] T018 [US3] Antigravity triển khai A1 sau T017 trong supabase/functions/_shared/ai_chat.ts theo [data-model.md](data-model.md) `Chat.question`, `AiAnswer.status`, `AiAnswer.products`. Quyền C, đọc Guest có tham số trên `app.public_catalog_products` + `app.categories` (0 xin thêm DB grant), lọc trước và đọc lại DB sau LLM, Gemini adapter cấu hình qua env, tổng chờ 8 giây.
- [x] T019 [US3] **ACCEPT 12C.1** · Lượt độc lập Gemini Free Tier từ Q01, hoàn tất 32/32 ca SC3/NFR-007. 17 generation, 15/15 ID và link đúng, 0/30 phát biểu sai, 0 lỗi. [Ma trận và số liệu §6, lượt 12C dừng ở Q10 tại §5](../../docs/testing/video-ai-provider.md).

## Pha 6 · Kích hoạt và nghiệm thu

- [x] T020 Codex kiểm ca quyền runtime trước và sau ở supabase/tests/database/video_ai_rls_test.sql theo contracts/q5-review.md, FR-005, AC07, AC13, TC-AUTH-06/07, TC-ADMIN-01. Sau #15 kiểm cả video_ai_q5_acl_test.sql và video_ai_q5_roles_test.sql.
- [x] T021 Codex sau duyệt Q5, T011 và ca âm T020 đã tạo supabase/migrations/20261218120000_video_ai_rls.sql, đóng gói S1–S7, G1–G3, owner, trigger và quyền, chạy T020 sau kích hoạt trên DB cô lập. Không áp dụng Hosted.
- [x] T022 Antigravity ghép T006, T012, T016, T018 với T021 tại supabase/functions/_shared/gateway.ts và supabase/tests/edge/video_ai_access_test.ts. Đạt 9 tuyến 006 (38/38 handler local), quyền, lỗi SQLSTATE `P0V01`–`P0V07`, Admin hide, Q6, E2E HTTP + PostgreSQL #15 (`app_runtime` SCRAM) và concurrency 2 kết nối (Storage, Redis và Gemini ở mức mock/adapter local; E2E dịch vụ ngoài thật chờ duyệt Q3/Q4/Hosted).
- [ ] T023 Antigravity và Member A đối chiếu P95, playback, Web/Android, iOS riêng trong docs/testing/video-ai-platform.md theo SC2, SC4, TC-PLAT-01, TC-PLAT-02.
- [x] T024 Codex ghi mức bằng chứng 10B, blocker và giao việc tại docs/plans/BACKEND-STATE.md và docs/plans/AGENT-HANDOFF.md theo SC4. Không phụ thuộc kết thúc các ca chưa được duyệt.

## Phụ thuộc, chạy song song và chiến lược

T001 → T002 → T003. T004 mở đường kiểm SQL. T005–006 chỉ chặn kích hoạt hạn mức. US1 cho phép T007 song song T008, US2 cho phép T013 song song T014, US3 cho phép T017 song song T009. Một người giữ mỗi file, tuần tự hóa T007 → T013 và T009 → T010 → T015. T011 sau cả hai nhóm SQL. T020 viết trước T021, chạy lại sau T021. T022 và T019 dùng chung Q3 đã duyệt, T023 sau ghép thiết bị. T024 ghi trạng thái ngay khi có kết quả.

Lát cắt MVP đầu tiên là US1 với fixture, tiếp đến ghép US2. US3 độc lập với Q5. Cả ba đều P0. Chỉ ghi nhận 38/38 khi đủ bằng chứng API. Không sửa tài liệu Approved.

## Bằng chứng 10B & 10E

[Biên bản local](quickstart.md) và [trạng thái](../../docs/plans/BACKEND-STATE.md).
- **10B (Codex · SQL):** T004 đã kiểm nền #14. T007, T009–011, T013 và T015 được kiểm lại qua các hàm thật của #15. T020–T021 đạt trên cluster cô lập với đăng nhập SCRAM `app_runtime`, đúng [10 chữ ký đã duyệt](contracts/q5-review.md), 42 hàm tổng cộng, 15/0 barrier runtime/writer, 0 direct DML, 5/5 ca cạnh tranh có chờ khóa.
- **10E (Antigravity · Edge + Local PG #15 Convergence):** Hoàn thiện 38/38 handler local (`V1–V8` + `A1 POST /ai/chat`) trên worktree `feat/backend-video-api` từ baseline `07c86aa` (không ghi đè working tree Codex). Đạt `deno check`, `deno lint` (45 file, 0 lỗi), `deno task test:foundation` (`127 passed, 0 failed, 69 ignored`), `video_ai_access_test.ts` (`4/4` ca: JWT offline, sealed `#14` fail-closed `503`, HTTP + PG `#15` `V1–V8` lifecycle/Admin hide/Q6/concurrency, và HTTP + PG `#15` `POST /ai/chat` grounding + re-read khi giá/tồn đổi giữa chừng), cùng hồi quy 8 bộ `*_access_test.ts` trước đó trên cluster PG 17.12 `#15`. `T019` (30 câu Gemini thật) và `T023` (P95 & thiết bị Web/Android/iOS) giữ mở chờ phê duyệt Q3/Q4/Hosted và phối hợp Member A.


## Bằng chứng phục hồi Sprint 11C

- T006: Redis dùng TIME, EVAL nguyên tử, TTL và HMAC actor key có tách project/scope; 3 scope giữ đúng Approved API. Mock REST HTTP PASS; Q3 thật chưa duyệt.
- T008, T012: đóng H01/M01 tại local: kiểm index stsd, overlap xuyên track, framing mọi sample video trong ngân sách, Range/ETag nghiêm ngặt, streaming có giới hạn. Q1 8 lần/2 MB/5s; nếu không đủ bằng chứng trả 503. Kiểm tệp thiết bị lớn và Storage thật vẫn mở (T023). H03: truyền đích TUS qua `upload_url`, mock và loopback đạt.
- T017–T018: intent/candidate đã kiểm soát, không gửi câu hỏi thô hay trường văn bản catalog, tìm trước giới hạn 10 ứng viên. T019 đạt 32 câu trên PG #15 + mock LLM, 15/15 ID và link, 0/30 lỗi giá/tồn, 0 lỗi benchmark; checkbox T019 còn mở vì Q4 Gemini thật.
- T020/T022: runner 11C xác nhận login app_runtime, đúng 42 EXECUTE, 15/0 barrier runtime/writer, 15 cột đọc và 0 direct DML; 2/2 HTTP+PG #15, 1/1 sealed #14. M05: 20 ca thiếu evidence được chạy theo đúng fixture; xem quickstart. T023 còn mở.
- T024: đã cập nhật hồ sơ release 11C. Foundation 131 PASS, 72 ignored theo thiết kế suite; chạy riêng 3 HTTP loopback và các nhóm PostgreSQL, tất cả exit 0. Hosted NO-GO.

## Bằng chứng nghiệm thu Media & Storage Sprint 12A & 12A.1 (19/12/2026)

- **Q1 & H01 (`PASS LOCAL` cho chuẩn Q1 `PA-1` đã duyệt trên synthetic structural fixtures & fixture MP4 đa chunk `1.331 B` · Tệp quay thiết bị thật & Storage Hosted vẫn `NOT VERIFIED`):**
  - Sau báo cáo 12A, Technical Lead phê duyệt **`PA-1`** (`review.md` §12A.1): giữ 100% kiểm tra bắt buộc cấu trúc container/bảng mẫu + lấy mẫu payload H.264 đa điểm (đầu · giữa · cuối) tính từ bảng mẫu `stbl` trong đúng ngân sách `8 Range / 2.000.000 B / 5s` tại `supabase/functions/_shared/video_storage.ts`.
  - Kết quả thực nghiệm trong `supabase/tests/edge/video_q1_storage_acceptance_test.ts`:
    - **Small (`1.331 B` fixture đĩa & `1.920.000 B / 59,9s`, fast-start & tail-moov `co64`):** `PASS (200 ready)` với `2` Range reqs, `<= 1,92 MB` đọc, kiểm 100% `1.797` video samples.
    - **Medium (`12.500.000 B / 30,0s`, fast-start & tail-moov):** `PASS (200 ready)` với `4` Range reqs (fast-start) / `6` Range reqs (tail-moov), `~217,7 KB` đọc (`< 1 ms`).
    - **Near-limit (`49.950.000 B / 59,9s`, fast-start & tail-moov `co64`):** `PASS (200 ready)` với `4` Range reqs (fast-start) / `6` Range reqs (tail-moov), `~430,6 KB` đọc (`21,5%` trần `2 MB`, `< 1 ms`), đạt `200 ready` trọn luồng `V1 -> HTTP TUS (chunk 6 MB) -> V2` trên loopback HTTP.
    - **Ca âm & H01:** Chặn `422 MEDIA_INVALID` mọi sai phạm cỡ `> 50 MB`, thời lượng `> 60s`, codec `hvc1`, giả mạo `stts`, sai `stco`, `H01-R1` (`stsc` index `999`), `H01-R2` (overlap xuyên track), và `H01-R3` (hỏng NAL tại các vùng lấy mẫu đầu `#2`, giữa `#898/#900`, cuối `#1796` trên tệp `49,95 MB`). Đổi `ETag` giữa các Range hoặc cạn ngân sách Range/byte đều đóng an toàn `503 MEDIA_UNAVAILABLE` (không bao giờ trả `ready` khi hết ngân sách).
    - **Giới hạn tồn dư ghi nhận trung thực:** Lỗi hỏng payload nằm ngoài các vùng sample được đọc (VD: `sample #450 ~ 12,5 MB` trên tệp `49,95 MB`) không nằm trong phạm vi đọc `<= 2 MB` (không tuyên bố giải mã toàn bộ bitstream; hướng cải tiến sau MVP là Dedicated Media Worker).
- **Storage (`PASS MOCK` & `PASS HTTP LOOPBACK` · `BLOCKED` Real Local Supabase Storage do thiếu Docker/Supabase CLI/FFmpeg · `NOT VERIFIED` Hosted):** Đạt đủ 9/9 tiêu chí TUS/resume/scope/overwrite/30m-vs-2h expiry/private bucket/signed playback/HTTP 206 + luồng `49,95 MB` trên HTTP Loopback. `T019` và `T023` giữ mở.

## Sprint 12C · 19/12/2026

- T005–T006 và T022, phần Q3 đã đạt với Upstash Test thật và HTTP loopback. Hai adapter, 10/6/30 lượt mỗi 60 giây, gồm đối soát, 429, TTL, actor khác và lỗi 503. DB, Storage và AI mô phỏng trong test này.
- T017–T018 đạt hồi quy cục bộ. T019 vẫn mở sau lỗi 503 từ Gemini trên Q10. Chưa đủ SC3. T023 và Hosted ngoài phạm vi. [Báo cáo](../../docs/testing/video-ai-provider.md) · [Lệnh và exit code](quickstart.md).
