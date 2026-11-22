# ADR-001 — Phạm vi MVP SmartShop AI

- **Trạng thái** — Đã chấp nhận (`Accepted`)
- **Ngày phê duyệt của nhóm** — 22/11/2026

Phạm vi gồm phân quyền, vòng đời phiên, checkout và nghiệm thu đa nền tảng. SRS 1.1 và hiến chương
0.3.0 ghi nhận cùng phạm vi Giai đoạn 1 đã được nhóm phê duyệt. [SRS 1.1](../SRS-SmartShop-AI-v1.1.md) ·
[Hiến chương 0.3.0](../../.specify/memory/constitution.md)

## 1. Đối chiếu các bản trước

| Chủ đề | Điểm khác biệt | Quyết định đồng bộ Giai đoạn 1 |
| --- | --- | --- |
| Guest và Admin | SRS 1.0 cho Guest duyệt công khai ở mục 2.1, `UC-04` và `UC-09`, nhưng `FR-010` chỉ nêu Customer. `UC-14` dùng từ “kiểm duyệt tài khoản”, còn `FR-036` và API sơ bộ nêu danh sách tài khoản. Hiến chương 0.2.0 có ba vai trò tài khoản và xét Guest trong ma trận quyền. | Gọi chung là bốn nhóm truy cập. Guest là trạng thái truy cập ẩn danh. Nêu các thao tác Admin P0 theo `FR-007`, `FR-036`–`FR-038`. |
| Phiên đăng nhập | `FR-002` của SRS 1.0 mới nêu phiên client. ADR trước có đề xuất thu hồi refresh token của phiên hiện tại. | Ghi và kiểm thử ba kết quả riêng cho client, dịch vụ xác thực và hiệu lực access token. Phạm vi thu hồi cụ thể chờ nhóm duyệt. |
| Checkout | SRS 1.0, mục 2.2, `UC-06`, `BR-003`, `D-003` và nguyên tắc III của hiến chương 0.2.0 mô tả một lần checkout tách nhiều đơn. Bản đề xuất hiến chương 0.1.0 yêu cầu tách theo Seller và nguyên tử. ADR trước chọn một Seller nhưng đề xuất xử lý toàn bộ nhóm. | Một lần checkout xử lý các dòng được người mua chọn của cùng một Seller, kể cả khi chỉ chọn một phần nhóm. Tạo đúng một đơn nếu thành công. Quy định rõ kết quả khi gửi lại trong và sau giao dịch. |
| Đa nền tảng | SRS 1.0 và hiến chương 0.2.0 dùng phạm vi Seller “thiết yếu” trên Android. ADR trước liệt kê thao tác Seller P0 và yêu cầu bằng chứng theo nền tảng. | Gắn phạm vi Web và Android với các FR P0 tương ứng. Ghi riêng bản dựng, kiểm thử nhanh và từng luồng iOS đã chạy. |

[SRS 1.0](../SRS-SmartShop-AI-v1.0.md) · [Bản đề xuất hiến chương 0.1.0](../CONSTITUTION-DRAFT.md)

## 2. Quyền truy cập và phiên đăng nhập

| Nhóm | Quyền trong MVP |
| --- | --- |
| Guest | Xem và tìm kiếm sản phẩm công khai đang hoạt động, xem cửa hàng và video công khai theo `UC-04` và `UC-09`. |
| Customer | Có quyền duyệt dữ liệu công khai, mua hàng, quản lý dữ liệu và đơn của mình, đăng ký làm Seller và dùng trợ lý AI. |
| Seller | Có quyền Customer và quản lý sản phẩm, video, đơn thuộc cửa hàng của mình. |
| Admin | Duyệt hoặc từ chối Seller, xem danh sách tài khoản, ẩn nội dung và xem danh sách đơn toàn hệ thống trong phạm vi P0. Bảng thống kê `FR-039` giữ mức P1. |

Backend xác thực ở các thao tác được bảo vệ, kiểm tra quyền truy cập và quyền sở hữu theo từng
tài nguyên. Quyền đọc của Admin giới hạn theo thao tác và trường dữ liệu được cấp. Quyết định
phía backend giúp cùng một danh tính có cùng quyền trên các client và kiểm thử được ranh giới tài khoản,
cửa hàng.

Dự kiến dùng **Supabase Auth** trong kiến trúc `D-001`. Đăng xuất có ba kết quả kiểm thử riêng.

1. **Phiên client** — Kết thúc phiên cục bộ và xóa thông tin xác thực của phiên. Nếu dịch vụ
   chưa xác nhận thu hồi, client vẫn kết thúc phiên cục bộ và phản ánh đúng trạng thái.
2. **Refresh token** — Sau khi dịch vụ xác nhận thu hồi, token thuộc phạm vi đã thu hồi bị từ chối
   khi dùng để xin access token mới. Phạm vi phiên hiện tại là phương án đề xuất, chờ nhóm quyết định.
3. **Access token** — Access token Supabase của phiên đã thu hồi có thể còn hiệu lực đến khi hết hạn.
   Chỉ cam kết từ chối ngay tại endpoint nếu kiến trúc có cơ chế bảo đảm và ca kiểm thử tương ứng.
   [Tài liệu đăng xuất của Supabase](https://supabase.com/docs/guides/auth/signout)

Tách ba kết quả giúp phân biệt việc người dùng đã rời phiên cục bộ với trạng thái thu hồi phía
dịch vụ và kiểm chứng được chính sách tại backend. [Tiêu chí nghiệm thu và ca kiểm thử](../SRS-SmartShop-AI-v1.1.md#uc-01--đăng-xuất-và-hiệu-lực-phiên)

## 3. Checkout theo các dòng đã chọn của một Seller

- Giỏ chứa nhiều Seller. Customer chọn một hoặc nhiều dòng thuộc cùng một Seller để checkout.
  Các dòng còn lại giữ nguyên, kể cả dòng khác của cùng Seller. Checkout nhiều Seller trong một
  lần xác nhận thuộc phạm vi mở rộng sau MVP.
- Backend xác minh quyền sở hữu giỏ và địa chỉ, sự nhất quán của Seller, trạng thái sản phẩm,
  số lượng, giá và tồn kho. Tạo một đơn, lưu snapshot tên, đơn giá và số lượng, trừ kho trong
  cùng giao dịch. Tổng tiền được tính tại backend.
- Trong thời hạn áp dụng khóa, yêu cầu gửi lại cùng Customer, khóa và nội dung nhận kết quả đã
  ghi nhận hoặc trạng thái đang xử lý. Nếu đã có kết quả, truy xuất kết quả đó trước khi đánh giá
  lại giỏ. Cùng khóa nhưng khác nội dung bị từ chối. Các lần gửi lại không tạo thêm đơn hoặc
  trừ kho thêm lần nữa.
- Chỉ chủ đơn được hủy đơn còn `pending`. Chuyển sang `cancelled` và hoàn kho theo số lượng
  snapshot trong cùng giao dịch, đúng một lần, kể cả khi có hủy lặp hoặc xác nhận đơn đồng thời.

Một đơn mỗi lần xác nhận giảm số đơn phải điều phối và đơn giản hóa việc trả lại kết quả sau timeout.
Giữ lựa chọn đến từng dòng cho phép Customer quyết định chính xác sản phẩm muốn mua. Tách kết quả
đang xử lý khỏi kết quả đã ghi nhận giúp xử lý gửi lại đồng thời mà không tạo tác dụng phụ lặp.

**Ảnh hưởng đến dữ liệu và API**

| Thành phần | Định hướng kỹ thuật |
| --- | --- |
| Giỏ và đơn | `cart_items` vẫn hỗ trợ nhiều Seller. `orders` liên kết với người mua và một Seller hoặc cửa hàng. `order_items` lưu snapshot tên, đơn giá và số lượng. `checkout_groups` thuộc phạm vi mở rộng. |
| Cạnh tranh và gửi lại | Bảo đảm quyền sở hữu và tính nhất quán Seller trước khi ghi. Bảo đảm tính duy nhất của khóa theo Customer và liên kết đơn với kết quả giao dịch. Việc hoàn kho chỉ xảy ra trong giao dịch chuyển trạng thái hủy hợp lệ. |
| `POST /checkout` | Nhận lựa chọn dòng hàng, địa chỉ, phương thức thanh toán mô phỏng và khóa idempotency. Backend dùng dữ liệu giỏ và sản phẩm để xác minh và tính tổng. Trả một đơn hoặc kết quả xử lý theo `UC-06`. Cách biểu diễn khóa, phản hồi và thời hạn áp dụng khóa chờ chốt. |
| Dữ liệu công khai và quản trị | Giới hạn các API đọc công khai theo trạng thái nội dung. Các thao tác quản trị xác thực và kiểm tra quyền ở backend. Duyệt Seller và kiểm duyệt nội dung ghi nhật ký theo SRS. |

[Luồng đặt hàng, hủy đơn và ma trận truy vết trong SRS 1.1](../SRS-SmartShop-AI-v1.1.md)

## 4. Phạm vi nền tảng và bằng chứng

- **Web** — Customer, Seller và Admin theo P0, cùng luồng công khai cho Guest.
- **Android** — Customer và Seller theo P0, cùng luồng công khai cho Guest. Thao tác quản lý
  của Seller theo `FR-008`, `FR-009`, `FR-019`, `FR-023`, `FR-024` và `FR-027`.
- **iOS** — Dùng chung mã nguồn Expo với Android. Ghi cấu hình môi trường thực tế, kết quả dựng,
  kiểm thử nhanh và kết quả từng luồng. Luồng chưa chạy được đánh dấu **Chưa kiểm chứng**.

Web và ứng dụng di động dùng chung hợp đồng API và quy tắc nghiệp vụ. Bằng chứng theo từng
nền tảng cho biết chính xác phạm vi đã được nghiệm thu.

## 5. Tài liệu và phạm vi truy vết

- **SRS 1.1** — Giữ 39 FR, 15 NFR, 15 UC, 12 BR và các mã ca kiểm thử hiện có. Mục 9 bổ sung
  liên kết ca kiểm thử với FR, NFR, UC, AC, BR và nguyên tắc hiến chương.
  [Ma trận truy vết và kiểm thử](../SRS-SmartShop-AI-v1.1.md#9-ma-trận-truy-vết-và-kiểm-thử)
- **Hiến chương 0.3.0** — Cập nhật cách áp dụng các nguyên tắc II, III, V, VI và VII.
  Tăng MINOR từ 0.2.0 vì thay đổi phạm vi áp dụng và mở rộng tiêu chí kiểm tra của các nguyên tắc
  hiện có. Cấu trúc tám nguyên tắc và quy trình phê duyệt được giữ nguyên.
  [Hiến chương](../../.specify/memory/constitution.md)

## 6. Các điểm kỹ thuật còn cần chốt

1. **Quản trị** — Chốt các trường dữ liệu mà Admin cần xem trong phạm vi P0.
2. **Xác thực** — Chốt kiến trúc `D-001`, phạm vi thu hồi refresh token, thời hạn access token
   và yêu cầu vô hiệu hóa tức thời nếu có.
3. **Checkout** — Chốt xử lý các dòng đã mua sau thành công, cách đối chiếu giá và thay đổi giỏ
   trước xác nhận, thời hạn áp dụng khóa idempotency, cách phản hồi khi đang xử lý và cách xử lý
   lần gửi lại khi lần đầu chưa có kết quả được ghi nhận.
4. **Nền tảng** — Chốt môi trường nghiệm thu, gồm trình duyệt, thiết bị Android
   và điều kiện kiểm chứng iOS.
