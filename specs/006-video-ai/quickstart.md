# Đối chiếu local 006

Từ gốc repo trên PowerShell 7, cần PostgreSQL 17 với psql, pg_ctl, initdb, createdb trong thư mục bin đã chỉ định. Dùng cluster mới chỉ nghe loopback, dữ liệu giả. Không trỏ vào URL từ môi trường dự án.

```powershell
$bin = Join-Path $env:TEMP 'smartshop-t006-tools/pgsql/bin'
& ./supabase/tests/database/video_ai_local.ps1 -Bin $bin
```

Mặc định runner tạo cluster tạm chỉ nghe 127.0.0.1, tái lập 14 migration, kiểm nền, áp dụng #15 trong một transaction và đăng nhập SCRAM bằng app_runtime. Cluster tự dừng và dọn sau thử. Dùng -BaselineOnly để dừng ở #14 hoặc -LogicOnly cho bộ INVOKER cũ thay vì #15. Không sử dụng cluster này làm DSN lâu dài. Xem [interface và cổng Q5](contracts/video-db.md). Kiểm RLS chỉ kết luận từ login app_runtime dưới các actor trong giao dịch, không dùng kết quả owner thay thế.

| Kịch bản độc lập | Dữ liệu và kỳ vọng |
| --- | --- |
| US1 · AC01–04, AC11–13 | Seller A/B từ fixture, một phiên pending. Xác minh cùng ID hai lần, thay tập liên kết sai shop, rollback, đua hai phiên, ẩn bởi Admin và xóa. Không có ghi chéo hoặc bản công khai dở dang. |
| US2 · AC05–07, AC14 | Guest từ fixture public, kiểm khóa đúng trước và sau ẩn, hai trang không trùng, hàng mất hiệu lực thì danh sách rỗng. Không suy diễn đã phát được byte từ kết quả SQL. |
| US3 · AC08–10, AC15–16 | Antigravity dùng hai instance với cùng định danh thử lượt 6/7 và 10/11, giả lập lỗi quota, timeout và ID bịa. Bộ 30 câu thật và Web/Android phải có phê duyệt môi trường, ghi riêng thiết bị, iOS và chi phí. |

Đối chiếu status, header và dữ liệu đã lọc theo [spec](spec.md). Lưu số ca, môi trường, phiên bản, log loại bỏ token, path và câu hỏi thô. Không dùng kết quả mock để đóng ca thật.

## Hội tụ Local Edge + PostgreSQL #15 (Sprint 10E · 18/12/2026)

Worktree `C:\Users\ADMIN\Documents\smartshop-ai-video-api` (nhánh `feat/backend-video-api`, baseline `07c86aa216e7f15405fe7415dfae44a53e6b98aa`), đồng bộ nguyên vẹn 21 tệp migration #15 + SQL test + spec 006 từ workspace Codex (`0` lệch SHA-256, không sửa working tree Codex).

### 1. Lệnh kiểm thử và kết quả không cộng trùng

| Nhóm kiểm thử | Lệnh thực thi | Exit | Kết quả (không cộng trùng) | Phụ thuộc Thật vs Mock |
| --- | --- | --- | --- | --- |
| Typecheck & Lint | `deno check --config supabase/functions/deno.json supabase/functions/api-v1-public/index.ts supabase/functions/api-v1-private/index.ts` và `deno lint supabase/functions supabase/tests/edge` | `0` | `2` entrypoint + `45` tệp đạt, `0` lỗi | Offline tĩnh |
| Offline Unit & Mock (`test:foundation`) | `cd supabase/functions; deno task test:foundation` | `0` | `127 passed, 0 failed, 69 ignored` (gồm `video_quota_test.ts` `2/2`, `seller_videos_test.ts` `3/3`, `public_videos_test.ts` `3/4`, `ai_chat_test.ts` `3/3`, `video_ai_access_test.ts` `1/4` JWT gate, cùng nền `contract_test` `81`, `auth_test` `16`, `storage_test` `3`, `public_catalog_test` `3`, `foundation_smoke` `1`, và `11` ca JWT/config lẻ) | JWT WebCrypto thật, MP4 nhị phân đa chunk thật (`real_h264_aac_faststart.mp4`, `real_h264_aac_tailmoov.mp4`), DB/Storage/Redis/LLM mock |
| Sealed `#14` → `#15` SQL & Edge (`T022`) | Cluster tạm PG `17.12` (`127.0.0.1`, SCRAM `app_runtime`) + `deno test ... supabase/tests/edge/video_ai_access_test.ts` | `0` | - Trên `#14`: `1/1` ca sealed (`8/8` route V1–V8 đóng an toàn `503 SERVICE_UNAVAILABLE`)<br>- Trên `#15`: `schema_test` `PASS\|16\|16\|0\|[]`, `video_ai_q5_acl_test.sql`, `video_ai_q5_roles_test.sql`, `video_ai_rls_test.sql`, `video_ai_logic_test.sql` đều `PASS`<br>- Trên `#15` HTTP + PG: `2/2` ca tích hợp DB trong `video_ai_access_test.ts` (`V1–V8` lifecycle, `P0V01`–`P0V07`, Admin hide + 1 audit, cô lập Seller A/B, finalize đồng thời 2 kết nối, Q6, và `POST /ai/chat` grounding + đọc lại khi giá/tồn đổi giữa chừng) | **Thật:** PostgreSQL `17.12` (15 migrations), SCRAM `app_runtime`, RLS/trigger, `Deno.serve` HTTP, JWT, MP4 parser<br>**Mock:** Storage in-memory, Quota in-memory, AI provider mock |
| Hồi quy 8 module trước trên cluster `#15` | `deno test` trên từng DB `#15` sạch (+ mốc sealed `#7..#13` tương ứng) | `0` | - `public_videos_test.ts` (bật `--allow-net=127.0.0.1`): ca HTTP E2E `1/1` chạy bổ sung (`4/4` tổng)<br>- `cart_access_test.ts`: `10` ca `#15` + `1` sealed `#7`<br>- `addresses_access_test.ts`: `7` ca `#15` + `1` sealed `#8`<br>- `checkout_access_test.ts`: `7` ca `#15` + `1` sealed `#9`<br>- `orders_access_test.ts`: `5` ca `#15` + `1` sealed `#10`<br>- `identity_gateway_access_test.ts`: `6` ca `#15` + `1` sealed `#11`<br>- `admin_governance_access_test.ts`: `4` ca `#15` + `1` sealed `#12`<br>- `seller_products_access_test.ts`: `3` ca `#15` + `1` sealed `#13`<br>- `public_catalog_access_test.ts`: `4` ca runtime `GET/DENY` trên `#15` (ca snapshot `16 writer barriers` của mốc 7 migration đã được thay bằng `video_ai_q5_acl_test.sql` `15/0` trên `#15`) | **Thật:** PostgreSQL `17.12` `#15`, SCRAM `app_runtime`<br>**Mock:** Storage in-memory cho `005` |

### 2. Ranh giới xác minh MP4 (`verifyMp4Video`)

- **Đã xác minh từ byte thực:** Cỡ tệp `1..50.000.000` byte khớp đúng `size_bytes` khai báo; cấu trúc box ISO-BMFF 32/64-bit khớp chính xác EOF (cả `moov` đầu fast-start và `moov` cuối sau `mdat`, từ chối fMP4 `moof`/`mvex`); brand MP4 hợp lệ; thời lượng `1..60.000` ms nhất quán giữa `mvhd`, `tkhd`, `mdhd` và tổng `stts`; codec video `avc1`/`avc3` kèm `avcC` hợp lệ (SPS NAL type `7`, PPS NAL type `8`, `width/height > 0`); âm thanh tùy chọn `mp4a` kèm `esds` AAC (`objectTypeIndication` AAC & `streamType = 0x05`); toàn bộ bảng mẫu `stts`/`stsc`/`stsz`/`stco`/`co64` khớp số mẫu và mọi khoảng byte chunk nằm trọn trong `mdat`, không chồng lấn hay tràn EOF; kiểm mẫu video đầu tiên có framing NAL H.264 hợp lệ (`forbidden_zero_bit = 0`, khớp độ dài mẫu, có coded slice type `1` hoặc `5`); giới hạn tổng byte đọc Range `<= 8,5 MB`, kiểm `206` + `Content-Range` + timeout `5s` (lỗi Range/timeout trả `503 MEDIA_UNAVAILABLE`, không ghi nhầm `rejected`).
- **Chưa xác minh (giới hạn kiến trúc Edge):** Không giải mã toàn bộ bitstream macroblock H.264 / khung âm thanh AAC của mọi frame sau mẫu đầu tiên (Deno Edge không nhúng bộ giải mã C `libavcodec`); không kiểm chất lượng hình ảnh/âm thanh hay độ lệch A/V cảm quan; chưa kiểm thực tế với Supabase Storage TUS/CDN thật (chờ cổng môi trường).

## Q5 được duyệt riêng cho local · 18/12/2026

Lần chạy đầy đủ trên PostgreSQL 17.12 Windows trả exit 0. [Migration #15](../../supabase/migrations/20261218120000_video_ai_rls.sql) chạy trên fixture dữ liệu 10B. Không có role hay policy giả để cấp quyền bổ sung. Thông tin đăng nhập chỉ có trong phiên thử.

| Bằng chứng | Kết quả |
| --- | --- |
| Hồi quy | T009 trên #5, S01 và S02 trên #14, kiểm schema trước và sau #15 đều đạt 16/16. Chạy lại logic S02 phân quyền ảnh 005 sau #15. |
| [ACL](../../supabase/tests/database/video_ai_q5_acl_test.sql) | Login app_runtime, session_user, current_user và tài khoản backend trùng khớp. Đúng 32 + 7 + 3 chữ ký, đúng owner, search_path, row_security, 15 cột SELECT và 0 DML trực tiếp. 15 barrier runtime, 0 barrier writer. Không lộ helper, không lẫn actor qua commit. |
| [Ca âm trước và sau #15](../../supabase/tests/database/video_ai_rls_test.sql) | Mỗi lần đạt 40/40 từ chối trực tiếp, 3/3 non-Admin bị chặn, Admin lặp và context sạch sau rollback. |
| [Kiểm tra role](../../supabase/tests/database/video_ai_q5_roles_test.sql) | SET LOCAL ROLE app_writer và app_catalog_reader độc lập với login runtime. RLS đang bật, chặn sửa cột bảo vệ, thao tác chéo khi có cả Admin và Seller, unhide và ghép sửa caption khi kiểm duyệt. Ẩn lặp ghi một audit. |
| [Hành trình SQL](../../supabase/tests/database/video_ai_logic_test.sql) | app_runtime gọi 10 hàm qua actor theo giao dịch. Đạt chéo shop, terminal, thời hạn, khác khóa, liên kết sai, rollback, phân trang, Q6, phát lại, moderation, xóa mềm. Chỉ xác minh quyền trả đường dẫn nội bộ, không ký hoặc đọc kho thật. |
| [Cạnh tranh](../../supabase/tests/database/video_ai_concurrency.ps1) | 5/5 với pg_blocking_pids xác nhận chờ khóa. Finalize trùng sau commit giữ thời lượng đầu, sau rollback nhận thời lượng phiên sau, xóa thắng trả P0V02. Admin ẩn video hoặc sản phẩm trước khi công khai trả P0V04 hoặc P0V03 tương ứng và không ghi dở liên kết. |

## Lịch sử trước phê duyệt Q5 · 18/12/2026

Windows, PostgreSQL 17.12, cluster tạm 127.0.0.1, SCRAM. Lệnh trên không tham chiếu project Cloud. Thêm `-BaselineOnly` để bỏ qua logic 006. Runner khởi tạo các role nền trên cluster mới, dùng dữ liệu INSERT từ ba fixture, không áp dụng policy fixture. Phiên đầu thiếu role nền authenticator của T009, đã bổ sung NOLOGIN trong bootstrap và chạy lại trọn bộ.

| Bài kiểm | Kết quả từ lần chạy cuối, exit 0 |
| --- | --- |
| T009 media_audit_test sau #5, schema_test sau #14 | Đạt, 16/16 bảng, 0 lỗi |
| seller_catalog_rls_test | S01 allowlist và S02 phân quyền ảnh đều đạt |
| video_ai_rls_test trên baseline | Đạt 40 lần từ chối trực tiếp (4 actor × 10 thao tác), 3 non-Admin bị từ chối, ẩn lặp, context sạch. Lặp lại sau tạo hàm thử, vẫn 32 EXECUTE và 15 barrier runtime, barrier writer trên liên kết còn nguyên |
| video_ai_logic_test, đoạn đầu | RLS baseline với app_writer đạt ca Seller A/B bị chặn, Admin ẩn và không gỡ được |
| video_ai_logic_test, đoạn sau | Thân hàm INVOKER đạt các ca kiểm trong tệp, gồm chéo shop, sai sản phẩm, thời hạn, mức cận, terminal, hoàn tác, phát hành, thứ tự ID trên trang, ẩn, xóa và Q6 |
| video_ai_concurrency | Quan sát pg_blocking_pids trên hai kết nối. Commit thắng giữ thời lượng đầu, rollback cho phép phiên sau hoàn tất, xóa thắng trả P0V02. Đạt 3/3 |

Các ca baseline đặt SET SESSION AUTHORIZATION app_runtime hoặc SET LOCAL ROLE app_writer trên phiên cục bộ. Chưa kiểm login DSN runtime. Logic 006 chạy bằng postgres với 10 hàm và 2 helper INVOKER do app_owner tạo, không mở EXECUTE cho runtime. Các role hạn chế không được kiểm chứng chạy thành công hàm 006. Cần T020–021 sau duyệt quyền, kiểm lại cả policy và trigger bằng role thật. Không suy ra khả năng xác minh MP4, ký Storage, mở trang trên client hoặc trạng thái Hosted.


## Sprint 11C · Recovery & Release Blocker Fixes

Worktree `feat/backend-video-api`, baseline `07c86aa216e7f15405fe7415dfae44a53e6b98aa`. Lần chạy đầu foundation 11B tái hiện đạt 130 PASS/72 ignored; targeted loopback đạt 6 PASS. T019 PG #15 tái hiện lỗi observer: đọc view Guest không có Guest transaction context, 0/15 ID; sửa fixture đối chiếu độc lập bằng điều kiện public từ bảng gốc, giữ assertion. Runner 11B không có trong worktree, thay bằng runner local 11C; chỉ dùng PostgreSQL giả lập loopback, không dùng DSN Hosted.

```powershell
$bin = Join-Path $env:TEMP 'smartshop-t006-tools/pgsql/bin'
& ./supabase/tests/database/run_local_pg_11c.ps1 -Bin $bin
Push-Location supabase/functions
deno check api-v1-public/index.ts api-v1-private/index.ts
deno lint . ../tests/edge
deno task test:foundation
deno test --cached-only --frozen --no-prompt --allow-read=../tests/fixtures --allow-net=127.0.0.1 --filter '/Loopback|Local HTTP E2E/' ../tests/edge/public_videos_test.ts ../tests/edge/video_quota_test.ts ../tests/edge/video_storage_http_test.ts
Pop-Location
```

| Nhóm | Kết quả cuối (exit 0 mỗi nhóm) | Môi trường |
| --- | --- | --- |
| check/lint | 2 entrypoint, 47 tệp | Offline |
| foundation | 131 PASS, 0 FAIL, 72 ignored | Offline/mock |
| HTTP loopback | 3 PASS (T022, T006c, Storage TUS/Range) | Deno HTTP thật, adapter mô phỏng |
| DB Context | 9 PASS, trong đó 7 trước đây ignored | #15 SCRAM app_runtime; 2 ca offline đã tính foundation |
| Catalog lịch sử | 10 PASS | #6 fixture chuẩn, 10 ignored được kiểm |
| Catalog access | 8 PASS trên #7; 7 PASS trên #15 | #7 snapshot ACL 16 writer barrier; #15 Q5 ACL riêng. 3 ca thiếu evidence thuộc nhóm này |
| Q5 ACL, sealed, Video/AI | ACL SQL PASS; sealed #14 1 PASS; HTTP #15 2 PASS | PG 17.12 thật, SCRAM app_runtime; Storage, Redis, AI mock |
| T019 | 1 PASS: 32 câu, 15 answered/17 no_match, 15/15 ID, 0/30 claim sai, 15/15 link, 0 lỗi | PG #15 thật + mock LLM; Q4 thật chưa chạy |
| 7 nhóm regression #15 | Cart 9, Addresses 6, Checkout 5, Orders 4, Identity 4, Admin 3, Seller 2 = 33 PASS | Các DB clone mới, SCRAM app_runtime |

M05 đóng 20 ca thiếu evidence (7 Context + 10 Catalog + 3 Catalog access); các mốc lịch sử và hiện hành kiểm riêng, không cộng trùng. Q5 SQL invariant đúng 42 EXECUTE, 15/0 barrier runtime/writer, 15 cột đọc và 0 direct DML. Mỗi runner dừng và dọn cluster riêng.

11C thay ranh giới MP4 10E: Q1 tối đa 8 Range, 2.000.000 byte và 5 giây; strict Content-Range/strong ETag/If-Match, bounded stream; kiểm sample_description_index, overlap xuyên track và toàn bộ video sample framing trong ngân sách. Ba reproduction H01 bị từ chối; mock fixture 3 MB đạt giới hạn. Không có bằng chứng giải mã đầy đủ hoặc hỗ trợ mọi tệp 50 MB thực tế; hết ngân sách trả 503 và giữ riêng tư. Lead cần duyệt cơ chế verifier có tài nguyên phù hợp nếu thiết bị thật vượt Q1. H03 loopback chỉ đạt với adapter mô phỏng, chờ TUS/Storage/CDN thật. Q3, Q4, T023 và Hosted giữ mở.

## Sprint 12A & 12A.1 · Nghiệm thu & Đóng Q1 Media (`PA-1 Approved`) + Storage Loopback (19/12/2026)

Kiểm thử có mục tiêu (targeted Video & Storage + `git diff --check`, không chạy lại full regression backend):

```powershell
Set-Location C:\Users\ADMIN\Documents\smartshop-ai-video-api
deno check --config supabase/functions/deno.json supabase/functions/api-v1-public/index.ts supabase/functions/api-v1-private/index.ts supabase/functions/_shared/video_storage.ts supabase/functions/_shared/seller_videos.ts supabase/functions/_shared/public_videos.ts supabase/tests/edge/seller_videos_test.ts supabase/tests/edge/public_videos_test.ts supabase/tests/edge/video_storage_http_test.ts supabase/tests/edge/video_q1_storage_acceptance_test.ts
deno lint --config supabase/functions/deno.json supabase/functions/_shared/storage.ts supabase/functions/_shared/video_storage.ts supabase/functions/_shared/seller_videos.ts supabase/functions/_shared/public_videos.ts supabase/tests/edge/storage_test.ts supabase/tests/edge/seller_videos_test.ts supabase/tests/edge/public_videos_test.ts supabase/tests/edge/video_storage_http_test.ts supabase/tests/edge/video_q1_storage_acceptance_test.ts
deno test --config supabase/functions/deno.json --cached-only --frozen --no-prompt --allow-read=supabase/config.jsonc,supabase/tests/fixtures supabase/tests/edge/storage_test.ts supabase/tests/edge/seller_videos_test.ts supabase/tests/edge/public_videos_test.ts supabase/tests/edge/video_storage_http_test.ts supabase/tests/edge/video_q1_storage_acceptance_test.ts
deno test --config supabase/functions/deno.json --cached-only --frozen --no-prompt --allow-net=127.0.0.1 --allow-read=supabase/config.jsonc,supabase/tests/fixtures supabase/tests/edge/public_videos_test.ts supabase/tests/edge/video_storage_http_test.ts supabase/tests/edge/video_q1_storage_acceptance_test.ts
git diff --check
```

| Lệnh / Nhóm 12A.1 | Exit | Kết quả (không cộng trùng) | Môi trường / Mức bằng chứng |
| --- | :---: | --- | --- |
| `deno check`, `deno lint` (9 tệp) & `git diff --check` | `0` | `9/9` tệp đạt, `0` lỗi lint/type/whitespace | Offline tĩnh |
| Targeted Offline Video/Storage (`5` tệp test) | `0` | `11 passed, 0 failed, 3 ignored` (`storage_test` `3/3`, `seller_videos_test` `3/3`, `public_videos_test` `3/4`, `video_storage_http_test` `1/2`, `video_q1_storage_acceptance_test` `1/2`) | Synthetic structural fixtures + fixture MP4 đa chunk `1.331 B` |
| Targeted Loopback HTTP (`--allow-net=127.0.0.1`, `3` tệp test) | `0` | `8 passed, 0 failed` (gồm tải TUS chunk `6 MB` cho tệp `49,95 MB / 59,9s` `tail-moov co64` -> `V2 200 ready`, đổi `ETag` giữa chừng -> `503` fail-closed, cùng 9 mục TUS/resume/scope/overwrite/30m-vs-2h expiry/private/Range `206`) | HTTP Loopback (`Deno.serve` + `createSupabaseVideoStorageAdapter` thật) |
| Real Local Supabase Storage & Actual Device Media (`T023`) | — | **`BLOCKED` local** (thiếu `docker`, `supabase` CLI, `ffmpeg`/`ffprobe`) · **`NOT VERIFIED` thiết bị thật** | Chờ kiểm chứng cùng Member A |
| Hosted Supabase Storage (`fflaqgakytndxbmrhlkt`) | — | **`NOT VERIFIED`** (chờ phê duyệt cổng Hosted) | Cloud |

### Bảng đo Tài nguyên Q1 `PA-1` (`8 Range requests / 2.000.000 bytes / 5.000 ms`)

| Kịch bản (`video_q1_storage_acceptance_test.ts`) | Cỡ tệp | Bố cục | Range reqs | Bytes đọc | Thời gian | Heap Δ | Kết quả |
| --- | ---: | --- | ---: | ---: | ---: | ---: | --- |
| Small fixture đĩa (`3,0s`) | `1.331 B` | fast-start / tail-moov | `2` | `1.331 B` | `0,29–2,99 ms` | `<= +139 KiB` | `PASS (200 ready)` |
| Small đa chunk gần 60s (`59,9s`, `1.797` H.264 + `2.579` AAC) | `1.920.000 B` | fast-start / tail-moov `co64` | `2` | `1.920.000 B` | `1,91–2,11 ms` | `<= +1.259 KiB` | `PASS (200 ready)` |
| Small `59,9s` hỏng sample `#2` / `#900` / `#1796` | `1.920.000 B` | fast-start | `2` | `1.920.000 B` | `1,10–1,81 ms` | `<= +562 KiB` | `REJECT (422 MEDIA_INVALID)` |
| Medium đa chunk (`30,0s`, `900` H.264 + `1.292` AAC) | `12.500.000 B` | fast-start / tail-moov | `4` / `6` | `217.648–217.664 B` | `0,34–0,64 ms` | `+229..+242 KiB` | `PASS (200 ready)` |
| Near-limit gần 60s (`59,9s`, `1.797` H.264 + `2.579` AAC) | `49.950.000 B` | fast-start / tail-moov `co64` | `4` / `6` | `430.611–430.627 B` | `0,43–0,66 ms` | `+380..+451 KiB` | `PASS (200 ready)` |
| Near-limit sai `moov`/cỡ (`>50MB`, `60,034s`, `hvc1`, spoofed `stts`, sai `stco`) | `49.950.000 B` | fast-start / tail-moov | `0–3` | `0–74.542 B` | `0,11–0,28 ms` | `<= +16 KiB` | `REJECT (422 MEDIA_INVALID)` |
| Near-limit `H01-R1` (`stsc 999`) & `H01-R2` (overlap xuyên track) | `49.950.000 B` | tail-moov / fast-start | `3` / `1` | `74.514 / 65.536 B` | `0,22–0,74 ms` | `+23..+433 KiB` | `REJECT (422 MEDIA_INVALID)` |
| Near-limit `H01-R3` hỏng tại vùng lấy mẫu (đầu `#2`, giữa `#898/#900`, cuối `#1796`) | `49.950.000 B` | fast-start / tail-moov | `2–5` | `164.781–430.611 B` | `0,48–1,00 ms` | `+370..+386 KiB` | `REJECT (422 MEDIA_INVALID)` |
| Near-limit cạn ngân sách (vượt `8` Range reqs hoặc trần byte `65.540 B`) | `49.950.000 B` | tail-moov / fast-start | `8` / `1` | `65.648 / 65.536 B` | `0,66–1,09 ms` | `+43..+327 KiB` | `FAIL-CLOSED (503 MEDIA_UNAVAILABLE)` |
| Giới hạn tồn dư PA-1: hỏng riêng frame trung gian không lấy mẫu (`sample #450 ~ 12,5 MB`) | `49.950.000 B` | fast-start | `4` | `430.611 B` | `0,49 ms` | `+380 KiB` | `200 ready` *(Residual limitation đã công bố)* |


## Sprint 12C · Kiểm tra có chọn lọc ngày 19/12/2026

Từ `supabase/functions`, Deno dùng dependency có sẵn. Các lệnh dưới đây chỉ chạy kiểm tra tĩnh và mock.

```powershell
$files = @('_shared/ai_chat.ts','_shared/video_quota.ts','../tests/edge/ai_chat_test.ts','../tests/edge/video_quota_test.ts','../tests/edge/redis_q3_live_test.ts','../tests/edge/ai_eval_t019_test.ts')
deno check --cached-only --frozen @files
deno lint @files
deno test --cached-only --frozen --no-prompt --allow-net=127.0.0.1 --allow-read=../tests/fixtures ../tests/edge/ai_chat_test.ts ../tests/edge/video_quota_test.ts
```

**Lệnh nghiệm thu đã dùng.** Chỉ chạy khi có quyền cho đúng môi trường và lượt đo. Không dùng snippet này để chạy lại Gemini theo quyền một lần của 12C. Giữ nguyên biến nhà cung cấp do Lead cấp trong tiến trình, không ghi ra file.

```powershell
# Q3 từ supabase/functions, chỉ trên Upstash Test đã xác nhận
$env:SMARTSHOP_Q3_TEST = 'approved'
deno test --cached-only --frozen --no-prompt --allow-net=127.0.0.1,peaceful-kid-257946.upstash.io:443 --allow-env=SMARTSHOP_Q3_TEST,SMARTSHOP_REDIS_REST_URL,SMARTSHOP_REDIS_REST_TOKEN ../tests/edge/redis_q3_live_test.ts
```

```powershell
# Q4 từ gốc repo, PowerShell 7 riêng, chỉ khi được duyệt một lượt mới
$env:SMARTSHOP_GEMINI_LIVE_EVAL = 'approved'
$env:SMARTSHOP_GEMINI_PACE_MS = '5000'
$bin = Join-Path $env:TEMP 'smartshop-t006-tools/pgsql/bin'
& ./supabase/tests/database/run_local_pg_11c.ps1 -Bin $bin -LiveT019Only
```

Cờ `-LiveT019Only` kiểm model chính xác `gemini-3.5-flash-lite`, tạo cụm 127.0.0.1 tạm bằng SCRAM, áp 15 migration rồi chỉ chạy filter `Real PostgreSQL` trong `ai_eval_t019_test.ts`. Deno chỉ truy cập loopback và `generativelanguage.googleapis.com:443`. Không dùng DSN dự án, không chạy lại bộ hồi quy 11C. Lỗi dừng lượt đo, không retry. Không dùng số câu HTTP để suy số lượt phát sinh token. Xem [bằng chứng đã lọc](../../docs/testing/video-ai-provider.md#4-sprint-12c--19122026--q3-pass).


| Kiểm tra 12C | Exit | Kết quả |
| --- | ---: | --- |
| Deno check, lint | 0 | 6 tệp. Lint ban đầu exit 1 do khai báo hàm trong block, đã sửa và kiểm lại. |
| AI và quota mock | 0 | 8 PASS, 0 fail, gồm Redis REST loopback và privacy âm trước khi gọi thật |
| Q3 HTTP + Upstash Test | 0 | 1 PASS, 0 fail |
| T019 PG #15 SCRAM + Gemini thật | 1 | 0 PASS, 1 fail, 1 lọc bỏ. Q10 nhận HTTP 503, còn 22 câu chưa chạy. Không retry. |
| Sau lỗi, check/lint T019 và `deno test --cached-only --frozen --no-prompt --allow-read=../tests/fixtures --filter 'T019 wire guard' ../tests/edge/ai_eval_t019_test.ts` | 0 | 1 PASS, 2 lọc bỏ, không mạng, không chạy benchmark |
| `git diff --check` | 0 | Tệp tracked, chỉ cảnh báo LF/CRLF |


## Sprint 12C.1 · T019 từ Q01, độc lập với 12C

Chỉ dùng phê duyệt một lần của Lead cho 12C.1. Lệnh dưới đây ghi lại lần chạy đã khởi động, không cấp quyền chạy lại. Lệnh 5.000 ms ở mục 12C là lịch sử. Cả runner và harness hiện bắt buộc 15.000 ms. Không dùng số liệu của 12C để tính kết quả mới.

Từ `supabase/functions`, kiểm tra riêng harness và bộ lọc payload, không cấp mạng cho test này.

```powershell
$t = '../tests/edge/ai_eval_t019_test.ts'
deno check --cached-only --frozen $t
deno lint $t
deno test --cached-only --frozen --no-prompt --allow-read=../tests/fixtures --filter 'T019 wire guard' $t
```

Từ gốc repo trong PowerShell 7 riêng, dùng key và model kế thừa, kiểm tra đúng `gemini-3.5-flash-lite`. Không hiển thị biến nhạy cảm.

```powershell
$env:SMARTSHOP_GEMINI_LIVE_EVAL = 'approved'
$env:SMARTSHOP_GEMINI_PACE_MS = '15000'
$bin = Join-Path $env:TEMP 'smartshop-t006-tools/pgsql/bin'
& ./supabase/tests/database/run_local_pg_11c.ps1 -Bin $bin -LiveT019Only
```

Chỉ chạy filter `Real PostgreSQL`. Cụm tạm PostgreSQL 17.12 trên loopback, SCRAM `app_runtime`, 15 migration. Tối đa 32 POST, mỗi câu tối đa một lần. Mỗi lượt chờ LLM tối đa 8.000 ms, tối đa 500 token đầu ra. Các câu không có ứng viên trả về tại backend. Dừng khi lỗi, không retry hoặc đổi model. Không gọi Redis hay Hosted. Kiểm tra tĩnh exit 0, wire guard 1 PASS và 2 filtered out, exit 0. [Bằng chứng riêng 12C.1](../../docs/testing/video-ai-provider.md).


Kết quả `-LiveT019Only` 12C.1, exit 0, 1 PASS, 0 fail, 2 filtered out, 7 phút 59 giây. Hoàn tất 32/32 ca qua HTTP, 17 generation, 15 answered, 17 no_match, 0 lỗi. Kiểm 15/15 ID và liên kết, 0/30 phát biểu sai, orders và cart_items đều 0 → 0. PostgreSQL đã dừng. Không chạy lại với phê duyệt này.
