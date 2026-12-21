# Sprint 18B · Kiểm thử Android và dữ liệu demo

Hosted Test `fflaqgakytndxbmrhlkt`, nền cục bộ `24715c0`, Expo Go SDK 58 qua Metro `exp://192.168.1.7:8081`.

## Xác thực trên thiết bị thật

- **PASS theo Lead:** đăng ký, xác minh email và đăng nhập thủ công sau khi quay lại Expo Go.
- **FAIL:** liên kết xác nhận kết thúc tại `http://localhost:3000`. Với đích `exp://192.168.1.7:8081/--/auth/confirm-email` và `exp://192.168.1.7:8081/--/auth/reset-password`, Hosted Auth trả HTTP 303 về Site URL khi kiểm tra bằng chuỗi giả lập. Công cụ chặn chuyển hướng và chỉ ghi scheme, host và path của Location.
- SDK Mobile gửi `redirect_to` từ `Linking.createURL`. [Bộ kiểm tra redirect của Supabase Auth](https://github.com/supabase/auth/blob/master/internal/utilities/request.go#L89) loại IP dạng số ngoài loopback trước khi so allowlist. Hai URL LAN đã duyệt vẫn có trong cấu hình, nhưng không thể giải quyết callback này.
- Tiếp tục demo bằng xác minh email rồi quay lại Expo Go để đăng nhập. Nếu cần đặt lại mật khẩu, dán liên kết **gốc trong email** trực tiếp vào màn đặt lại mật khẩu. Chỉ thử khôi phục tài khoản dùng riêng cho lượt này. Recovery bằng cách dán liên kết còn chờ kiểm tra trên thiết bị.
- Callback tự động cần development build với scheme riêng và phê duyệt hai URL mới, hoặc App Links HTTPS trên hostname đã được duyệt. Giữ Site URL, xác minh email, mẫu email và luồng Web hiện tại.

## Lượt kiểm tra Android kế tiếp

| Bước | Fixture | Điều kiện đạt |
|---|---|---|
| Guest · Catalogue và Reviews | A1 sổ tay, B1 bút đánh dấu | Mở thẻ và ảnh của cả hai. Reviews A1 đọc được, danh sách hiện rỗng vì bài thử đã ẩn. |
| Buyer A · Orders | Đơn giao `1953badb-d369-4cae-b570-2f67d94b9d98` | Danh sách và chi tiết đúng đơn của Buyer A. |
| Buyer B · RBAC | Đơn hủy `6bb35ca4-bc74-4d8b-b2fb-6b299341af1b` | Thấy đơn hủy của mình và không thấy chi tiết đơn của Buyer A. |
| Seller A · Orders | Shop A `2d18a3a2-48a3-466b-aa95-ac2700cd1ffa` | Thấy đơn của Shop A và không truy cập đơn của Shop B. |
| Guest · Video và sản phẩm gắn | Một MP4 CC0 mới, gắn A1 | Phát trên điện thoại và mở A1 từ video. Chờ duyệt fixture. |

## Bộ dữ liệu demo

Kiểm tra chỉ đọc trả HTTP 200 cho A1 `d0e1d7a1-f6c6-4c9e-8a05-64c7c1270ba3` (19.000 VND theo ledger), B1 `e3b7f960-0ea3-4b75-8b97-e6662ebe0df0` (29.000 VND theo ledger), Reviews A1 (0 bài hiển thị) và video feed (0 mục). Hai đơn và tài khoản demo giữ nguyên theo [ledger đã nghiệm thu](SPRINT-16C-HOSTED-E2E-LEDGER.md).

- **Playback:** chốt một file [MP4 CC0](../../apps/mobile/assets/videos/demo-cc0-fallback.mp4), `video/mp4`, 1.128.375 byte, SHA-256 `0cd83d944a6ca7822b4a8306cecc60a36e859b041f6702c6a1ad9ead78924451`. Khi được duyệt, Seller A xin đúng một grant, tải qua `/storage/v1/upload/resumable/sign`, liên kết A1, rồi xuất bản tạm. Ghi ngay video ID và đường dẫn do API cấp. Dọn đúng các mục mới sau khi thu hồi hiển thị và hết TTL.
- **Checkout trực tiếp, nếu được duyệt:** tạo một địa chỉ synthetic và một đơn COD qua Mobile. Ghi ID mới ngay, giữ nguyên hai đơn bằng chứng. Không dùng dữ liệu giao hàng cá nhân hoặc thanh toán thật.
- Vòng chỉ đọc dùng các fixture đã giữ. Mọi lượt ghi dữ liệu demo hoặc thay đổi Auth cần phạm vi duyệt riêng. Email giao dịch giữ OFF.
