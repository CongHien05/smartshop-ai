# Handoff 006 · Edge ↔ PostgreSQL · Q5

**Q5 được Project Lead duyệt riêng và đã áp dụng trên PostgreSQL local cô lập (#15); Hosted chờ duyệt riêng.** [Bảng Q5 theo từng chữ ký, cột và policy](q5-review.md) là danh sách trình duyệt chính thức. Dùng [API Approved §2–6, §8–9](../../../docs/api/API-DESIGN-v1.0.md) qua [V1–V8, A1](../spec.md). Đây là interface nội bộ đã duyệt cho PostgreSQL local. Tên có schema `app`, tham số vị trí, không overload. Ký hiệu `timestamptz` tương đương timestamp with time zone.

## 1. Danh sách xin EXECUTE cho app_runtime

Mỗi hàm trả **một giá trị jsonb** trừ chỗ ghi rõ. Truy vấn dạng `SELECT app.<hàm>(...) AS result` với tham số bind. `SellerVideo` có đúng id, caption, upload_status, is_public, moderation_hidden, product_ids (UUID tăng dần), duration_ms. Timestamps khi xuất API chuẩn hóa UTC RFC 3339.

| # | Owner và chữ ký | Kết quả, cách dùng |
| --- | --- | --- |
| 1 | writer · `open_seller_video_upload(text,bigint)` | V1 nhận content_type, size_bytes. Trả `{video_id,storage_path,expires_at}`. Sau commit ký TUS đúng khóa, chỉ trả video_id và upload theo API. |
| 2 | writer · `read_seller_video_upload(uuid)` | V2 kiểm chủ trước I/O. Trả `{video,storage_path,expires_at}` với video là SellerVideo. Nếu ready trả ngay video. Rejected hoặc expired trả lỗi tương ứng. |
| 3 | writer · `finalize_seller_video_upload(uuid,text,bigint,integer,text)` | V2 nhận video_id, storage_path kỳ vọng từ #2, byte thực, ms thực, MIME thực. Trả SellerVideo hiện hành kể cả lặp. |
| 4 | writer · `reject_seller_video_upload(uuid,text)` | V2 cùng ID và khóa đã kiểm. Khi sai vĩnh viễn, trả SellerVideo rejected. Commit trước khi trả 422. Nếu ready đã thắng đua, trả bản ready, HTTP 200. |
| 5 | writer · `list_seller_videos(integer,timestamptz,uuid)` | V3 hàng `{item: SellerVideo, at: created_at}` kể cả pending, rejected, ẩn, trừ xóa. |
| 6 | writer · `update_seller_video(uuid,jsonb)` | V4 ID, patch chỉ caption, product_ids, is_public. Trả SellerVideo. Bỏ qua trường giữ nguyên, null chỉ cho caption. |
| 7 | writer · `soft_delete_seller_video(uuid)` | V5 trả void, HTTP 204, lặp đúng chủ vẫn 204. |
| 8 | reader · `list_public_videos(integer,timestamptz,uuid)` | V6 hàng `{item: VideoCard, at: published_at}`. Chỉ id, caption, duration_ms, published_at, shop_id trong item. |
| 9 | reader · `resolve_public_video_path(uuid)` | V7 trả text khóa nội bộ hoặc P0V02. Edge kiểm lại cùng khóa trước trả URL ký 300 giây. |
| 10 | reader · `list_public_video_products(uuid,integer,timestamptz,uuid)` | V8 thêm video_id trước nhóm trang. Hàng `{item: {id,shop_id,category_id,name,price_amount,in_stock,images}, at: created_at}`. Giá chuỗi VND, images chỉ id/position. Dùng resolver ảnh 005 cho thumbnail_url rồi bỏ images. Video ẩn P0V02, video hợp lệ hết hàng công khai trả mảng rỗng. |

**Trang** #5, #8, #10 trả mảng JSON, kể cả `[]`. Truyền limit + 1 (2–51), sau đó hai giá trị null hoặc thời điểm và ID cuối đã trả. Sắp theo at DESC, item.id DESC. Bỏ hàng dư, ký cursor trên cặp cuối được hiển thị với phạm vi route, shop/actor hoặc video và bộ lọc. Giữ nguyên độ chính xác microsecond của at, không qua Date làm tròn. Không xuất at, path, khóa nội bộ hoặc token ngoài grant. A1 chỉ dùng projection catalog có sẵn, không xin quyền mới.

## 2. Mã lỗi ổn định

| SQLSTATE | Edge |
| --- | --- |
| P0V01 | 403 FORBIDDEN, sai vai trò hoặc ngữ cảnh |
| P0V02 | 404 NOT_FOUND, bao gồm khác chủ, đã xóa, khóa sai hoặc video không thấy |
| P0V03 | 422 PRODUCT_LINK_INVALID, kể cả không có sản phẩm khi mở phiên |
| P0V04 | 409 VIDEO_NOT_READY |
| P0V05 | 410 UPLOAD_EXPIRED khi pending |
| P0V06 | 422 MEDIA_INVALID. Nếu số đo sai, Edge dùng #4 trong giao dịch riêng cho đúng phiên pending, không giả định lỗi SQL tự ghi rejected |
| P0V07 | 400 VALIDATION_ERROR |
| 42501, 42883, 55P03, 57014, 40001, 40P01 | 503 SERVICE_UNAVAILABLE, đóng an toàn và đối soát khi cần. Không trả thông báo SQL cho client |

JWT thiếu/sai 401 tại gateway. Chưa tải đủ 409 UPLOAD_INCOMPLETE, lỗi tạm Storage hoặc chưa thể xác minh 503 MEDIA_UNAVAILABLE, không gọi #3/#4. Lỗi bất ngờ 500 INTERNAL_ERROR. Giữ đúng request ID, no-store, lỗi tiếng Việt và Retry-After khi 429.

## 3. Biên tin cậy và giao dịch

- `withActorTransaction` READ COMMITTED theo từng lần gọi. #1–7 actor authenticated, #8–10 actor guest với ID rỗng. Không cho client chọn actor, shop, khóa, MIME đã xác minh hoặc cờ xác minh. A1 buộc quyền C trước khi mở giao dịch Guest đọc catalog tối thiểu. Không cho LLM truy cập DB.
- V1 chặn vượt hạn mức trước mở. `videos/{shop_id}/{video_id}/{size_bytes}.mp4` là khóa do DB sinh, duy nhất, không ghi đè. V2 client chỉ có video_id. Đọc #2, đóng giao dịch, kiểm kho và bytes theo Q1/Q2, gửi đúng khóa về #3 hoặc #4. DB kiểm cận và ràng buộc, không chứng minh codec. Không tin caller ngoài backend giữ DSN. Lỗi ký hoặc commit không rõ phải đối soát. Không giữ khóa DB qua I/O.
- V1 trả `upload_url` chứa hai query parameter `bucketName`, `objectName` đã URL-encode. Client tách chúng làm TUS `Upload-Metadata` (giá trị Base64), bỏ hai parameter khỏi URL trước khi gửi request, dùng `upload_token` trong `x-signature`. TTL nghiệp vụ 30 phút và TTL của chữ ký Storage (2 giờ) là hai ranh giới riêng; V2 luôn kiểm hạn DB. Loopback HTTP đã đạt; Supabase thật chờ nghiệm thu.
- Khóa hàng video và xét lại chủ, xóa, terminal, hạn bằng đồng hồ server. Khóa sản phẩm theo ID trước khi thay tập hoặc phát hành. V4 sai một liên kết hoàn tác toàn bộ. Admin dùng đường 004. Guest luôn xét lại shop và điều kiện video, hai đầu liên kết, kể cả trước trả link. Không phục hồi sau xóa.

## 4. Delta quyền Q5 đã duyệt cho local

- Runtime chỉ thêm EXECUTE 10 chữ ký trên. Không thêm cột đọc trực tiếp hay DML, không thêm membership, giữ 15 barrier, 15 cột SELECT và 32 hàm nền. Không đặt mục tiêu số lượng. Không cấp PUBLIC, anon, authenticated, service_role, không mở Data API.
- `app_writer` giữ quyền Admin #13. Xin thêm trên `videos` SELECT(shop_id, storage_path, caption, upload_status, upload_expires_at, duration_ms, is_public, published_at, deleted_at, created_at), INSERT(id, shop_id, storage_path, upload_expires_at), UPDATE(caption, upload_status, size_bytes, duration_ms, content_type, is_public, published_at, deleted_at). Không DELETE. RLS Seller đúng shop cả trước và sau, trigger bảo vệ cột Admin và trạng thái. Trên `video_products` xin SELECT và INSERT(video_id, product_id, shop_id) cùng DELETE đúng chủ theo policy. Chỉ loại writer khỏi `t013_pending_verified_context` của bảng này, giữ chặn runtime.
- `app_catalog_reader` chỉ thêm SELECT trên `videos` (id, shop_id, caption, duration_ms, published_at, storage_path) và `video_products` (video_id, product_id, shop_id) qua policy Guest, kiểm trạng thái và view shop/catalog. Không mở đường đọc trực tiếp cho runtime. Khóa chỉ ra từ #9.
- Hai owner NOLOGIN, không sở hữu bảng, NOBYPASSRLS. SECURITY DEFINER với row_security=on, search_path=pg_catalog, pg_temp, tên có schema. Helper projection Seller và kiểm Guest nếu dùng là INVOKER nội bộ, trigger INVOKER thuộc app_owner. Không EXECUTE helper cho runtime. Trong transaction migration xin tạm SET writer/reader cho principal và CREATE trên schema app cho hai owner, thu hồi CREATE và phục hồi membership như #14 trước commit. Không cấp CREATE DATABASE hay BYPASSRLS.

## 5. Phân công

Codex giữ SQL, test SQL, fixture, mapping và bằng chứng quyền. Antigravity giữ `supabase/functions/_shared/`, gateway, Storage, Redis, Gemini và `supabase/tests/edge/`. Mock ngay với bảng trên, kể cả lỗi và mảng rỗng. Chỉ ghép runtime sau khi duyệt quyền và có bằng chứng test. Không thay đổi hợp đồng HTTP, file SQL hay client ở nhánh công việc Edge.
