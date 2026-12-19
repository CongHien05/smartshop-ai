# SmartShop AI — Backend Member B State & Handoff

> Nguồn trạng thái ngắn gọn cho phiên Antigravity mới (không thay thế tài liệu Approved trong `docs/` và `specs/`). Cập nhật sau mỗi sprint.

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
