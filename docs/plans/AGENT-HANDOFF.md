# Bàn giao SmartShop AI · Cuối phiên chiều 19/12/2026 · Hosted NO-GO

## Sprint 13C.4 · Điểm tiếp tục hiện hành

**Hosted NO-GO.** Lead và nhóm đã duyệt ngoại lệ G2 có điều kiện cho đúng một đợt #6–15 trên smartshop-ai-migration-test. Chỉ áp dụng nếu xác minh toàn bộ dữ liệu là fixture có thể dựng lại. Chấp nhận mất trạng thái ngoài fixture và khả năng ánh xạ lại UUID Auth. Thay yêu cầu snapshot, bản thứ hai, retention, diễn tập snapshot và đo RPO/RTO bằng T010 và quy trình tái tạo đã kiểm chứng. Không áp dụng cho dữ liệu thật, môi trường khác hoặc đợt sau. T011 Hosted vẫn NOT VERIFIED.

Tiếp theo xin duyệt [lệnh A2 chỉ đọc, D2 và đề xuất D3](BACKEND-STATE.md#sprint-13c4). Cần xác nhận đích cách ly, chưa được kết nối Test. Dùng SHA checkpoint sau khi đối chiếu upstream, không dùng migration CRLF. Mỗi bước ghi và triển khai cần duyệt riêng. Giữ P0 mô hình gợi ý, gồm TF-IDF với cosine, các mô hình đối chứng, SVD, mô hình lai, đánh giá độc lập và tích hợp Research Lab trên Web/Mobile. Không dùng bộ một sản phẩm để huấn luyện.

## Sprint 13C.3 · Điều chỉnh phạm vi theo hạn P0

**Hosted NO-GO.** Lead hoãn Google Drive, không cài công cụ mã hóa hoặc bật BitLocker. Tạm dừng các lệnh tạo kho bên dưới. Không tạo dump rõ. Có thể tái tạo demo #1–5 từ Git và fixture giả, nhưng không khôi phục nguyên trạng Test theo thời điểm. Bằng chứng T010 cục bộ được giữ nguyên. T011 Hosted vẫn NOT VERIFIED.

**Tiếp theo** trình Lead và nhóm [một quyết định về G2 cho Test](BACKEND-STATE.md#sprint-13c3-min). Trước khi được duyệt chỉ chuẩn bị cục bộ. Nếu duyệt, xin phép kiểm tra chỉ đọc Test, dừng nếu có dữ liệu ngoài fixture hoặc yêu cầu giữ nguyên UUID chưa giải quyết. Không chạy bootstrap trên Test hiện hữu. D2, D3 và mọi thao tác Hosted hoặc Git vẫn cần duyệt riêng.

Ưu tiên đặc tả P0 gợi ý sản phẩm và chuẩn bị dữ liệu ngay khi được giao trong lúc chờ Hosted. Giữ lộ trình 13C–17 bên dưới. Chưa commit 11 tệp, chưa có SHA checkpoint mới để đối chiếu remote.

## Sprint 13C.3 · Lịch sử kiểm tra kho trước khi điều chỉnh

**G2 dừng tại bước xác minh mã hóa.** Lead xác nhận chỉ tài khoản Windows ADMIN vận hành kho. Chưa tạo Backups, chưa sửa ACL, chưa kết nối Test hoặc sao lưu. Kiểm tra BitLocker bị từ chối quyền. Xem [bằng chứng và lệnh B chờ duyệt](BACKEND-STATE.md#sprint-13c3). Lead tự tải bản mã đã kiểm hash lên Google Drive / My Drive / SmartShopAI-Backups, không cấp quyền truy cập tài khoản ngoài hoặc tải tự động. Chưa có bản thứ hai.

Tiếp theo xác minh mã hóa ổ C và cơ chế mã hóa tệp độc lập trước khi ghi dữ liệu. Chờ duyệt lệnh tạo kho. Duyệt riêng lệnh đọc Test và diễn tập local. T011 Hosted vẫn mở. Giữ 11 tệp sửa chưa stage, B1/C1/D1, quyết định P0 và lộ trình 13C–17 bên dưới. Hosted NO-GO.

## Sprint 13C.2 · Lịch sử

Project Lead và nhóm đã duyệt C1 cục bộ. Public giữ Guest và `verify_jwt=false`, private bật `verify_jwt=true`, tiếp tục xác thực trong handler và phân quyền từ DB. [Bằng chứng 13C.2](BACKEND-STATE.md#sprint-13c2). Chưa xác minh relay Hosted. Giữ cả 11 tệp chưa stage. Tiếp theo chốt A2, D2, D3 riêng và chuẩn bị đặc tả P0 sau khi được giao. Không triển khai từ lệnh private cũ.

**Quyết định P0 đã duyệt, chờ Spec Kit.** B phụ trách dữ liệu, huấn luyện tái lập, đánh giá độc lập, tích hợp backend và frontend cho mô hình gợi ý sản phẩm thực. So sánh độ phổ biến, nội dung TF-IDF và độ tương đồng, lọc cộng tác SVD và mô hình lai. Lưu mô hình và bằng chứng thí nghiệm, tích hợp AI Research Lab, tận dụng FairFeed, IntentPilot và giao diện gợi ý hiện hữu khi phù hợp. A tiếp tục UI/UX. Xếp hạng video cá nhân và gói theo ngân sách có điều kiện. Loại trừ huấn luyện và tinh chỉnh LLM.

Lộ trình đến 21/12/2026 còn mở. 13C chuẩn bị backend và Hosted → 13D triển khai Hosted → 14 tích hợp frontend và backend → 15 huấn luyện và đánh giá → 16 tích hợp gợi ý và kiểm thử E2E cuối → 17 rà soát phát hành và xét hợp nhất PR #22.

## Sprint 13C.1 · Lịch sử

Lead đã duyệt phạm vi cục bộ. B1/D1 đã sửa hai loader và kiểm thử ngoại tuyến, 138 đạt, 0 lỗi, 74 bỏ qua. [Bằng chứng và trạng thái Git](BACKEND-STATE.md#sprint-13c1). Giữ nguyên hai checkpoint cũ và bốn tệp thay đổi bổ sung, chưa stage. Không chạy lại Q3, T019 hay bootstrap.

**Tiếp theo** trình nhóm quyết định C1 và Lead chốt R1/R2 theo [phụ lục 13C.1](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md). D2 và D3 mới có đề xuất. Test vẫn #1–5, chưa chạy #6–15. Hosted NO-GO. Chưa có quyền thao tác Git, backup, restore, triển khai, gọi provider hay ghi dữ liệu.

## Sprint 13B–13C · Lịch sử

Nhánh `feat/fullstack-integration`, HEAD `90afaedb0b5374679f07f0a304f4f21a9f2d8a26`, PR nháp #22. Cây làm việc sạch trước khi ghi checkpoint vào hai tệp bàn giao. Hạn chốt P0 ngày 21/12/2026. Các nhánh, SHA và lệnh khôi phục phiên từ 12D.2 trở về trước bên dưới chỉ dùng để tra cứu lịch sử.

**13B · Lead đã nghiệm thu.** Web và Mobile khởi động thủ công thành công. Web TypeScript và production build exit 0, tạo 56/56 trang, ESLint 0 lỗi và 20 cảnh báo. Mobile TypeScript, ESLint và Expo web export đều exit 0. Lead xác nhận Git toàn vẹn. Tích hợp FE–BE trên Hosted và T023 vẫn mở.

**13C · Đã điều tra, chưa sửa.** Bộ PostgreSQL 17.12 tại `D:\PostgreSQL\bin` có cả `pg_dump` và `pg_restore`. Chưa xác minh mã hóa và ACL kho sao lưu. Loader private chỉ đọc publishable key số ít. Cờ JWT private của 003/config mâu thuẫn với API/001. F1 liên quan đến pool DB thực dùng, F2 liên quan đến CRLF của 14 migration. Hồi quy xác thực ngoại tuyến đạt 20, lỗi 0, bỏ qua 1. Xem [bằng chứng, quyết định A1–D3 và ma trận G1–G11](BACKEND-STATE.md#sprint-13c).

**Tiếp theo · Sprint 13C.1 — Approved Local Blocker Remediation.** Tất cả quyết định A1–D3 đang chờ Lead. Tên sprint không cấp quyền thực hiện. Sau khi có quyết định bằng văn bản, chỉ xử lý hạng mục local được duyệt theo Spec Kit hiện có, cập nhật tài liệu liên quan trước khi sửa mã và kiểm thử hồi quy. Đề xuất giữ public `verify_jwt=false`, bật private `true` và giữ kiểm tra JWT trong handler, chờ nhóm xem xét.

Giữ nguyên 38/38 handler local, Q5, Q3 và Q4/T019 32/32 đã nghiệm thu. Không chạy lại benchmark, không seed lại T010. Bảo toàn fixture identity, seller và audit. Mỗi thao tác Hosted, backup, restore, migration, sử dụng provider hoặc ghi Git cần phê duyệt riêng.

## Lịch sử · Sprint 12D.2 · REVIEW · Hosted NO-GO

Đã soạn [runbook Sprint 12D.2](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md) theo 11 cổng riêng. Giữ nguyên checkpoint 12C.1 bên dưới làm lịch sử. Đọc runbook và BACKEND-STATE trước khi tiếp tục. Không chạy lại 12D.2 hoặc coi lệnh đề xuất là phê duyệt. Duy nhất Test `fflaqgakytndxbmrhlkt`, bảo toàn fixture identity/seller. Không tái kiểm Hosted, không chạy acceptance hay gọi provider trong sprint này.

- Nhánh `feat/backend-video-api`, HEAD `07c86aa216e7f15405fe7415dfae44a53e6b98aa`. Sau khi thêm runbook có 5 tệp M, 33 mục chưa theo dõi, 0 staged. Manifest G1 gồm 48 tệp thực. Độ mới remote chưa xác minh.
- Bước kế tiếp là Lead review RC, JWT relay private và publishable key. Xác nhận binary CLI 3.4.0, bổ sung bộ PG17 có pg_dump sau duyệt, quyết định phương án R1/R2 và người giữ bản sao. Không áp #6–15 khi chưa có backup, chứng minh khôi phục và duyệt Hosted riêng. Không seed lại T010.
- Chưa có quyền triển khai, cấp credentials, tạo bucket, seed, dùng thêm Redis/Gemini hay ghi Git. Storage thật, Member A và T023 còn mở. Giữ P0 trước 007/008.

## Checkpoint lịch sử · Sprint 12C.1

## SESSION RESTORE PROMPT

Resume SmartShop AI as Backend Member B in `C:\Users\ADMIN\Documents\smartshop-ai-video-api` on `feat/backend-video-api`, HEAD `07c86aa216e7f15405fe7415dfae44a53e6b98aa`. The Project Lead accepted Sprint 12C.1 on 19 December 2026. P0 freeze is 21 December. Preserve all uncommitted work, including untracked Feature 006 files. The checkpoint has 0 staged, 5 modified tracked files and 32 untracked entries. Tracked diff +218/−24, diff check exit 0 with LF/CRLF warnings only. HEAD alone does not contain the accepted work.

Read `docs/plans/BACKEND-STATE.md` and `docs/plans/AGENT-HANDOFF.md` first. Follow `.specify/memory/constitution.md`, `docs/SRS-SmartShop-AI-v1.1.md`, `docs/architecture/SYSTEM-ARCHITECTURE-v1.0.md`, `docs/database/DATABASE-DESIGN-v1.0.md`, `docs/api/API-DESIGN-v1.0.md` and `specs/006-video-ai/` including Q5 contracts. Use the existing quickstart and `docs/testing/video-ai-provider.md` §§4–6 for evidence. Older sprint sections are historical.

Keep the shared Web/Mobile API, Deno Supabase Edge Functions `api-v1-public` and `api-v1-private`, verified JWT actor context, PostgreSQL RLS and least-privilege SCRAM `app_runtime`. Keep private signed media, distributed Redis quotas that fail closed, structured shopping intent and public catalogue candidates only, with server-side ID, price, stock and visibility rechecks. Preserve approved contracts and permissions.

The accepted local baseline includes 38/38 handlers (7 public, 31 private), 15 migrations, PostgreSQL 17.12. Q5 passed with RLS on 16 tables, 42 EXECUTE grants, 15 SELECT columns, 0 direct DML and 15/0 runtime/writer barriers. Sprint 11C regression passed. Q1 PA-1 passed locally with mandatory structural checks and start/middle/end H.264 sampling within 8 Range reads, 2,000,000 bytes and 5 seconds. Corruption outside sampled regions can escape detection on larger files. Full decoding and device playback remain unverified.

Real Upstash Test Q3 passed 12/12. Sprint 12C Gemini stopped at Q10 with HTTP 503 after 9 successes, leaving 22 unexecuted. Preserve it separately. The independent 12C.1 Free Tier run of `gemini-3.5-flash-lite` passed T019/SC3 from Q01, 32/32 cases, 15 answered, 17 no_match, 17 generations, 15/15 grounded IDs and 15/15 public links. Zero incorrect price or stock claims, observed privacy violations, provider errors, timeouts or cart/order side effects. Gemini P50/P95 692/1,317 ms, local gateway 596/873 ms, 5,772 tokens. Live approvals are spent.

Antigravity supplied the Project Lead-accepted read-only preflight for Supabase migration Test `fflaqgakytndxbmrhlkt`. PASS on PostgreSQL 17.12, TLS verify-full and hardened passfile ACL. Journal contains exactly foundation migrations 1–5. Migrations 6–15 remain unapplied on Test. Baseline has 16 application tables, historical T010 PASS, zero Storage buckets, objects and policies, empty categories and products. Preserve identity and seller fixtures. Antigravity reported zero Hosted mutations. Codex did not repeat this check. Development is out of scope.

The recommended next task is Sprint 12D.2 Deployment Preparation, pending direction. Prepare a release candidate and Git integration plan, validated backup and recovery plan, Supabase CLI/toolchain readiness and secure runtime credential provisioning plan. Identify explicit approvals for migrations 6–15, private `smartshop-media` bucket creation, Edge Function deployment and catalogue seed. Keep real Supabase Storage acceptance, T023 platform/playback/device/performance checks and Member A Web/Mobile integration open.

Hosted deployment remains NO-GO until the relevant gates are satisfied. This handoff grants no approval for Hosted access, provider calls, repeated tests or audits, changes to code, migrations, permissions or frontend, credential disclosure, Git writes, PRs or deployment. Keep P0 first. Feature 007 AI Video Copilot and Feature 008 Hybrid Video Feed remain proposed P1 work only.

## Git · 19/12/2026 · Chốt phiên trước 12D.2

`git status --short` giữ nguyên danh sách trước và sau cập nhật hai tài liệu. Git gộp `specs/006-video-ai/` thành một mục. `git diff --stat` chỉ tính tệp đã theo dõi, không tính tệp bàn giao này. Trước khi chốt phiên, diff là +198/−24. Sau khi chốt, `git diff --check` exit 0, chỉ cảnh báo LF/CRLF.

```text
 M docs/plans/BACKEND-STATE.md
 M supabase/functions/_shared/checkout.ts
 M supabase/functions/_shared/gateway.ts
 M supabase/functions/_shared/seller_products.ts
 M supabase/tests/edge/identity_gateway_access_test.ts
?? docs/plans/AGENT-HANDOFF.md
?? docs/testing/video-ai-hosted-readiness.md
?? docs/testing/video-ai-platform.md
?? docs/testing/video-ai-provider.md
?? specs/006-video-ai/
?? supabase/functions/_shared/ai_chat.ts
?? supabase/functions/_shared/public_videos.ts
?? supabase/functions/_shared/seller_videos.ts
?? supabase/functions/_shared/video_quota.ts
?? supabase/functions/_shared/video_storage.ts
?? supabase/migrations/20261218120000_video_ai_rls.sql
?? supabase/tests/database/run_local_pg_11c.ps1
?? supabase/tests/database/video_ai_concurrency.ps1
?? supabase/tests/database/video_ai_local.ps1
?? supabase/tests/database/video_ai_logic.sql
?? supabase/tests/database/video_ai_logic_test.sql
?? supabase/tests/database/video_ai_q5_acl_test.sql
?? supabase/tests/database/video_ai_q5_roles_test.sql
?? supabase/tests/database/video_ai_rls_test.sql
?? supabase/tests/edge/_video_test_helpers.ts
?? supabase/tests/edge/ai_chat_test.ts
?? supabase/tests/edge/ai_eval_t019_test.ts
?? supabase/tests/edge/public_videos_test.ts
?? supabase/tests/edge/redis_q3_live_test.ts
?? supabase/tests/edge/seller_videos_test.ts
?? supabase/tests/edge/video_ai_access_test.ts
?? supabase/tests/edge/video_q1_storage_acceptance_test.ts
?? supabase/tests/edge/video_quota_test.ts
?? supabase/tests/edge/video_storage_http_test.ts
?? supabase/tests/fixtures/ai_eval_30_queries_vi.json
?? supabase/tests/fixtures/real_h264_aac_faststart.mp4
?? supabase/tests/fixtures/real_h264_aac_tailmoov.mp4

docs/plans/BACKEND-STATE.md                        |  98 ++++++++++++++---
 supabase/functions/_shared/checkout.ts             |   8 ++
 supabase/functions/_shared/gateway.ts              | 118 +++++++++++++++++++--
 supabase/functions/_shared/seller_products.ts      |   4 +
 .../tests/edge/identity_gateway_access_test.ts     |  14 ++-
 5 files changed, 218 insertions(+), 24 deletions(-)
```

## Nghiệm thu Sprint 12C.1

**Q4/T019 ACCEPT** trên nhánh `feat/backend-video-api`, nền `07c86aa`. [Bằng chứng §6](../testing/video-ai-provider.md) · [Lệnh](../../specs/006-video-ai/quickstart.md). Lượt mới từ Q01 chạy đủ 32/32 trên PostgreSQL 17.12 SCRAM #15 và HTTP local, Gemini Free Tier thật. 17 generation, 15 answered, 17 no_match, 15/15 ID và link hợp lệ, 0/30 sai giá/tồn, 0 lỗi. Cart và đơn đều 0 → 0. Không ghép số liệu của 12C.

Giữ Q1 PA-1 local và Q3 đã đạt. Đã dùng hết phê duyệt một lượt 12C.1, không gọi thêm Gemini. T023 và Storage thật còn mở. Lead báo Hosted read-only preflight PASS, chưa duyệt triển khai. Không truy cập Hosted trong 12C.1.

## Sprint 12C · 19/12/2026 · Lịch sử

**BLOCKED** trên `feat/backend-video-api` tại `07c86aa216e7f15405fe7415dfae44a53e6b98aa`. Giữ 38/38 handler, 15 migration và toàn bộ thay đổi trước sprint. [Bằng chứng](../testing/video-ai-provider.md) · [Lệnh](../../specs/006-video-ai/quickstart.md).

- Q3 PASS trên Upstash Test thật qua hai adapter và HTTP local. 51 EVAL, 16 lệnh quan sát, ba scope trả 429 và Retry-After 60 giây. Đã thấy khóa hết TTL và phục hồi. Tiêm lỗi trả 503. DB, Storage và AI của Q3 là mock.
- Q4/T019 BLOCKED trên PostgreSQL 17.12 local SCRAM, HTTP thật và `gemini-3.5-flash-lite` Free Tier. Một lượt duy nhất, 10 generation, 9/9 ID đúng, 0 timeout. Gemini trả 503 tại Q10. Q11–Q32 chưa chạy. Không suy tổng lỗi giá/tồn từ mock. Bộ đếm một phần đã được thêm sau sự cố, chỉ kiểm tra offline.
- **Không gọi thêm Gemini** khi chưa có quyết định mới. Lead kiểm tra tình trạng dịch vụ và cân nhắc duyệt lại. Không có thay đổi Hosted, billing, mã production, SQL hoặc Frontend trong 12C. Storage thật và T023 còn mở. Hosted NO-GO. Các mốc cũ bên dưới giữ làm lịch sử.

## Sprint 10E · 18/12/2026

**Nền** Baseline chung `07c86aa216e7f15405fe7415dfae44a53e6b98aa`.
- **Codex workspace (`C:\Users\ADMIN\Documents\smartshop-ai-clean`, nhánh `feat/backend-video-ai`):** Giữ nguyên trạng thái 10B, không chỉnh sửa.
- **Antigravity workspace (`C:\Users\ADMIN\Documents\smartshop-ai-video-api`, nhánh `feat/backend-video-api`):** Đã sao chép có kiểm soát 21 tệp từ Codex (`0` lệch SHA-256), hoàn thiện **38/38 handler local** (`V1–V8` + `A1 POST /ai/chat`) và kiểm thử hội tụ trên PostgreSQL 17.12 local cô lập đủ **15 migrations**. Feature Freeze 21/12. [Plan](../../specs/006-video-ai/plan.md) · [Tasks](../../specs/006-video-ai/tasks.md) · [Quickstart](../../specs/006-video-ai/quickstart.md) · [Trạng thái](BACKEND-STATE.md).

**Quyết định & Phạm vi quyền** [Q1–Q6](../../specs/006-video-ai/review.md). Q5 đã duyệt riêng cho PostgreSQL local cô lập (42 chữ ký `EXECUTE`, 15/0 barrier runtime/writer, 15 cột đọc, 0 direct DML). `POST /ai/chat` dùng quyền `C` (`app.cart_has_buyer_access()`) kết hợp truy vấn Guest tham số hóa trên `app.public_catalog_products` + `app.categories`, **không cần thêm DB grant, migration hay thay đổi ranh giới bảo mật**.

| Chủ | Phạm vi sở hữu & Kết quả hiện tại |
| --- | --- |
| Codex | Sở hữu `supabase/migrations/20261218120000_video_ai_rls.sql` và `supabase/tests/database/video_ai*`. Đã hoàn thành `T020–T021` (Q5 local PASS, SCRAM `app_runtime`, 5/5 ca cạnh tranh). |
| Antigravity | Sở hữu `supabase/functions/_shared/` (`video_storage.ts`, `video_quota.ts`, `seller_videos.ts`, `public_videos.ts`, `ai_chat.ts`, `gateway.ts`, `seller_products.ts`), `supabase/tests/edge/` (`video_quota_test.ts`, `seller_videos_test.ts`, `public_videos_test.ts`, `ai_chat_test.ts`, `video_ai_access_test.ts`, `_video_test_helpers.ts`, `identity_gateway_access_test.ts`) và 2 fixture MP4 đa chunk (`supabase/tests/fixtures/real_h264_aac_*.mp4`). Đã hoàn thành `T005–T006`, `T008`, `T012`, `T014`, `T016`, `T017–T018`, `T022` ở mức Local PG `#15` + HTTP + Mock external providers. |

**Gate & Blockers còn mở**
- **Q3 (Redis):** Production `loadPrivateGatewayFromEnv` đóng an toàn `503` khi thiếu `SMARTSHOP_REDIS_REST_URL` / `SMARTSHOP_REDIS_REST_TOKEN` (không dùng memory adapter cho production). Cần phê duyệt hạ tầng Redis để kiểm chứng phân tán thật.
- **Q4 (Gemini Flash & `T019`):** Adapter `createGeminiAiProvider` nhận model/key qua `SMARTSHOP_GEMINI_MODEL` và `SMARTSHOP_GEMINI_API_KEY` (timeout 8s, không hardcode key, không gửi PII). Cần phê duyệt model, ngân sách và quyền gọi thật trước khi chạy bộ 30 câu `T019`.
- **Storage thật, Thiết bị (`T023`) & Hosted:** Chưa kiểm chứng TUS/Range trên Supabase Storage thật, chưa đo P95/thiết bị Web/Android/iOS cùng Member A, và chưa áp dụng bất kỳ thay đổi nào lên Hosted Cloud. Không commit, push, PR hay merge trong phiên này.


## Sprint 11C · Phục hồi sau 11B

Điểm làm việc `C:\Users\ADMIN\Documents\smartshop-ai-video-api`, `feat/backend-video-api`, baseline `07c86aa216e7f15405fe7415dfae44a53e6b98aa`. Giữ 38/38 handler và 15 migration; Q5 local 42 EXECUTE/15 runtime barriers/15 SELECT/0 DML, không thay quyền. Codex nhận phần recovery từ Antigravity, giữ các tệp 11B và bổ sung runner `supabase/tests/database/run_local_pg_11c.ps1`. Runner 11B không tìm thấy; lỗi T019 fixture observer đã sửa, assertion giữ nguyên.

- Codex đã kiểm check/lint, foundation 131 PASS/72 ignored, loopback HTTP 3 PASS, PG #15 + các mốc fixture lịch sử exit 0. 20 ca thiếu evidence đã chạy; xem [quickstart](../../specs/006-video-ai/quickstart.md). Mock Gemini benchmark 32 câu 15/15 ID, 15/15 link, 0/30 claim sai.
- Bàn giao Antigravity/Member A: V1 grant `upload_url` chứa bucketName/objectName để tách sang TUS metadata; x-signature và no overwrite giữ nguyên. Kiểm Storage thật và T023; Q1 budget 8 reads/2 MB/5s, chưa xác nhận mọi tệp thiết bị lớn. H01 reproduction overlap/description index 999/sample 2 hỏng đều bị chặn. Nếu file lớn không xác minh đủ, đề xuất Lead duyệt verifier có tài nguyên phù hợp; giữ riêng tư 503.
- Q3 Redis thật (server TIME/EVAL/TTL/HMAC đã đạt mock), Q4 Gemini thật, Storage thật và Hosted cần duyệt riêng. Hosted NO-GO. Giữ T019/T023 mở; không có Cloud write. Lead tiếp tục điều phối file Edge với Antigravity; Codex chỉ xử lý SQL nếu có regression.

## Sprint 12A & 12A.1 · Media & Storage Acceptance + Q1 PA-1 Closure (19/12/2026)

- **Quyết định Technical Lead:** **`Q1 PA-1 APPROVED`** ([review.md](../../specs/006-video-ai/review.md)).
- **Phạm vi thực hiện (Antigravity):** Cập nhật `supabase/functions/_shared/video_storage.ts` (giữ 100% kiểm tra cấu trúc bắt buộc + lấy mẫu payload đa điểm đầu/giữa/cuối từ bảng mẫu `stbl` trong `8 Range / 2 MB / 5s`), mở rộng `supabase/tests/edge/video_q1_storage_acceptance_test.ts`, và đồng bộ `specs/006-video-ai/review.md`, `tasks.md`, `quickstart.md`, `docs/testing/video-ai-platform.md`, `docs/plans/BACKEND-STATE.md`, `docs/plans/AGENT-HANDOFF.md`. Bảo toàn 100% thay đổi 11C/12A; không chạm AI Chat, Redis, Checkout, Gateway, SQL migrations hay quyền DB.
- **Kết quả Q1 & H01 (`PASS LOCAL` theo chuẩn `PA-1` trên structural fixtures):**
  - Tệp `1.331 B`, `1,92 MB / 59,9s`, `12,5 MB / 30s` và `49,95 MB / 59,9s` (cả `fast-start` & `tail-moov co64`) đều đạt **`200 ready`** trong `2–6` Range reqs và `<= 1,92 MB` đọc (`49,95 MB` chỉ tốn `4–6` Range reqs và `~430,6 KB`).
  - Chặn `422` cả 3 nhóm `H01` (`stsc 999`, overlap xuyên track, và hỏng NAL ở các vùng lấy mẫu đầu/giữa/cuối); đổi `ETag` giữa chừng hoặc cạn ngân sách luôn đóng an toàn `503`.
  - Giới hạn tồn dư đã ghi nhận: lỗi hỏng payload ngoài vùng sample được đọc trên tệp `> 2 MB` không nằm trong phạm vi `2 MB` (không tuyên bố full bitstream decode; hướng cải tiến tương lai: Dedicated Media Worker).
- **Cổng Hosted & Thiết bị còn mở:** Hosted Supabase Storage (`smartshop-media`), tệp video quay từ thiết bị thật & đo P95 (`T023`), Q3 Redis thật và Q4 Gemini thật (`T019`) vẫn `NOT VERIFIED` chờ phê duyệt cổng Hosted.
