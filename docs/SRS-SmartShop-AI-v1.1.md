# Đặc tả yêu cầu phần mềm (SRS) — SmartShop AI

- **Dự án** — SmartShop AI — Ứng dụng thương mại điện tử đa nền tảng tích hợp video ngắn và AI
- **Mã tài liệu** — SRS-SMARTSHOP-001
- **Phiên bản** — 1.1
- **Trạng thái** — Đã phê duyệt (`Approved`)
- **Ngày phê duyệt của nhóm** — 22/11/2026
- **Ngày cập nhật** — 2026-11-22
- **Phạm vi** — MVP Mức 2 dành cho đồ án môn học hoặc tốt nghiệp.

Bản 1.1 ghi nhận các quyết định Giai đoạn 1 đã được nhóm phê duyệt, dựa trên các tài liệu sau.
[SRS 1.0](SRS-SmartShop-AI-v1.0.md) · [ADR-001](decisions/ADR-001-mvp-scope.md)

## 1. Giới thiệu

### 1.1 Mục đích
Đặc tả các chức năng, ràng buộc, chất lượng và tiêu chí nghiệm thu cho hệ thống SmartShop AI. SRS là cơ sở cho kiến trúc, thiết kế CSDL, giao diện, API, kế hoạch kiểm thử và tài liệu đặc tả theo GitHub Spec Kit.

### 1.2 Tầm nhìn
Cung cấp trải nghiệm khám phá sản phẩm qua video ngắn, nhận tư vấn bởi AI dựa trên danh mục sản phẩm thật, sau đó đặt hàng trong một hệ thống có các client web và mobile dùng chung backend.

### 1.3 Phạm vi
- **Web** — Các chức năng P0 của Customer, Seller và Admin, cùng các luồng công khai của Guest.
- **Android** — Các chức năng P0 của Customer và Seller, cùng các luồng công khai của Guest.
  Thao tác quản lý của Seller gồm `FR-008`, `FR-009`, `FR-019`, `FR-023`, `FR-024` và `FR-027`.
- **iOS** — Dùng chung mã nguồn Expo với Android. Ghi riêng kết quả dựng ứng dụng và kiểm thử
  trên môi trường tương thích thực tế. Phát hành App Store nằm ngoài phạm vi cam kết MVP.
- Đặt hàng mô phỏng, không giao dịch tiền thật.
- Video hỗ trợ tải lên, xem cuộn dọc và gắn sản phẩm. AI dùng dịch vụ LLM kết hợp truy xuất danh mục sản phẩm.
- Không làm livestream, logistics thật, đề xuất video ML cá nhân hóa, hệ thống chống gian lận nâng cao hay cổng thanh toán production trong MVP.

### 1.4 Định nghĩa
- **Nhóm truy cập** — Guest là khách chưa đăng nhập, Customer là người mua, Seller là người bán đã được duyệt và Admin là quản trị viên.
- **Ưu tiên** — P0 bắt buộc cho MVP. P1 chỉ thực hiện sau khi P0 ổn định và nhóm còn thời gian. P2 nằm ngoài MVP.
- **Ký hiệu** — FR là yêu cầu chức năng, NFR là yêu cầu phi chức năng, UC là ca sử dụng, BR là quy tắc nghiệp vụ, AC là tiêu chí nghiệm thu và TC là ca kiểm thử.

## 2. Bối cảnh và tác nhân

### 2.1 Tác nhân

1. **Guest** — Xem danh sách và chi tiết sản phẩm đang hoạt động, tìm kiếm, lọc sản phẩm,
   xem cửa hàng và video công khai cùng sản phẩm gắn được phép hiển thị. Có thể đăng ký, đăng nhập
   và yêu cầu khôi phục mật khẩu theo `UC-01`.
2. **Customer** — Có quyền duyệt nội dung công khai. Quản lý hồ sơ, địa chỉ, giỏ và đơn của mình.
   Có thể yêu cầu trở thành Seller và sử dụng AI tư vấn.
3. **Seller** — Kế thừa quyền Customer và quản lý sản phẩm, video, đơn thuộc cửa hàng mình.
4. **Admin** — Duyệt hoặc từ chối yêu cầu Seller theo `FR-007`, xem danh sách tài khoản theo
   `FR-036`, ẩn sản phẩm hoặc video theo `FR-037` và xem danh sách đơn toàn hệ thống theo
   `FR-038`. Bảng thống kê `FR-039` có mức P1.
5. **Dịch vụ AI bên ngoài** — Tác nhân tích hợp do backend gọi.

Guest là trạng thái truy cập ẩn danh. Backend kiểm tra quyền của tất cả yêu cầu, xác thực đối với
thao tác được bảo vệ và kiểm tra quyền sở hữu đối với dữ liệu giới hạn theo tài khoản hoặc cửa hàng.

### 2.2 Quy tắc phạm vi cho MVP

- Mỗi Seller có một cửa hàng. Cùng một tài khoản Seller có thể mua hàng và bán hàng.
- Giỏ có thể chứa sản phẩm của nhiều Seller. Trong một lần checkout, Customer chọn một hoặc nhiều
  dòng sản phẩm thuộc cùng một Seller. Backend chỉ xử lý các dòng được chọn và tạo đúng một đơn
  của Seller đó khi thành công. Các dòng không được chọn giữ nguyên. Checkout nhiều Seller cùng lúc
  thuộc phạm vi mở rộng sau MVP.
- Backend tính tổng tiền, xác minh tồn kho và ghi đơn, dòng đơn, cập nhật tồn kho trong cùng giao dịch.
  Dùng khóa idempotency để xử lý yêu cầu gửi lại theo `UC-06`.
- Dòng đơn lưu snapshot tên, đơn giá và số lượng lúc đặt. Thay đổi danh mục hoặc giỏ sau đó
  không làm thay đổi snapshot.
- Trạng thái đơn là `pending` → `confirmed` → `shipping` → `delivered` hoặc
  `pending` → `cancelled`. Seller chỉ chuyển tiến theo luồng xử lý. Customer chỉ tự hủy
  đơn của mình khi còn `pending`. Hủy hợp lệ phải hoàn tồn kho đúng một lần.
- `demo_cod` và `demo_paid` là thanh toán giả lập. Giao diện phải ghi rõ tính chất mô phỏng.
- Video được hiển thị công khai khi đã tải thành công và ở trạng thái công khai.
  Backend từ chối mua sản phẩm bị ẩn, kể cả khi còn gắn với video.
- AI chỉ đề xuất sản phẩm đang hoạt động được truy xuất từ cơ sở dữ liệu.
  Giá, tồn kho và thuộc tính phải có căn cứ trong dữ liệu truy xuất.

## 3. Yêu cầu chức năng

| Mã | Phân hệ | Mô tả yêu cầu | Ưu tiên | Tiêu chí nghiệm thu tóm tắt |
|---|---|---|---|---|
| FR-001 | Xác thực | Đăng ký bằng email/mật khẩu | P0 | Email hợp lệ, mỗi email tối đa một tài khoản và có thông báo lỗi |
| FR-002 | Xác thực | Đăng nhập và đăng xuất | P0 | Sai mật khẩu bị từ chối. Kiểm chứng riêng việc kết thúc phiên client, thu hồi refresh token và hiệu lực access token theo UC-01 |
| FR-003 | Xác thực | Khôi phục mật khẩu qua email | P0 | Chỉ liên kết hoặc token hợp lệ còn hạn mới đặt lại được |
| FR-004 | Xác thực | Xem/chỉnh sửa hồ sơ | P0 | Chỉ chủ tài khoản được cập nhật hồ sơ cá nhân |
| FR-005 | Xác thực | Kiểm soát truy cập cho Guest, Customer, Seller và Admin | P0 | Backend cho đọc công khai đúng phạm vi, từ chối sai quyền và kiểm tra quyền sở hữu với tài nguyên giới hạn |
| FR-006 | Xác thực | Customer gửi yêu cầu thành Seller | P0 | Yêu cầu được lưu với trạng thái `pending` |
| FR-007 | Xác thực | Admin duyệt/từ chối Seller | P0 | Chỉ cấp quyền Seller khi được duyệt và ghi nhật ký quyết định |
| FR-008 | Sản phẩm | Seller tạo/sửa/ẩn sản phẩm của mình | P0 | Từ chối sửa sản phẩm của Seller khác và xác thực các trường bắt buộc |
| FR-009 | Sản phẩm | Seller quản lý giá và tồn kho | P0 | Giá không âm, tồn kho là số nguyên không âm và cập nhật đúng quyền |
| FR-010 | Sản phẩm | Guest và người dùng có quyền xem danh sách, chi tiết sản phẩm công khai | P0 | Chỉ hiển thị đúng sản phẩm đang hoạt động, có tên, giá, ảnh và thông tin |
| FR-011 | Sản phẩm | Tìm kiếm công khai theo từ khóa hoặc danh mục | P0 | Guest tìm kiếm được sản phẩm công khai đang hoạt động. Có kết quả liên quan và xử lý trường hợp không tìm thấy |
| FR-012 | Sản phẩm | Lọc công khai theo khoảng giá hoặc danh mục | P0 | Guest lọc được danh mục công khai theo điều kiện và có phân trang |
| FR-013 | Sản phẩm | Xem trang cửa hàng Seller công khai | P0 | Guest xem đúng cửa hàng và các sản phẩm công khai đang hoạt động của cửa hàng đó |
| FR-014 | Giỏ hàng | Thêm sản phẩm vào giỏ, kể cả từ nhiều Seller | P0 | Sản phẩm tồn tại, đang hoạt động và được thêm vào đúng giỏ của Customer |
| FR-015 | Giỏ hàng | Sửa số lượng hoặc xóa dòng giỏ | P0 | Số lượng hợp lệ. Khi checkout, backend kiểm tra tồn kho của các dòng được chọn thuộc một Seller |
| FR-016 | Đơn hàng | Quản lý địa chỉ nhận hàng | P0 | Chỉ chủ địa chỉ được xem hoặc sửa, dữ liệu được xác thực |
| FR-017 | Đơn hàng | Tạo đơn từ các dòng đã chọn của một Seller | P0 | Backend tính tổng tiền, ghi đúng một đơn kèm snapshot và cập nhật kho nguyên tử. Gửi lại cùng khóa theo UC-06 |
| FR-018 | Đơn hàng | Xem lịch sử/chi tiết đơn | P0 | Customer chỉ đọc đơn của mình |
| FR-019 | Đơn hàng | Seller xem/xử lý đơn | P0 | Seller chỉ thao tác đơn thuộc cửa hàng mình và theo trạng thái hợp lệ |
| FR-020 | Đơn hàng | Customer hủy đơn chưa xác nhận | P0 | Chỉ chủ đơn được hủy khi đơn còn `pending`. Hoàn tồn kho đúng một lần, kể cả khi hủy lặp hoặc đồng thời |
| FR-021 | Đơn hàng | Thanh toán giả lập | P0 | Ghi nhận trạng thái thanh toán mô phỏng, không chuyển tiền thật |
| FR-022 | Video | Xem luồng video công khai cuộn dọc | P0 | Guest phát được video công khai đã sẵn sàng và chuyển video liên tục |
| FR-023 | Video | Seller tải video ngắn | P0 | Xác thực loại tệp, dung lượng, thời lượng và quyền tải |
| FR-024 | Video | Seller gắn nhiều sản phẩm vào video | P0 | Chỉ gắn sản phẩm thuộc Seller và đang hoạt động |
| FR-025 | Video | Xem sản phẩm gắn trên video công khai | P0 | Guest xem đúng liên kết của video. Chỉ sản phẩm công khai đang hoạt động được hiển thị để mua |
| FR-026 | Video | Điều hướng sang trang chi tiết sản phẩm | P0 | Đúng ID sản phẩm qua web/mobile |
| FR-027 | Video | Seller quản lý/ẩn/xóa video của mình | P0 | Seller không sửa video người khác |
| FR-028 | Tương tác | Thích hoặc bỏ thích video | P1 | Mỗi người dùng có tối đa một lượt thích cho mỗi video |
| FR-029 | Tương tác | Bình luận video | P1 | Có kiểm tra nội dung, quyền tạo/xóa bình luận |
| FR-030 | AI | Chat tiếng Việt | P0 | Hỏi/đáp từ client qua backend, có trạng thái lỗi |
| FR-031 | AI | Tách nhu cầu/ngân sách/thuộc tính | P0 | Trích xuất điều kiện tìm kiếm từ truy vấn mẫu |
| FR-032 | AI | Truy xuất sản phẩm từ CSDL | P0 | Chỉ sử dụng dữ liệu sản phẩm đang hoạt động, trả danh sách ID hợp lệ |
| FR-033 | AI | Gợi ý sản phẩm kèm liên kết | P0 | Đề xuất có ID và liên kết tới chi tiết sản phẩm |
| FR-034 | AI | Không bịa giá, tồn kho, thuộc tính | P0 | Nếu không có dữ liệu, thừa nhận thiếu thông tin |
| FR-035 | AI | Lưu lịch sử hội thoại | P1 | Chỉ tài khoản sở hữu đọc được chat của mình |
| FR-036 | Quản trị | Admin xem danh sách tài khoản | P0 | Chỉ Admin được xem các trường cần cho giám sát. Bảo vệ dữ liệu cá nhân và bí mật xác thực |
| FR-037 | Quản trị | Ẩn sản phẩm/video không phù hợp | P0 | Nội dung bị ẩn được gỡ khỏi danh sách công khai và có nhật ký |
| FR-038 | Quản trị | Xem đơn toàn hệ thống | P0 | Admin được xem danh sách theo quyền và dữ liệu cá nhân được bảo vệ |
| FR-039 | Quản trị | Bảng thống kê quản trị | P1 | Tính đúng số người dùng, sản phẩm và đơn hàng từ cơ sở dữ liệu |

**Thống kê:** 39 FR = 35 P0 + 4 P1.

## 4. Yêu cầu phi chức năng

| Mã | Nhóm | Mục tiêu đo được hoặc kiểm chứng |
|---|---|---|
| NFR-001 | Đa nền tảng | Nghiệm thu P0 trên Web và Android theo phạm vi mục 1.3 và môi trường đã xác định. iOS dùng chung mã nguồn Expo. Ghi riêng bản dựng, kiểm thử nhanh và kết quả theo từng luồng thực tế |
| NFR-002 | Hiệu năng API | P95 của endpoint GET danh sách hoặc chi tiết dưới 1 giây tại tải thử, loại trừ mạng client. Công bố cấu hình và quy mô dữ liệu |
| NFR-003 | Hiệu năng video | P95 thời gian bắt đầu phát dưới 3 giây với video mẫu đã chuẩn hóa. Ghi nhận điều kiện mạng |
| NFR-004 | Phân quyền | 100% ca kiểm thử quyền của endpoint P0 đạt. Kiểm tra quyền công khai, xác thực, vai trò và quyền sở hữu tại backend, kết hợp RLS hoặc kiểm tra lớp dữ liệu khi áp dụng |
| NFR-005 | Bí mật | Khóa service-role và API key bí mật chỉ có ở backend. Cấm ghi bí mật trong Git và log. Backend gọi LLM |
| NFR-006 | Toàn vẹn giao dịch | Kiểm tra checkout một Seller, các dòng được chọn, hoàn tác khi lỗi, cạnh tranh tồn kho, yêu cầu gửi lại, snapshot và hủy đồng thời. Kho không âm, mỗi lần checkout thành công chỉ tạo một đơn, hủy hợp lệ hoàn kho một lần |
| NFR-007 | Căn cứ dữ liệu của AI | Dùng ít nhất 30 truy vấn thử nghiệm. Ghi tỷ lệ ID gợi ý hợp lệ, tỷ lệ thông tin sai và trường hợp không có kết quả |
| NFR-008 | Xử lý lỗi | Luồng P0 có trạng thái đang tải, dữ liệu rỗng, thử lại và thông báo lỗi. Giữ thông tin lỗi nội bộ ở backend |
| NFR-009 | Khả năng sử dụng | Giao diện Web thích ứng, thao tác di động không bị cắt. Kiểm thử ba kích thước màn hình |
| NFR-010 | Khả năng bảo trì | Dùng TypeScript, chia mô-đun và thống nhất định dạng, quy tắc kiểm tra mã và hợp đồng API |
| NFR-011 | Bao phủ kiểm thử | Mỗi FR P0 có ít nhất một tiêu chí nghiệm thu và một ca kiểm thử. Ghi kết quả đạt, không đạt hoặc chưa kiểm chứng theo nền tảng và kèm bằng chứng với ca đã chạy |
| NFR-012 | Nhật ký | Backend ghi lỗi và hành động quản trị. Bảo vệ bí mật và nội dung nhạy cảm trong nhật ký |
| NFR-013 | Xác thực tệp video | Chỉ chấp nhận loại video được phép, trong giới hạn dung lượng và thời lượng cấu hình. Từ chối tệp không hợp lệ |
| NFR-014 | Quyền riêng tư | Backend kiểm tra quyền với hồ sơ, địa chỉ, giỏ, đơn và hội thoại, kết hợp kiểm soát tại lớp dữ liệu hoặc RLS. Ngăn truy cập chéo tài khoản. Quyền đọc của Admin chỉ theo phạm vi FR-036 và FR-038 |
| NFR-015 | Sao lưu và khôi phục | Có hướng dẫn khôi phục cơ sở dữ liệu và dữ liệu mẫu để tái tạo demo. Thử thực hiện ít nhất một lần |

## 5. Ca sử dụng

| UC | Tên | Tác nhân | FR liên quan | Ưu tiên |
|---|---|---|---|---|
| UC-01 | Quản lý tài khoản và phiên đăng nhập | Guest, Customer, Seller, Admin | 001–005 | P0 |
| UC-02 | Đăng ký Seller | Customer/Admin | 006–007 | P0 |
| UC-03 | Quản lý sản phẩm | Seller | 008–009 | P0 |
| UC-04 | Xem, tìm kiếm sản phẩm và cửa hàng công khai | Guest, Customer và Seller theo quyền Customer | 010–013 | P0 |
| UC-05 | Quản lý giỏ nhiều Seller và chọn dòng của một Seller để đặt hàng | Customer | 014–015 | P0 |
| UC-06 | Đặt hàng từ các dòng được chọn của một Seller | Customer | 016–017, 021 | P0 |
| UC-07 | Theo dõi đơn và hủy đơn đang chờ xác nhận | Customer | 018, 020 | P0 |
| UC-08 | Xử lý đơn | Seller | 019 | P0 |
| UC-09 | Xem video công khai và sản phẩm gắn được phép hiển thị | Guest, Customer và Seller theo quyền Customer | 022, 025–026 | P0 |
| UC-10 | Đăng/quản lý video | Seller | 023–024, 027 | P0 |
| UC-11 | Thích hoặc bình luận video | Customer/Seller | 028–029 | P1 |
| UC-12 | Tư vấn AI | Customer | 030–034 | P0 |
| UC-13 | Lịch sử chat | Customer | 035 | P1 |
| UC-14 | Xem danh sách tài khoản và kiểm duyệt sản phẩm, video | Admin | 036–037 | P0 |
| UC-15 | Giám sát đơn/thống kê | Admin | 038–039 | P0/P1 |

### UC-01 — Đăng xuất và hiệu lực phiên

- **Điều kiện trước** — Người dùng đã đăng nhập trên client.
- **Luồng chính** — Khi đăng xuất, kết thúc phiên ở client và xóa thông tin xác thực được lưu
  cho phiên đó. Dịch vụ xác thực xử lý thu hồi refresh token theo phạm vi phiên đã được chốt.
  Dự kiến dùng Supabase Auth. Phạm vi phiên và thời hạn token cần được nhóm phê duyệt.
- **Ngoại lệ** — Nếu chưa xác nhận được việc thu hồi phía dịch vụ, client vẫn kết thúc phiên cục bộ
  và thông báo đúng trạng thái. Access token đã cấp có thể còn hiệu lực đến khi hết hạn,
  tùy theo chính sách xác thực và cơ chế đã được kiểm chứng.
- **`AC-UC01-01`** — Sau khi đăng xuất, client trở về trạng thái chưa đăng nhập, xóa thông tin
  xác thực cục bộ của phiên và không tự dùng lại phiên cũ khi mở lại ứng dụng.
- **`AC-UC01-02`** — Khi dịch vụ xác nhận thu hồi, refresh token trong phạm vi đăng xuất
  bị từ chối khi dùng để xin access token mới.
- **`AC-UC01-03`** — Kiểm tra access token đã cấp trước và sau thời điểm hết hạn. Trước khi
  hết hạn, kết quả tuân theo chính sách backend đã duyệt. Sau khi hết hạn, endpoint được bảo vệ
  từ chối token. Tiêu chí vô hiệu hóa ngay chỉ áp dụng nếu có cơ chế và bằng chứng tương ứng.
- **`AC-UC01-04`** — Khi dịch vụ không xác nhận thu hồi, client kết thúc phiên cục bộ và không
  báo đã thu hồi thành công.

### UC-06 — Đặt hàng từ một Seller

- **Điều kiện trước** — Customer đã đăng nhập, chọn ít nhất một dòng trong giỏ của mình,
  các dòng được chọn thuộc cùng một Seller và địa chỉ nhận hàng thuộc Customer.
- **Luồng chính** — Customer chọn dòng hàng, địa chỉ và phương thức thanh toán giả lập rồi xác nhận.
  Backend xác thực người mua, kiểm tra quyền sở hữu giỏ và địa chỉ, kiểm tra Seller, trạng thái,
  số lượng, giá và tồn kho của các dòng được chọn. Backend tính tổng và thực hiện một giao dịch gồm
  tạo một đơn, ghi các dòng snapshot và trừ tồn kho tương ứng. Phản hồi thành công chứa ID đơn.
- **Luồng ngoại lệ** — Từ chối lựa chọn rỗng, không thuộc giỏ, trộn Seller, chứa sản phẩm ngừng bán
  hoặc hết hàng, hoặc dùng địa chỉ không hợp lệ. Nếu giá đã thay đổi so với thời điểm xác nhận,
  thông báo thay đổi và yêu cầu xác nhận lại trước khi đặt. Nếu lỗi giữa giao dịch, hoàn tác
  đơn, dòng đơn và biến động tồn kho.
- **Gửi lại yêu cầu** — Trong thời hạn áp dụng khóa đã định, cùng Customer, cùng khóa idempotency
  và cùng nội dung nhận kết quả đã ghi nhận. Nếu giao dịch còn chạy, trả trạng thái đang xử lý
  hoặc kết quả đã hoàn tất tại thời điểm phản hồi. Cùng khóa nhưng nội dung khác bị từ chối.
  Khi kết quả đã được ghi nhận, yêu cầu gửi lại đọc kết quả đó trước khi đánh giá lại giỏ.
- **Điều kiện sau** — Một đơn thuộc Seller đã chọn nếu thành công. Snapshot ghi tên, đơn giá và
  số lượng từng dòng lúc đặt. Kho chỉ thay đổi với các dòng được chọn. Các dòng giỏ không được
  chọn giữ nguyên. Cách xử lý dòng đã mua sau thành công chờ nhóm chốt.
- **`AC-UC06-01`** — Với giỏ chứa hai Seller và nhiều dòng của cùng Seller, chọn một phần dòng của
  một Seller chỉ tạo một đơn cho đúng các dòng đó. Tổng tính từ giá hiện hành ở backend.
  Các dòng không được chọn giữ nguyên. Lần checkout này chỉ cập nhật tồn kho của các dòng được chọn.
- **`AC-UC06-02`** — Khi hai checkout tranh mua đơn vị cuối, chỉ một checkout thành công và
  tồn kho không âm.
- **`AC-UC06-03`** — Trong luồng Customer, người mua chỉ xem được đơn của mình.
- **`AC-UC06-04`** — Gửi lại cùng khóa và nội dung sau khi giao dịch hoàn tất nhận kết quả trước đó.
  Nếu yêu cầu đến khi giao dịch đang chạy, kết quả phản ánh đúng trạng thái. Toàn bộ các lần gửi
  chỉ tạo một đơn và trừ kho một lần nếu giao dịch thành công.
- **`AC-UC06-05`** — Lựa chọn trộn Seller hoặc có dòng nằm ngoài giỏ của người mua bị từ chối
  trước khi ghi đơn hoặc trừ kho.
- **`AC-UC06-06`** — Lỗi giữa giao dịch không để lại đơn, dòng đơn hoặc biến động tồn kho dở dang.
  Nếu giá đã đổi trước khi xác nhận, lần đặt đó chưa tạo đơn và client nhận thông báo xác nhận lại.
- **`AC-UC06-07`** — Tên, đơn giá và số lượng trên đơn giữ nguyên sau khi chỉnh sửa dữ liệu danh mục
  hoặc giỏ hàng.
- **`AC-UC06-08`** — Dùng lại khóa của cùng Customer với lựa chọn, địa chỉ hoặc phương thức
  thanh toán khác bị từ chối và không làm thay đổi dữ liệu.

### UC-07 — Hủy đơn đang chờ xác nhận

- **`AC-UC07-01`** — Khi chủ đơn hủy đơn còn `pending`, chuyển sang `cancelled` và hoàn kho theo
  số lượng đã ghi trong đơn trong cùng giao dịch. Gửi lại hoặc hủy đồng thời chỉ hoàn kho một lần.
  Nếu xác nhận đơn đã thành công trước yêu cầu hủy, kho giữ nguyên.

### UC-10 — Seller tải video và gắn sản phẩm

- **Điều kiện trước** — Đăng nhập với vai trò Seller, có ít nhất một sản phẩm đang hoạt động.
- **Luồng chính** — Chọn tệp, xác thực tệp và tải lên kho lưu trữ qua luồng được cấp quyền.
  Nhập mô tả, chọn sản phẩm của cửa hàng và lưu video. Video xuất hiện trong luồng công khai
  sau khi đã sẵn sàng và đủ điều kiện hiển thị.
- **Ngoại lệ** — Tệp không hợp lệ, quá dung lượng, tải lỗi, sản phẩm thuộc Seller khác hoặc bị ẩn.
- **Tiêu chí nghiệm thu** — Video gắn đúng sản phẩm thuộc Seller, video riêng tư được bảo vệ.

### UC-12 — Trợ lý AI tư vấn sản phẩm

- **Điều kiện trước** — Customer đã đăng nhập và dịch vụ AI khả dụng.
- **Luồng chính** — Backend phân tích câu hỏi, truy xuất sản phẩm đang hoạt động và cung cấp dữ liệu
  cho LLM. Backend xác minh ID, giá và tồn kho trước khi trả lời. Giao diện hiển thị thẻ dẫn đến
  chi tiết sản phẩm.
- **Ngoại lệ** — Khi không có sản phẩm phù hợp, trả lời rõ là không có kết quả. Khi dịch vụ lỗi
  hoặc hết hạn mức, thông báo thử lại. Backend quyết định quyền truy cập dữ liệu.
- **Tiêu chí nghiệm thu** — 100% ID sản phẩm gợi ý thuộc tập truy xuất. Giá hiển thị lấy từ backend.
  Ghi kết quả trên tập kiểm thử mẫu.

## 6. Quy tắc nghiệp vụ

- **BR-001** — Chỉ Admin có quyền duyệt Seller.
- **BR-002** — Seller chỉ quản lý sản phẩm, video và đơn thuộc cửa hàng mình.
- **BR-003** — Mỗi đơn thuộc đúng một Seller. Mỗi lần checkout xử lý các dòng đã chọn của một Seller
  và tạo đúng một đơn khi thành công.
- **BR-004** — Backend tính tổng tiền từ giá và số lượng đã được xác minh.
- **BR-005** — Tồn kho luôn lớn hơn hoặc bằng 0. Tạo đơn, ghi dòng đơn và trừ kho là một giao dịch.
  Chuyển trạng thái hủy hợp lệ và hoàn kho là một giao dịch.
- **BR-006** — Đơn chỉ chuyển theo trạng thái hợp lệ. Hủy đơn `pending` hoàn tồn kho đúng một lần.
- **BR-007** — Chỉ sản phẩm đang hoạt động được mua và gợi ý AI. Liên kết video phải thuộc quyền
  sở hữu Seller.
- **BR-008** — Dòng đơn lưu snapshot bất biến gồm tên, đơn giá và số lượng tại thời điểm tạo đơn.
- **BR-009** — Thanh toán là mô phỏng và không chuyển tiền thật.
- **BR-010** — Nội dung bị Admin ẩn được gỡ khỏi danh sách công khai.
- **BR-011** — Tài khoản Seller kế thừa quyền người mua.
- **BR-012** — AI chỉ dùng ID, giá và tồn kho từ dữ liệu được backend xác minh.

## 7. Mô hình dữ liệu sơ bộ

`users/profiles`, `seller_applications`, `stores`, `categories`, `products`, `product_images`,
`addresses`, `carts`, `cart_items`, `orders`, `order_items`, `videos`, `video_products`,
`video_likes` (P1), `video_comments` (P1), `ai_conversations` (P1), `ai_messages` (P1), `audit_logs`.

- **Giỏ và đơn** — `cart_items` có thể thuộc nhiều Seller trong cùng giỏ. Mỗi `orders` liên kết
  với người mua và một Seller hoặc cửa hàng theo mô hình khóa ngoại được chốt. Các dòng trong một đơn
  thuộc cùng Seller. `order_items` giữ snapshot tên, đơn giá, số lượng. `checkout_groups` thuộc
  phương án mở rộng sau MVP.
- **Ràng buộc dữ liệu** — Khóa ngoại rõ ràng, mỗi sản phẩm có tối đa một dòng trong một giỏ, mỗi
  cặp `(user_id, video_id)` có tối đa một lượt thích, số lượng dương, giá và tồn kho không âm.
  Áp dụng kiểm tra quyền sở hữu và RLS theo thiết kế được duyệt.
- **Chống ghi lặp** — Hệ thống phải bảo đảm tính duy nhất của yêu cầu theo Customer và khóa
  idempotency, đồng thời liên kết kết quả với giao dịch tạo đơn. Biểu diễn lưu trữ và thời hạn
  áp dụng khóa sẽ được chốt khi thiết kế.

## 8. Hợp đồng API sơ bộ

- **Xác thực** — Dự kiến Supabase Auth. Xác định phạm vi thu hồi phiên, xử lý lỗi thu hồi và
  hiệu lực access token theo `UC-01`. `GET/PATCH /me`, `POST /seller-applications` và
  `PATCH /admin/seller-applications/{id}` kiểm tra quyền theo thao tác.
- **Danh mục** — `GET /products` và `GET /products/{id}` trả dữ liệu công khai cho Guest.
  `POST/PATCH /seller/products` kiểm tra quyền Seller và quyền sở hữu.
- **Giỏ và checkout** — `GET/PUT /cart` giới hạn theo chủ giỏ. `POST /checkout` nhận lựa chọn
  các dòng của một Seller, địa chỉ, phương thức thanh toán mô phỏng và khóa idempotency. Backend
  xác minh các dòng, tính tổng và trả một đơn hoặc kết quả theo trạng thái xử lý.
- **Đơn và hủy đơn** — `GET /orders` và `PATCH /orders/{id}/cancel` giới hạn theo chủ đơn.
  `PATCH /seller/orders/{id}` giới hạn theo cửa hàng và chuyển trạng thái hợp lệ.
- **Video** — `POST /seller/videos/upload-session` và `POST /seller/videos` yêu cầu quyền Seller.
  `GET /videos/feed` và `GET /videos/{id}/products` chỉ cung cấp dữ liệu công khai phù hợp.
- **AI** — `POST /ai/chat` yêu cầu xác thực và xử lý truy xuất phía backend.
- **Quản trị** — `GET /admin/users`, `PATCH /admin/content/{id}/visibility` và
  `GET /admin/orders` giới hạn theo quyền Admin và phạm vi dữ liệu tương ứng.

Chốt REST, RPC hoặc Edge Functions cùng cấu trúc yêu cầu, phản hồi và mã lỗi khi lập kế hoạch.

## 9. Ma trận truy vết và kiểm thử

Các ca dưới đây là tiêu chí kiểm thử dự kiến. Kết quả, nền tảng và bằng chứng được ghi khi thực hiện.

| Ca kiểm thử | Điều kiện hoặc kết quả cần kiểm chứng | FR và NFR | UC và AC | BR | Nguyên tắc hiến chương |
| --- | --- | --- | --- | --- | --- |
| TC-AUTH-01 | Customer bị từ chối khi truy cập API Admin | FR-005, NFR-004 | UC-01 | — | II |
| TC-AUTH-02 | Đăng xuất cục bộ, mở lại client vẫn ở trạng thái chưa đăng nhập | FR-002 | UC-01, AC-UC01-01 | — | II, VI |
| TC-AUTH-03 | Refresh token bị từ chối sau khi dịch vụ xác nhận thu hồi | FR-002 | UC-01, AC-UC01-02 | — | II, VI |
| TC-AUTH-04 | Kiểm tra access token trước và sau khi hết hạn theo chính sách đã duyệt | FR-002, FR-005, NFR-004 | UC-01, AC-UC01-03 | — | II, VI |
| TC-AUTH-05 | Mất kết nối khi đăng xuất, phiên cục bộ kết thúc và trạng thái thu hồi chính xác | FR-002, NFR-008 | UC-01, AC-UC01-04 | — | II, VI |
| TC-AUTH-06 | Guest đọc được danh mục, cửa hàng và video công khai. Luồng được bảo vệ từ chối Guest | FR-005, FR-010, FR-011, FR-012, FR-013, FR-022, FR-025, NFR-004 | UC-01, UC-04, UC-09 | BR-010 | II, V |
| TC-AUTH-07 | Backend từ chối truy cập chéo hồ sơ, giỏ, địa chỉ, đơn và tài nguyên Seller | FR-004, FR-005, FR-014, FR-016, FR-018, FR-019, NFR-004, NFR-014 | UC-01, UC-05, UC-06, UC-07, UC-08, AC-UC06-03 | BR-002, BR-011 | II, V |
| TC-AUTH-08 | Đăng nhập bằng mật khẩu sai bị từ chối | FR-002 | UC-01 | — | II |
| TC-PROD-01 | Seller A bị từ chối khi sửa sản phẩm của Seller B | FR-008, NFR-004 | UC-03 | BR-002 | II |
| TC-ORDER-01 | Giỏ có hai Seller. Chọn một phần dòng của một Seller tạo một đơn, tính giá phía backend và giữ nguyên các dòng không chọn | FR-014, FR-015, FR-017, NFR-006 | UC-05, UC-06, AC-UC06-01 | BR-003, BR-004, BR-005 | III, VII |
| TC-ORDER-02 | Hai checkout tranh mua sản phẩm cuối. Chỉ một checkout thành công và kho không âm | FR-017, NFR-006 | UC-06, AC-UC06-02 | BR-005 | III |
| TC-ORDER-03 | Gửi lại cùng khóa khi giao dịch đang chạy và sau timeout. Trả trạng thái phù hợp hoặc cùng kết quả, chỉ ghi đơn và trừ kho một lần | FR-017, NFR-006, NFR-008 | UC-06, AC-UC06-04 | BR-003, BR-005 | III |
| TC-ORDER-04 | Hủy lặp hoặc đồng thời chỉ hoàn kho một lần. Yêu cầu hủy sau khi đơn đã được xác nhận không hoàn kho | FR-019, FR-020, NFR-006 | UC-07, UC-08, AC-UC07-01 | BR-005, BR-006 | III |
| TC-ORDER-05 | Lựa chọn trộn Seller hoặc chứa dòng giỏ của người khác bị từ chối trước khi ghi đơn | FR-005, FR-015, FR-017, NFR-004, NFR-006 | UC-06, AC-UC06-05 | BR-003 | II, III |
| TC-ORDER-06 | Gây lỗi giữa giao dịch để xác nhận hoàn tác đơn, dòng đơn và kho. Kiểm tra riêng trường hợp giá thay đổi trước xác nhận | FR-017, NFR-006, NFR-008 | UC-06, AC-UC06-06 | BR-004, BR-005 | III |
| TC-ORDER-07 | Sửa tên, giá danh mục hoặc số lượng trong giỏ sau khi đặt. Đơn vẫn giữ tên, đơn giá, số lượng đã ghi | FR-017, FR-018, NFR-006 | UC-06, UC-07, AC-UC06-07 | BR-008 | III |
| TC-ORDER-08 | Cùng Customer dùng lại khóa với dữ liệu đặt hàng khác bị từ chối và không đổi dữ liệu | FR-017, NFR-006 | UC-06, AC-UC06-08 | BR-003, BR-005 | III |
| TC-VIDEO-01 | Seller chỉ gắn được sản phẩm đang hoạt động thuộc cửa hàng mình | FR-024, NFR-004 | UC-10 | BR-007 | II |
| TC-VIDEO-02 | Chọn sản phẩm trên video dẫn đến đúng chi tiết trên nền tảng được kiểm chứng | FR-026, NFR-001 | UC-09 | — | V |
| TC-AI-01 | ID gợi ý thuộc tập kết quả truy xuất | FR-032, FR-033, FR-034, NFR-007 | UC-12 | BR-007, BR-012 | IV |
| TC-AI-02 | Khi không có kết quả, trợ lý báo rõ và không bịa sản phẩm | FR-034, NFR-007 | UC-12 | BR-012 | IV |
| TC-ADMIN-01 | Admin ẩn video, video bị gỡ khỏi luồng công khai và có nhật ký | FR-037, NFR-012 | UC-14 | BR-010 | II, VI |
| TC-ADMIN-02 | Admin xem danh sách tài khoản và đơn theo quyền, trường nhạy cảm được bảo vệ. Duyệt hoặc từ chối Seller có nhật ký | FR-005, FR-007, FR-036, FR-038, NFR-004, NFR-012, NFR-014 | UC-02, UC-14, UC-15 | BR-001 | II, VI |
| TC-PLAT-01 | Rà và chạy các luồng đã phân bổ trên Web, Android, gồm nhóm thao tác Seller P0 và Admin trên Web | FR-007, FR-008, FR-009, FR-019, FR-023, FR-024, FR-027, FR-036, FR-037, FR-038, NFR-001, NFR-011 | UC-02, UC-03, UC-08, UC-10, UC-14, UC-15 | — | V, VI |
| TC-PLAT-02 | Đối chiếu kết quả dựng bản iOS với các luồng đã chạy trên môi trường iOS, ghi chưa kiểm chứng cho luồng chưa chạy | NFR-001, NFR-011 | Các UC đã chạy | — | V, VI |

**Định nghĩa hoàn thành P0** — Mỗi FR P0 có tiêu chí nghiệm thu, ca kiểm thử, kết quả và bằng chứng
theo nền tảng đã phân bổ. Các luồng tích hợp của Web và Android đạt trong môi trường nghiệm thu
đã chốt. Với iOS, ghi riêng kết quả dựng và kết quả theo từng luồng đã kiểm chứng. Tài liệu và
dữ liệu demo phải tái lập được.

## 10. Rủi ro và giới hạn

1. Băng thông và dung lượng video có thể phát sinh chi phí. Kiểm soát tải lên và giới hạn video demo.
2. Dịch vụ AI có hạn mức và chi phí. Áp dụng giới hạn tần suất, hạn mức token và xử lý lỗi.
3. Kiểm chứng iOS phụ thuộc thiết bị hoặc hạ tầng tương thích. Ghi riêng những luồng chưa kiểm chứng.
4. Checkout một Seller vẫn phải xử lý cạnh tranh tồn kho, gửi lại, lỗi giữa giao dịch và hủy đồng thời.
5. Ưu tiên kiểm soát quyền và tính toàn vẹn dữ liệu khi triển khai.
6. Dữ liệu và video demo phải có quyền sử dụng.

## 11. Giả định và quyết định cần chốt

- **D-001** — Dự kiến Next.js cho Web, Expo/React Native cho Android và iOS, TypeScript chung,
  Supabase Auth và Supabase/PostgreSQL cho backend. Nhóm cần duyệt kiến trúc, phạm vi thu hồi
  refresh token, thời hạn access token và có cần cơ chế vô hiệu hóa tức thời hay không.
- **D-002** — Mỗi Seller có một cửa hàng trong MVP.
- **D-003** — Giỏ đa Seller, mỗi lần checkout xử lý các dòng được chọn của một Seller và tạo
  một đơn nguyên tử. Nhóm cần duyệt việc xử lý các dòng đã mua, cách đối chiếu thay đổi trước
  xác nhận, thời hạn khóa idempotency và hợp đồng trạng thái phản hồi.
- **D-004** — Chỉ dùng thanh toán giả lập.
- **D-005** — Giới hạn video mặc định đề xuất 60 giây và 50 MB, điều chỉnh theo hạ tầng.
- **D-006** — Giao diện và trợ lý AI dùng tiếng Việt trong MVP.
- **D-007** — Dữ liệu mẫu đề xuất gồm 50 sản phẩm, 3 cửa hàng, 15 video và 30 câu hỏi thử AI.
- **D-008** — Thời gian mục tiêu 8–12 tuần, tùy số thành viên và lịch học.

Nhóm đã phê duyệt ma trận quyền và phạm vi nền tảng của Giai đoạn 1. Danh sách thiết bị,
trình duyệt và môi trường iOS dùng để nghiệm thu vẫn cần chốt.
[Chi tiết quyết định và lý do kỹ thuật](decisions/ADR-001-mvp-scope.md)

## 12. Tài liệu tiếp theo

- Hiến chương quy định nguyên tắc phát triển. [Hiến chương](../.specify/memory/constitution.md)
- `specs/<feature>/spec.md` là đặc tả từng tính năng theo Spec Kit.
- `plan.md` ghi thiết kế, nghiên cứu, hợp đồng và mô hình dữ liệu.
- `tasks.md` ghi công việc triển khai và kiểm thử.
- Sơ đồ dữ liệu, sơ đồ ca sử dụng, tài liệu API và báo cáo kiểm thử.

**Ghi chú** — Tài liệu phục vụ đồ án học thuật.
