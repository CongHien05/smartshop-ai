# Danh mục Sẵn sàng Triển khai Hosted (Deployment Readiness) — Backend P0 (`001`–`006`)

> **Trạng thái hiện tại:** **RUNBOOK READY · HOSTED EXECUTION NOT VERIFIED.**
> Toàn bộ lệnh Cloud dưới đây là tài liệu chuẩn bị vận hành để Project Lead phê duyệt một lần trước hạn Feature Freeze **21/12/2026**. **Chưa có bất kỳ lệnh Cloud nào được thực thi trong Sprint 11B.**
> Mục tiêu triển khai thử nghiệm đề xuất: Supabase Test `fflaqgakytndxbmrhlkt` (`smartshop-ai-migration-test`). Project tích hợp `htzmsvkzbixhszmiuhuu` bị loại khỏi phạm vi thử nghiệm/diễn tập khôi phục theo quy tắc `T010`/`T011`.

---

## 1. Danh sách Biến Môi trường Bắt buộc (Edge Functions)

Toàn bộ secret phải đặt qua `supabase secrets set` (hoặc Dashboard Secrets), **không** hardcode vào mã nguồn, log hay Git. Các khóa ký HMAC (`*_SECRET`) bắt buộc dài **tối thiểu 32 ký tự UTF-8** (khuyến nghị chuỗi hex ngẫu nhiên 64 ký tự = 256-bit entropy).

| Tên biến | `api-v1-public` | `api-v1-private` | Bắt buộc / Mặc định | Mục đích & Ràng buộc an toàn |
| --- | :---: | :---: | --- | --- |
| `SMARTSHOP_DB_URL` | Có | Có | **Bắt buộc** | Chuỗi kết nối PostgreSQL dùng role `app_runtime` (TLS bắt buộc trên Hosted; qua Transaction Pooler cổng `6543`, username `app_runtime.<project_ref>`). **Tuyệt đối không** dùng `postgres` hoặc `service_role` cho pool DB nghiệp vụ. |
| `SUPABASE_URL` | Có | Có | Tự cấp sẵn trên Supabase Edge | URL gốc `https://<project_ref>.supabase.co` để trích `project_ref` xác minh JWKS và ký URL Storage. |
| `SUPABASE_SERVICE_ROLE_KEY` | Có | Có | Tự cấp sẵn trên Supabase Edge | **Chỉ** dùng trong `storage.ts` & `video_storage.ts` để ký upload token đơn đối tượng và signed download/playback URL `300s` trên bucket riêng tư; không dùng mở kết nối SQL. |
| `SUPABASE_PUBLISHABLE_KEY` | Không | Có | Khuyến nghị | Khóa công khai dùng kèm khi tải JWKS công khai từ `/auth/v1/.well-known/jwks.json` (nếu cấu hình Auth yêu cầu header `apikey`). |
| `SMARTSHOP_PROJECT_REF` | Không | Tuỳ chọn | Trích tự động từ `SUPABASE_URL` | Mã project 20 ký tự `[a-z0-9]{20}` kiểm chéo claim `iss` của JWT. |
| `SMARTSHOP_CURSOR_SECRET` | Có | Có | **Bắt buộc** (`>= 32` ký tự) | Khóa HMAC-SHA256 ký con trỏ phân trang (`catalog_cursor.ts`); hai function `public` và `private` dùng chung giá trị. |
| `SMARTSHOP_QUOTE_SECRET` | Không | Có | **Bắt buộc** (`>= 32` ký tự) | Khóa HMAC-SHA256 ký `quote_token` báo giá checkout thời hạn 5 phút (`quote_token.ts`). |
| `SMARTSHOP_IMAGE_TOKEN_SECRET` | Không | Có | Khuyến nghị (`>= 32` ký tự) | Khóa HMAC-SHA256 ký `image_token` gắn ảnh sản phẩm Seller (`storage.ts`; nếu bỏ trống sẽ fallback sang `SMARTSHOP_QUOTE_SECRET`, nhưng khuyến nghị tách khóa độc lập trên Hosted). |
| `SMARTSHOP_ALLOWED_ORIGINS` | Có | Có | **Bắt buộc cho Web** | Danh sách origin Web phân tách dấu phẩy, ví dụ: `https://smartshop-web.vercel.app,http://localhost:3000`. Trống = khóa mọi CORS trình duyệt. |
| `SMARTSHOP_MEDIA_BUCKET` | Tuỳ chọn | Tuỳ chọn | Mặc định `smartshop-media` | Tên bucket riêng tư lưu ảnh sản phẩm và video MP4. |
| `SMARTSHOP_REDIS_REST_URL` | Không | Có | **Bắt buộc khi bật Q3** | Endpoint HTTPS Upstash Redis (`https://<id>.upstash.io`), không chứa thông tin đăng nhập trong URL. Nếu thiếu, `api-v1-private` đóng an toàn `503 SERVICE_UNAVAILABLE` trên các tuyến có quota (`V1`, ảnh `005`, `POST /ai/chat`, `POST /checkout`). |
| `SMARTSHOP_REDIS_REST_TOKEN` | Không | Có | **Bắt buộc khi bật Q3** | Standard Bearer token của Upstash Redis có quyền `EVAL`. |
| `SMARTSHOP_REDIS_KEY_PREFIX` | Không | Tuỳ chọn | Mặc định `smartshop:quota:v1` | Tiền tố tách không gian khóa giữa môi trường `test` và `prod`. |
| `SMARTSHOP_GEMINI_API_KEY` | Không | Có | **Bắt buộc khi bật Q4** | API key Google AI Studio truyền qua header `x-goog-api-key`. Nếu thiếu, `POST /ai/chat` đóng an toàn `503 AI_UNAVAILABLE`. |
| `SMARTSHOP_GEMINI_MODEL` | Không | Có | **Bắt buộc khi bật Q4** | Mã model Flash đã xác nhận khả dụng trên key (VD: `gemini-2.5-flash` hoặc `gemini-2.5-flash-lite`). |
| `SMARTSHOP_GEMINI_BASE_URL` | Không | Tuỳ chọn | Mặc định `.../v1beta` | Giữ mặc định `https://generativelanguage.googleapis.com/v1beta`. |

---

## 2. Thứ tự Phụ thuộc 15 Migrations & Cấp quyền `app_runtime`

Trên Hosted Test `fflaqgakytndxbmrhlkt`, **5 migrations nền tảng đầu tiên (`#1`–`#5`)** đã được kiểm chứng ở `T010`. **10 migrations tiếp theo (`#6`–`#15`)** cần áp dụng tuần tự, nguyên vẹn, không sửa tay:

| STT | Tệp Migration (`supabase/migrations/`) | Nhóm tính năng | Trạng thái trên Hosted Test `fflaqgakytndxbmrhlkt` |
| :---: | --- | --- | --- |
| `#1` | `20261128180238_foundation_schema_roles.sql` | `001` Schema `app` & 3 roles (`app_owner`, `app_writer`, `app_runtime`) | Đã áp dụng tại `T010` |
| `#2` | `20261129150817_foundation_identity.sql` | `001` Bảng định danh, shop, hồ sơ Seller | Đã áp dụng tại `T010` |
| `#3` | `20261129152232_foundation_catalog.sql` | `001` Danh mục, sản phẩm, ảnh sản phẩm | Đã áp dụng tại `T010` |
| `#4` | `20261129153024_foundation_orders.sql` | `001` Giỏ hàng, địa chỉ, đơn hàng, checkout requests | Đã áp dụng tại `T010` |
| `#5` | `20261129153925_foundation_media_audit.sql` | `001` Bảng `videos`, `video_products`, `admin_audit_logs` | Đã áp dụng tại `T010` |
| `#6` | `20261201215500_foundation_rls.sql` | `001` Khóa RLS mặc định 16/16 bảng + hàm ngữ cảnh `actor_id` | **Chờ duyệt áp dụng** |
| `#7` | `20261204150000_public_catalog_read.sql` | `001` View & hàm đọc catalog công khai Guest | **Chờ duyệt áp dụng** |
| `#8` | `20261211140000_buyer_cart_rls.sql` | `002` RLS & RPC giỏ hàng Customer | **Chờ duyệt áp dụng** |
| `#9` | `20261211150000_buyer_addresses_rls.sql` | `002` RLS & RPC sổ địa chỉ Customer | **Chờ duyệt áp dụng** |
| `#10` | `20261211160000_buyer_checkout_rls.sql` | `002` Checkout nguyên tử, báo giá, idempotency 24h | **Chờ duyệt áp dụng** |
| `#11` | `20261211170000_orders_management_rls.sql` | `003` Quản lý đơn hàng Customer & Seller | **Chờ duyệt áp dụng** |
| `#12` | `20261211180000_identity_shop_rls.sql` | `003` Hồ sơ `/me`, đăng ký Seller & xem shop công khai | **Chờ duyệt áp dụng** |
| `#13` | `20261211190000_admin_governance_rls.sql` | `004` Admin duyệt Seller, quản lý user, ẩn kiểm duyệt + audit | **Chờ duyệt áp dụng** |
| `#14` | `20261211200000_seller_catalog_storage_rls.sql` | `005` Quản lý sản phẩm & phiên ảnh Seller | **Chờ duyệt áp dụng** |
| `#15` | `20261218120000_video_ai_rls.sql` | `006` 10 hàm Video (`S1–S7`, `G1–G3`), trigger bất biến & Q5 ACL (42 hàm allowlist) | **Chờ duyệt áp dụng** *(cần ghép nhánh Codex & Antigravity trước khi push)* |

### Bước hậu migration bắt buộc cho role đăng nhập `app_runtime`

Migration `#1` tạo `app_runtime` với `NOLOGIN` hoặc chưa có mật khẩu tùy môi trường; trên Hosted cần cấp `LOGIN` + mật khẩu SCRAM mạnh (lưu ngoài Git, khớp với `SMARTSHOP_DB_URL`):
```sql
-- CHỈ CHẠY SAU KHI PROJECT LEAD DUYỆT GHI DB HOSTED
ALTER ROLE app_runtime WITH LOGIN PASSWORD '<STRONG_32_BYTE_RANDOM_HEX_SECRET>';
```
Sau khi chạy tới `#15`, chạy kiểm tra chỉ-đọc `supabase/tests/database/schema_test.sql` (`PASS|16|16|0|[]`) và `supabase/tests/database/video_ai_q5_acl_test.sql` dưới quyền `app_runtime` (xác nhận đúng `42` hàm `EXECUTE`, `15` runtime barriers, `0` direct DML).

---

## 3. Điều kiện Tiên quyết Triển khai Edge Functions

1. **Cấu hình `supabase/config.jsonc`:**
   - `api.schemas = ["public", "graphql_public"]` — xác nhận trên Hosted Dashboard (`Settings -> API -> Exposed schemas`) **không** có schema `app` để chặn hoàn toàn truy cập PostgREST trực tiếp vào 16 bảng nghiệp vụ.
   - Theo C1, giữ `verify_jwt=false` cho `api-v1-public` (7 tuyến Guest), bật `verify_jwt=true` cho `api-v1-private` (31 tuyến cần JWT). Không tắt relay private khi triển khai. Handler vẫn xác minh JWT độc lập và kiểm quyền từ DB. Khi relay trả 401 trước handler, kiểm chuẩn hóa lỗi theo API §6 và CORS theo G8. Chưa xác minh Hosted.
2. **Kiểm tra tĩnh trước khi đóng gói bundle:**
   - `deno check --config supabase/functions/deno.json supabase/functions/api-v1-public/index.ts supabase/functions/api-v1-private/index.ts` → `exit 0`.
   - `deno lint --config supabase/functions/deno.json supabase/functions supabase/tests/edge` → `exit 0`.
   - `deno task --cwd supabase/functions test:foundation` → `exit 0`.
3. **Hội tụ nhánh Git trước khi deploy:**
   - Hợp nhất có kiểm soát nhánh SQL của Codex (`feat/backend-video-ai`) và nhánh Edge/Tests của Antigravity (`feat/backend-video-api`) trên cùng baseline `07c86aa` sau khi Codex hoàn tất vòng review độc lập.

---

## 4. Cấu hình Supabase Storage (Private Bucket `smartshop-media`)

Tạo đúng **1 bucket riêng tư duy nhất** cho cả ảnh sản phẩm (`005`) và video ngắn (`006`):

| Thuộc tính Bucket | Giá trị Bắt buộc | Lý do |
| --- | --- | --- |
| `id` / `name` | `smartshop-media` | Khớp `DEFAULT_MEDIA_BUCKET` |
| `public` | **`false` (Private)** | Chặn mọi URL `/object/public/...`; bắt buộc qua Edge kiểm quyền rồi mới ký URL `300s` |
| `file_size_limit` | **`50000000` (50 MB thập phân)** | Trần tối đa cho video MP4 theo API §12.1 & `D-005` (ảnh giới hạn 5 MB ở tầng API + verifier) |
| `allowed_mime_types` | `["image/jpeg", "image/png", "video/mp4"]` | Khớp chính sách MIME của `005` và `006` |
| RLS trên `storage.objects` | **0 policy cho `anon` / `authenticated`** | Mọi quyền tải lên (signed TUS token đơn đối tượng, `upsert: false`) và phát/xem (`createSignedUrl` 300s) đều do Edge Function cấp bằng `SUPABASE_SERVICE_ROLE_KEY` sau khi PostgreSQL xác nhận quyền sở hữu/hiển thị |

SQL tạo/khóa cấu hình bucket trên Hosted (chỉ chạy sau khi được duyệt):
```sql
-- CHỈ CHẠY SAU KHI PROJECT LEAD DUYỆT GHI HOSTED
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'smartshop-media',
  'smartshop-media',
  false,
  50000000,
  ARRAY['image/jpeg', 'image/png', 'video/mp4']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 50000000,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'video/mp4'];
```

---

## 5. Bộ Lệnh Hosted Smoke Test (Chạy Sau Khi Deploy — Hiện Chưa Thực Thi)

```powershell
# ============================================================================
# BỘ SMOKE TEST HOSTED (CHỈ CHẠY SAU KHI PROJECT LEAD PHÊ DUYỆT DEPLOY)
# ============================================================================
$BasePub  = "https://<APPROVED_TEST_PROJECT_REF>.supabase.co/functions/v1/api-v1-public"
$BasePriv = "https://<APPROVED_TEST_PROJECT_REF>.supabase.co/functions/v1/api-v1-private"

# 1. Guest đọc danh mục & feed video công khai (kỳ vọng HTTP 200)
Invoke-WebRequest -Method Get -Uri "$BasePub/categories" -UseBasicParsing | Select-Object StatusCode
Invoke-WebRequest -Method Get -Uri "$BasePub/products?limit=5" -UseBasicParsing | Select-Object StatusCode
Invoke-WebRequest -Method Get -Uri "$BasePub/videos/feed?limit=5" -UseBasicParsing | Select-Object StatusCode

# 2. Thiếu JWT phải trả 401. Handler trả UNAUTHENTICATED, lỗi relay có thể thiếu phong bì API.
try {
  Invoke-WebRequest -Method Get -Uri "$BasePriv/me" -UseBasicParsing
} catch {
  $_.Exception.Response.StatusCode.value__
}

# 3. Seller mở phiên tải video -> đẩy file mẫu MP4 H.264/AAC -> finalize -> publish (cần $SellerJwt hợp lệ)
$v1 = Invoke-RestMethod -Method Post -Uri "$BasePriv/seller/videos/upload-session" `
  -Headers @{ Authorization = "Bearer $SellerJwt"; "Content-Type" = "application/json" } `
  -Body '{"content_type":"video/mp4","size_bytes":1331}'

# 4. Guest xin link phát ký 300s & kiểm tra HTTP 206 Partial Content Byte-Range
$v7 = Invoke-RestMethod -Method Get -Uri "$BasePub/videos/$($v1.data.video_id)/playback"
Invoke-WebRequest -Method Get -Uri $v7.data.url `
  -Headers @{ Range = "bytes=0-127" } -UseBasicParsing |
  Select-Object StatusCode, @{N='ContentRange';E={$_.Headers['Content-Range']}}

# 5. Customer hỏi AI 1 câu dương & 1 câu rỗng (cần $CustomerJwt hợp lệ; kỳ vọng HTTP 200)
Invoke-RestMethod -Method Post -Uri "$BasePriv/ai/chat" `
  -Headers @{ Authorization = "Bearer $CustomerJwt"; "Content-Type" = "application/json" } `
  -Body '{"question":"Tìm áo thun màu xanh dưới 300k còn hàng"}'

# 6. Kiểm tra ngưỡng Rate Limit AI (gửi liên tiếp 7 câu trong < 60s -> câu thứ 7 trả HTTP 429 + Retry-After)
```

---

## 6. Chiến lược Rollback & Phục hồi Sự cố (Recovery Considerations)

Tuân thủ runbook nền tảng `supabase/tests/database/restore.md` (`R1`–`R4`) và đặc thù gói Supabase Hosted Free (không có physical PITR tự động):

1. **Trước khi chạy migrations `#6`–`#15` trên Hosted Test:**
   - Xuất bản sao logic (`pg_dump --format=custom --schema=app`) kèm manifest SHA-256 lưu ngoài Git theo cổng `R1` của `restore.md`, và ghi lại bảng `supabase_migrations.schema_migrations` hiện tại (5 dòng `T004`–`T009`).
   - Áp dụng từng file migration trong transaction đơn (`psql -1 -v ON_ERROR_STOP=1`); nếu bất kỳ lệnh nào trong file lỗi, PostgreSQL tự rollback trọn vẹn file đó, không để trạng thái nửa vời.
2. **Kill-Switch Tức thời Không Cần Redeploy (Khi Gemini / Redis gặp sự cố hoặc vượt chi phí):**
   - Xóa hoặc thu hồi secret `SMARTSHOP_GEMINI_API_KEY` → `POST /ai/chat` lập tức đóng an toàn `503 AI_UNAVAILABLE`, **không** ảnh hưởng 37 tuyến còn lại (Catalog, Cart, Checkout, Orders, Admin, Video đều hoạt động bình thường).
   - Nếu Redis Q3 gặp sự cố khẩn cấp: hệ thống tự đóng an toàn `503 SERVICE_UNAVAILABLE` trên các tuyến ghi có hạn mức mà không làm lộ dữ liệu hay cho phép spam không kiểm soát.
3. **Rollback Edge Functions:**
   - Chỉ triển khai lại sau phê duyệt riêng theo G6 từ bản đã ghim tương thích với C1. Kiểm tra cờ hiệu lực public false và private true. Nếu bản cũ tắt xác minh JWT private, cô lập điểm vào và xin quyết định.
4. **Phục hồi Database khi cần quay lui toàn bộ (`Pause & Rebuild` hoặc `Logical Restore`):**
   - Không chạy script `DROP` tự phát trên môi trường đang có lỗi để giữ nguyên bằng chứng. Thực hiện nạp lại trên project đích cách ly từ 15 migrations chuẩn trong Git + bản sao dữ liệu logic đã chụp ở bước 1 theo đúng trình tự `restore.md`.
