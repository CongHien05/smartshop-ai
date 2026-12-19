# Kiểm chứng Storage & Bộ Test Nền tảng Web / Mobile cho Member A — `006-video-ai` (`T023`)

Tài liệu này ghi nhận kết quả đánh giá khả năng chạy Supabase Storage local trên máy host hiện tại, kết quả kiểm thử giao thức TUS `1.0.0` + HTTP `206` Byte-Range trên loopback HTTP cô lập, và bộ hướng dẫn kiểm thử tích hợp cho **Member A (Frontend Web Next.js & Mobile Expo Android/iOS)** theo `SC2`, `SC4`, `TC-PLAT-01`, `TC-PLAT-02`.

---

## 1. Đánh giá Khả năng Chạy Supabase Storage Local & Mức Kiểm chứng Hiện tại

| Thành phần / Mức kiểm thử | Trạng thái | Lý do & Bằng chứng |
| --- | --- | --- |
| **1. Mock Storage** (`createMemoryVideoStorageAdapter`) | **`PASS MOCK`** | Kiểm thử đơn vị và tích hợp PG `#15` (`seller_videos_test.ts`, `public_videos_test.ts`, `video_ai_access_test.ts`). |
| **2. HTTP Loopback Storage** (`Deno.serve` TUS `1.0.0` + Signed URL + strong `ETag`/`If-Match` + `206 Partial Content` với `createSupabaseVideoStorageAdapter` thật) | **`PASS LOCAL (HTTP LOOPBACK)`** | Đã kiểm chứng đầy đủ 9 mục trong `video_storage_http_test.ts` & `video_q1_storage_acceptance_test.ts` (gồm tải TUS phân mảnh tệp `1,92 MB / 59,9s`, đứt mạng nối lại qua `HEAD Upload-Offset` + `PATCH`, sai bucket/path `403`, chống ghi đè `409`, khóa phạm vi token tải/phát `403`, tách hạn phiên nghiệp vụ `30m -> 410 UPLOAD_EXPIRED` với token Storage `2h` giữ tệp muộn riêng tư `404`, chặn đọc trực tiếp private bucket `400`, ký phát `300s` và tua `HTTP 206`). *Lưu ý: Đây là kiểm chứng giao thức HTTP trên server mô phỏng chuẩn, không thay thế binary `supabase/storage-api` thật.* |
| **3. Real Local Supabase Storage** (`supabase/storage-api` container + FFmpeg/FFprobe trên máy host) | **`BLOCKED`** | Máy host Windows hiện **thiếu Docker** (`MISSING docker`), **thiếu Supabase CLI** (`MISSING supabase`), và **thiếu FFmpeg/FFprobe** (`MISSING ffmpeg`, `MISSING ffprobe`). Không thể dựng container `supabase/storage-api` thật tại local khi chưa cài đặt phần mềm nền. |
| **4. Hosted Supabase Storage** (bucket riêng tư `smartshop-media` trên `fflaqgakytndxbmrhlkt`) | **`NOT VERIFIED`** | Tuân thủ lệnh cấm Cloud writes khi chưa có phê duyệt triển khai Hosted của Project Lead. |

### 1.1. Ranh giới Xác minh Media Q1 (`PA-1 Approved` · Sprint 12A.1)

- **Đã triển khai & đạt ở mức Local (`verifyMp4Video`):**
  - Kiểm tra bắt buộc 100% cấu trúc container & bảng mẫu (`1..50.000.000 B`, `<= 60.000 ms`, `ftyp`, `moov <= 2 MB`, `mvhd`/`tkhd`/`mdhd`/`stts`, `avc1`/`avc3` + `avcC`, `mp4a` + `esds` AAC, `stsc` index, `stsz`, `stco`/`co64`, chống overlap trong track và xuyên track, khóa phiên bản `ETag`/`If-Match`/`Content-Range`).
  - Với tệp `<= 2 MB`: xác minh NAL framing của 100% video samples. Với tệp `> 2 MB` tới `50 MB` (cả `fast-start` và `tail-moov / co64`): lấy mẫu có biên các cửa sổ video sample tại **đầu · giữa · cuối** dựa trên bảng mẫu `stbl` trong đúng ngân sách `<= 8` Range requests, `<= 2 MB`, `<= 5s` (tệp `12,5 MB` & `49,95 MB / 59,9s` đạt `200 ready` chỉ với `4–6` Range requests và `218–431 KB` đọc). Nếu cạn ngân sách trước khi hoàn tất kiểm tra bắt buộc thì luôn đóng an toàn `503 MEDIA_UNAVAILABLE`.
- **Giới hạn tồn dư & bằng chứng còn chờ:**
  - Bộ kiểm Edge không giải mã toàn bộ bitstream (`libavcodec`); lỗi hỏng byte payload nằm ngoài các vùng sample đầu/giữa/cuối trên tệp `> 2 MB` có thể không bị phát hiện ở bước `V2` (trình phát Web/Expo xử lý ở tầng giải mã; hướng mở rộng sau MVP là **Dedicated Media Processing Worker**).
  - Các fixture `1,92 MB` / `12,5 MB` / `49,95 MB` hiện tại là **synthetic structural fixtures** (kèm 2 fixture nhị phân `1.331 B`); nghiệm thu tệp video quay/xuất từ **thiết bị thật** (`Actual Playable Device Media`) và **Hosted Supabase Storage** vẫn ở trạng thái **`NOT VERIFIED`** chờ chạy cùng Member A ở mục 3 bên dưới.

---

## 2. Giao thức Tích hợp Storage & API cho Member A (Web & Mobile)

### 2.1. Luồng Seller Tải lên Video bằng TUS (`V1` → TUS Direct Upload → `V2` → `V4`)

1. **Bước 1 — Xin phiên tải lên (`POST /seller/videos/upload-session`):**
   - Header: `Authorization: Bearer <access_token>`, `Content-Type: application/json`.
   - Body: `{ "content_type": "video/mp4", "size_bytes": <kích_thước_byte_chính_xác_của_file> }`.
   - Ràng buộc client kiểm trước khi gọi: tệp `.mp4` H.264 (+ AAC nếu có tiếng), `1 <= size_bytes <= 50_000_000` (50 MB thập phân), thời lượng `<= 60` giây.
   - Response `201`:
     ```json
     {
       "data": {
         "video_id": "<uuid>",
         "upload": {
           "transport": "tus",
           "upload_url": "https://<project-ref>.supabase.co/storage/v1/upload/resumable?bucketName=smartshop-media&objectName=videos%2F<shop_id>%2F<video_id>%2F<size_bytes>.mp4",
           "upload_token": "<single-object-signed-token>",
           "expires_at": "2026-12-19T10:30:00.000Z"
         }
       }
     }
     ```
   - **Quy tắc tách đích TUS (`H03` — giữ nguyên schema `UploadGrant`):**
     - `data.upload.upload_url` mang sẵn 2 query params `bucketName` và `objectName` đã URL-encode.
     - Client dùng `new URL(data.upload.upload_url)` để đọc `bucketName` và `objectName` đưa vào `Upload-Metadata` (`bucketName`, `objectName`, `contentType: "video/mp4"`), sau đó **xóa 2 query params này** khỏi endpoint trước khi truyền `endpoint: url.origin + url.pathname` cho `tus-js-client` kèm header `x-signature: data.upload.upload_token`, `x-upsert: "false"` và kích thước chunk **6 MB** (`6 * 1024 * 1024`).
     - Token `upload_token` đã khóa cứng vào đúng 1 cặp `(bucketName, objectName)` và `upsert=false` — mọi thay đổi đường dẫn hoặc tải đè đều bị từ chối `403`/`409`.

2. **Bước 2 — Xác nhận hoàn tất (`POST /seller/videos`):**
   - Body: `{ "video_id": "<uuid>" }`.
   - Nếu gọi lặp khi mạng chập chờn: endpoint **idempotent** — trả lại `200` với cùng bản ghi `ready` nếu đã xác minh thành công trước đó.
   - Xử lý mã lỗi trên UI Seller:
     - `409 UPLOAD_INCOMPLETE`: TUS chưa đẩy hết chunk → cho phép tiếp tục/thử lại finalize.
     - `410 UPLOAD_EXPIRED`: Quá hạn 30 phút → hướng dẫn Seller mở phiên upload mới.
     - `422 MEDIA_INVALID`: Sai codec (VD: HEVC/H.265), quá 60 giây, lệch kích thước khai báo hoặc file hỏng → báo Seller chọn file MP4 H.264/AAC hợp lệ.
     - `429 RATE_LIMITED`: Đọc header `Retry-After` (giây), khóa nút tải lên đúng số giây yêu cầu (hạn mức gộp 10 lượt ảnh + video / 60s / Seller).

3. **Bước 3 — Gắn sản phẩm cùng shop & Công khai (`PATCH /seller/videos/{id}`):**
   - Body: `{ "caption": "...", "product_ids": ["<uuid-1>", "<uuid-2>"], "is_public": true }`.
   - Quy tắc: `is_public: true` bắt buộc video ở trạng thái `ready` và có **ít nhất 1 sản phẩm công khai thuộc cùng shop** (`422 PRODUCT_LINK_INVALID` nếu chọn rỗng/khác shop/sản phẩm nháp-ẩn; `409 VIDEO_NOT_READY` nếu chưa finalize).

---

### 2.2. Luồng Guest Xem Feed, Phát Video Range & Mở Sản phẩm (`V6` → `V7` + `V8`)

1. **Feed công khai (`GET /videos/feed?limit=10&cursor=...`):**
   - Trả `id, caption, duration_ms, published_at, shop_id` + `next_cursor`. Không cần đăng nhập.
2. **Xin URL phát ký tạm 5 phút (`GET /videos/{id}/playback`):**
   - Trả `{ "data": { "url": "...", "expires_at": "..." } }` với `Cache-Control: no-store`.
   - Trình phát Web (`<video src={data.url} playsInline preload="metadata" />`) và Mobile (`expo-video`) tự động gửi header `Range: bytes=...` để phát ngay khung hình đầu và tua (`seek`) mà không tải toàn bộ 50 MB.
   - **Xử lý hết hạn TTL 5 phút & thu hồi kiểm duyệt:**
     - Không lưu cứng `url` vào localStorage/cache lâu dài.
     - Khi người dùng quay lại tab sau `>= 4 phút 30 giây` hoặc trình phát báo lỗi tải stream (`400`/`403`), gọi lại `GET /videos/{id}/playback`:
       - Nếu nhận `200`: cập nhật `data.url` mới và giữ vị trí `currentTime`.
       - Nếu nhận `404 NOT_FOUND` (Seller vừa xóa/ẩn hoặc Admin vừa ẩn kiểm duyệt): dừng phát ngay và hiển thị trạng thái *"Video không còn khả dụng"*.
3. **Danh sách sản phẩm gắn kèm (`GET /videos/{id}/products`):**
   - Mỗi mục là `ProductCard` chuẩn (`id, shop_id, category_id, name, price_amount, thumbnail_url, in_stock`).
   - **Trường hợp `Q6` (`200` với `items: []`):** Khi toàn bộ sản phẩm gắn với video vừa bị ẩn sau khi đăng, video vẫn phát bình thường và `V8` trả `items: []` → UI hiển thị *"Hiện chưa có sản phẩm đang mở bán cho video này"*, không báo lỗi crash.

---

### 2.3. Luồng Customer Chat Trợ lý Mua sắm AI (`POST /ai/chat`)

- Yêu cầu đăng nhập quyền Customer (`401` nếu Guest).
- Câu hỏi sau `trim()` dài `1..1.000` ký tự Unicode (`400 VALIDATION_ERROR` nếu rỗng hoặc `> 1.000`).
- Client timeout cấu hình **16 giây** (API §12.1: LLM 8s < Edge 12s < Web proxy 14s < Client 16s).
- Ánh xạ trạng thái UI bắt buộc (`SC4`):
  - `200` + `status === "answered"`: Hiển thị `message` và danh sách thẻ `products` (`price_amount` VND, nhãn `Còn hàng` / `Tạm hết hàng`, bấm mở `product_path` = `/products/{id}`).
  - `200` + `status === "no_match"`: Hiển thị `message` (gồm cả thông báo thiếu thuộc tính cụ thể) và trạng thái rỗng thân thiện, `products = []`.
  - `429 RATE_LIMITED`: Đếm ngược theo header `Retry-After` (hạn mức 6 câu / 60s / Customer).
  - `504 AI_TIMEOUT`: Hiển thị *"Trợ lý AI phản hồi quá thời gian chờ, vui lòng thử lại"* kèm nút **Thử lại**.
  - `503 AI_UNAVAILABLE` / `503 SERVICE_UNAVAILABLE`: Hiển thị *"Trợ lý AI tạm thời gián đoạn"* kèm nút **Thử lại**.

---

## 3. Ma trận Nghiệm thu Chéo Nền tảng & Đo Hiệu năng `SC2` / `SC4` (`T023`)

### 3.1. Checklist Đối chiếu Đồng nhất Web & Android (`TC-PLAT-01`, `TC-PLAT-02`, `SC4`)

> Điền kết quả sau khi chạy trên môi trường Hosted Test được duyệt với cùng bộ dữ liệu mẫu chuẩn hóa (video MP4 H.264/AAC fast-start ~5–15 MB, <= 60s):

| Mã ca | Kịch bản kiểm thử | Kỳ vọng | Web (Chrome/Edge) | Android (Expo / Thiết bị) |
| --- | --- | --- | --- | --- |
| `PLAT-V01` | Seller chọn MP4 hợp lệ, tải TUS, finalize, gắn sản phẩm & bật công khai | `201` → TUS `204` → `200 ready` → `200 is_public=true` | `NOT VERIFIED` | `NOT VERIFIED` |
| `PLAT-V02` | Guest mở feed, bấm phát video, tua tới giây 15 (`HTTP 206`) | Phát mượt, tua không tải lại toàn file | `NOT VERIFIED` | `NOT VERIFIED` |
| `PLAT-V03` | Guest bấm thẻ sản phẩm trong `V8` mở chi tiết sản phẩm | Khớp `id`, `price_amount`, `in_stock` với màn chi tiết | `NOT VERIFIED` | `NOT VERIFIED` |
| `PLAT-V04` | Admin ẩn video → Guest xin lại `V7` / `V8` | Từ chối `404 NOT_FOUND`, UI ẩn trình phát sạch sẽ | `NOT VERIFIED` | `NOT VERIFIED` |
| `PLAT-V05` | Toàn bộ sản phẩm gắn video bị ẩn (`Q6`) | Video vẫn phát, khu vực sản phẩm hiện danh sách rỗng `[]` | `NOT VERIFIED` | `NOT VERIFIED` |
| `PLAT-A01` | Customer hỏi câu khớp & câu không khớp / thiếu thuộc tính | `answered` mở đúng link; `no_match` hiện thông báo rõ ràng | `NOT VERIFIED` | `NOT VERIFIED` |
| `PLAT-A02` | Customer gửi nhanh > 6 câu / 60s hoặc gặp `503`/`504` | Hiện đếm ngược `Retry-After` hoặc nút Thử lại, không văng app | `NOT VERIFIED` | `NOT VERIFIED` |

### 3.2. Bảng Ghi nhận Riêng cho iOS (`SC4` — không gộp chung với Android)

| Hạng mục iOS | Trạng thái (`PASS` / `FAIL` / `NOT VERIFIED` / `BLOCKED`) | Thiết bị / Simulator & Phiên bản iOS | Ghi chú luồng đã chạy |
| --- | --- | --- | --- |
| Build / Khởi chạy Expo iOS | `NOT VERIFIED` | *(Ghi rõ iPhone / iOS Simulator)* | |
| Luồng Guest xem feed + phát MP4 H.264/AAC (`playsInline`, Range `206`) + mở sản phẩm | `NOT VERIFIED` | | Safari/AVPlayer bắt buộc server hỗ trợ `206 Partial Content` & `fast-start` |
| Luồng Seller tải video MP4 từ thư viện ảnh iOS | `NOT VERIFIED` | | Kiểm tra chuyển đổi `.mov` (HEVC) sang `.mp4` (H.264) hoặc báo `422 MEDIA_INVALID` |
| Luồng Customer chat AI (`POST /ai/chat`) | `NOT VERIFIED` | | |

### 3.3. Biểu mẫu Đo Độ trễ `SC2` (Tách riêng Xin link · Khung hình đầu · Tua)

- **Điều kiện chuẩn (`SC2`):** Ghi rõ số mẫu (`N >= 20`), quy mô dữ liệu (VD: 3 shop, 50 sản phẩm, 15 video), cấu hình video mẫu (H.264 + AAC, fast-start, độ phân giải 720p, kích thước MB), thiết bị và loại mạng.

| Phép đo | Mục tiêu `SC2` | Số mẫu `N` | P50 (ms) | P95 (ms) | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| `GET /videos/feed` (server processing, loại mạng client) | **P95 < 1.000 ms** | — | — | — | `NOT VERIFIED` (Hosted) |
| `GET /videos/{id}/products` (server processing) | **P95 < 1.000 ms** | — | — | — | `NOT VERIFIED` (Hosted) |
| `GET /videos/{id}/playback` (thời gian xin link ký `300s`) | **P95 < 1.000 ms** | — | — | — | `NOT VERIFIED` (Hosted) |
| Từ lúc bấm Phát → hiển thị khung hình đầu tiên (Time-to-First-Frame) | **P95 < 3.000 ms** | — | — | — | `NOT VERIFIED` (Thiết bị) |
| Độ trễ tua (`seek` giữa video qua `HTTP 206`) | Ghi nhận riêng | — | — | — | `NOT VERIFIED` (Thiết bị) |
