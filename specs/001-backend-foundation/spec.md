# Đặc tả tính năng — Backend Foundation

**Nhánh đặc tả gốc** — `001-backend-foundation` · **Ngày tạo** — 28/11/2026
**Trạng thái BF-01** — Approved by Backend Lead · **Ngày** — 28/11/2026

**Phạm vi phê duyệt** — Yêu cầu Backend Foundation, năm quyết định phối hợp đã ghi và điều kiện bàn giao sang BF-02. Ý kiến A được dẫn theo lượt review OPEN-01–05. Các điều kiện triển khai và nghiệm thu thực tế chờ bằng chứng.

## Bối cảnh, mục tiêu và phạm vi

A và B cần một nền tảng dùng chung có thể tái lập để triển khai các tính năng P0. Hai bên phải xác định được yêu cầu đi vào đúng điểm vào API, quyền được kiểm tra nhất quán và bằng chứng có thể đối chiếu giữa Supabase, Web và Expo.

- **Trong phạm vi** — Thiết lập môi trường phát triển/kiểm thử được phép và tái lập dữ liệu mẫu. Kiểm chứng cấu hình công khai, bí mật phía server, Auth ở mức danh tính, schema, grants, RLS, ngữ cảnh theo giao dịch, routing/contract API, vùng Storage riêng tư và bàn giao tích hợp A/B.
- **Ngoài phạm vi** — Toàn bộ luồng nghiệp vụ đăng ký/khôi phục tài khoản, duyệt Seller, catalog, giỏ và checkout, quản lý đơn, tải/xác minh/hiển thị video, AI Chat và quản trị được nghiệm thu ở các feature tương ứng. Foundation dùng fixture và các ca đại diện theo contract để kiểm ranh giới. P1 và thanh toán thật nằm ngoài phạm vi. Ca kiểm chứng dùng route Approved hoặc bộ kiểm thử nội bộ, không mở endpoint kiểm thử.
- **Căn cứ** — Các bất biến từ bộ thiết kế Approved được dẫn chiếu bên dưới. Quyết định đã chốt, điều kiện thực thi và kết quả kiểm chứng có trạng thái riêng.

## Làm rõ

### Phiên 28/11/2026

- **Phạm vi dữ liệu nghiệp vụ** — Database §3–4 là danh sách 16 bảng cần đối chiếu. Auth và Storage có dữ liệu nền tảng nằm ngoài số đếm.
- **Phạm vi hợp đồng** — API §4 là bảng chuẩn của 38 cặp method/path. Auth SDK và thao tác trực tiếp với đối tượng Storage có đường gọi riêng. Kiểm chứng đại diện sử dụng route Approved hoặc bộ kiểm thử nội bộ.
- **Phiên đăng nhập** — UC-01 và ADR-001 §2 yêu cầu kiểm riêng phiên cục bộ, refresh token và access token đã cấp. Phạm vi phiên được ghi trong quyết định OPEN-03 bên dưới.
- **Bằng chứng thật** — Review Phase 2 §5 yêu cầu JWT thật và vai trò DB hạn quyền, có kiểm tra chéo shop và tái sử dụng kết nối. SRS NFR-001 yêu cầu bằng chứng Web/Android và ghi riêng phần iOS.

### Quyết định đã chốt

Ý kiến review của A đồng ý với hướng xử lý và nêu các điều kiện tích hợp. B ghi các điều kiện đó vào đặc tả theo chỉ đạo cộng tác hiện hành.

| Mã | Quyết định và trách nhiệm |
| --- | --- |
| OPEN-01 | B quản lý Supabase Dev/Test và thông báo A trước khi reset dữ liệu hoặc đổi cấu hình Auth ảnh hưởng tích hợp. B bàn giao URL, publishable key, fixture giả và thiết lập redirect Web/deep link Expo. Nhóm xác nhận môi trường, đường dẫn và tài khoản thử theo vai trò trước khi kiểm thử. |
| OPEN-02 | B quản lý secrets phía server theo từng môi trường. Cấu hình Supabase phía client của A chỉ gồm URL và publishable key. JWT và refresh token của phiên, khóa đặc quyền, DSN và secrets bị loại khỏi Git, log, fixture và bằng chứng. |
| OPEN-03 | Đăng xuất giới hạn ở phiên hiện tại. Web/Expo xóa phiên và dữ liệu riêng tư cục bộ kể cả khi mất mạng, dùng `AUTH_REVOCATION_UNCONFIRMED` nếu chưa xác nhận thu hồi. Sau khi dịch vụ xác nhận, refresh token của phiên hiện tại bị từ chối. Access token đã cấp có thể còn hiệu lực tới hạn. Foundation chưa yêu cầu từ chối sớm. B và A xác nhận `scope: 'local'` với phiên bản SDK đã chọn trước khi triển khai luồng đăng xuất. B ghi và kiểm chứng thời hạn JWT Dev/Test. |
| OPEN-04 | A sở hữu `apps/web/`, `apps/mobile/` và client adapters. B sở hữu `supabase/`, migrations, Edge Functions và backend tests. A/B tự review phần mình, đồng bộ qua GitHub và đối chiếu shared contracts, workspace config và specs tại mốc tích hợp. PR Backend do B review trong phạm vi sở hữu. Thay đổi contract hoặc thiết kế Approved cần nhóm quyết định. B bàn giao bảng endpoint, fixture, ví dụ phản hồi, mã lỗi, header, bằng chứng và trạng thái từng route. |
| OPEN-05 | B kiểm JWT/RLS/Edge/DB/Storage. A kiểm Web trên trình duyệt và Expo trên thiết bị Android thực. A/B chạy cùng ít nhất một ca PUB, một ca bảo vệ và một ca lỗi qua Edge, Web và Android khi adapter sẵn sàng. iOS có báo cáo riêng cho bản dựng và các ca đã chạy. Ca chưa chạy ghi **chưa kiểm chứng**. |

Bàn giao ghi route **đã khai báo** trong ma trận, **mock** bằng fixture, **handler hoạt động** khi có bằng chứng trực tiếp và **đã tích hợp** khi có bằng chứng qua client. Ma trận giữ nguyên API Design 1.0 và ghi riêng bề mặt đã kiểm.

### Điều kiện thực thi cần xác nhận

- Trước ca hosted, B xác nhận dự án Dev/Test và quyền được phép, cấu hình Auth/redirect, tài khoản giả thử theo vai trò và đầu mối secrets. Trước ca liên nền tảng, A xác nhận trình duyệt, thiết bị và điều kiện iOS.
- Trước khi triển khai luồng đăng xuất, xác nhận phiên bản SDK và hành vi `scope: 'local'` ở Web/Expo. Khi kiểm chứng Auth, ghi thời hạn JWT Dev/Test thực tế và kết quả trước/sau khi hết hạn. Ba kết quả UC-01 được ghi riêng trong feature tài khoản.
- Các giá trị rate limit, timeout, thời hạn Storage và cơ chế xác minh tệp ở API §12.1 vẫn cần quyết định và bằng chứng ở giai đoạn liên quan. Danh sách trường Admin/Seller và lựa chọn LLM do feature tương ứng xử lý.

## Kịch bản vận hành và kiểm thử

### Kịch bản 1 — Tái lập môi trường và dữ liệu mẫu (P0)

**Giá trị** — B có thể dựng lại cùng bộ dữ liệu để chạy kiểm thử, A dùng được fixture đã lọc cho tích hợp.
**Kiểm chứng độc lập** — Từ môi trường kiểm thử trống, B làm theo hướng dẫn thiết lập rồi thử khôi phục DB và seed.

1. Với môi trường được phép và bộ fixture giả, khi thiết lập từ đầu, kiểm kê phải khớp schema và đúng 16 bảng P0. Dữ liệu mẫu phải đáp ứng ràng buộc và nhận diện được các vai trò, hai tài khoản mua và hai shop phân biệt.
2. Khi tạo lại từ bản phục hồi thử, các kiểm tra schema và dữ liệu mẫu vẫn đạt. Nếu lần tái lập lỗi, ghi bằng chứng đã lọc và chỉ bàn giao sau khi chạy lại thành công.

### Kịch bản 2 — Phân quyền và cô lập theo giao dịch (P0)

**Giá trị** — Guest đọc đúng dữ liệu công khai. Phiên hợp lệ và quyền theo tài nguyên quyết định quyền của các nhóm còn lại.
**Kiểm chứng độc lập** — B dùng fixture nhiều tài khoản, JWT thật và vai trò DB hạn quyền trên Supabase được phép.

1. Với dữ liệu công khai và dữ liệu hạn chế, Guest chỉ đọc phần công khai. Customer đọc dữ liệu của mình. Seller có quyền mua và chỉ thực hiện quyền bán trong shop mình. Admin chỉ truy cập thao tác và trường dữ liệu được cấp.
2. Sau commit hoặc rollback của tài khoản thứ nhất, khi kết nối được dùng lại cho tài khoản thứ hai hoặc Guest, giao dịch mới phải tuân theo danh tính mới. Yêu cầu thiếu hoặc có ngữ cảnh sai bị từ chối tại lớp dữ liệu.

### Kịch bản 3 — Đối chiếu hợp đồng Edge, Web và Expo (P0)

**Giá trị** — A và B giải thích giống nhau về route, quyền, cấu trúc dữ liệu và lỗi.
**Kiểm chứng độc lập** — Trước tích hợp client, B đối chiếu bảng method/path và mẫu request/response với API Design. Khi các adapter ứng dụng đã sẵn sàng, A và B chạy cùng ca đại diện qua Edge, Web và Expo.

1. Với cùng quyền, fixture và yêu cầu đại diện, Web và Expo nhận cùng kết quả nghiệp vụ theo contract. Mã tương quan và thời gian có thể khác theo từng lần gọi. Các header nghiệp vụ phải giữ đúng ý nghĩa.
2. Khi yêu cầu sai định dạng hoặc thiếu quyền, cả hai đường gọi dùng cùng quy tắc lỗi. Nếu gateway hoặc mạng không trả JSON nghiệp vụ, proxy hoặc adapter chuẩn hóa theo API §6. Phản hồi nghiệp vụ hợp lệ giữ status, body và header đã nhận.

### Kịch bản 4 — Giới hạn quyền Storage theo đối tượng (P0)

**Giá trị** — Tệp thử ở vùng riêng tư và quyền cấp cho một đối tượng không lan sang đối tượng khác.
**Kiểm chứng độc lập** — B kiểm bằng fixture đối tượng và grant thử trên môi trường được phép.

1. Cho Seller có quyền theo fixture, quyền tải chỉ áp dụng cho đối tượng được chỉ định và còn hiệu lực. Truy cập trực tiếp thiếu quyền, dùng quyền cho đối tượng/shop khác và tải ghi đè bị từ chối.
2. Khi phiên tải nghiệp vụ đã hết hạn, phần nghiệp vụ từ chối hoàn tất. Nếu quyền do Storage cấp còn hiệu lực và tệp đến muộn, tệp vẫn riêng tư. Tệp chưa xác minh, bị ẩn hoặc bị xóa nằm ngoài điều kiện cấp link mới. Hành vi link cũ được ghi riêng.

### Ca âm và tình huống lỗi

| Tình huống | Kết quả cần quan sát |
| --- | --- |
| JWT thiếu, hết hạn, sai dự án, sai chữ ký hoặc `sub` không hợp lệ | Route bảo vệ từ chối. Lỗi tại handler dùng `401 UNAUTHENTICATED`; lỗi từ gateway được phân biệt khi thu bằng chứng. |
| Phiên hợp lệ nhưng sai vai trò, hoặc tài nguyên ngoài phạm vi sở hữu | Áp dụng `403 FORBIDDEN` cho thiếu quyền thao tác và `404 NOT_FOUND` cho tài nguyên ngoài phạm vi thấy theo API §2 và §6. Không trả dữ liệu bị giới hạn. |
| UUID sai cú pháp, trường lạ, enum hoặc danh sách sai kiểu | `400 VALIDATION_ERROR` ở handler theo contract. Loại đầu vào vượt giới hạn dùng mã đã duyệt khi áp dụng. |
| Guest gọi route ghi qua điểm công khai hoặc client gọi bảng `app` qua Data API | Bị từ chối, không thay đổi dữ liệu nghiệp vụ. |
| Ngữ cảnh giao dịch rỗng/sai; kết nối dùng lại sau commit hoặc rollback | Cấm mặc định trừ Guest tường minh đúng phạm vi. Không kế thừa danh tính hay dữ liệu của giao dịch trước. |
| Dịch vụ phụ thuộc lỗi, kết nối mất hoặc phục hồi dở dang | Phản hồi theo contract hoặc chuẩn hóa khi thiếu JSON nghiệp vụ. Ghi trạng thái thất bại/chưa kiểm chứng và bằng chứng đã lọc. Lần phục hồi lỗi phải được chạy lại trước bàn giao. |

## Yêu cầu

### Yêu cầu chức năng của Foundation

- **BF-FR-01 — Môi trường tái lập.** Người được phân công có thể thiết lập môi trường phát triển/kiểm thử được phép từ checkout sạch, tạo dữ liệu mẫu giả và khôi phục bộ DB/seed nền. Hướng dẫn ghi phiên bản, điều kiện truy cập, thứ tự và cách nhận biết lần tái lập đạt.
- **BF-FR-02 — Schema P0.** Kết quả tái lập có schema `app` với đúng 16 bảng thuộc Database Design §3–4. Danh tính nghiệp vụ dùng tham chiếu Auth; kiểm kê kiểm tra khóa, quan hệ, ràng buộc và quyền theo nguồn. Các bảng do nền tảng quản lý nằm ngoài số đếm.
- **BF-FR-03 — Danh tính và nhóm truy cập.** Supabase Auth là nguồn danh tính. Guest là truy cập ẩn danh, Customer dùng tài nguyên của mình, Seller kế thừa quyền mua và có quyền bán của shop mình, Admin có quyền rõ theo thao tác và trường được cấp. Theo UC-01, đăng xuất kết thúc phiên cục bộ kể cả khi chưa xác nhận thu hồi. Sau khi dịch vụ xác nhận, refresh token trong phạm vi thu hồi bị từ chối. Access token hết hạn bị từ chối. Access token đã cấp có thể còn hiệu lực tới hạn theo quyết định OPEN-03. Trường hợp chưa xác nhận thu hồi dùng `AUTH_REVOCATION_UNCONFIRMED`.
- **BF-FR-04 — Hai điểm vào API.** Bảng Approved gồm đúng 38 cặp method/path, với 7 PUB chỉ đọc qua `api-v1-public` và 31 cặp U/C/S/A qua `api-v1-private` theo API §2.1 và §4. Khung routing kiểm được toàn bộ phân nhóm. Bằng chứng chạy dùng ca đại diện trên route Approved có handler đã được duyệt hoặc ở bộ kiểm thử nội bộ. Kết quả này không thay cho nghiệm thu các handler của từng feature.
- **BF-FR-05 — Response và lỗi dùng chung.** Dùng quy tắc validation, `snake_case`, `data` khi có body thành công, `204` rỗng, phân trang và kiểu dữ liệu theo API §2/§5. Lỗi từ handler có `error.code`, thông báo tiếng Việt và `error.request_id` khớp `X-Request-Id`. Áp dụng `Cache-Control: no-store` và `Retry-After` theo trường hợp đã duyệt. Chi tiết lỗi nội bộ được giữ trong log đã lọc.
- **BF-FR-06 — Bàn giao tích hợp.** A nhận tham chiếu API Design 1.0, bảng phân nhóm, fixture đã lọc, thông tin môi trường được chia sẻ, ví dụ phản hồi/mã lỗi/header, trạng thái route và kết quả ca đại diện. Web gọi cùng origin qua Next.js proxy, Expo gọi trực tiếp Edge theo cùng bảng. Giữ method, path/query, body, status và các header được API §2.1 quy định. A và B dùng cùng bộ đặc tả và ca đối chiếu.
- **BF-FR-07 — Bằng chứng nghiệm thu.** Mỗi ca có mã truy vết, môi trường, vai trò, dữ liệu giả, kết quả mong đợi/thực tế và trạng thái đạt/không đạt/chưa kiểm chứng. B thu bằng chứng Supabase thật. A chủ trì bằng chứng Web/Expo. iOS ghi riêng bản dựng, thiết bị và từng luồng đã chạy.

### Yêu cầu bảo mật

- **BF-SR-01 — Cấu hình và bí mật.** Phần công khai nhận URL môi trường và khóa công khai theo API, còn bí mật và quyền đặc quyền được giữ phía server trong môi trường được phép. Cấm đưa giá trị bí mật vào Git, tài liệu, log, fixture, bằng chứng và bundle client. Log loại token, URL ký và dữ liệu cá nhân.
- **BF-SR-02 — Xác minh JWT và quyền hiệu dụng.** Theo Kiến trúc §6 và API §2.1/§3, điểm công khai tắt `verify_jwt` và chạy theo quyền Guest; điểm bảo vệ bật `verify_jwt` và handler tiếp tục xác minh chữ ký, bên phát hành, đối tượng nhận, hạn dùng và UUID `sub`. Khóa công khai ở `apikey` không xác thực người dùng. Quyền nghiệp vụ và sở hữu được xác định từ dữ liệu server, kiểm tra trước khi truy cập hoặc thay đổi tài nguyên.
- **BF-SR-03 — Quyền DB tối thiểu và RLS.** Giữ `app` ngoài Data API. RLS bảo vệ bảng ứng dụng theo Database §8. `app_runtime` chỉ có quyền đọc cần thiết theo RLS và quyền gọi hàm được cấp, không ghi trực tiếp và không chuyển sang `app_writer`. Hàm ghi `SECURITY DEFINER` thuộc `app_writer` hạn quyền và vẫn chịu RLS. Hai role không sở hữu bảng hoặc có `BYPASSRLS`. Các grants, quyền mặc định và khả năng gọi hàm tuân theo Database §8.1. Tách quyền đặc biệt cho Storage khỏi đường truy cập nghiệp vụ.
- **BF-SR-04 — Ngữ cảnh theo giao dịch.** Theo Database §8.1, kiểm chứng qua Supavisor transaction mode. Danh tính xác minh được gắn cục bộ trong từng giao dịch trên cùng kết nối với truy vấn. Guest có ngữ cảnh tường minh với ID rỗng. Ngữ cảnh thiếu hoặc sai bị từ chối. Client không tự đặt danh tính, vai trò hoặc ngữ cảnh. Sau commit hoặc rollback, kết nối tái sử dụng không giữ tác động phân quyền của giao dịch trước.
- **BF-SR-05 — Ranh giới Storage.** Bucket riêng tư. Backend chỉ cấp quyền đối tượng cho đúng hành vi, đối tượng và phạm vi sở hữu hoặc công khai được phép. Tệp chưa xác minh không công khai. Khi trạng thái không còn cho phép, dừng cấp quyền phát mới. Hạn grant, hiệu lực URL đã cấp và cache được theo dõi riêng theo Database §11 và API §8/§12.

### Thực thể chính

| Nhóm | Dữ liệu cần kiểm kê |
| --- | --- |
| Danh tính và quyền | Supabase Auth quản lý danh tính. Các bảng nghiệp vụ gồm `profiles`, `user_roles`, `seller_applications`. |
| Shop và catalog | `shops`, `categories`, `products`, `product_images`. |
| Giỏ và đơn | `addresses`, `carts`, `cart_items`, `checkout_requests`, `orders`, `order_items`. |
| Media và quản trị | `videos`, `video_products`, `audit_logs`. Tệp thuộc Storage, quyền cấp gắn với đối tượng. |

## Tiêu chí thành công đo được

| Mã | Điều kiện nghiệm thu và bằng chứng |
| --- | --- |
| BF-AC-01 | Từ môi trường trống, hoàn thành ít nhất một lần thiết lập và một lần khôi phục DB/seed nền theo hướng dẫn. Kiểm kê khớp **16/16 bảng P0**, không có bảng P1 trong `app`. Ghi kết quả kiểm ràng buộc và fixture. |
| BF-AC-02 | Rà cấu hình, tài liệu, log mẫu, fixture và gói client có sẵn. Số giá trị bí mật hoặc dữ liệu nhạy cảm bị lộ trong các đầu ra đã kiểm là **0**. Phần chưa có gói dựng được ghi chưa kiểm chứng. |
| BF-AC-03 | Trên Supabase được phép, dùng JWT thật cho Customer, Seller và Admin, cùng Guest. **100% ca quyền đã xác định cho Foundation** đạt, gồm đọc được theo quyền, sai vai trò, chéo tài khoản/shop, chặn Data API, giới hạn cột/grant và quyền ghi. Mức **100% ca quyền endpoint P0** của NFR-004 áp dụng cho bộ kiểm thử MVP đầy đủ. |
| BF-AC-04 | Chạy luân phiên ít nhất hai danh tính và Guest trên kết nối tái sử dụng, có cả commit, rollback và ngữ cảnh thiếu/sai. **0** ca kế thừa danh tính hoặc đọc/ghi ngoài phạm vi của giao dịch hiện tại. Ghi bằng chứng vai trò DB và kết quả theo từng trường hợp. |
| BF-AC-05 | Ma trận **38/38** cặp khớp API §4, đúng **7 PUB / 31 bảo vệ**. Ca đại diện có cả thành công, validation, từ chối quyền và lỗi gateway/mạng. Tất cả ca đã chọn khớp status, body nghiệp vụ, mã lỗi và ý nghĩa header theo contract. Ghi riêng mức bao phủ bảng route và mức bao phủ hành vi đã chạy. |
| BF-AC-06 | Ca Storage cho phép và từ chối đều có kết quả, gồm đúng/sai đối tượng, thiếu quyền, khác shop, hết hạn và ghi đè. **0** lượt đọc/ghi trái quyền trong tập ca đã duyệt. Ghi riêng kết quả xét hạn nghiệp vụ, quyền Storage và URL/cache. |
| BF-AC-07 | Bộ bàn giao có ít nhất một ca công khai và một ca bảo vệ, kèm ca lỗi. A/B đối chiếu cùng ca qua Edge, Web và Expo Android khi adapter sẵn sàng, với kết quả nghiệp vụ tương đương. Ghi trình duyệt và thiết bị thực tế. iOS ghi riêng bản dựng và từng ca thực chạy; phần thiếu bằng chứng ghi chưa kiểm chứng. |
| BF-AC-08 | Mỗi yêu cầu BF có mã AC và ca kiểm chứng truy ngược nguồn. Bằng chứng phân biệt đạt, không đạt và chưa kiểm chứng. Các phần UC-01 thuộc luồng client/nghiệp vụ được truy vết sang feature tài khoản, bao gồm cả ca thu hồi chưa được xác nhận. |

## Truy vết yêu cầu và nguồn Approved

| Yêu cầu Foundation | AC | Truy vết SRS và phạm vi kiểm chứng | Nguồn Giai đoạn 1–2 |
| --- | --- | --- | --- |
| BF-FR-01, BF-FR-02 | BF-AC-01/08 | NFR-010/011/015. Cấu trúc dữ liệu dẫn các FR theo Database §13, giữ nghiệm thu nghiệp vụ ở từng feature. | Hiến chương VI/VIII, Database §3–8/12–14, Review §5/§8 |
| BF-FR-03, BF-SR-02 | BF-AC-03/08 | FR-001–005, UC-01, AC-UC01-01–04, NFR-004/014. TC-AUTH-01–08 theo khía cạnh nền tảng/feature tài khoản. Quyền Seller và Admin dẫn FR-007/036–038, UC-02/14/15. | ADR-001 §2, Hiến chương II, Kiến trúc §6, API §3 |
| BF-SR-03, BF-SR-04 | BF-AC-03/04/08 | FR-005, NFR-004/014, UC-01, TC-AUTH-01/06/07. Quyền sở hữu và trường nhạy cảm dẫn BR-002/011 và TC-ADMIN-02 khi áp dụng. | Database §8, Kiến trúc §6, API §2.1/§3, Review §5 |
| BF-FR-04, BF-FR-05, BF-FR-06 | BF-AC-05/07/08 | FR-005, NFR-001/004/008/010/011, UC-01/04, TC-AUTH-06 và TC-PLAT-01/02 theo các ca đại diện. | Hiến chương V, ADR-001 §4, Kiến trúc §3/§10, API §2–6 |
| BF-SR-01 | BF-AC-02/08 | NFR-005/012/014. | Hiến chương II, Kiến trúc §6.3, Database §8, API §2/§3 |
| BF-SR-05 | BF-AC-06/08 | FR-023–024/027/037, NFR-013/014, UC-09/10/14, BR-002/010. TC-VIDEO-01 và TC-ADMIN-01 theo phần ranh giới. | Kiến trúc §8, Database §11, API §8/§12, Review §5 |
| BF-FR-07 | BF-AC-08 | NFR-001/011/012/015, TC-PLAT-01/02. | Hiến chương VI/VIII, Review §5/§8 |

[SRS 1.1](../../docs/SRS-SmartShop-AI-v1.1.md) · [Hiến chương 0.3.0](../../.specify/memory/constitution.md) · [ADR-001](../../docs/decisions/ADR-001-mvp-scope.md) · [Kiến trúc 1.0](../../docs/architecture/SYSTEM-ARCHITECTURE-v1.0.md) · [Database Design 1.0](../../docs/database/DATABASE-DESIGN-v1.0.md) · [API Design 1.0](../../docs/api/API-DESIGN-v1.0.md) · [Review Phase 2](../../docs/reviews/phase-2-design-review.md) · [Audit Backend Foundation](../../docs/plans/PHASE-3-1-BACKEND-FOUNDATION.md)

## Giả định

- Có thể cấp môi trường Supabase phi sản xuất và tài khoản/dữ liệu giả đủ cho ca quyền. Khả năng truy cập, cấp vai trò DB và tái lập cần được xác nhận.
- JWT, quyền role tùy chỉnh và ngữ cảnh giao dịch có thể kiểm chứng qua cấu hình được nhóm cho phép. Chỉ bằng chứng chạy thật mới xác nhận khả năng tương thích với gateway và pool của dự án.
- Các giá trị đề xuất ở API §12.1, gồm rate limit, timeout và thời hạn Storage, cần được đo và duyệt. Ngân sách và cấu hình LLM được xử lý trong phạm vi AI.

## Phụ thuộc với Frontend

| Phần việc | B chủ trì | A chủ trì hoặc review |
| --- | --- | --- |
| Tái lập, quyền và ranh giới thực | Thiết lập và thu bằng chứng DB, Auth, Edge, Storage sau khi phạm vi được phép xác nhận. Kiểm chứng backend độc lập với UI. | Review cấu hình công khai và giới hạn chia sẻ. |
| Hợp đồng và bàn giao | Dẫn API Design, gửi bảng phân nhóm route, fixture đã lọc, mã lỗi/header và kết quả kiểm thử đại diện. | Review độ bao phủ hợp đồng và fixture dùng chung. Nối Web proxy, Auth và Expo adapter trong các công việc của A. |
| Nghiệm thu nền tảng | Chạy lại ca đại diện qua Edge và cùng A đối chiếu kết quả. | Chốt trình duyệt, thiết bị và người ghi bằng chứng. Web kiểm theo phạm vi phân bổ của SRS, Expo Android kiểm vai trò thuộc phạm vi, iOS ghi riêng. |

A/B tự review phần thuộc sở hữu và đối chiếu tính tương thích của `packages/contracts/`, workspace config và specs theo mốc tích hợp. Dùng GitHub để đồng bộ các thay đổi và ghi kết quả nghiệm thu.

## Điều kiện đủ để bắt đầu Plan

Các quyết định ảnh hưởng phạm vi, tiêu chí nghiệm thu, bảo mật và contract đã được ghi tại mục Làm rõ. Phê duyệt Backend Lead trong phạm vi BF-01 là cổng bàn giao sang BF-02 theo yêu cầu hiện hành. Viết mã ứng dụng vẫn theo điều kiện phê duyệt của trưởng nhóm tại Hiến chương I. Điều kiện thực thi và các ca trên hệ thống thật được kiểm theo mốc tương ứng.
