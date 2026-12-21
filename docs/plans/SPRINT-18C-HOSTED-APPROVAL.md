# Sprint 18C · Duyệt bộ dữ liệu demo và Android E2E

**Chờ Lead duyệt.** Chỉ Hosted Test `smartshop-ai-migration-test` (`fflaqgakytndxbmrhlkt`). Operator `ADMIN`. Dùng nền `24715c0` và các chỉnh sửa Mobile cục bộ của 18B. Đăng ký, xác minh qua email và quay lại app đăng nhập thủ công đã đạt. Callback tự động hoãn tới native build. Email giao dịch giữ OFF.

## Bộ dữ liệu cố định

| Tài khoản | Quyền và cửa hàng sau khi cấp |
|---|---|
| `admin@demo.test` | Admin mới, vận hành trên Web. Không gán Seller. |
| `seller1@demo.test` | Customer + Seller, **Demo 18C · Gốm Mộc**, danh mục 1–2 |
| `seller2@demo.test` | Customer + Seller, **Demo 18C · Sợi & Mây**, danh mục 3–4 |
| `seller3@demo.test` | Customer + Seller, **Demo 18C · Góc Trưng Bày**, danh mục 5–6 |

- Lead nhập bốn mật khẩu qua lời nhắc cục bộ có che ký tự và vault DPAPI CurrentUser, ACL chỉ `ADMIN`. Không chuyển mật khẩu qua chat hoặc artifact. Dùng chính sách Auth hiện hành. Buyer của Lead tự đăng ký và tự đăng nhập trên điện thoại. Gắn UUID đã xác minh qua `/me` vào ledger trước khi Buyer ghi dữ liệu. Không lưu mật khẩu hoặc tạo hộ Buyer của Lead.
- Sáu danh mục mang slug `s18c-bat-tra`, `s18c-binh-gom`, `s18c-gio-dan`, `s18c-vai-hoa-tiet`, `s18c-tranh-in`, `s18c-guong-trang-tri`. UUID theo thứ tự từ `18c00000-0000-4000-8000-000000000001` đến `18c00000-0000-4000-8000-000000000006`. Mỗi danh mục có đúng năm sản phẩm. Ba shop có đúng mười sản phẩm và hai video mỗi shop. Mỗi SKU có một JPEG và tồn ban đầu 12. Giá và mã trong manifest, từ 29.000 đến 159.000 VND.
- `SPRINT-18C-DEMO-MEDIA.zip` SHA-256 `32460a239202d41900cda28c637194789ab252ae8cf81296d6db6067aa1d9e77`. `fixture-manifest.json` SHA-256 `e1457cc9dc68178f775bfb4527ecc106bcf1c079537d793b038dd9604214030b`. Bản manifest đi kèm liệt kê 30 JPEG thật từ Wikimedia Commons với nguồn, quyền, kích thước và hash từng tệp. Sản phẩm là hàng minh họa, không rao bán hiện vật. Sáu video là slideshow riêng theo danh mục, mỗi video 10 giây, H.264/AAC, 720×1280, fast-start. Tất cả đã giải mã bằng FFmpeg.

## Sáu đơn mẫu và sáu đánh giá hợp lệ

Buyer A `01ed37eb-e679-4d23-91c0-f20b6f3f17b0` và Buyer B `b51cf237-8031-47aa-ac4b-0625b2194da9` là hai fixture synthetic hiện có. Dùng đúng một địa chỉ synthetic mới mỗi Buyer và một đơn `demo_cod` cho mỗi dòng bên dưới. Mỗi SKU có số lượng 1. Chỉ mua qua checkout API và đổi trạng thái qua API Seller/Buyer. Không dùng cart item hoặc địa chỉ cũ.

| Đơn | Buyer / shop | SKU | Trạng thái cuối | Đánh giá của chủ đơn |
|---|---|---|---|---|
| O18-01 | A / 1 | D18-01-01, D18-01-02 | Delivered | 5 · Bát trà có dáng đẹp, ảnh dễ xem. / 4 · Kiểu men phù hợp góc trà. |
| O18-02 | B / 1 | D18-02-01 | Confirmed | — |
| O18-03 | A / 2 | D18-03-01, D18-03-02 | Delivered | 5 · Mẫu giỏ đan có hoa văn rõ. / 4 · Kích thước minh họa dễ hình dung. |
| O18-04 | B / 2 | D18-04-01 | Shipping | — |
| O18-05 | B / 3 | D18-05-01, D18-05-02 | Delivered | 5 · Tranh lên màu hài hòa. / 4 · Bố cục đẹp và dễ phối khung. |
| O18-06 | A / 3 | D18-06-01 | Cancelled từ Pending | — |

Đánh giá mẫu gắn đúng order ID và product ID đã giao. Dữ liệu hiển thị phục vụ demo, không đại diện lời nhận xét của khách thật. Kiểm kê đơn cũ 16D, dữ liệu G7, Reviews 17A và audit trước/sau theo ID. Dừng nếu fixture xung đột hoặc cart dùng chung có dữ liệu chưa được phép chạm. Không ghi đè hoặc xóa.

## Phạm vi ghi Hosted đề nghị duyệt trong một lượt

1. **Tiền kiểm chỉ đọc:** xác minh project ref, Reviews journal 16 và bucket private hiện có, tài khoản/slug/UUID mới đều chưa tồn tại, bốn mục DPAPI đã sẵn sàng, Buyer A/B đúng vai trò, hash cả ZIP và từng asset khớp. Với SQL, dùng Session Pooler Test đã xác minh trên 5432, CA ghim, TLS verify-full, xác nhận executor và `pg_stat_ssl.ssl=true`. Ghi UTC, phạm vi, ánh xạ ID và trạng thái trước từng bước.
2. **Provisioning:** server-side Auth Admin SDK tạo đúng bốn tài khoản synthetic với email đã xác minh theo phê duyệt provisioning này. Khởi tạo hồ sơ bằng `/me`. Gắn đúng một app-role `admin` cho UUID mới tương ứng `admin@demo.test`, sau khi đối chiếu danh tính và xác nhận không tồn tại role trước đó. Không cấp DB role. Ba Seller gửi đúng ba đơn đăng ký, Admin mới duyệt qua API để sinh đúng ba shop và audit. Cho phép một transaction có guard chỉ để chèn sáu danh mục cố định và một transaction có guard cho một app-role Admin. Giữ nguyên mọi role của tài khoản hiện có.
3. **Catalogue và media:** Seller tạo đúng 30 sản phẩm, đính đúng 30 ảnh rồi kích hoạt; một grant ảnh cho mỗi SKU. Cùng ba Seller tạo đúng sáu video, mỗi video một grant, tải lên qua endpoint ký `/storage/v1/upload/resumable/sign`, finalize, liên kết đúng năm SKU cùng danh mục và publish. Giữ nguyên bucket private, MIME và ACL. Ảnh dùng đường upload ký của Seller hiện có. Giữ chữ ký trong bộ nhớ, tuyệt đối không overwrite. Ghi chính xác ID/path cấp bởi API, MIME, số byte và hash trước mỗi lần tải. Tối đa 10 grant ảnh+video mỗi Seller mỗi 60 giây. Tách batch video khỏi batch 10 ảnh ít nhất một cửa sổ đầy đủ. Dừng nếu grant không khớp hoặc bị 429. Không tự xin grant thay thế, xóa hoặc dùng prefix cleanup.
4. **Đơn mẫu:** cho phép hai địa chỉ, tối đa chín dòng cart mới (một item cho mỗi SKU trong bảng), sáu quote/confirm, các bước confirmed → shipping → delivered theo bảng, đúng một hủy và sáu review như trên. Ghi khóa idempotency trong ledger riêng nếu cần đối soát. Giữ nguyên mọi hàng mẫu và audit được tạo. Dừng ngay khi kết quả hoặc ownership lệch.
5. **Android E2E qua ADB sau khi seed:** dùng đúng thiết bị được Lead cấp quyền ADB và Metro Expo Go hiện có. Xác nhận thiết bị ở trạng thái `device` trước khi điều khiển. Lead tự nhập mật khẩu của Buyer mới trên điện thoại. Cho phép thêm tối đa một địa chỉ synthetic, một dòng cart SKU `D18-01-03`, một đơn COD, một replay confirm cùng khóa nếu có thể kiểm thử mà không tạo đơn mới, ba bước chuyển trạng thái của Seller 1, và một review hợp lệ sau giao. Cho phép một lần thử review trùng với kỳ vọng bị từ chối, không cho ghi bài thứ hai. Giữ đơn và review này cho buổi bảo vệ. Kiểm tra Guest/Buyer/Seller RBAC qua đọc và từ chối chéo shop. Seller 2/3 chỉ xem đúng shop mình. Kiểm tra 6 video phát và mở đúng sản phẩm từ video, không sử dụng fallback để báo đạt. Giới hạn hai yêu cầu Gemini với một ý định “Tìm bát trà men Karatsu dưới 35.000 đồng”; kỳ vọng SKU `D18-01-01`, 29.000 VND, còn hàng. Tối đa sáu lần gọi Recommendation phục vụ demo, kiểm tra sản phẩm active/còn hàng và điều hướng thật. Không chạy benchmark Redis hay thử TUS resume khác offset 0. Frame2Shop vẫn Gated OFF.

**Giữ dữ liệu cho buổi bảo vệ.** Không cleanup hay rollback phá hủy. Nếu điểm dừng xảy ra giữa chừng, đối soát và trình Lead danh sách ID/path đã phát sinh trước mọi lần chạy lại. Chỉ sửa blocker cục bộ có kiểm tra mục tiêu. Không migration, chỉnh Hosted Auth, RLS, policy hay secrets, deploy Edge, kích hoạt email giao dịch, gửi email từ các tài khoản synthetic đã xác minh, capture thanh toán, build APK, chạy regression diện rộng, push hoặc merge. Logcat/evidence bỏ mật khẩu, token, URL ký và địa chỉ thật.

**Một quyết định cần Lead:** duyệt toàn bộ các mục 1–5 và quyền giữ dữ liệu cho đúng Hosted Test, rồi cung cấp bốn mật khẩu qua vault và mở ADB cho điện thoại. Chưa execute bất kỳ mục ghi nào.
