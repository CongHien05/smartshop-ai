# Phiếu duyệt 006-video-ai — Sprint 10A

**Cập nhật 18/12/2026, Sprint 10B** Theo chỉ đạo của Project Lead, [đặc tả](spec.md) và các phương án Q1–Q6 trong bảng 10A được duyệt. Q3 duyệt nguyên tắc đếm chung, chưa cấp hạ tầng, ngân sách hay thông tin truy cập Redis. Q5 duyệt nguyên tắc tối thiểu quyền, chưa duyệt chữ ký, grant hoặc thay đổi barrier cụ thể. Q4 chọn Gemini Flash theo đề xuất, chưa chốt mã model, ngân sách, khóa hoặc cho phép gọi thật. Q1–Q2 chưa có bằng chứng media thật. Q6 giữ video hợp lệ khi mất liên kết cuối. Không có chỉ tiêu 41 hàm. Bảng bên dưới giữ nguyên nội dung trình duyệt và rủi ro của phiên 10A.

[API §8–9, §12](../../docs/api/API-DESIGN-v1.0.md) và [Kiến trúc §8–9, §13](../../docs/architecture/SYSTEM-ARCHITECTURE-v1.0.md) nêu cấu hình đề xuất. [Review Giai đoạn 2 §5](../../docs/reviews/phase-2-design-review.md) yêu cầu bằng chứng. Dưới đây là phương án để duyệt, chưa phải kế hoạch triển khai.

## Quyết định và rủi ro đối với Feature Freeze 21/12

| Mã và phạm vi | Đề nghị duyệt | Tác động nếu chưa chốt |
| --- | --- | --- |
| Q1 · V1–V2, AC02/11 | MP4 không phân mảnh, metadata đầu tệp, một track hình H.264, cho phép video im lặng, âm thanh nếu có phải AAC. Tối đa 50.000.000 byte và 60.000 ms. Dùng bộ phân tích MP4 phía server đọc các đoạn byte có giới hạn, không chuyển mã. | Chặn nghiệm thu tải và công khai. Nếu không phân biệt được mẫu giả trong ngân sách Edge, giữ ngoài feed và trình nhóm phương án xử lý media riêng. Thêm dịch vụ có nguy cơ vượt 21/12. |
| Q2 · V1/V7, AC01/05/07 | Kho private `smartshop-media`. Đề xuất TUS có chữ ký cho mọi video để dùng một giao thức cả trên mạng yếu và tệp trên 6 MB. Hạn hoàn tất 30 phút, link phát 5 phút. | Cần xác nhận khả năng của transport với A và kiểm chứng ký đúng đối tượng. Chỉ dùng `signed_upload` cho mẫu nhỏ nếu Lead duyệt thay đổi lựa chọn. Mẫu nhỏ không chứng minh đạt cận 50 MB. |
| Q3 · V1/A1, AC15 | Bộ đếm Redis chung ở Edge, cửa sổ trượt 60 giây, xét và ghi nguyên tử theo môi trường, nhóm thao tác và định danh giả danh từ UUID đã xác minh. Không thêm bảng nghiệp vụ. | Phụ thuộc duyệt dịch vụ, chi phí và cấu hình. Chưa có bộ đếm chung thì chặn bật cấp quyền và chat có hạn mức. Bộ đếm riêng theo tiến trình không đạt. Không tự thêm bảng thứ 17. |
| Q4 · A1, AC08–10 | Đề cử Google Gemini API, dòng Flash. Chốt mã model cụ thể, hạn mức chi phí, điều kiện xử lý dữ liệu và khóa backend trước khi gọi thật. Yêu cầu kết quả có cấu trúc, không fallback khi lỗi. | Thiếu phê duyệt hoặc quota chỉ chứng minh được tích hợp mô phỏng. Chặn kết luận AI thật và NFR-007 nếu chưa có tập đo thật. Đổi nhà cung cấp cần đo lại. |
| Q5 · V1–V8, AC12–13 | Giữ 16 bảng P0, 15 barrier runtime và 15 cột đọc hiện hữu. Mở đúng phần cho writer ở `video_products`, thêm quyền hẹp trên `videos`, bảo vệ kiểm duyệt, duyệt danh sách hàm phía dưới. | Chặn nối DB thật. Chữ ký hoàn tất chỉ nhận UUID trong đề xuất cũ chưa chuyển được kết quả xác minh từ Storage. Cần duyệt thay đổi nội bộ trước khi hai bên cố định đầu vào. |
| Q6 · V4/V6–V8, AC03/06 | Kiểm tra liên kết khi gắn và phát hành. Sau phát hành, nếu tất cả sản phẩm mất điều kiện, video vẫn xem được khi tự nó còn công khai, danh sách hàng rỗng. Cấm phát hành lại khi không còn liên kết hợp lệ. | Cần cùng kỳ vọng cho feed, playback và sản phẩm. Tự ẩn video theo biến động danh mục sẽ đổi hành vi đã mô tả và cần xét lại phạm vi. |

Ưu tiên chốt Q1, Q2, Q5, Q6 ngày 18/12 để hai bên dùng chung dữ liệu và kết quả mẫu. Q3–Q4 cần quyết định về môi trường và ngân sách chậm nhất 19/12 theo đề xuất để còn thời gian đối chiếu trước 21/12. Đây là mốc quản trị rủi ro, không phải cam kết hoàn thành.

## Kết quả Clarify ngày 18/12/2026 (lịch sử 10A, trước phê duyệt)

Không có câu hỏi trực tiếp hoặc câu trả lời mới từ Lead. Phần Clarifications, kịch bản Guest và yêu cầu V1–V8/A1 ghi cách hiểu từ nguồn Approved và các giả định để duyệt. Checklist chất lượng từ 15/16 lên 16/16 sau khi bổ sung kết quả gửi lại video bị từ chối và mất liên kết cuối. Không có mục giảm trạng thái.

| Nhóm rà soát | Kết quả |
| --- | --- |
| Phạm vi, tác nhân và hành vi | Rõ theo bảng chín thao tác và ba hành trình. |
| Dữ liệu và vòng đời | Đã làm rõ hoàn tất lặp, xóa mềm và thời điểm phát hành đầu. |
| Tương tác và trạng thái người dùng | Rõ theo AC05–10 và SC4. |
| Chất lượng phi chức năng | Có ngưỡng đo ở SC1–4, còn chờ duyệt cấu hình thử. |
| Tích hợp bên ngoài | Chuyển Q1–Q4 cho Lead và nhóm quyết định trước triển khai. |
| Biên và lỗi | Đã nêu kết quả AC11–16. Q6 là giả định nghiệp vụ chờ Lead xác nhận. |
| Ràng buộc và đánh đổi | Q5 chờ duyệt phạm vi quyền và chữ ký. |
| Thuật ngữ và tính nhất quán | Theo API §5–6, §9 và Database §4.14–15. |
| Tiêu chí hoàn thành | Có ma trận FR/UC/BR/NFR/TC và SC1–4. |
| Dấu giữ chỗ | Không còn. Quyết định chưa duyệt có mã và tác động riêng. |

## Điều kiện nghiệm thu của các phương án

### Q1–Q2 · Xác minh và phát

- Quyền ghi một lần cho khóa mới do server tạo, ràng buộc shop, video và cỡ khai báo. Đề xuất giữ cỡ dự kiến trong khóa nội bộ bất biến do server sinh để không ghi khai báo vào cột số byte thực. Không lấy đường dẫn hay metadata từ body hoàn tất. Không dùng token ảnh làm chứng nhận video.
- Đối chiếu đúng đối tượng đã tải xong, tổng byte thực của đối tượng với cỡ khai báo và ngưỡng, kiểm cấu trúc MP4, loại track, cấu hình codec, bảng mẫu, phạm vi dữ liệu và thời lượng từng track so với timeline. Dùng thời lượng phát dài nhất, không làm tròn xuống để qua ngưỡng. Đọc mẫu đối chiếu payload với khai báo codec. Chỉ có đuôi tệp, MIME, chữ ký đầu tệp hoặc một trường thời lượng đều chưa đủ.
- Ngân sách thử đề xuất tối đa 8 lần đọc đoạn, tổng 2 MB thập phân, cùng phiên bản đối tượng. Dừng nếu nguồn bỏ qua Range, kết quả không nhất quán hoặc ngân sách cạn. Tệp hoàn chỉnh sai chính sách, hỏng hoặc thiếu metadata bắt buộc trả 422. Không đủ bằng chứng vì lỗi đọc, giới hạn xác minh hoặc dịch vụ tạm lỗi trả 503 và giữ riêng tư. Nếu không thể xác minh tin cậy, báo chặn Q1. Không suy diễn đã giải mã toàn bộ từ vài mẫu.
- `upload.expires_at` là hạn nghiệp vụ, tính theo đồng hồ server từ lúc mở. Kiểm lại khi ghi kết quả. TUS phải dùng đúng `UploadGrant` đã duyệt, không thêm trường bắt buộc hay endpoint. Cần chứng minh việc ràng buộc khóa, không ghi đè và tiếp tục đúng phiên khi đứt mạng. Tách TTL của token, đường tải tiếp tục, thời điểm chấp nhận hoàn tất, link phát và cache. Tệp muộn, lỗi ký sau khi tạo phiên hoặc lưu DB thất bại phải được đối soát, không dọn tệp của video hợp lệ.
- Trước ký và trước trả link, xét lại video cùng khóa và điều kiện V6–V8. Nếu thay đổi giữa hai lần, hủy kết quả. Không hứa vô hiệu tức thì quyền đã cấp hay cache. Ca bắt buộc gồm đọc trực tiếp không grant, đổi đối tượng, tua theo byte range, xin lại sau hết hạn, ẩn/xóa khi đang phát và ký lỗi. Đo P95 riêng trên mẫu chuẩn theo SC2.

### Q3–Q4 · Hạn mức và AI

- Cùng UUID trên hai instance, 4 lần ảnh + 6 lần video được xét, lần thứ 11 trả 429. AI lần thứ 7 trả 429 kể cả Seller dùng quyền mua. Chỉ đếm lượt đã qua xác thực, phân quyền và hợp lệ về cấu trúc được bộ đếm nhận, kể cả lỗi phụ thuộc sau đó. Lượt bị chặn không kéo dài cửa sổ. Loại lượt đủ 60 giây tuổi, làm tròn lên thời gian chờ lượt trống gần nhất theo giây. Mất bộ đếm trả 503 trước nghiệp vụ. Không đổi checkout.
- A1 tối đa 1.000 điểm mã Unicode sau trim, 10 ứng viên và 500 token đầu ra. Tổng chờ LLM tối đa 8 giây, không đặt lại khi thử lại. Giới hạn theo phần thời gian còn lại trong ngân sách Edge 12 giây. Mốc proxy/client 14/16 giây theo API §12.1, truyền byte Storage tách riêng. Phân biệt 429 nội bộ, 503 khi upstream hết quota, 504 khi hết thời gian chờ LLM.
- Đề xuất bộ 30 câu tiếng Việt trở lên, tối thiểu 10 ca có đáp án biết trước, 5 ca không khớp, 5 ca thiếu dữ kiện, 5 ca biến động danh mục và 5 ca có chỉ dẫn gây nhiễu. Nhãn kỳ vọng gồm bộ lọc, ứng viên được phép, thông tin kiểm chứng và đường dẫn. Chạy với danh mục tái lập. Không gửi dữ liệu thật của người dùng.
- Mô phỏng riêng timeout, quota, JSON sai, ID ngoài tập dù có thật, giá bịa, dữ liệu đổi trong khi chờ và prompt injection trong cả hai nguồn văn bản. Sau phê duyệt riêng, đo lại bộ câu hỏi qua provider thật có giới hạn chi phí, tôn trọng Q3. Ghi mã mẫu, model/phiên bản, số lượt, độ trễ, token, lỗi và tỷ lệ SC3 theo từng môi trường, không lưu câu thô. Không tính ca lỗi như `no_match`. Chưa gọi provider trong Sprint 10A.

### Q5 · Quyền DB và các ca từ chối bắt buộc

Căn cứ [ma trận quyền T013–T016](../../docs/testing/backend-foundation-access-matrix.md), [schema media](../../supabase/migrations/20261129153925_foundation_media_audit.sql), [Admin](../../supabase/migrations/20261211190000_admin_governance_rls.sql) và [trạng thái Sprint 9](../../docs/plans/BACKEND-STATE.md). Không thay đổi quyền trong phiên này.

- Baseline 14 migration, 16 bảng RLS. `app_runtime` có 32 hàm được phép gọi. Giữ nguyên 15 barrier `t013_pending_verified_context` của runtime, không cấp đọc bảng video trực tiếp, ghi bảng, chuyển role, `BYPASSRLS` hay gọi helper nội bộ. Không mở schema `app` qua Data API. Không dùng service-role cho DB nghiệp vụ.
- `app_writer` còn đúng một barrier trên `video_products`. Policy cho phép không vượt được rào từ chối này. Đề nghị chỉ bỏ writer khỏi phạm vi barrier đó cùng lúc với quyền SELECT/INSERT/DELETE liên kết đúng chủ, không UPDATE. Kiểm cả hai khóa ngoại ghép cùng shop và trạng thái sản phẩm khi gắn. Cho phép gỡ liên kết đã mất hiệu lực. Không xóa policy đối với runtime.
- `videos` đã mở cho writer phục vụ Admin với SELECT `id, moderation_hidden_at` và UPDATE `moderation_hidden_at, updated_at`. Cần quyền cột tối thiểu cho mở phiên, đọc theo chủ, xác minh và cập nhật, không DELETE thật. Kiểm hàng trước/sau bằng RLS. Chặn hợp quyền do các policy cho phép kết hợp OR, kể cả actor nhiều vai trò. Không cho sửa chủ, khóa, hạn, kết quả đã chốt hay mốc phát hành đầu. Chỉ luồng Admin được đặt dấu ẩn lần đầu và ghi audit nguyên tử, không ai được gỡ qua các thao tác này.
- Công khai qua `app_catalog_reader` hạn quyền, policy chỉ đọc theo điều kiện V6–V8. Chỉ hàm phân giải để ký được trả khóa riêng cho backend. Không mở thêm cột cho runtime. Đường đọc danh mục hiện tại yêu cầu Guest tường minh. A1 kiểm quyền C và hạn mức trước, sau đó dùng giao dịch đọc Guest riêng cho truy xuất và đọc lại, không nới view, không hạ quyền yêu cầu private thành Guest khi xác thực lỗi.
- Hàm ghi thuộc `app_writer`, hàm công khai thuộc `app_catalog_reader`, không sở hữu bảng, không bypass. Chỉ cấp EXECUTE đúng chữ ký đã duyệt cho runtime, thu hồi mặc định PUBLIC, khóa `search_path=pg_catalog, pg_temp`, tham chiếu có schema và `row_security=on`. Kiểm cả overload, grant còn sót, role API, ngữ cảnh trống và tái sử dụng kết nối A/B/Guest sau commit/rollback. Không tin actor/role do client gửi. SQL không tự xác thực JWT.
- Chứng minh ranh giới với runtime thật, fixture chỉ thêm dữ liệu. Thiếu quyền/hàm trên nền 14 migration phải đóng an toàn, không trả dữ liệu giả. Sau thay đổi được duyệt, đối chiếu chênh lệch chính xác, ca ghi chéo shop, vượt cột, đổi cờ Admin, xen kẽ xóa/hoàn tất và thay liên kết/ẩn sản phẩm. Nếu lỗi khi thay quyền, toàn bộ thay đổi phải hoàn tác về baseline.

## Ranh giới phối hợp dự kiến ở 10A (lịch sử)

Đề xuất dưới đây để Project Lead phân công. Các tên là ứng viên nội bộ, không tạo route hay quyền mới trong bước đặc tả. Mọi giao dịch dùng actor do backend xác minh, không nhận shop hay actor qua đối số. Không giữ giao dịch qua Storage hoặc LLM.

| Điểm giao | Đầu vào và kết quả nội bộ đề xuất |
| --- | --- |
| V1 | `open_seller_video_upload(text,bigint)` nhận loại và cỡ khai báo, trả ID, khóa mới và hạn. Edge ký sau khi lưu phiên. |
| V2 | `read_seller_video_upload(uuid)` trả đúng chủ, trạng thái, hạn, khóa và dữ kiện đối chiếu hoặc bản ready. Edge xác minh ngoài giao dịch. Đề nghị thay ứng viên chưa kích hoạt `finalize_seller_video_upload(uuid)` bằng `finalize_seller_video_upload(uuid,text,bigint,integer,text)` nhận ID, khóa kỳ vọng, số byte thực, ms và MIME đã kiểm. `reject_seller_video_upload(uuid,text)` chỉ dùng cho sai phạm xác định. Kiểm lại dưới khóa hàng. Không nhận cờ trạng thái tùy ý. |
| V3–V5 | `list_seller_videos(integer,timestamptz,uuid)`, `update_seller_video(uuid,jsonb)`, `soft_delete_seller_video(uuid)`. Trả hàng SellerVideo kèm khóa phân trang riêng nội bộ, bản đã lưu hoặc thành công rỗng tương ứng. Patch chỉ nhận ba trường V4. |
| V6–V8 | `list_public_videos(integer,timestamptz,uuid)` trả VideoCard, `resolve_public_video_path(uuid)` trả khóa đủ điều kiện để ký, `list_public_video_products(uuid,integer,timestamptz,uuid)` trả dữ liệu ProductCard và tham chiếu ảnh công khai cho bộ ký 005. V8 phân biệt video không thấy với tập sản phẩm rỗng. |
| Trang và lỗi | Tham số trang là số hàng cần lấy và cặp thời gian/ID cuối, cả cặp null ở trang đầu. Edge lấy dư một hàng, giữ khóa sắp xếp ngoài payload, tạo/kiểm cursor theo phạm vi. Hai bên dùng mã lỗi nghiệp vụ tại spec, ánh xạ SQLSTATE riêng trước tích hợp. Lỗi quyền hạ tầng không giả làm 404 nghiệp vụ. |
| A1, hạn mức | Tái dùng bộ đọc danh mục công khai có tham số. Đầu vào là bộ lọc đã kiểm hoặc tập ID cần đọc lại. Đầu ra chỉ gồm các trường công khai cần thiết. Bộ đếm nhận nhóm, định danh và thời điểm tin cậy, trả cho phép hoặc số giây chờ. Không cần quyền DB cho LLM. |

Đính chính 10B. Bản 10A ghi 6 hàm writer và 3 hàm đọc, trong khi bảng liệt kê 7 hàm writer gồm cả read và reject riêng. Nếu giữ đủ 32 hàm nền và duyệt cả 10 chữ ký thì có 42. Xem [hồ sơ Q5](contracts/q5-review.md) và [interface](contracts/video-db.md) thay cho dự toán 41. Đề xuất này cần đối chiếu chính xác chữ ký và biên tin cậy của dữ liệu đo từ Edge. Client chỉ gửi mã ở V2. Không coi giá trị do client khai là bằng chứng từ bộ xác minh.

| Chủ sở hữu đề xuất | Tệp dành riêng sau duyệt và phụ thuộc |
| --- | --- |
| Codex | Chỉ migration mới trong `supabase/migrations/`, `supabase/tests/database/video_ai_*.sql` và điều chỉnh kỳ vọng kiểm kê quyền liên quan trong test SQL nếu cần. Chịu trách nhiệm RLS, hàm, cô lập quyền, dữ liệu mẫu A/B, mã lỗi DB và kiểm thử bảo mật, cạnh tranh. Không sửa migration cũ. |
| Antigravity | `supabase/functions/_shared/` gồm `gateway.ts`, các module video, Storage, AI, bộ đếm, điểm nối cấp quyền ảnh 005, hai entrypoint nếu cần và `supabase/tests/edge/` cho kiểm thử tích hợp. Sở hữu cấu hình Deno liên quan. Không sửa SQL. |

Sau khi duyệt đặc tả và hoàn tất các bước Spec Kit kế tiếp, hai bên có thể dùng cùng mẫu trạng thái, ID và lỗi đã thống nhất. Codex dùng metadata hợp lệ hoặc không hợp lệ giả lập, Antigravity dùng phản hồi DB giả lập. Điểm ghép cần chữ ký, SQLSTATE và fixture đã chốt, sau đó kiểm chứng với runtime thật. Chỉ rà lại phần 005/004 bị tác động. Member A nhận tiêu chí đối chiếu thiết bị, không có thay đổi Frontend ở đây.

**Gate riêng** Hosted chưa xác minh. Theo BACKEND-STATE, áp dụng migration #6–14 và phần mới, tạo bucket, deploy, T016, T011 đều cần phê duyệt riêng. T011 còn vướng khả năng khôi phục môi trường. Đây là phụ thuộc nghiệm thu môi trường, không cản duyệt bản thảo. Không gộp quyền Cloud hoặc chi phí provider vào duyệt đặc tả.


## Cập nhật quyết định 11C

Q5 đã được duyệt riêng sau 10B và áp dụng đúng 10 chữ ký trên PostgreSQL local cô lập. Sprint 11C kiểm lại 42 EXECUTE, 15 barrier runtime, 15 cột SELECT và 0 direct DML; Hosted cần cổng riêng. Q1 giữ 8 lần đọc Range/2 MB thập phân/5 giây, có cùng phiên bản đối tượng. Khi hết ngân sách trả 503; còn chặn nghiệm thu tệp lớn thực tế. Q3 hạ tầng Redis, Q4 model/ngân sách/quyền gọi Gemini và Storage Hosted vẫn chờ duyệt.

## Cập nhật quyết định 12A.1 · Q1 PA-1 Approved (19/12/2026)

Project Lead giao Technical Lead chốt phương án Q1 cho MVP trước Feature Freeze 21/12/2026: **`PA-1 APPROVED`**.
- **Chuẩn xác minh Q1 MVP:** MP4 không phân mảnh H.264 (`avc1`/`avc3`) + âm thanh tùy chọn AAC (`mp4a`), tối đa `60.000 ms` và `50.000.000` byte, kiểm tra bắt buộc 100% cấu trúc container & toàn bộ bảng mẫu (`ftyp`, `moov`, `mvhd`/`tkhd`/`mdhd`/`stts`, `avcC`, `esds`, `stsc` description index, `stsz`, `stco`/`co64`, chống overlap trong track và xuyên track) kết hợp **lấy mẫu payload H.264 đa điểm có biên (đầu · giữa · cuối video) tính trực tiếp từ bảng mẫu `stbl`**, giữ nguyên ngân sách `<= 8` Range requests, `<= 2.000.000` byte, `<= 5` giây và ràng buộc `ETag`/`If-Match`/`Content-Range`. Tệp `<= 2 MB` đã tải trọn trong ngân sách vẫn kiểm tra 100% video samples; nếu không hoàn tất được kiểm tra bắt buộc trong ngân sách thì luôn đóng an toàn `503 MEDIA_UNAVAILABLE` (không bao giờ trả `ready` vì hết ngân sách).
- **Giới hạn tồn dư & hướng mở rộng sau MVP:** Lấy mẫu có biên trên Edge không phải giải mã toàn bộ bitstream (`libavcodec`); lỗi hỏng payload nằm ngoài các vùng sample được đọc (đầu/giữa/cuối) trên tệp `> 2 MB` có thể không bị phát hiện ở bước `V2` và sẽ do trình phát phía client xử lý. Hướng nâng cấp sau MVP là tách **Dedicated Media Processing Worker** riêng nếu cần giải mã toàn bộ luồng. Nghiệm thu tệp quay từ thiết bị thật (`T023`) và Supabase Storage Hosted vẫn tách riêng chờ kiểm chứng thực tế.
