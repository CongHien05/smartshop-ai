# Q5 · Danh sách chính xác trình Project Lead

**Project Lead đã duyệt và áp dụng đúng delta dưới đây trên PostgreSQL local cô lập (Sprint 10B).** Sprint 11C kiểm lại 42 EXECUTE, 15/0 barrier runtime/writer, 15 cột SELECT runtime, 0 direct DML; Hosted cần duyệt riêng. [I/O, SQLSTATE, ranh giới Storage](video-db.md) giữ nguyên.

## 1. EXECUTE sau khi được duyệt

Từng chữ ký dưới đây là một hàm SECURITY DEFINER, tên đầy đủ trong schema app. Cột grantee là quyền gọi bổ sung duy nhất ngoài chủ hàm. Không overload, không PUBLIC, anon, authenticated, service_role.

| Mã | Signature | Owner | Grantee | Căn cứ |
| --- | --- | --- | --- | --- |
| S1 | `app.open_seller_video_upload(text,bigint)` | app_writer | app_runtime | V1 mở phiên |
| S2 | `app.read_seller_video_upload(uuid)` | app_writer | app_runtime | V2 đọc đúng phiên trước Storage |
| S3 | `app.finalize_seller_video_upload(uuid,text,bigint,integer,text)` | app_writer | app_runtime | V2 ghi xác minh thành công |
| S4 | `app.reject_seller_video_upload(uuid,text)` | app_writer | app_runtime | V2 ghi từ chối vĩnh viễn |
| S5 | `app.list_seller_videos(integer,timestamptz,uuid)` | app_writer | app_runtime | V3 danh sách chủ |
| S6 | `app.update_seller_video(uuid,jsonb)` | app_writer | app_runtime | V4 thay liên kết và xuất bản |
| S7 | `app.soft_delete_seller_video(uuid)` | app_writer | app_runtime | V5 xóa mềm |
| G1 | `app.list_public_videos(integer,timestamptz,uuid)` | app_catalog_reader | app_runtime | V6 thẻ công khai |
| G2 | `app.resolve_public_video_path(uuid)` | app_catalog_reader | app_runtime | V7 chỉ cho bộ ký |
| G3 | `app.list_public_video_products(uuid,integer,timestamptz,uuid)` | app_catalog_reader | app_runtime | V8 sản phẩm công khai |

**Đối soát** 10A liệt kê mở, đọc phiên, hoàn tất, từ chối, liệt kê, sửa, xóa nhưng cộng thành 6. Có 7, không phải 6. Giữ 32 hàm nền và thêm 7 + 3 thì có 42 chữ ký gọi được. Tách S4 để commit rejected trước khi Edge trả 422, không dùng cờ trạng thái tự do hoặc rollback khi ném lỗi. S2 kiểm tra chủ trước khi dùng Storage đặc quyền. Không đề nghị bỏ hàm nền để đạt 41. A1 dùng lại quyền có sẵn. Kiểm diff theo tập chữ ký, không chỉ theo số đếm.

## 2. Delta quyền bảng và cột

Dấu + là xin thêm, không áp dụng cho toàn bảng trừ DELETE liên kết (PostgreSQL kiểm hàng qua RLS). Không có quyền cột mới trên products, categories, product_images, shops hay user_roles.

| Grantee | Bảng | Quyền và cột tăng thêm | Sử dụng |
| --- | --- | --- | --- |
| app_writer | app.videos | +SELECT(shop_id, storage_path, caption, upload_status, upload_expires_at, duration_ms, is_public, published_at, deleted_at, created_at) | S1–S7, đọc lại, khóa hàng, thời gian trang |
| app_writer | app.videos | +INSERT(id, shop_id, storage_path, upload_expires_at) | S1, mặc định pending, riêng tư |
| app_writer | app.videos | +UPDATE(caption, upload_status, size_bytes, duration_ms, content_type, is_public, published_at, deleted_at) | S3, S4, S6, S7 |
| app_writer | app.video_products | +SELECT(video_id, product_id, shop_id), +INSERT(video_id, product_id, shop_id), +DELETE | Đọc liên kết và thay tập đúng chủ, không UPDATE |
| app_catalog_reader | app.videos | +SELECT(id, shop_id, caption, duration_ms, published_at, storage_path) | G1–G3, chỉ G2 trả khóa cho Edge |
| app_catalog_reader | app.video_products | +SELECT(video_id, product_id, shop_id) | G3, đọc qua hai đầu công khai |
| app_runtime | cả hai | Không thêm quyền cột hoặc bảng | Chỉ EXECUTE §1, giữ 15 cột đọc nền |

Giữ quyền writer trên videos từ #13 gồm SELECT(id, moderation_hidden_at) và UPDATE(moderation_hidden_at, updated_at). Không cấp DELETE videos, UPDATE chủ, hạn, khóa hay ID. Kiểm chính xác quyền hiệu dụng, không cấp SET ROLE, CREATE, quyền thành viên hay BYPASSRLS cho runtime.

**Đối chiếu với SQL thử 10B** Không xin đọc size_bytes và content_type cho writer vì chỉ ghi hai số liệu này khi hoàn tất. G1–G3 trong fixture INVOKER tự lọc upload_status, is_public, deleted_at và moderation_hidden_at do chưa có policy Guest. Khi kích hoạt, chuyển bốn điều kiện vào reader_public_videos_select, không tham chiếu trực tiếp bốn cột đó trong SELECT của reader. G3 dùng phép nối qua hàng video đã được RLS lọc. Bắt buộc kiểm lại cả ca dương và âm dưới role thật. Không đóng gói nguyên xi file unit test thành migration.

## 3. Delta RLS đề xuất

Ký hiệu “chủ” là actor authenticated và shop_id trùng `app.seller_writer_shop_id()` khác null. “Guest” cần actor_kind guest và actor_id rỗng tường minh. “Xem được” cần ready, is_public, published_at khác null, moderation_hidden_at và deleted_at null, shop có trong public_catalog_shops. “Hàng hợp lệ” thuộc đúng shop, active, không ẩn, danh mục hoạt động và có ảnh. Không yêu cầu còn tồn.

| Policy trên app | Role và lệnh | USING | WITH CHECK |
| --- | --- | --- | --- |
| video_products.t013_pending_verified_context (sửa duy nhất) | RESTRICTIVE ALL, bỏ app_writer khỏi TO, giữ app_runtime | false | false |
| videos.writer_seller_videos_select (mới) | app_writer SELECT | Chủ, gồm xóa mềm để S7 lặp | — |
| videos.writer_seller_videos_insert (mới) | app_writer INSERT | — | Chủ, pending, riêng tư, chưa phát hành, chưa xóa, chưa kiểm duyệt, metadata thực null |
| videos.writer_seller_videos_update (mới) | app_writer UPDATE | Chủ, chưa xóa | Chủ, nếu xóa phải tắt công khai, nếu công khai phải ready và đã phát hành |
| video_products.writer_seller_links_select (mới) | app_writer SELECT | Chủ và video cùng shop chưa xóa | — |
| video_products.writer_seller_links_insert (mới) | app_writer INSERT | — | Chủ, video cùng shop ready chưa xóa và hàng hợp lệ |
| video_products.writer_seller_links_delete (mới) | app_writer DELETE | Chủ và video cùng shop chưa xóa, cho gỡ sản phẩm đã ẩn | — |
| videos.reader_public_videos_select (mới) | app_catalog_reader SELECT | Guest và xem được | — |
| video_products.reader_public_links_select (mới) | app_catalog_reader SELECT | Guest, video xem được, sản phẩm trong public_catalog_products và cả hai cùng shop | — |

Giữ nguyên 15 barrier runtime, kể cả videos và video_products. Writer còn 1 → 0 chỉ khi delta được duyệt. Giữ nguyên writer_admin_videos_select và writer_admin_videos_hide_update. Tất cả policy mới là PERMISSIVE, không tạo chu trình từ videos về video_products. Không chỉ dựa vào OR giữa policy Admin và Seller.

## 4. Bảo vệ bắt buộc, không phải quyền gọi bổ sung

- Đề nghị trigger BEFORE UPDATE `videos_protect_update_trg` qua `app.videos_protect_update()`, app_owner, SECURITY INVOKER, không grant cho runtime. Chặn đổi chủ, khóa, hạn, đảo terminal hoặc thay metadata đã chốt, phục hồi sau xóa, đổi mốc đầu. Chỉ cho Admin đặt dấu từ null sang giá trị lần đầu, không trộn thay đổi khác ngoài updated_at, không gỡ. Kiểm đúng shop khi đổi nghiệp vụ kể cả actor nhiều vai trò. Không dùng cờ GUC tự khai làm quyền. Giữ giao dịch audit 004.
- Helper đề xuất `app.seller_video_json(uuid)` và `app.lock_seller_video_upload(uuid,text)` là INVOKER thuộc app_writer, chỉ owner gọi. Không cấp EXECUTE helper ngoài chủ. Các owner không login, không sở hữu bảng, không BYPASSRLS. Tất cả hàm cố định search_path=pg_catalog, pg_temp và row_security=on.
- Trong một transaction kích hoạt sau duyệt, principal migration cần SET tạm app_writer và app_catalog_reader với INHERIT FALSE, hai owner cần CREATE tạm **trên schema app hiện hữu**. Thu hồi CREATE, bỏ membership writer tạm và phục hồi reader SET FALSE như #14 trước commit. Giữ default ACL chặn PUBLIC. Nếu baseline khác, dừng và rollback. Không xin thêm quyền cho API role hoặc quyền ghi Cloud.
- Kiểm thử cần login app_runtime thật, so chữ ký và cột, role, policy, helper, owner, actor thiếu/sai, truy cập chéo, Admin + Seller, dùng lại kết nối sau rollback và commit. Kết quả hàm INVOKER trên fixture chỉ là kiểm thử logic, tuyệt đối không đóng gate này.
