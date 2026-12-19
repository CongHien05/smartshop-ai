# Đặc tả 006-video-ai — Video gắn sản phẩm và tư vấn mua sắm

**Nhánh nền** `main` tại `07c86aa` · **Ngày lập** 18/12/2026 · **Trạng thái** Project Lead đã duyệt đặc tả theo chỉ đạo Sprint 10B ngày 18/12/2026
**Đầu vào** Sprint 10A, Backend Member B · Feature Freeze 21/12/2026

Seller đăng video có sản phẩm thật. Guest xem và mở đúng sản phẩm. Customer nhận tư vấn tiếng Việt có thể đối chiếu với danh mục. Phạm vi gồm đúng 9 thao tác P0 còn thiếu trong [API v1.0 §4.5](../../docs/api/API-DESIGN-v1.0.md). Mục tiêu sau triển khai là 38/38 handler local. [Hiện trạng](../../docs/plans/BACKEND-STATE.md) vẫn là 29/38.

**Căn cứ** [Hiến chương 0.3.0](../../.specify/memory/constitution.md) · [SRS 1.1 §3–9](../../docs/SRS-SmartShop-AI-v1.1.md) · [ADR-001](../../docs/decisions/ADR-001-mvp-scope.md) · [Kiến trúc §5, 8–9](../../docs/architecture/SYSTEM-ARCHITECTURE-v1.0.md) · [Thiết kế dữ liệu §4.14–16, 8, 11–12](../../docs/database/DATABASE-DESIGN-v1.0.md) · [001, BF-SR-03/05](../001-backend-foundation/spec.md) · [005, quyền ảnh và danh mục](../005-seller-catalog-storage/spec.md).

## Clarifications

### Session 2026-12-18

Đối chiếu tài liệu và đầu vào Sprint 10A, không có câu trả lời hay phê duyệt mới từ Lead. Q1–Q6 trong [phiếu duyệt](review.md) khi đó là đề xuất. Sprint 10B ghi nhận phê duyệt theo đúng nội dung sáu phương án, riêng hạ tầng Q3 và quyền Q5 cần duyệt riêng.

- Hạn nào quyết định hoàn tất? API §8 và §12.1 dùng hạn nghiệp vụ cho phiên đang chờ. Bản đã sẵn sàng được đọc lại theo quyền hiện hành. Đề xuất giữ nguyên lỗi của bản đã bị từ chối (AC02, AC11).
- Nếu sản phẩm cuối cùng bị ẩn sau khi phát hành thì sao? Theo cách tách điều kiện video và sản phẩm trong API §8.3–4 và Database §4.14–15, đề xuất vẫn cho phát video hợp lệ, trả danh sách rỗng (AC06, Q6).
- Hạn mức của Seller dùng quyền mua tính thế nào? Theo BR-011 và API §12.1, lượt hỏi AI tính theo tài khoản người mua. Lượt xin quyền tải ảnh và video cộng chung theo Seller (AC15).
- Khi nào được trả kết quả rỗng? API §9 tách tập phù hợp rỗng khỏi lỗi nhà cung cấp và dữ liệu không thể xác minh (AC09–10). Chưa duyệt trả lời dự phòng.

## Kịch bản người dùng và nghiệm thu

### 1. Seller đăng và quản lý video (P0, UC-10)

Seller cần giới thiệu nhiều sản phẩm của mình trong cùng video và chủ động ngừng phát. Có thể nghiệm thu độc lập với hai shop A/B, hai sản phẩm công khai của A, một của B và một tệp hợp lệ.

1. **AC01** Khi A có sản phẩm hợp lệ và khai báo tệp hợp lệ, A nhận một mã video riêng tư đang chờ và quyền tải đúng một đối tượng mới. Nếu shop không có sản phẩm hợp lệ, không cấp phiên. Quyền này không cho liệt kê kho, đọc, ghi đè hoặc ghi sang khóa khác.
2. **AC02** Sau khi A tải trực tiếp và yêu cầu hoàn tất, chỉ tệp đúng phiên, đủ byte và xác minh đạt mới chuyển sang sẵn sàng, vẫn riêng tư. Gửi lại cùng mã sau thành công trả trạng thái hiện tại, kể cả sau hạn tải. Hai lần hoàn tất đồng thời không tạo bản sao hay đảo ngược kết quả.
3. **AC03** Khi A gắn hai sản phẩm và công khai trong một lần lưu, cả hai liên kết và thời điểm phát hành đầu cùng có hiệu lực. Nếu một ID trùng, không tồn tại, bị ẩn, nháp, khác shop hoặc mất điều kiện lúc lưu, từ chối toàn bộ thay đổi kể cả mô tả. Không tiết lộ ID nào thuộc shop khác.
4. **AC04** A thấy các video của mình chưa xóa, kể cả đang chờ, bị từ chối hay bị Admin ẩn. A sửa mô tả, thay liên kết, ẩn và đăng lại mà không đổi mốc phát hành đầu. Xóa mềm hai lần đều thành công, video biến mất khỏi danh sách, không thể sửa hoặc hoàn tất lại. B không xem được hàng riêng của A hay thao tác bằng mã của A.

### 2. Guest xem video và mở sản phẩm (P0, UC-09)

Người chưa đăng nhập cần xem liên tục và chọn đúng món hàng. Có thể dùng độc lập video mẫu đã công khai, video riêng tư và hai sản phẩm gắn cùng shop.

1. **AC05** Khi Guest cuộn qua nhiều trang, mỗi thẻ đủ điều kiện xuất hiện một lần trên tập ổn định. Khi chọn phát, Guest nhận quyền phát có hạn cho riêng video đó, xem, tua và xin lại quyền khi hết hạn nếu vẫn được phép.
2. **AC06** Khi Guest chọn một thẻ sản phẩm, ID mở chi tiết đúng sản phẩm trên Web và Android. Sản phẩm bị ẩn trước khi liệt kê bị loại, bị ẩn sau khi liệt kê thì chi tiết từ chối. Hết tồn chỉ đổi chỉ báo còn hàng. Không thay thế bằng sản phẩm khác. Nếu liên kết cuối mất hiệu lực sau khi đăng, video đủ điều kiện vẫn phát, danh sách trả 200 rỗng theo Q6.
3. **AC07** Sau khi Seller ẩn, xóa hoặc Admin ẩn thành công, ngay cả với trang đã mở hoặc con trỏ cũ, lần đọc mới loại video khỏi feed, từ chối cấp link và danh sách liên kết. Ẩn lần đầu bởi Admin có đúng một nhật ký cùng giao dịch. Seller không thể gỡ dấu này. Ghi riêng hiệu lực link cũ và bản đệm.

### 3. Customer nhận đề xuất có căn cứ (P0, UC-12)

Người mua cần biết đề xuất nào đáp ứng yêu cầu, giá bao nhiêu và còn hàng hay không. Có thể nghiệm thu độc lập trên danh mục mẫu có giá, thuộc tính, tình trạng hiển thị và tồn khác nhau.

1. **AC08** Với câu “Có áo thun xanh dưới 300.000 đồng không?”, nhận diện loại áo, màu và cận giá nghiêm ngặt. Có áo phù hợp giá 299.000 đồng thì đề xuất đúng ID, giá, tình trạng và đường dẫn. Loại áo giá 300.000 đồng, sai màu hoặc bị ẩn. Seller dùng quyền mua nhận cùng quy tắc.
2. **AC09** Nếu không có ứng viên phù hợp hoặc tất cả mất điều kiện khi đọc lại, báo rõ không có kết quả và danh sách rỗng. Thiếu dữ kiện thì nêu cụ thể điều còn thiếu, không tự điền thuộc tính. Khi giá hoặc tồn đổi trong lúc chờ, chỉ dùng dữ liệu mới còn phù hợp.
3. **AC10** Khi dịch vụ hết quota, lỗi, chậm quá hạn hoặc trả kết quả không xác minh được, người mua thấy lỗi tiếng Việt có thể thử lại. Không trả thành công giả hoặc đưa thông tin suy đoán vào lời giải thích. Yêu cầu trong câu hỏi hay mô tả sản phẩm nhằm đổi quyền, lấy bí mật hoặc ép gợi ý ngoài tập đều vô hiệu.

### Trường hợp biên và khôi phục

- **AC11 · Tệp** Với các ngưỡng đề xuất bên dưới, thử đúng cận trên và vượt một byte hoặc một mili giây, cỡ hoặc thời lượng bằng 0, tên và MIME giả, sai codec, tệp cắt cụt, metadata mâu thuẫn, khai nhỏ hơn thực tế. Không tệp sai nào được công khai. Tệp chưa đến hoặc lỗi đọc tạm thời cho phép thử lại cùng mã trước hạn. Khi chạm hạn, phiên đang chờ không hoàn tất được dù kho còn nhận byte. Tệp đến muộn hoặc mồ côi vẫn riêng tư.
- **AC12 · Cạnh tranh** Nếu xóa trong lúc xác minh, không phục hồi video. Nếu ẩn trong lúc cấp quyền, không trả quyền mới dựa trên trạng thái cũ. Hai lần thay danh sách không tạo tập trộn. Lỗi giữa lần lưu phải giữ nguyên bản trước. Mất phản hồi thì đọc lại hoặc gửi lại thao tác an toàn, không tự mở phiên mới.
- **AC13 · Quyền** Với từng thao tác, thử Guest, Customer, Seller A/B, Admin chỉ có quyền quản trị, phiên giả/hết hạn và quyền vừa bị thu hồi. Không thể tự khai chủ, trạng thái xác minh, dấu kiểm duyệt, khóa tệp hay danh tính. Truy cập trực tiếp trái phép và dùng lại kết nối sau thành công hoặc hoàn tác đều không lộ dữ liệu.
- **AC14 · Phân trang** Thử trang rỗng, cuối trang, trùng thời gian, giới hạn 1/20/50, sai 0/51, con trỏ giả, dùng chéo shop, danh sách hoặc video. Khi nội dung bị ẩn giữa hai trang, lần đọc tiếp áp dụng quyền hiện hành.
- **AC15 · Hạn mức** Cùng tài khoản gửi đồng thời qua hai máy chủ, chỉ nhận tối đa số lượt trong cửa sổ chung. Lượt vượt không tạo phiên, ký quyền, truy xuất tư vấn hay gọi nhà cung cấp. Nêu số giây cần chờ. Tài khoản khác độc lập, lượt mới sau hạn được xét lại. Bộ đếm lỗi thì từ chối tạm thời.
- **AC16 · Dữ liệu riêng tư** Không gửi phiên, địa chỉ, giỏ, đơn, khóa hay dữ liệu cá nhân cho dịch vụ AI. Loại dữ liệu nhạy cảm trước khi gửi. Không ghi câu hỏi thô, token, URL ký, thông tin kết nối hoặc bí mật vào log hay bằng chứng. Lỗi có mã đối chiếu và thông báo tiếng Việt, không lộ chi tiết nội bộ.

## Yêu cầu

### Yêu cầu chức năng

Bảng đối chiếu với [hợp đồng 001](../001-backend-foundation/contracts/api-v1.md) và API §2–6, 8–9. Các đường dẫn tương đối dưới `/api/v1`. S chỉ dành cho Seller đúng shop, C cho Customer hoặc Seller dùng quyền mua, PUB luôn theo quyền Guest. Admin không mặc nhiên có S hoặc C.

| Mã | Thao tác và quyền | Đầu vào → kết quả bắt buộc | Nghiệm thu |
| --- | --- | --- | --- |
| V1 | `POST /seller/videos/upload-session` S | `content_type, size_bytes` → 201 `{video_id, upload: UploadGrant}` | AC01, AC11, AC15 |
| V2 | `POST /seller/videos` S | Chỉ `video_id` → 200 `SellerVideo` sau xác minh | AC02, AC11–12 |
| V3 | `GET /seller/videos` S | Phân trang → 200 `Page<SellerVideo>` của shop | AC04, AC14 |
| V4 | `PATCH /seller/videos/{id}` S | `caption?, product_ids?, is_public?` → 200 `SellerVideo` | AC03–04, AC07, AC12 |
| V5 | `DELETE /seller/videos/{id}` S | Không body → 204 rỗng cả khi lặp đúng chủ | AC04, AC07, AC12 |
| V6 | `GET /videos/feed` PUB | Phân trang → 200 `Page<VideoCard>` | AC05, AC07, AC14 |
| V7 | `GET /videos/{id}/playback` PUB | Không body → 200 `{url, expires_at}` | AC05, AC07, AC12 |
| V8 | `GET /videos/{id}/products` PUB | Phân trang → 200 `Page<ProductCard>` | AC06–07, AC14 |
| A1 | `POST /ai/chat` C | Chỉ `question` → 200 `AiAnswer` | AC08–10, AC15–16 |

**Quy tắc áp dụng chung** AC13 và AC16 áp dụng xuyên suốt. Mọi yêu cầu được xét theo danh tính đã xác minh và quyền hiện tại, kể cả ở lớp dữ liệu với RLS. Chỉ nhận trường đã công bố. Theo API §2 và §6, JSON dùng `snake_case`, thành công có `data` trừ 204, thời gian UTC RFC 3339, tiền là chuỗi số nguyên VND. Mỗi lần gọi có `X-Request-Id` mới trùng `error.request_id` khi lỗi, kèm `error.code` và `error.message`. Dùng `Cache-Control: no-store` với dữ liệu cá nhân, phiên và quyền ký.

- **V1–V2** Mỗi phiên gắn bất biến với shop, video, đối tượng riêng tư duy nhất và hạn. Khai báo chỉ để kiểm tra sơ bộ, quyết định bằng nội dung, định dạng, codec, số byte và thời lượng thực. `pending` chuyển sang `ready` hoặc `rejected`. Tệp sai đã xác định giữ `rejected`, gửi lại trả 422 `MEDIA_INVALID` kể cả sau hạn, muốn tải lại phải mở phiên khác. Kiểm quyền và xóa mềm trước khi xét kết quả lặp. Khi còn `pending`, kiểm hạn cả lúc bắt đầu và lúc ghi nhận. Lỗi tạm không kết luận tệp sai. Khi lưu thất bại, đối soát trước khi dọn đúng tệp không còn dùng. Không yêu cầu khóa idempotency của checkout cho 006. Mở phiên là lần cấp mới, hoàn tất lặp theo mã video.
- **V3–V5** Chỉ sửa trường gửi lên. Gửi lại cùng thay đổi trên dữ liệu không đổi không tạo liên kết hoặc lần phát hành mới. `caption: null` xóa mô tả. Chỉ gắn sau khi sẵn sàng. `product_ids` thay toàn bộ tập, bỏ qua trường thì giữ nguyên. Gắn và công khai phải kiểm lại sản phẩm cùng shop, hoạt động và công khai. Cần ít nhất một liên kết hợp lệ để phát hành. Cho phép xóa hết liên kết khi kết quả là riêng tư. Yêu cầu công khai thiếu liên kết hoặc khi Admin đã ẩn trả 409 `VIDEO_NOT_READY`. Xóa mềm đồng thời tắt công khai. Dấu Admin độc lập với lựa chọn Seller, luôn có ưu tiên.
- **V6–V8** Mọi lần đọc yêu cầu video sẵn sàng, đã phát hành, đang công khai, chưa xóa, chưa bị kiểm duyệt ẩn và shop còn công khai. Chỉ cấp quyền phát sau khi xét lại điều kiện cho đúng đối tượng. Feed không mang quyền phát. Sản phẩm phải còn liên kết, cùng shop và đủ điều kiện danh mục công khai như khi mở chi tiết. Mất tất cả sản phẩm sau khi đăng áp dụng AC06. Shop công khai khi chủ còn vai trò Seller. Sản phẩm hợp lệ ở V1, V4, V8 và A1 phải đang hoạt động, không bị ẩn, có ảnh, thuộc danh mục hoạt động và shop công khai.
- **V3, V6, V8** `limit` mặc định 20, từ 1 đến 50. `cursor` đục gắn phạm vi, bộ lọc và cặp thời gian/ID giảm dần. Dùng thời điểm tạo video, phát hành đầu hoặc tạo sản phẩm tương ứng. Trả `items` và `next_cursor`, hết trang dùng `null`, danh sách rỗng dùng `[]`.
- **A1** Câu hỏi phải có nội dung sau khi bỏ khoảng trắng hai đầu. Tách nhu cầu, ngân sách, danh mục và thuộc tính. Chỉ chuyển câu hỏi đã lọc và dữ kiện công khai cần thiết của ứng viên phù hợp cho LLM. Mọi ID phải thuộc tập đã truy xuất cho lượt đó. Đọc lại quyền hiển thị, giá, tồn và thuộc tính trước khi trả, kể cả nội dung lời giải thích. ID bịa, sai cấu trúc hoặc nội dung không thể xác minh là lỗi dịch vụ. Không dùng trả lời dự phòng khi dịch vụ lỗi. Không lưu lịch sử.
- **V1, A1** Hạn mức theo tài khoản đã xác minh, cộng chung giữa các máy chủ trước xử lý nghiệp vụ. Ảnh và video dùng chung một hạn mức cấp quyền, AI tính riêng. Gửi lại sau lỗi là một lượt mới. Hoàn tất và xin link phát không phải cấp quyền tải lên.

### Các thực thể chính

| Thực thể | Dữ liệu được trả theo API §5, §9 |
| --- | --- |
| Quyền tải `UploadGrant` | `transport, upload_url, upload_token, expires_at`. Token chỉ dùng để tải vào kho, không thay thế quyền hoàn tất. |
| Video của Seller | `id, caption, upload_status, is_public, moderation_hidden, product_ids[], duration_ms`. Mô tả và thời lượng có thể null. Không trả đường dẫn kho nội bộ. |
| Thẻ video công khai | Chỉ `id, caption, duration_ms, published_at, shop_id`. |
| Liên kết video và sản phẩm | Mỗi cặp duy nhất trong một shop. `ProductCard` gồm `id, shop_id, category_id, name, price_amount, thumbnail_url, in_stock`. Ảnh thu nhỏ có thể null. |
| Lượt tư vấn `AiAnswer` | `status, message, products`. `answered` có đề xuất đã xác minh, `no_match` có `[]`. Mỗi mục gồm `id, name, price_amount, currency, in_stock, product_path`, tiền `VND`, đường dẫn `/products/{id}` do backend xác định. |

### Kết quả khi từ chối

| Tình huống | HTTP và mã theo API §6 |
| --- | --- |
| Sai cấu trúc, UUID, trường lạ, cỡ khai báo không phải số nguyên dương, câu hỏi trống/quá dài, cursor hoặc limit sai. Body quá giới hạn | 400 `VALIDATION_ERROR` hoặc 413 `PAYLOAD_TOO_LARGE` cho body quá lớn |
| Phiên thiếu/sai, thiếu quyền thao tác, ID không tồn tại hoặc ngoài phạm vi | Lần lượt 401 `UNAUTHENTICATED`, 403 `FORBIDDEN`, 404 `NOT_FOUND`. V7/V8 không tiết lộ video riêng tư |
| V1 không có sản phẩm hợp lệ, V4 liên kết sai | 422 `PRODUCT_LINK_INVALID` |
| V1 khai báo đúng kiểu nhưng ngoài chính sách, V2 sai định dạng, cỡ thực khác khai báo hoặc xác minh sai | 422 `MEDIA_INVALID` |
| V2 chưa có tệp hoàn chỉnh, phiên chờ hết hạn | 409 `UPLOAD_INCOMPLETE`, 410 `UPLOAD_EXPIRED` khi đã hết hạn |
| V4 video chưa đủ điều kiện công khai hoặc gắn | 409 `VIDEO_NOT_READY` |
| Kho, xác minh hoặc ký tạm lỗi | 503 `MEDIA_UNAVAILABLE`, không cấp quyền hay công nhận tệp |
| V1/A1 vượt hạn mức nội bộ | 429 `RATE_LIMITED` kèm `Retry-After` theo giây |
| A1 nhà cung cấp lỗi, hết quota hoặc kết quả không đáng tin. Quá hạn LLM | 503 `AI_UNAVAILABLE` hoặc 504 `AI_TIMEOUT` khi quá hạn |
| Phụ thuộc chung không sẵn sàng, lỗi bất ngờ | 503 `SERVICE_UNAVAILABLE` hoặc 500 `INTERNAL_ERROR` tương ứng |

## Tiêu chí thành công

### Kết quả đo lường được

- **SC1** Đạt cả 3 hành trình, đủ 9/9 thao tác. 100% ca phân quyền đạt, 0 lượt đọc/ghi trái phép, 0 lần cấp mới sau ẩn hoặc xóa, 0 tệp sai được phát hành. Không lưu dở dang hay nhân đôi kết quả trong AC02–04 và AC12.
- **SC2** P95 đọc danh sách/chi tiết dưới 1 giây tại tải thử, loại mạng client. P95 từ yêu cầu phát đến khung hình đầu dưới 3 giây với mẫu chuẩn hóa. Ghi cấu hình, tải, số mẫu, quy mô dữ liệu, thiết bị và mạng. Tách riêng thời gian xin link, phát và tua.
- **SC3** Ít nhất 30 truy vấn tiếng Việt có ca khớp, rỗng, thiếu thuộc tính, đổi giá/tồn, bị ẩn và đánh lừa. Ghi số ID hợp lệ/tổng ID gợi ý (100%), số phát biểu sai/tổng phát biểu sản phẩm (0%), số lượt rỗng/tổng lượt và số lỗi riêng. Tập phải có đề xuất đúng trên ca dương, mẫu số 0 không chứng minh đạt. 100% liên kết mở đúng ID khi còn công khai.
- **SC4** 100% ca biên hạn mức, lỗi và thử lại phân biệt đúng kết quả. Không có dữ liệu nhạy cảm trong bằng chứng. Mỗi FR có AC, TC và khi nghiệm thu có kết quả đạt, không đạt hoặc chưa kiểm chứng theo môi trường. Web và Android đối chiếu cùng dữ liệu, quyền, trạng thái chờ, rỗng, lỗi và thử lại. iOS ghi riêng build, kiểm thử nhanh và từng luồng đã chạy.

### Ma trận truy vết

Mã TC gốc theo SRS §9. Mã `TC-006-*` là ca bổ sung của đặc tả này, định nghĩa bằng các AC cùng hàng. Cột mã thao tác dẫn ngược tới hợp đồng trên.

| Thao tác · AC | FR · UC | BR · NFR | TC · kết quả |
| --- | --- | --- | --- |
| V1–V2 · AC01–02, AC11–13 | FR-023 · UC-10 | BR-002 · NFR-004, NFR-013 | TC-PLAT-01, TC-006-MEDIA · SC1 |
| V4 · AC03, AC12 | FR-024 · UC-10 | BR-002, BR-007 · NFR-004 | TC-VIDEO-01, TC-006-LINK · SC1 |
| V3–V5 · AC04, AC07, AC12–14 | FR-027 · UC-10 | BR-002, BR-010 · NFR-004, NFR-014 | TC-AUTH-07, TC-006-OWNER · SC1 |
| V6–V7 · AC05, AC07, AC14 | FR-022 · UC-09 | BR-010 · NFR-002, NFR-003, NFR-004 | TC-AUTH-06, TC-006-PLAY · SC1–2 |
| V8 · AC06–07, AC14 | FR-025, FR-026 · UC-09 | BR-007, BR-010 · NFR-001, NFR-002 | TC-VIDEO-02, TC-AUTH-06 · SC2–3 |
| A1 · AC08, AC10, AC15–16 | FR-030, FR-031 · UC-12 | BR-011, BR-012 · NFR-005, NFR-008, NFR-014 | TC-006-INTENT, TC-006-ERROR · SC3–4 |
| A1 · AC08–10 | FR-032, FR-033, FR-034 · UC-12 | BR-007, BR-010, BR-012 · NFR-007 | TC-AI-01, TC-AI-02 · SC3 |
| Quyền và kiểm duyệt kế thừa · AC07, AC12–13, AC16 | FR-005, FR-037 · UC-01, UC-14 | BR-002, BR-010, BR-011 · NFR-004, NFR-012 | TC-AUTH-06, TC-AUTH-07, TC-ADMIN-01 · SC1 |
| Xuyên suốt · AC01–16 | Các FR trên · UC-09, UC-10, UC-12 | BR-011 · NFR-001, NFR-008, NFR-010, NFR-011 | TC-PLAT-01, TC-PLAT-02, TC-006-LIMIT (AC15) · SC4 |

## Giả định và giới hạn

- Mốc theo API §12.1, D-005, D-007 và Q1–Q4, **chờ đo thực tế**. Video `video/mp4` H.264, âm thanh nếu có là AAC, 1–50.000.000 byte, thời lượng dương tối đa 60.000 ms. Phiên 30 phút, quyền phát 5 phút. Cấp quyền ảnh và video tổng 10 lượt/Seller/60 giây. AI 6 lượt/người mua/60 giây, tối đa 1.000 điểm mã Unicode sau khi bỏ khoảng trắng hai đầu (thử 0, 1, 1.000 và 1.001), 10 ứng viên, 500 token đầu ra và tổng 8 giây chờ nhà cung cấp.
- Dữ liệu tái lập đề xuất gồm 3 shop, 50 sản phẩm và 15 video có quyền sử dụng. Cần danh mục 005, danh tính và quyền từ 001/003, kiểm duyệt 004, kho riêng tư và nhà cung cấp được duyệt. Bằng chứng mô phỏng, local, dịch vụ thật và thiết bị tách riêng.
- Ngoài phạm vi gồm FR-028, FR-029, FR-035, FR-039, livestream, xếp hạng cá nhân hóa, API mới, thay đổi client và nghiệp vụ checkout. Không tái nghiệm thu module đã đạt khi không có dấu hiệu hồi quy.
- [Phiếu duyệt và ranh giới phối hợp](review.md) ghi phạm vi phê duyệt. Sprint 10B chỉ cho phép phần DB local trong giới hạn đã duyệt. Q5 đã được Project Lead duyệt riêng cho local và áp dụng trong migration #15; hạ tầng Q3, quyền Hosted, ghi Cloud và gọi dịch vụ thật có chi phí cần duyệt riêng.
