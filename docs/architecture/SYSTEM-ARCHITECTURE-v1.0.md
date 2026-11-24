# Kiến trúc hệ thống SmartShop AI

- **Phiên bản** — 1.0
- **Trạng thái** — Bản dự thảo (`Draft`), chờ nhóm xem xét.
- **Giai đoạn** — 2.1, thiết kế kiến trúc tổng thể cho MVP Mức 2.

## 1. Mục tiêu và phạm vi

Dùng một backend và một nguồn dữ liệu nghiệp vụ cho Web và mobile. Ưu tiên kiểm soát quyền,
tính đúng của giao dịch, nguồn dữ liệu của câu trả lời AI và khả năng tái lập buổi demo.
Các phương án triển khai trong tài liệu này được trình nhóm xác nhận theo hiến chương.

- **Web** — Next.js và TypeScript cho Guest, Customer, Seller và Admin trong phạm vi P0.
- **Android** — React Native và Expo cho Guest, Customer và Seller trong phạm vi P0. Các thao
  tác quản lý của Seller gồm `FR-008`, `FR-009`, `FR-019`, `FR-023`, `FR-024`, `FR-027`.
- **iOS** — Dùng chung mã nguồn Expo với Android. Ghi riêng kết quả dựng, kiểm thử nhanh và
  kết quả từng luồng trên môi trường iOS thực tế.
- **MVP** — 35 FR P0, thanh toán mô phỏng, giỏ nhiều Seller và checkout từng phần của một Seller
  mỗi lần. Bốn FR P1 giữ nguyên mức ưu tiên. Phát hành App Store, thanh toán thật, checkout nhiều
  Seller cùng lúc, livestream và tự huấn luyện mô hình nằm ngoài phạm vi kiến trúc triển khai MVP.

Căn cứ nghiệp vụ là ba tài liệu Giai đoạn 1 được phê duyệt ngày 22/11/2026.
[SRS 1.1](../SRS-SmartShop-AI-v1.1.md) ·
[Hiến chương 0.3.0](../../.specify/memory/constitution.md) ·
[ADR-001](../decisions/ADR-001-mvp-scope.md)

## 2. Sơ đồ kiến trúc tổng thể

Đề xuất **Modular Monolith**. Các mô-đun nghiệp vụ nằm trong cùng backend TypeScript, dùng chung
hợp đồng API và vòng phát hành. Edge Functions là điểm chạy các trình xử lý HTTP của backend.
Các quy tắc cùng giao dịch được thực thi trong PostgreSQL. Supabase Auth và Storage cung cấp
xác thực và lưu trữ đối tượng. Dịch vụ LLM được gọi riêng qua mạng từ mô-đun AI.

```mermaid
flowchart LR
    subgraph CLIENT["Client"]
        WEB["Web Application<br/>Next.js và TypeScript"]
        MOB["Mobile Application<br/>React Native và Expo"]
    end
    subgraph SERVER["Server ứng dụng"]
        PROXY["Next.js Route Handler<br/>Proxy /api/v1"]
        API["Supabase Edge Functions<br/>api-v1-public và api-v1-private"]
        DOMAIN["Modular Monolith<br/>Các mô-đun nghiệp vụ TypeScript"]
        AI["AI Shopping Assistant<br/>Truy xuất và xác minh"]
    end
    subgraph DATA["Hạ tầng Supabase được quản lý"]
        AUTH["Supabase Auth"]
        DB[("PostgreSQL<br/>RLS và giao dịch")]
        MEDIA[("Media Storage<br/>Ảnh và video")]
        OBS["Logging và Monitoring<br/>Nhật ký và chỉ số"]
    end
    subgraph EXTERNAL["Dịch vụ bên ngoài"]
        LLM["API mô hình ngôn ngữ"]
        EMAIL["Dịch vụ email xác thực"]
    end
    WEB -->|"Cùng origin /api/v1"| PROXY
    PROXY -->|"Route công khai hoặc JWT người dùng"| API
    MOB -->|"Gọi Edge trực tiếp theo cùng hợp đồng"| API
    WEB -->|"Xác thực qua lớp Web"| AUTH
    MOB -->|"Xác thực qua SDK"| AUTH
    AUTH -->|"Email xác thực và khôi phục"| EMAIL
    API -->|"Xác minh danh tính"| AUTH
    API --> DOMAIN
    DOMAIN -->|"Supavisor transaction mode và RLS"| DB
    DOMAIN -->|"Điều phối tư vấn"| AI
    AI -->|"Truy xuất danh mục được phép"| DB
    AI -->|"Ngữ cảnh sản phẩm tối thiểu"| LLM
    DOMAIN -->|"Cấp quyền tải và phát có giới hạn"| MEDIA
    WEB -->|"Tải hoặc phát theo quyền đã cấp"| MEDIA
    MOB -->|"Tải hoặc phát theo quyền đã cấp"| MEDIA
    API --> OBS
    AUTH --> OBS
    MEDIA --> OBS
    DB --> OBS
```

## 3. Thành phần và trách nhiệm

| Thành phần | Trách nhiệm và ranh giới |
| --- | --- |
| Web Application | Hiển thị giao diện và trạng thái lỗi bằng tiếng Việt. Next.js Route Handler chuyển tiếp `/api/v1` và ngữ cảnh xác thực sang Backend API. Dùng chung hợp đồng với Expo. |
| Mobile Application | Hiển thị giao diện, phát video, quản lý thông tin phiên cục bộ và gọi chung API, kể cả khi mạng gián đoạn. Android và iOS dùng cùng mã nguồn. |
| Supabase Auth | Đăng ký và đăng nhập email/mật khẩu, khôi phục mật khẩu và cấp, làm mới, thu hồi thông tin phiên. Vai trò nghiệp vụ và quyền sở hữu được quyết định ở backend ứng dụng. |
| Backend API và Edge Functions | Tiếp nhận yêu cầu HTTP, xác thực, kiểm tra đầu vào, phân quyền, gọi mô-đun phù hợp và chuẩn hóa lỗi. `api-v1-public` phục vụ route Guest chỉ đọc, `api-v1-private` phục vụ route yêu cầu phiên. Expo gọi trực tiếp theo cùng bảng route, Web đi qua proxy Next.js. |
| PostgreSQL và RLS | Nguồn dữ liệu chính cho tài khoản nghiệp vụ, danh mục, giỏ, đơn, video và nhật ký quản trị. Giao dịch và ràng buộc dữ liệu bảo vệ số dư tồn kho, tạo đơn và hủy đơn. |
| Supabase Storage và CDN | Lưu ảnh, tệp video và phân phối dữ liệu đã được cấp quyền. Với tệp video, client truyền dữ liệu trực tiếp đến hoặc từ Storage theo quyền giới hạn của backend. |
| Dịch vụ LLM và email | LLM chỉ nhận dữ liệu tối thiểu để tổng hợp tư vấn. Dịch vụ email phục vụ xác thực và khôi phục mật khẩu, qua Supabase Auth. |
| Logging và Monitoring | Thu thập mã tương quan yêu cầu, hành động quản trị và chỉ số vận hành. Dùng nhật ký nền tảng và dữ liệu đo trong buổi thử demo để theo dõi lỗi, độ trễ và hạn mức. |

Mọi nghiệp vụ bảo vệ đi qua Backend API. Đường giao tiếp trực tiếp của ứng dụng với Auth phục vụ
phiên người dùng. Đường truyền trực tiếp đến Storage dùng quyền tải hoặc phát đã cấp cho đối tượng
cụ thể. Hai Edge Functions chia sẻ mô-đun nghiệp vụ. Chi tiết ánh xạ, header và kiểm tra JWT
được mô tả trong hợp đồng API.
[API Design, mục 2.1](../api/API-DESIGN-v1.0.md#21-ánh-xạ-triển-khai-đề-xuất)

## 4. Phân chia mô-đun

| Mô-đun và trách nhiệm | Chức năng chính | Dữ liệu sử dụng | Thành phần xử lý | Mô-đun liên quan | Truy vết SRS |
| --- | --- | --- | --- | --- | --- |
| **Xác thực và phân quyền** | Đăng ký, đăng nhập, đăng xuất, khôi phục mật khẩu, xác minh danh tính và quyền theo thao tác | Phiên Auth, định danh người dùng, vai trò và quan hệ sở hữu | Supabase Auth, kiểm tra phiên và quyền ở Edge, chính sách RLS | Người dùng và vai trò, tất cả mô-đun bảo vệ | FR-001, FR-002, FR-003, FR-005 · NFR-004, NFR-005, NFR-014 · UC-01 |
| **Người dùng và vai trò** | Xem hoặc sửa hồ sơ của mình, gửi yêu cầu Seller, cập nhật quyền sau quyết định Admin | Hồ sơ, quyền nghiệp vụ, yêu cầu Seller, nhật ký quyết định | Backend API, PostgreSQL | Xác thực, Cửa hàng, Quản trị | FR-004, FR-005, FR-006, FR-007 · NFR-004, NFR-012, NFR-014 · UC-01, UC-02 |
| **Cửa hàng** | Xác định cửa hàng của Seller được duyệt và phục vụ trang cửa hàng công khai với đúng danh mục | Cửa hàng, định danh chủ cửa hàng, tóm tắt sản phẩm công khai | Backend API, PostgreSQL | Người dùng và vai trò, Sản phẩm | FR-007, FR-013 · NFR-002, NFR-004 · UC-02, UC-04 |
| **Sản phẩm** | Tạo, sửa, ẩn sản phẩm, quản lý giá và kho, đọc chi tiết, tìm kiếm và lọc theo danh mục hoặc giá | Sản phẩm, danh mục, ảnh, cửa hàng, giá, tồn kho và trạng thái | Backend API, PostgreSQL, Storage cho ảnh | Cửa hàng, Giỏ và đơn, Video, AI, Quản trị | FR-008, FR-009, FR-010, FR-011, FR-012, FR-013 · NFR-002, NFR-004, NFR-006 · UC-03, UC-04 |
| **Giỏ và đơn hàng** | Giỏ nhiều Seller, địa chỉ, checkout một Seller, thanh toán mô phỏng, lịch sử, xử lý đơn và hủy | Địa chỉ, giỏ, dòng giỏ, đơn, dòng đơn, tồn kho, kết quả theo khóa idempotency | Backend API, giao dịch PostgreSQL | Xác thực, Cửa hàng, Sản phẩm, Quản trị | FR-014, FR-015, FR-016, FR-017, FR-018, FR-019, FR-020, FR-021 · NFR-004, NFR-006, NFR-008, NFR-014 · UC-05, UC-06, UC-07, UC-08 |
| **Video ngắn gắn sản phẩm** | Cấp quyền tải tệp, xác minh video, quản lý nội dung Seller, gắn sản phẩm, phục vụ luồng cuộn dọc và điều hướng đến sản phẩm | Video, tệp media, liên kết sản phẩm, cửa hàng và trạng thái hiển thị | Backend API, PostgreSQL, Storage/CDN, trình phát client | Xác thực, Cửa hàng, Sản phẩm, Quản trị | FR-022, FR-023, FR-024, FR-025, FR-026, FR-027 · NFR-003, NFR-004, NFR-013 · UC-09, UC-10 |
| **Trợ lý AI mua sắm** | Chat tiếng Việt, rút điều kiện tìm kiếm, truy xuất danh mục, tổng hợp và xác minh đề xuất | Câu hỏi, bộ lọc, tập sản phẩm đang hoạt động, ID và trường sản phẩm đã xác minh | Backend API, mô-đun Sản phẩm, PostgreSQL, API LLM | Xác thực, Sản phẩm | FR-030, FR-031, FR-032, FR-033, FR-034 · NFR-005, NFR-007, NFR-008, NFR-014 · UC-12 |
| **Quản trị** | Duyệt hoặc từ chối Seller, xem danh sách tài khoản và đơn theo phạm vi được cấp, ẩn nội dung và ghi nhật ký | Yêu cầu Seller, hồ sơ giới hạn, đơn theo phạm vi quản trị, cờ hiển thị, nhật ký | Web Admin, Backend API, PostgreSQL | Người dùng và vai trò, Cửa hàng, Sản phẩm, Video, Giỏ và đơn | FR-007, FR-036, FR-037, FR-038 · NFR-004, NFR-012, NFR-014 · UC-02, UC-14, UC-15 |

Quản trị khởi tạo thao tác duyệt hoặc ẩn nội dung và gọi mô-đun sở hữu nghiệp vụ để thực thi
quy tắc. Ví dụ, Video và Sản phẩm xử lý thay đổi khả năng hiển thị, còn Quản trị yêu cầu và ghi
dấu vết hành động. Cửa hàng áp dụng quy tắc một Seller, một cửa hàng theo `D-002`. Các chức năng tương tác video, lịch sử chat và bảng thống kê
thuộc P1, giữ ở phạm vi SRS.

## 5. Luồng giao tiếp

| Luồng | Thành phần và thứ tự xử lý | Phản hồi, lỗi và ranh giới quyền |
| --- | --- | --- |
| **1. Đăng ký và đăng nhập** | Web hoặc mobile gửi email, mật khẩu qua tích hợp Supabase Auth. Auth kiểm tra và cấp phiên theo cấu hình. Khi gọi API, backend xác minh phiên, đọc hồ sơ và quyền nghiệp vụ tương ứng. Khôi phục mật khẩu qua liên kết do Auth cấp. | Email hợp lệ và duy nhất. Từ chối mật khẩu sai hoặc liên kết khôi phục hết hạn. Customer mặc định khi tài khoản chưa được cấp quyền Seller hoặc Admin. Kiểm thử theo `UC-01`. |
| **2. Customer đăng ký Seller** | Client gửi yêu cầu qua `POST /seller-applications`. Backend ghi yêu cầu `pending` theo danh tính đã xác thực. Admin duyệt hoặc từ chối trên Web. Khi duyệt, backend cấp quyền và bảo đảm có đúng một cửa hàng trong giao dịch nghiệp vụ, đồng thời ghi nhật ký quyết định. | Quyết định lặp không cấp thêm quyền hoặc tạo cửa hàng trùng. Từ chối hoặc đang chờ không cấp quyền Seller. Kiểm thử `UC-02`, `BR-001`, `D-002`. |
| **3. Seller đăng sản phẩm** | Seller gửi dữ liệu qua API của cửa hàng mình. Backend xác minh vai trò, chủ cửa hàng, danh mục, trường bắt buộc, giá và tồn kho. Gắn ảnh theo quyền Storage, ghi sản phẩm trong PostgreSQL. | Giá và kho không âm, kho là số nguyên. Chỉ dữ liệu đang hoạt động và được phép hiển thị xuất hiện trong API công khai. Kiểm thử `UC-03`, `UC-04`. |
| **4. Seller tải video và gắn sản phẩm** | Seller mở phiên tải tại Backend API. Client tải vào vùng riêng tư của Storage. Backend kiểm tra đối tượng và metadata, kiểm tra danh sách sản phẩm đang hoạt động cùng cửa hàng rồi cập nhật video và liên kết. | Tệp lỗi, chưa kiểm chứng hoặc liên kết vượt quyền không xuất hiện trong luồng công khai. Kiểm thử `UC-10`. |
| **5. Customer xem video và truy cập sản phẩm** | Guest hoặc Customer lấy luồng video công khai có phân trang, nhận quyền phát giới hạn và phát từ Storage. Client lấy các sản phẩm được phép gắn trên video, mở chi tiết bằng ID từ backend. | Khi video hoặc sản phẩm bị ẩn, backend loại khỏi phản hồi công khai tương ứng. Nếu danh mục thay đổi trước khi mở, trang chi tiết xử lý trạng thái không còn hiển thị. Kiểm thử `UC-09`. |
| **6. Customer checkout của một Seller** | Customer chọn một hoặc nhiều dòng của một Seller, địa chỉ và hình thức mô phỏng, rồi gửi `POST /checkout` kèm khóa idempotency. Backend xác minh và điều phối giao dịch PostgreSQL theo mục 7. | Trả một đơn, kết quả đã ghi nhận, trạng thái đang xử lý hoặc lỗi xác định. Các dòng giỏ không chọn giữ nguyên. Kiểm thử `UC-06`, `UC-07`, `UC-08`. |
| **7. AI truy xuất và tư vấn** | Customer gửi câu hỏi tiếng Việt đến `POST /ai/chat`. Backend trích điều kiện, truy vấn danh mục, gọi LLM với dữ liệu ứng viên và kiểm tra đầu ra trước khi phản hồi. | Chỉ đưa ID sản phẩm hợp lệ, kèm giá, tồn kho và thuộc tính xác minh được. Báo khi thiếu dữ liệu hoặc dịch vụ lỗi. Kiểm thử `UC-12`. |

## 6. Xác thực, phân quyền và bảo vệ dữ liệu

### 6.1. Ma trận quyền theo tài nguyên

| Nhóm | Quyền P0 | Kiểm tra ở Backend API và lớp dữ liệu |
| --- | --- | --- |
| Guest | Đọc sản phẩm, cửa hàng, video và liên kết gắn được phép công khai. Có thể dùng luồng đăng ký, đăng nhập và khôi phục mật khẩu. | Chỉ truy vấn dữ liệu công khai theo trạng thái và trường được phép. Guest là truy cập ẩn danh. |
| Customer | Quyền đọc công khai, hồ sơ, địa chỉ, giỏ và đơn của mình. Gửi yêu cầu Seller và dùng trợ lý AI. | Định danh từ phiên đã xác minh. Kiểm tra chủ hồ sơ, địa chỉ, giỏ, đơn và trạng thái chuyển đơn theo từng thao tác. |
| Seller | Quyền Customer và quản lý sản phẩm, video, đơn thuộc một cửa hàng mình sở hữu. | Kiểm tra quyền Seller có hiệu lực và quan hệ sở hữu từ dữ liệu hiện hành. Kiểm tra xuyên liên kết giữa video, sản phẩm và cửa hàng. |
| Admin | Duyệt hoặc từ chối Seller, xem danh sách tài khoản, ẩn nội dung và xem danh sách đơn theo phạm vi P0. | Kiểm tra từng thao tác theo `FR-007`, `FR-036`, `FR-037`, `FR-038`. Danh sách chỉ trả trường được cấp. Ghi nhật ký quyết định Admin. |

### 6.2. Phiên và kiểm soát truy cập

- Backend xác minh tính hợp lệ của access token thông qua khả năng xác minh của Supabase Auth
  hoặc cơ chế JWT được cấu hình cho dự án. Kiểm tra chữ ký, bên phát hành, đối tượng nhận và thời hạn
  phù hợp. Vai trò, tài khoản và cửa hàng do client khai báo chỉ là dữ liệu cần xác minh. Đọc quyền
  hiện hành từ dữ liệu phía server cho thao tác được bảo vệ, nhất là thay đổi vai trò và quản trị.
- Web đề xuất dùng cookie phiên an toàn, đưa luồng làm mới về phía server khi dùng cookie
  `HttpOnly`. Tách dữ liệu theo phiên khỏi bộ nhớ đệm SSR dùng chung và kiểm soát CSRF nếu dùng
  cookie cho yêu cầu thay đổi dữ liệu. Mobile đề xuất lưu thông tin phiên bằng cơ chế lưu trữ an toàn
  của hệ điều hành qua Expo, kiểm tra kích thước và lỗi lưu trên cả Android và iOS.
  [Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/)
- Đăng xuất kết thúc phiên cục bộ và xóa thông tin xác thực đã lưu. Backend hoặc Auth xử lý thu hồi
  refresh token theo phạm vi được duyệt. Nếu dịch vụ chưa xác nhận, client vẫn thoát phiên và báo
  đúng trạng thái thu hồi. Access token đã cấp có thể còn hiệu lực đến khi hết hạn. Cơ chế từ chối
  tức thời chỉ được cam kết sau khi nhóm chốt và có kiểm thử tương ứng.
  [Đăng xuất trong Supabase Auth](https://supabase.com/docs/guides/auth/signout)
- Schema nghiệp vụ `app` nằm ngoài Data API. RLS kiểm soát hàng theo ngữ cảnh xác thực và
  quyền sở hữu. API giới hạn trường trả về, đặc biệt với Admin. Quyền mặc định là từ chối.
  [RLS trong Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security)
- Edge dùng driver PostgreSQL qua Supavisor transaction mode. Role `app_runtime` đọc qua RLS
  và gọi hàm ghi được cấp `EXECUTE`. Chủ hàm `app_writer` có quyền tối thiểu. Cả hai không
  sở hữu bảng và không có `BYPASSRLS`. Edge đặt ngữ cảnh cục bộ trong cùng giao dịch từ JWT đã
  xác minh hoặc ngữ cảnh Guest tường minh. Hàm ghi kiểm tra quyền và bất biến nghiệp vụ.
  [Database Design, mục 8](../database/DATABASE-DESIGN-v1.0.md#8-thiết-kế-rls-và-quyền-truy-cập)

### 6.3. Bí mật, media và dữ liệu cá nhân

- Client chỉ nhận khóa công khai được phép, token của phiên và quyền tải hoặc phát đúng đối tượng.
  Khóa LLM, thông tin kết nối PostgreSQL và khóa Supabase đặc quyền nằm trong kho bí mật từng môi
  trường phía server. Loại khỏi Git, gói dựng và log. Quyền đặc quyền chỉ dùng cho tác vụ hẹp đã
  xác minh, ví dụ cấp link đọc video riêng tư cho Guest sau khi xác nhận video công khai. Tách
  đường gọi đặc quyền khỏi truy vấn thông thường vì quyền này có thể bỏ qua RLS.
  [Khóa API Supabase](https://supabase.com/docs/guides/getting-started/api-keys) ·
  [RLS trong Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security)
- Quyền tải media ràng buộc với Seller, cửa hàng, khóa đối tượng do server cấp và thời hạn. Kiểm tra
  dung lượng và loại tệp ở cả Storage và backend. Sau khi upload, backend kiểm tra nội dung thực.
  Kiểm tra quyền sở hữu khi thêm liên kết, đổi trạng thái hoặc xóa.
- Bảo vệ hồ sơ, địa chỉ, giỏ, đơn, hội thoại nếu triển khai P1 và các bản sao lưu bằng kiểm soát
  tài khoản, cửa hàng và môi trường. Giới hạn trường trả về cho Admin. Nhật ký quản trị ghi người
  thực hiện, hành động, tài nguyên, thời điểm và kết quả. Log vận hành ghi mã tương quan, lỗi đã
  lọc, độ trễ và trạng thái, loại bỏ token, mật khẩu, URL ký, địa chỉ nhận hàng và câu hỏi thô.

## 7. Kiến trúc checkout và hủy đơn

### 7.1. Ranh giới giao dịch

- Client chọn các dòng và gửi một yêu cầu nghiệp vụ. Backend lấy người mua từ phiên, xác minh
  địa chỉ nhận hàng thuộc người mua và tải lại các dòng đã chọn từ giỏ của người đó. Từ chối dòng
  rỗng, lặp, ngoài giỏ, trộn Seller hoặc sản phẩm không còn bán. Backend lấy giá, số lượng hợp lệ
  và tồn kho từ PostgreSQL. Khi phát hiện thay đổi giá trước xác nhận, trả trạng thái cần xác
  nhận lại theo `AC-UC06-06`. Backend đối chiếu báo giá đã ký và số lượng với dữ liệu hiện hành.
- Giao dịch PostgreSQL khóa các bản ghi cần thiết, đọc lại dữ liệu trong giao dịch và xác minh
  đủ kho. Đề xuất khóa hàng sản phẩm theo thứ tự định danh ổn định và cập nhật tồn kho có điều
  kiện. Phối hợp thứ tự khóa với thao tác kho của Seller và hủy đơn. Ràng buộc tồn kho không âm
  là lớp bảo vệ cuối cùng. Nếu lượng tồn cuối bị tranh mua, chỉ giao dịch đủ điều kiện được ghi.
  [Khóa hàng trong PostgreSQL](https://www.postgresql.org/docs/current/explicit-locking.html)
- Cùng một giao dịch ghi một đơn thuộc Seller, snapshot tên, đơn giá và số lượng, tổng tiền VND
  tính ở backend, thanh toán mô phỏng, cập nhật tồn và kết quả idempotency. Phương án trong
  Database và API là xóa đúng dòng giỏ đã mua trong giao dịch, giữ nguyên dòng không được chọn.
  Chỉ trả thành công sau commit. Lỗi giữa giao dịch hoàn tác mọi thay đổi nghiệp vụ. Nhóm cần
  xác nhận phương án xóa dòng giỏ đã mua khi phê duyệt Giai đoạn 2 theo `D-003` và ADR-001.
- Customer hủy đơn của mình qua `PATCH /orders/{id}/cancel`. Trong một giao dịch, khóa hàng
  đơn, kiểm tra chủ đơn và chuyển có điều kiện từ `pending` sang `cancelled`. Chỉ giao dịch
  chuyển trạng thái thành công được hoàn kho theo số lượng snapshot. Thao tác Seller xác nhận
  đơn cạnh tranh trên cùng hàng đơn. Nếu xác nhận trước thì hủy bị từ chối. Nếu hủy trước thì
  yêu cầu xác nhận hoặc hủy lại không làm thay đổi kho.
- Seller xử lý đơn của cửa hàng theo `pending` → `confirmed` → `shipping` → `delivered`.
  Hủy của Customer dùng nhánh `pending` → `cancelled`. Các lệnh kiểm tra trạng thái trên
  PostgreSQL trong giao dịch, kể cả khi được gọi đồng thời từ hai client.

### 7.2. Idempotency, timeout và gửi lại

Giao dịch điều phối ngắn ghi dấu vân tay và trạng thái `processing` theo cặp Customer và
khóa idempotency. Giao dịch nghiệp vụ lấy khóa hàng bằng `FOR UPDATE NOWAIT` và kiểm tra lại
trạng thái trước khi ghi. Nếu hàng đang bị khóa, trả `202` hoặc kết quả vừa commit. Nếu lần
trước rollback và khóa đã được giải phóng, yêu cầu cùng nội dung có thể lấy khóa và xử lý.
Cùng khóa khác nội dung bị từ chối. Giữ khả năng trả kết quả ít nhất 24 giờ sau trạng thái
kết thúc. Sau hạn trả `410 IDEMPOTENCY_KEY_EXPIRED` cho cùng nội dung và giữ nhận diện khóa
để chặn tạo đơn trùng.

Sau timeout, đối soát trên PostgreSQL chính bằng cùng khóa và payload trước khi đọc lại giỏ.
Nếu chưa xác định được kết quả, báo `503 CHECKOUT_OUTCOME_UNKNOWN` khi còn phản hồi được.
Web và Expo dùng lại cùng khóa theo hướng dẫn của hợp đồng API.
[Database Design, mục 9](../database/DATABASE-DESIGN-v1.0.md#9-thiết-kế-giao-dịch-checkout) ·
[API Design, mục 7](../api/API-DESIGN-v1.0.md#7-checkout-api-chi-tiết)

```mermaid
sequenceDiagram
    participant C as Web hoặc mobile
    participant B as Backend API
    participant P as PostgreSQL
    C->>B: POST /checkout với các dòng đã chọn và khóa idempotency
    B->>P: Ghi nhận hoặc tra Customer, khóa và dấu vân tay
    alt Cùng khóa nhưng khác nội dung
        B-->>C: 409 IDEMPOTENCY_CONFLICT
    else Có kết quả cho cùng nội dung
        B-->>C: Trả kết quả đã ghi hoặc 410 nếu hết hạn
    else Yêu cầu còn processing
        B->>P: Thử khóa hàng và kiểm tra lại trạng thái
        alt Hàng đang bị khóa
            B-->>C: 202 hoặc kết quả vừa commit
        else Khóa được và vẫn processing
            B->>P: Kiểm tra giỏ và khóa sản phẩm trong giao dịch
            Note over P: Đơn, snapshot, tồn, xóa dòng đã mua và kết quả cùng commit
            P-->>B: Kết quả commit hoặc rollback
            B-->>C: Trả kết quả hoặc báo chưa xác định nếu mất kết nối
        else Vừa có kết quả
            B-->>C: Trả kết quả theo cửa sổ lưu
        end
    end
```

## 8. Kiến trúc video và lưu trữ media

1. **Mở phiên tải.** Backend xác thực Seller và cửa hàng, kiểm tra shop có ít nhất một sản phẩm
   đang hoạt động theo `UC-10`, dung lượng và loại tệp khai báo. Backend cấp quyền tải có thời hạn cho
   một khóa đối tượng mới trong vùng Storage riêng tư. Cấu hình giới hạn ở cấp dự án và bucket.
2. **Tải trực tiếp.** Web hoặc mobile gửi tệp tới Storage theo quyền đã cấp. Đề xuất TUS cho
   tệp trên 6 MB hoặc mạng di động thiếu ổn định theo hướng dẫn Supabase. Tránh ghi đè cùng khóa
   để giảm sai lệch cache. Không chuyển toàn bộ nội dung video qua Edge Functions.
   [Tải tiếp tục bằng TUS](https://supabase.com/docs/guides/storage/uploads/resumable-uploads)
3. **Xác minh sau khi tải.** Backend đối chiếu đối tượng với phiên tải, kiểm tra dung lượng thực,
   định dạng và thời lượng từ dữ liệu tệp. Metadata và MIME tự khai của client chỉ dùng để dự
   kiểm tra. Đề xuất thử MP4 với H.264/AAC và metadata ở đầu tệp để giảm số byte cần đọc.
   Giới hạn số yêu cầu và kích thước các đoạn byte khi xác minh. Chỉ chấp nhận khi bộ kiểm tra phía server có thể xác minh đủ loại tệp,
   thời lượng và khả năng tương thích đã chốt. Tệp sai, thiếu metadata đáng tin cậy, chưa tải
   đủ hoặc lỗi xác minh phải giữ ngoài luồng công khai. Nếu cách kiểm tra này không đáp ứng
   ca thử, đưa công việc phân tích tệp sang trình xử lý media phù hợp.
4. **Gắn sản phẩm và công khai.** Sau khi xác minh tải lên và ghi `ready`, route cập nhật video
   kiểm tra liên kết thuộc cùng shop và chỉ công khai khi có sản phẩm hợp lệ. Nếu Storage và
   PostgreSQL lệch trạng thái, giữ ngoài feed và đối soát tệp mồ côi. Bước hoàn tất kiểm tra lại
   đúng phiên tải khi gửi lại.
5. **Phát và kiểm duyệt.** `GET /videos/feed` trả metadata video công khai đã sẵn sàng.
   `GET /videos/{id}/playback` cấp riêng link ngắn hạn sau khi kiểm tra trạng thái. Client phát
   trực tiếp từ Storage/CDN, kiểm chứng byte range và thao tác tua trên từng trình phát. API liên kết và
   chi tiết chỉ trả sản phẩm đang được hiển thị. Khi Seller hoặc Admin ẩn video, dừng cấp
   link mới và loại khỏi luồng. Ghi nhật ký thao tác Admin theo `FR-037`.
6. **Tệp lỗi hoặc bị xóa.** Ghi trạng thái nội bộ và cho Seller thông báo lỗi bằng tiếng Việt.
   Xử lý tệp tải dở, hết hạn, bị từ chối hoặc mồ côi theo chính sách dọn dẹp đã duyệt. Ẩn bản ghi
   trước khi dọn đối tượng để ngăn API giới thiệu link hỏng.

Giữ đối tượng video trong bucket riêng tư để kiểm soát việc cấp URL. Link đã cấp có thể còn
dùng trong giới hạn hiệu lực và cache. Thời hạn ký và thời gian cache cần được đánh giá riêng.
Nếu cần cắt quyền tải đã cấp nhanh hơn, thiết kế đổi hoặc xóa đối tượng phân phối và kiểm tra
độ trễ xóa cache, hoặc dùng đường phát có xác thực mỗi lần. Việc ẩn khỏi luồng công khai áp dụng
ngay khi trạng thái đã được ghi nhận. [Bucket riêng tư](https://supabase.com/docs/guides/storage/buckets/fundamentals) ·
[Phân phối và thu hồi link đã ký](https://supabase.com/docs/guides/storage/serving/downloads) ·
[Hành vi cache với URL ký](https://supabase.com/docs/guides/storage/cdn/smart-cdn)

| Năng lực | Giới hạn và hệ quả cho MVP |
| --- | --- |
| Dung lượng và tải lên | Supabase Free hiện công bố tối đa 50 MB mỗi tệp và 1 GB lưu trữ. Giới hạn bucket có thể thấp hơn mức dự án. `D-005` đề xuất tối đa 60 giây và 50 MB. Nên thử tệp mẫu nhẹ hơn và đo ảnh, tệp tạm cùng video trước khi chốt. [Giới hạn tệp](https://supabase.com/docs/guides/storage/uploads/file-limits) · [Gói dịch vụ](https://supabase.com/pricing) |
| Băng thông và phát | Mỗi lượt phát, tua và tải trước đều có thể dùng egress. Quota Free ghi riêng 5 GB có cache và 5 GB không cache. URL ký thay đổi có thể giảm tỷ lệ cache. Đo P95 đến khung hình đầu tiên trên mẫu đã chuẩn hóa và mạng được ghi nhận, theo mục tiêu dưới 3 giây của `NFR-003`. [Egress](https://supabase.com/docs/guides/platform/manage-your-usage/egress) · [CDN và cache](https://supabase.com/docs/guides/storage/cdn/smart-cdn) |
| Xử lý media | Phương án Storage/CDN phục vụ các tệp đã được chuẩn hóa. Chuyển mã nhiều độ phân giải, HLS thích ứng và kiểm tra giải mã toàn bộ cần trình xử lý riêng nếu số liệu demo cho thấy cần. Edge Functions có giới hạn bộ nhớ và CPU, phù hợp hơn cho điều phối và kiểm tra nhẹ. [Giới hạn Edge Functions](https://supabase.com/docs/guides/functions/limits) |
| Điểm cần cân nhắc dịch vụ chuyên dụng | Xem xét ưu tiên trình xử lý media hoặc dịch vụ video quản lý khi không đạt mục tiêu khởi phát, thiết bị mục tiêu không phát được tệp, không xác minh tin cậy yêu cầu `NFR-013`, hoặc chi phí băng thông vượt ngân sách demo. Dịch vụ như Cloudflare Stream có chuyển mã và phát thích ứng. Đánh giá riêng phí lưu và phát, quyền truy cập và công sức tích hợp trước khi nhóm chọn. [Năng lực xử lý và phân phối Cloudflare Stream](https://developers.cloudflare.com/use-cases/media-streaming/video-delivery/) |

## 9. Kiến trúc trợ lý AI mua sắm

1. **Nhận câu hỏi.** Backend xác thực Customer hoặc Seller dùng quyền Customer, giới hạn tần
   suất, độ dài và thời gian xử lý. Trả trạng thái đang tải, dữ liệu rỗng hoặc lỗi bằng tiếng Việt.
2. **Phân tích.** Tách nhu cầu, ngân sách, danh mục và thuộc tính thành điều kiện có kiểu dữ liệu.
   Có thể dùng LLM để trích xuất, sau đó backend kiểm tra cấu trúc và miền giá trị. Khi thiếu
   điều kiện quan trọng, phản hồi thể hiện rõ thông tin cần bổ sung.
3. **Truy xuất.** Mô-đun Sản phẩm dùng các bộ lọc có tham số với PostgreSQL và chỉ lấy sản phẩm
   công khai đang hoạt động. Đề xuất tìm theo từ khóa, danh mục, ngân sách và thuộc tính sẵn có
   cho MVP. Cơ sở dữ liệu và quyền truy vấn do backend kiểm soát. LLM nhận tập ứng viên giới hạn
   gồm ID và trường cần tư vấn.
4. **Tổng hợp.** Gọi API LLM qua server để tổng hợp câu trả lời tiếng Việt từ tập đã truy xuất.
   Yêu cầu đầu ra có cấu trúc, gồm ID và lý do gợi ý. Coi câu hỏi và chuỗi văn bản từ danh mục
   là dữ liệu. Ứng dụng giữ quyền quyết định công cụ, truy vấn và dữ liệu cung cấp cho LLM.
5. **Xác minh.** Backend đối chiếu ID với tập truy xuất và kiểm tra lại trạng thái hiển thị.
   Đối chiếu giá, tồn kho, thuộc tính và liên kết với dữ liệu hệ thống. Thẻ sản phẩm lấy giá
   trị từ backend. Diễn đạt không xác minh được bị loại hoặc thay bằng phản hồi có căn cứ.
6. **Không có kết quả hoặc lỗi.** Trả trạng thái không tìm thấy khi tập hợp lệ rỗng. Khi LLM lỗi,
   hết hạn mức hoặc trả dữ liệu sai cấu trúc, báo lỗi có thể thử lại hoặc chỉ trả dữ liệu đã xác minh
   nếu phương án phản hồi dự phòng được duyệt. Tách lượt tư vấn P0 khỏi lưu lịch sử `FR-035` P1.

Bảo vệ khóa LLM và chỉ gửi câu hỏi cùng dữ liệu danh mục tối thiểu cần dùng. Không đính kèm
địa chỉ, token, dữ liệu giỏ hoặc đơn cá nhân. Đo ít nhất 30 truy vấn, ghi tỷ lệ ID hợp lệ,
thông tin sai và trường hợp không có kết quả. Yêu cầu 100% ID gợi ý thuộc tập truy xuất theo
`UC-12`. Đo thêm độ trễ, lỗi hạn mức và lượng token để đối chiếu chi phí demo.

## 10. Cấu trúc Monorepo đề xuất

```text
smartshop-ai/
├── apps/
│   ├── web/
│   └── mobile/
├── packages/
│   └── contracts/
├── supabase/
│   ├── functions/
│   └── migrations/
├── docs/
├── .specify/
├── .agents/
└── specs/
```

| Ranh giới | Nội dung |
| --- | --- |
| `apps/web` | Giao diện Next.js và lớp phiên Web. Mã SSR, cookie và bộ chuyển tiếp API chỉ chạy ở phần server của ứng dụng Web. |
| `apps/mobile` | Màn hình Expo, lưu phiên an toàn trên thiết bị, chọn và phát media, adapter gọi API. |
| `packages/contracts` | Kiểu dữ liệu, hợp đồng yêu cầu và phản hồi công khai, xác thực định dạng đầu vào an toàn để chia sẻ. Backend tiếp tục xác thực lại dữ liệu, quyền và quy tắc nghiệp vụ. |
| `supabase/functions` | Backend TypeScript và các mô-đun nghiệp vụ dùng chung giữa trình xử lý Edge. Adapter PostgreSQL, Storage, AI và mã đặc quyền chỉ chạy phía server. |
| `supabase/migrations` | Vị trí dự kiến cho schema, ràng buộc, RLS và hàm giao dịch sau bước thiết kế dữ liệu. |
| `docs`, `.specify`, `.agents`, `specs` | Tài liệu và quyết định, cấu hình/workflow Spec Kit, kỹ năng, và đặc tả khi được yêu cầu. |

Các client chỉ nhập hợp đồng công khai. Kiểm tra ranh giới phụ thuộc để gói dựng client không chứa
adapter đặc quyền, thông tin kết nối PostgreSQL, khóa LLM hoặc kiểu dữ liệu nội bộ nhạy cảm.

## 11. Đánh giá kiến trúc, rủi ro và phương án giảm thiểu

### 11.1. Ưu điểm, hạn chế và khả năng mở rộng

Backend dùng chung giúp đồng nhất nghiệp vụ, giữ truy vết với SRS và giảm số thành phần nhóm phải
vận hành. PostgreSQL xử lý giao dịch trong một nơi, còn Storage giảm tải việc truyền tệp cho API.
Kiến trúc có chung vòng phát hành và một cơ sở dữ liệu, nên lỗi ở truy vấn tốn tài nguyên hoặc cạn
kết nối có thể ảnh hưởng nhiều mô-đun. Hạ tầng Auth, Storage và Edge cũng phụ thuộc nhà cung cấp.

Ưu tiên phân trang danh mục và luồng video, lập chỉ mục theo dữ liệu truy vấn ở bước thiết kế,
giới hạn kích thước phản hồi và dùng kết nối phù hợp với serverless. Đo số liệu trước khi quyết
định tăng tài nguyên hoặc tách riêng xử lý video hoặc AI. Giữ adapter của các dịch vụ ngoài trong
mô-đun tương ứng để thay đổi có giới hạn. Chỉ cân nhắc tách mô-đun thành dịch vụ riêng khi có
chỉ số tải, độ trễ hoặc rủi ro vận hành đủ rõ.

### 11.2. Rủi ro và chi phí demo

| Rủi ro | Tác động | Cách giảm thiểu và dấu hiệu kiểm chứng |
| --- | --- | --- |
| Vượt quyền hoặc rò thông tin | Lộ tài nguyên giữa tài khoản, cửa hàng hoặc từ danh sách Admin. | Kiểm tra quyền tại backend và RLS, thu hẹp grants, loại trường nhạy cảm, kiểm thử gọi chéo với Guest và từng vai trò. |
| Lộ khóa server hoặc token | Vượt RLS hoặc phát sinh chi phí ngoài kiểm soát. | Tách kho bí mật theo môi trường, hạn chế tác vụ đặc quyền, lọc log và kiểm tra gói dựng client. Chuẩn bị thay khóa khi lộ. |
| Mua quá tồn hoặc hoàn kho lặp | Sai đơn và tồn kho. | Giao dịch, khóa hàng, điều kiện chuyển trạng thái và các ca tranh chấp, timeout, hoàn tác, gửi lại trong SRS. |
| Tệp video sai định dạng, tốn egress hoặc link cũ còn dùng | Lỗi phát, vượt hạn mức hoặc độ trễ trong kiểm duyệt. | Kiểm thử upload lỗi, xác minh tệp, quyền phát và thời điểm gỡ khỏi luồng. Theo dõi cache, P95 khởi phát, dung lượng và egress. |
| LLM trả dữ liệu sai, lỗi hạn mức hoặc quá chậm | Gợi ý sai hoặc gián đoạn demo. | Xác minh đầu ra, giữ tập truy xuất tối thiểu, giới hạn thời gian và token, có trạng thái thử lại, đánh giá ít nhất 30 truy vấn. |
| Email xác thực không đến | Luồng đăng ký hoặc khôi phục mật khẩu P0 không nghiệm thu được. | Chuẩn bị môi trường thư kiểm thử hoặc SMTP phù hợp và thử liên kết Web, Android trước demo. Dịch vụ email tích hợp của Supabase có giới hạn địa chỉ và tần suất. [SMTP trong Supabase Auth](https://supabase.com/docs/guides/auth/auth-smtp) |
| Dự án Free tạm dừng hoặc dữ liệu demo thất lạc | Không sẵn sàng lúc trình bày. | Kiểm tra dự án trước demo, chuẩn bị bản sao lưu và dữ liệu mẫu, thử khôi phục ít nhất một lần theo `NFR-015`. [Điều kiện tạm dừng dự án Free](https://supabase.com/kb/faqs/platform/free-project-pausing) |
| Thiếu thiết bị hoặc khác biệt trình phát | Không có bằng chứng tương thích. | Chốt danh sách môi trường nghiệm thu, lưu bản dựng, thiết bị và kết quả từng luồng. |

Ví dụ ước tính theo dữ liệu mẫu `D-007`. Nếu 15 video trung bình 20 MB, cần khoảng 300 MB
chỉ cho video. 250 lượt tải đủ một video cỡ 20 MB tương đương khoảng 5 GB dữ liệu truyền,
trước khi tính ảnh, tải trước, tua hoặc lưu lượng từ Auth, API và database. Đo riêng egress có
cache và không cache theo hạn mức tổ chức. Dùng dữ liệu đo để chốt mức tải trước và dung lượng
mẫu. Tổng chi phí demo gồm gói Supabase, nơi chạy Web nếu tính phí, dịch vụ email nếu cần
và chi phí token LLM. Dịch vụ xử lý video chỉ tính thêm khi được nhóm chọn. Chưa dự toán giá
LLM theo đơn vị vì nhà cung cấp và mô hình còn mở.
[Giá và hạn mức Supabase](https://supabase.com/pricing) ·
[Đo và tính phí egress](https://supabase.com/docs/guides/platform/manage-your-usage/egress)

### 11.3. Khả năng kiểm thử

- **Web và Android.** Dùng cùng dữ liệu mẫu và hợp đồng API. Bao phủ các luồng P0 theo phân bổ
  ở mục 1. Kiểm tra giao diện Web và thao tác mobile ở ba kích thước màn hình. Ghi phiên bản,
  thiết bị hoặc trình duyệt, kết quả và bằng chứng.
- **iOS.** Thử dựng và kiểm thử nhanh khi có môi trường Expo hoặc thiết bị phù hợp. Ghi từng
  luồng đã chạy, đặc biệt xử lý phiên, deep link khôi phục, tải/phát video và mở chi tiết sản phẩm.
  Ghi **Chưa kiểm chứng** cho luồng chưa chạy.
- **Backend và dữ liệu.** Kiểm tra quyền của mọi endpoint P0 theo `NFR-004`. Kiểm tra độc lập
  chính sách RLS, trường Admin được trả, giao dịch tranh chấp, và lỗi/khôi phục. Đo P95 API GET
  danh sách hoặc chi tiết dưới 1 giây theo `NFR-002`, loại trừ mạng client và ghi tải thử, cấu hình,
  quy mô dữ liệu. Đo riêng P95 khởi phát video theo `NFR-003`.
- **Bằng chứng.** Mỗi FR P0 phải có tiêu chí nghiệm thu, ca kiểm thử và bằng chứng theo nền tảng
  đã chạy. Ghi trạng thái đạt, không đạt hoặc chưa kiểm chứng. Theo dõi tỷ lệ đạt kiểm thử
  quyền, lỗi API, độ trễ, tải video lỗi, tồn kho và tỷ lệ ID AI hợp lệ. Dữ liệu đo và dữ liệu
  mẫu demo không chứa bí mật hoặc dữ liệu cá nhân thật cần bảo vệ.

## 12. Ma trận truy vết yêu cầu

Các nhóm tham chiếu dưới đây liên kết quyết định kiến trúc với mã yêu cầu và bằng chứng dự kiến.
Các ca kiểm thử chi tiết nằm trong mục 9 của SRS 1.1.
[Ma trận kiểm thử SRS 1.1](../SRS-SmartShop-AI-v1.1.md#9-ma-trận-truy-vết-và-kiểm-thử)

| Phạm vi | FR | NFR | UC, BR | Kiến trúc và bằng chứng kiểm chứng dự kiến |
| --- | --- | --- | --- | --- |
| Phiên và quyền | FR-001, FR-002, FR-003, FR-004, FR-005 | NFR-004, NFR-005, NFR-008, NFR-014 | UC-01 | Mục 5–6. Kiểm tra mật khẩu, liên kết khôi phục, hồ sơ chủ tài khoản, ba kết quả đăng xuất và quyền của Guest. Đối chiếu TC-AUTH-01 đến TC-AUTH-08. |
| Cấp quyền Seller | FR-006, FR-007 | NFR-004, NFR-012 | UC-02 · BR-001, BR-011 | Mục 4–6. Kiểm tra yêu cầu chờ duyệt, quyết định Admin, quyền Seller, một cửa hàng và nhật ký. TC-ADMIN-02. |
| Cửa hàng và danh mục | FR-008, FR-009, FR-010, FR-011, FR-012, FR-013 | NFR-002, NFR-004 | UC-03, UC-04 · BR-002, BR-007, BR-010 | Mục 4–6. Kiểm tra tìm, lọc, phân trang, sản phẩm bị ẩn, quyền sở hữu và cập nhật kho. TC-PROD-01, TC-AUTH-06. |
| Giỏ, checkout và thanh toán mô phỏng | FR-014, FR-015, FR-016, FR-017, FR-021 | NFR-004, NFR-006, NFR-008, NFR-014 | UC-05, UC-06 · BR-003, BR-004, BR-005, BR-007, BR-008, BR-009 | Mục 7. Kiểm tra lựa chọn một phần giỏ, nguyên tử, tranh chấp, gửi lại, snapshot và bảo vệ địa chỉ. TC-ORDER-01, TC-ORDER-02, TC-ORDER-03, TC-ORDER-05, TC-ORDER-06, TC-ORDER-07, TC-ORDER-08. |
| Lịch sử, xử lý và hủy | FR-018, FR-019, FR-020 | NFR-004, NFR-006, NFR-014 | UC-07, UC-08 · BR-002, BR-005, BR-006 | Mục 6–7. Kiểm tra chủ đơn và cửa hàng, chuyển trạng thái, xác nhận cạnh tranh với hủy và hoàn tồn kho đúng một lần. TC-AUTH-07, TC-ORDER-04. |
| Video ngắn | FR-022, FR-023, FR-024, FR-025, FR-026, FR-027 | NFR-003, NFR-004, NFR-013 | UC-09, UC-10 · BR-002, BR-007, BR-010 | Mục 5, 6 và 8. Kiểm tra loại tệp, thời lượng, sở hữu, phát video và liên kết sản phẩm. TC-VIDEO-01, TC-VIDEO-02, TC-ADMIN-01. |
| Tư vấn AI | FR-030, FR-031, FR-032, FR-033, FR-034 | NFR-005, NFR-007, NFR-008 | UC-12 · BR-007, BR-012 | Mục 9. Dùng tập kiểm thử tiếng Việt, báo tỷ lệ ID hợp lệ, sai thông tin và trường hợp rỗng. TC-AI-01, TC-AI-02. |
| Quản trị | FR-036, FR-037, FR-038 | NFR-004, NFR-012, NFR-014 | UC-14, UC-15 · BR-010 | Mục 4, 6 và 8. Kiểm tra người gọi Admin, phạm vi dữ liệu và nhật ký. TC-ADMIN-01, TC-ADMIN-02. |
| Nền tảng, khả năng bảo trì và phục hồi | Tất cả FR P0 có phân bổ nền tảng | NFR-001, NFR-008, NFR-009, NFR-010, NFR-011, NFR-015 | Các UC P0 được phân bổ | Mục 1, 10 và 11. Ghi theo môi trường chạy, rà hợp đồng dùng chung, khả năng tái lập demo và phục hồi. TC-PLAT-01, TC-PLAT-02. |
| P1 theo SRS | FR-028, FR-029, FR-035, FR-039 | NFR-004, NFR-014 | UC-11, UC-13, UC-15 | Mô-đun Video, AI và Quản trị chỉ ghi nhận đường mở rộng. Ưu tiên giữ nguyên theo SRS. |

## 13. Các quyết định cần nhóm xác nhận

| Quyết định | Phương án trình nhóm và căn cứ |
| --- | --- |
| Kiến trúc `D-001` và ranh giới Backend API | Xác nhận Modular Monolith TypeScript trên Supabase Edge Functions, Web Next.js, Expo mobile, PostgreSQL và Storage. Xác nhận phương án ở mục 2 và 6, kiểm chứng hai route Edge, kết nối qua pool và ngữ cảnh RLS. |
| Phiên, email và trường dữ liệu Admin | Chốt phạm vi thu hồi refresh token, thời hạn access token và nhu cầu kiểm tra thu hồi tức thời. Chọn cấu hình cookie, lưu phiên mobile, email khôi phục cho demo và danh sách trường Admin được đọc. |
| Đối chiếu checkout | Chốt cách nhận diện lựa chọn, đối chiếu thay đổi giá và giỏ lúc xác nhận, biểu diễn số tiền và xử lý dòng đã mua. Các dòng không được chọn giữ nguyên theo SRS. |
| Idempotency và khôi phục | Xác nhận hợp đồng ở mục 7 và API Design. Kiểm chứng khóa hàng, biên lưu kết quả và lần gửi lại khi kết quả commit chưa rõ. |
| Phương án media | Chốt định dạng, giới hạn `D-005`, cách xác minh duration/codec, chính sách link phát và cache khi ẩn, cùng ngưỡng số liệu để xem xét dịch vụ chuyên dụng. |
| AI và chi phí demo | Chọn nhà cung cấp và mô hình dựa trên tiếng Việt, giá, độ trễ và cách xử lý dữ liệu, chốt hạn mức và phương án lỗi. Thống nhất ngân sách, dữ liệu mẫu và số lượt phát thử. |
| Môi trường và bằng chứng | Chốt trình duyệt, thiết bị Android, môi trường iOS, quy mô và điều kiện mạng dùng để đo hiệu năng. Xác nhận người phụ trách thử khôi phục và ghi bằng chứng. |

Sau khi nhóm rà soát bản thiết kế, bước 2.2 có thể dùng các quyết định về quyền và giao dịch
để thiết kế mô hình dữ liệu, khóa ngoại, ràng buộc tồn kho, quyền RLS và ERD.
