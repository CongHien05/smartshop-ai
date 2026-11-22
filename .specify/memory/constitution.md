<!--
Báo cáo tác động đồng bộ
- Phiên bản: 0.3.0 → 0.3.0. Ghi nhận phê duyệt Giai đoạn 1, giữ nguyên phiên bản.
- Trạng thái: Approved, nhóm phê duyệt vào 2026-11-22.
- Nguyên tắc: giữ nguyên cả tám nguyên tắc và tiêu chí kiểm tra tuân thủ.
- Nội dung bổ sung: ngày phê duyệt của nhóm.
- Nội dung loại bỏ: ghi chú và chỗ giữ ngày phê duyệt.
- Tài liệu đồng bộ: docs/SRS-SmartShop-AI-v1.1.md và docs/decisions/ADR-001-mvp-scope.md.
-->

# Hiến chương dự án SmartShop AI

**Trạng thái**: Đã phê duyệt (`Approved`).

## Nguyên tắc cốt lõi

### I. Phát triển dựa trên đặc tả trước khi viết mã nguồn

- **Nội dung** — Đặc tả xác định hành vi người dùng, phạm vi và cách nghiệm thu trước khi triển khai.
- **Quy tắc bắt buộc** — Mỗi tính năng phải có `spec.md` liên kết với SRS tương ứng,
  mô tả câu chuyện người dùng, luồng chính, ngoại lệ liên quan và tiêu chí nghiệm thu quan sát được.
  Chỉ được viết hoặc sửa mã nguồn ứng dụng cho tính năng sau khi trưởng nhóm phê duyệt đặc tả.
- **Cách áp dụng** — Dùng `$speckit-specify` để lập đặc tả bằng tiếng Việt.
  Ghi giả định và dùng `$speckit-clarify` khi điểm chưa rõ có thể ảnh hưởng phạm vi hoặc nghiệm thu.
  Quyết định kiến trúc và công nghệ được xem xét ở bước lập kế hoạch.
- **Kiểm tra tuân thủ** — Trước khi triển khai, đối chiếu `spec.md` và bản ghi phê duyệt.
  Kiểm tra tiêu chí nghiệm thu của các yêu cầu P0 thuộc tính năng và các quyết định về phạm vi.

### II. Bảo mật và phân quyền ngay từ thiết kế

- **Nội dung** — Ma trận quyền phân biệt bốn nhóm Guest, Customer, Seller và Admin.
  Guest truy cập dữ liệu công khai. Customer có quyền duyệt công khai và quyền đối với tài
  nguyên của mình. Seller kế thừa quyền Customer và quản lý tài nguyên thuộc cửa hàng mình.
  Quyền Admin được cấp rõ theo từng thao tác trong phạm vi SRS.
- **Quy tắc bắt buộc** — Backend phải kiểm tra quyền truy cập trên mọi yêu cầu, xác thực trên
  thao tác được bảo vệ và kiểm tra quyền sở hữu với dữ liệu giới hạn theo tài khoản hoặc cửa hàng.
  Kết hợp RLS hoặc kiểm tra ở lớp dữ liệu theo thiết kế được duyệt. Chỉ Admin được duyệt Seller.
  Cấm lưu mật khẩu, token và API key trong mã nguồn, lịch sử Git hoặc log.
  Khóa bí mật `service-role` và khóa dịch vụ AI chỉ được dùng ở backend.
- **Cách áp dụng** — Dùng danh tính đã xác thực và dữ liệu phía máy chủ để quyết định quyền.
  Xử lý vai trò, quyền sở hữu và tổng tiền do client gửi như dữ liệu đầu vào cần xác minh.
  Đặc tả đăng xuất phải phân biệt phiên client, thu hồi refresh token và hiệu lực còn lại
  của access token. Chỉ cam kết vô hiệu hóa access token ngay nếu cơ chế đã được kiểm chứng.
- **Kiểm tra tuân thủ** — Theo `NFR-004`, 100% ca kiểm thử quyền của endpoint P0 phải đạt.
  Kiểm tra Guest, sai vai trò và truy cập chéo tài khoản hoặc cửa hàng khi áp dụng. Đối chiếu
  kết quả từng bước đăng xuất với `FR-002` và `UC-01`. Rà yêu cầu bảo vệ bí mật và dữ liệu
  cá nhân theo `NFR-005`, `NFR-012` và `NFR-014`.

### III. Bảo đảm tính toàn vẹn dữ liệu và giao dịch đơn hàng

- **Nội dung** — Đơn hàng, tổng tiền và tồn kho phải nhất quán khi checkout, gửi lại hoặc hủy đơn.
- **Quy tắc bắt buộc** — Giỏ có thể chứa nhiều Seller. Một lần checkout chỉ xử lý các dòng được
  chọn thuộc cùng một Seller và tạo đúng một đơn khi thành công. Backend xác minh quyền sở hữu
  giỏ và địa chỉ, Seller, trạng thái sản phẩm, giá và tồn kho, rồi tự tính tổng. Đơn, các dòng đơn
  và cập nhật tồn kho phải thành công hoặc được hoàn tác trong cùng giao dịch. Tồn kho luôn lớn hơn
  hoặc bằng 0. Lưu snapshot bất biến tên, đơn giá và số lượng của từng dòng lúc đặt.
- **Cách áp dụng** — Dùng khóa idempotency để trả kết quả đã ghi nhận hoặc trạng thái đang xử lý
  phù hợp cho yêu cầu gửi lại cùng nội dung theo `UC-06`. Giữ các chuyển trạng thái
  `pending` → `confirmed` → `shipping` → `delivered` và `pending` → `cancelled`.
  Customer chỉ được hủy đơn của mình còn `pending`. Chuyển trạng thái hủy và hoàn tồn kho
  chính xác một lần trong cùng giao dịch.
- **Kiểm tra tuân thủ** — Kiểm thử chọn một phần dòng của một Seller trong giỏ đa Seller,
  từ chối lựa chọn trộn Seller, hoàn tác khi lỗi, tranh chấp tồn kho, gửi lại trong hoặc sau giao dịch,
  hủy đồng thời và tính bất biến của snapshot. Đối chiếu `FR-017`–`FR-020`, `UC-06`–`UC-08`,
  `BR-003`–`BR-006`, `BR-008` và `NFR-006`.

### IV. AI tư vấn dựa trên dữ liệu sản phẩm thực tế

- **Nội dung** — Trợ lý tư vấn bằng tiếng Việt và dựa trên danh mục sản phẩm hiện có của hệ thống.
- **Quy tắc bắt buộc** — Chỉ được gợi ý sản phẩm đang hoạt động mà backend đã truy xuất
  từ cơ sở dữ liệu. ID đề xuất phải thuộc tập kết quả đó và trỏ đúng trang chi tiết.
  Giá, tồn kho và thuộc tính phải có căn cứ trong dữ liệu truy xuất.
  AI phải nêu rõ khi thiếu thông tin hoặc không có sản phẩm phù hợp.
- **Cách áp dụng** — Backend phân tích nhu cầu, truy xuất dữ liệu, gọi LLM và xác minh kết quả
  trước khi phản hồi. Backend quyết định quyền truy cập dữ liệu. Khi dịch vụ AI lỗi hoặc hết quota,
  giao diện báo lỗi bằng tiếng Việt và cho phép thử lại. Log và bằng chứng đánh giá phải bảo vệ
  bí mật và nội dung riêng tư.
- **Kiểm tra tuân thủ** — Dùng ít nhất 30 truy vấn theo `NFR-007`. Xác minh 100% ID gợi ý
  thuộc tập truy xuất theo `UC-12`, đối chiếu giá, tồn kho và thuộc tính với nguồn dữ liệu,
  ghi tỷ lệ thông tin sai và các trường hợp không có kết quả. Đối chiếu `FR-030`–`FR-034`,
  `BR-007` và `BR-012`.

### V. Đồng nhất dữ liệu và nghiệp vụ giữa các nền tảng

- **Nội dung** — Web và ứng dụng di động dùng chung backend và cùng quy tắc nghiệp vụ.
- **Quy tắc bắt buộc** — Các client phải tuân theo API contract được tài liệu hóa. Cùng quyền,
  cùng dữ liệu đầu vào và cùng trạng thái backend phải cho kết quả nghiệp vụ tương đương.
  Giao diện có thể khác nhau theo nền tảng.
- **Cách áp dụng** — Web phục vụ Customer, Seller và Admin. Android phục vụ Customer và
  các thao tác Seller P0 theo phân bổ của SRS. Các nền tảng phải giữ luồng công khai của Guest
  trong phạm vi được phân bổ. iOS dùng chung mã nguồn Expo với Android và được kiểm chứng
  trên môi trường tương thích theo `NFR-001`.
- **Kiểm tra tuân thủ** — Thực hiện các luồng P0 được phân bổ trên Web và Android,
  ghi trình duyệt, thiết bị và bằng chứng đối chiếu contract, quyền và kết quả nghiệp vụ.
  Ghi riêng kết quả dựng và kiểm thử nhanh iOS. Ghi kết quả từng luồng iOS đã chạy và đánh dấu
  chưa kiểm chứng cho luồng chưa chạy. Kết quả dựng chỉ xác nhận bản dựng.

### VI. Kiểm thử các chức năng quan trọng

- **Nội dung** — Kết quả kiểm thử là căn cứ nghiệm thu các chức năng quan trọng của MVP.
- **Quy tắc bắt buộc** — Mỗi FR P0 phải có ít nhất một tiêu chí nghiệm thu và một ca kiểm thử
  liên kết theo `NFR-011`. Phải kiểm thử các trường hợp từ chối truy cập, cạnh tranh tồn kho
  và thử lại giao dịch, tải tệp không hợp lệ và phản hồi AI thiếu căn cứ.
- **Cách áp dụng** — Ghi nhiệm vụ kiểm thử trong `tasks.md`, chuẩn bị dữ liệu seed tái lập
  và ghi kết quả đạt, không đạt hoặc chưa kiểm chứng theo từng nền tảng. Kèm bằng chứng cho
  các ca đã chạy. Kiểm tra các trạng thái đang tải,
  không có dữ liệu, lỗi và thử lại ở các luồng P0 theo `NFR-008`.
  Log lỗi phía máy chủ và hành động quản trị phải bảo vệ dữ liệu nhạy cảm.
- **Kiểm tra tuân thủ** — Rà ma trận bao phủ FR P0 và bằng chứng nghiệm thu Web, Android.
  Đối chiếu các ca kiểm thử quan trọng và ngưỡng NFR liên quan.
  Xác nhận đã thử khôi phục cơ sở dữ liệu và seed ít nhất một lần theo `NFR-015`.

### VII. Ưu tiên hoàn thiện MVP trước khi mở rộng

- **Nội dung** — SmartShop AI là đồ án học thuật. MVP tập trung hoàn thiện các luồng P0 theo SRS.
- **Quy tắc bắt buộc** — P0 phải hoàn thành để nghiệm thu MVP. P1 chỉ được làm khi P0 đã đạt
  tiêu chí chất lượng và nhóm còn thời gian. P2 nằm ngoài MVP. Phạm vi MVP loại trừ thanh toán
  tiền thật, logistics thực, livestream, đề xuất video cá nhân hóa bằng ML và chống gian lận
  nâng cao. Checkout nhiều Seller trong một lần xác nhận thuộc phạm vi mở rộng sau MVP.
- **Cách áp dụng** — Giữ mức ưu tiên của SRS khi đặc tả, lập kế hoạch và phân công.
  Giao diện phải ghi rõ `demo_cod` và `demo_paid` là thanh toán giả lập.
  Khi trình diễn, ghi rõ dữ liệu và giao dịch mô phỏng.
- **Kiểm tra tuân thủ** — Đối chiếu phạm vi với 35 FR P0 và 4 FR P1 của SRS 1.1.
  Kiểm tra bằng chứng hoàn thành P0 trước khi đưa P1 vào triển khai.
  Xác nhận đơn demo tuân thủ `FR-021` và `BR-009`.

### VIII. Truy vết yêu cầu từ SRS đến đặc tả, nhiệm vụ, mã nguồn và kiểm thử

- **Nội dung** — Mỗi thay đổi phải truy ngược được về yêu cầu nguồn và tìm được bằng chứng thực hiện.
- **Quy tắc bắt buộc** — Giữ nguyên mã FR, NFR, UC và BR của SRS. Duy trì liên kết hai chiều
  giữa các mã áp dụng, tiêu chí nghiệm thu trong `spec.md`, nội dung liên quan của `plan.md`,
  nhiệm vụ trong `tasks.md`, mã nguồn và ca kiểm thử. Mỗi pull request phải dẫn các mã FR, UC
  và TC bị ảnh hưởng, kèm NFR và BR liên quan khi áp dụng.
- **Cách áp dụng** — Dùng ma trận truy vết hoặc các tham chiếu tương đương trong tài liệu và
  pull request. Liên kết nhiệm vụ với đường dẫn mã nguồn, ca kiểm thử và kết quả.
  Ghi giả định, rủi ro và quyết định đã được phê duyệt.
- **Kiểm tra tuân thủ** — Rà tất cả FR P0 trong phạm vi để xác nhận có chuỗi truy vết đầy đủ
  tại thời điểm nghiệm thu. Kiểm tra các thay đổi mã nguồn và kiểm thử đều có yêu cầu nguồn.

## Ràng buộc dự án và ngôn ngữ

- SmartShop AI là ứng dụng thương mại điện tử đa nền tảng tích hợp video ngắn và AI.
  Hiến chương đồng bộ với phạm vi Giai đoạn 1 đã được nhóm phê duyệt trong SRS 1.1 và ADR-001.
  [SRS 1.1](../../docs/SRS-SmartShop-AI-v1.1.md) ·
  [ADR-001](../../docs/decisions/ADR-001-mvp-scope.md) ·
  [Bản đề xuất hiến chương](../../docs/CONSTITUTION-DRAFT.md)
- MVP gồm xác thực và phân quyền, quản lý sản phẩm và cửa hàng, giỏ hàng và đơn hàng,
  video ngắn gắn sản phẩm, trợ lý AI tư vấn mua sắm và quản trị hệ thống.
  Bốn nhóm truy cập là Guest, Customer, Seller và Admin. Guest là trạng thái chưa đăng nhập.
  Dịch vụ AI bên ngoài được tích hợp phía backend.
- Phân tích, giải thích, phản hồi Codex, SRS, hiến chương, ca sử dụng, tài liệu kiến trúc,
  đặc tả Spec Kit, kế hoạch, danh sách công việc, ca kiểm thử, báo cáo và giao diện người dùng
  phải dùng tiếng Việt. Tên biến, hàm, lớp, bảng cơ sở dữ liệu và API endpoint dùng tiếng Anh.
  Giữ nguyên thuật ngữ kỹ thuật cần thiết, đường dẫn, tên tệp cấu hình và cú pháp lệnh Spec Kit.
- Việc chọn hoặc thay đổi kiến trúc và công nghệ phải được nhóm phê duyệt.
  D-001 và API contract sơ bộ của SRS là đầu vào cho bước lập kế hoạch.

## Quy trình phát triển và kiểm tra tuân thủ

1. Nhóm phê duyệt hiến chương. Khi được yêu cầu bắt đầu một tính năng, dùng `$speckit-specify`,
   rồi dùng `$speckit-clarify` nếu cần làm rõ. Trưởng nhóm duyệt đặc tả và mọi thay đổi phạm vi.
2. Dùng `$speckit-plan` để lập kế hoạch theo đặc tả đã duyệt. Đánh giá tám nguyên tắc
   trong mục `Constitution Check` trước và sau thiết kế. Ghi quyết định kiến trúc và công nghệ
   đã được nhóm phê duyệt trong kế hoạch.
3. Dùng `$speckit-checklist` để rà chất lượng yêu cầu, `$speckit-tasks` để phân rã công việc
   và `$speckit-analyze` để kiểm tra tính nhất quán, phạm vi và độ bao phủ trước triển khai.
   Dùng P0/P1/P2 theo SRS và lập nhiệm vụ kiểm thử bắt buộc cho từng FR P0.
4. Dùng `$speckit-implement` sau khi đặc tả được phê duyệt và các vi phạm bắt buộc được xử lý.
   Dùng `$speckit-converge` để đối chiếu kết quả triển khai với đặc tả, kế hoạch và nhiệm vụ
   khi cần rà phần còn thiếu. Codex và các agent không được tự động commit hoặc push lên GitHub.

## Quản trị

- Hiến chương là căn cứ kiểm tra tuân thủ sau khi nhóm chính thức phê duyệt.
  Trưởng nhóm rà soát đặc tả và phê duyệt thay đổi phạm vi. Thay đổi mô hình dữ liệu, vai trò,
  quy tắc thanh toán hoặc mô hình bảo mật phải được nhóm xem xét.
- Khi phát hiện xung đột giữa SRS, hiến chương và tài liệu tính năng, ghi nhận xung đột để nhóm
  quyết định. Đề xuất sửa hiến chương hoặc phạm vi phải ghi lý do, mã yêu cầu chịu tác động,
  tài liệu và kiểm thử cần cập nhật. Sau khi được phê duyệt, cập nhật các tài liệu liên quan
  trước khi triển khai phần chịu ảnh hưởng.
- Phiên bản tuân theo SemVer. Tăng MAJOR khi xóa hoặc thay đổi nguyên tắc theo cách không tương thích.
  Tăng MINOR khi thêm nguyên tắc, mục quản trị hoặc mở rộng đáng kể quy tắc.
  Tăng PATCH khi làm rõ câu chữ mà không đổi nghĩa.
- Người rà soát pull request phải kiểm tra phạm vi, liên kết truy vết và bằng chứng tuân thủ
  đối với thay đổi. Chỉ ghi ngày phê duyệt sau khi nhóm thực sự thông qua.

**Phiên bản**: 0.3.0 | **Ngày phê duyệt**: 2026-11-22 | **Cập nhật lần cuối**: 2026-11-22
