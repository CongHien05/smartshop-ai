# SmartShop AI

Đồ án thương mại điện tử đa nền tảng tích hợp video ngắn bán hàng, trợ lý mua sắm Gemini và gợi ý sản phẩm (Recommendation). Người mua sử dụng Web hoặc Mobile; người bán quản lý gian hàng, sản phẩm, video và đơn hàng; quản trị viên duyệt hồ sơ Seller và kiểm duyệt nội dung trên Web.

**Phạm vi hiện tại:** bản Demo trên Supabase Hosted Test, không phải môi trường Production. Web chạy tại máy phát triển; Mobile trình diễn trên Android thật bằng Expo Go. Không bắt buộc build APK hoặc cài database cục bộ trước buổi bảo vệ.

## 1. Tính năng và phân quyền

| Vai trò | Chức năng chính |
| --- | --- |
| Guest | Xem danh mục, tìm kiếm, chi tiết sản phẩm, đánh giá công khai, video và sản phẩm liên kết. |
| Customer | Đăng ký, xác nhận email, đăng nhập, hồ sơ, địa chỉ, giỏ hàng, checkout COD, xem/hủy đơn theo quy tắc, đánh giá sản phẩm đã mua và nhận hàng, Gemini và Recommendation. |
| Seller | Đăng ký trở thành Seller, quản lý gian hàng, sản phẩm, ảnh, video, liên kết sản phẩm, đơn của gian hàng và chuyển trạng thái hợp lệ. |
| Admin | Quản trị trên Web: duyệt hồ sơ Seller, kiểm duyệt sản phẩm, video, đánh giá và xem các mục quản trị được cấp quyền. |

Quyền nghiệp vụ lấy từ backend, không lấy từ giá trị role do client tự khai báo. Seller chỉ quản lý tài nguyên thuộc gian hàng được cấp quyền. Đánh giá yêu cầu đơn đã giao chứa sản phẩm; đánh giá ẩn không được tính vào điểm công khai.

## 2. Kiến trúc và công nghệ

```mermaid
flowchart LR
    W["Web — Next.js"] --> B["Web BFF /api/v1"]
    M["Mobile — Expo / React Native"] --> E["Supabase Edge Functions"]
    B --> E
    W --> AU["Supabase Auth"]
    M --> AU
    E --> DB["PostgreSQL / RPC / RLS"]
    E --> ST["Private Storage"]
    E --> R["Redis"]
    E --> G["Gemini / Recommendation"]
    DB --> O["Order email outbox"]
    O --> X["Worker Resend (test có giới hạn)"]
```

- **Web:** Next.js 16, React 19, TypeScript, Tailwind CSS; BFF server-side, cookie phiên HttpOnly, kiểm tra Origin/CSRF.
- **Mobile:** Expo SDK 58, React Native 0.88, Expo Router, TypeScript, SecureStore.
- **Backend:** Supabase Auth, PostgreSQL, Edge Functions Deno, RPC và RLS; API public/private tách riêng, API private yêu cầu JWT. Redis hỗ trợ quota; Storage riêng tư sử dụng URL ký có thời hạn.
- **AI:** Gemini hỗ trợ hỏi đáp mua sắm; Recommendation trả gợi ý sản phẩm. Phần nghiên cứu ML nằm riêng trong `ml/`; không đồng nhất kết quả benchmark nghiên cứu với hiệu năng thực tế của hệ thống.
- **Email:** outbox tạo cùng giao dịch đơn hàng, worker Resend server-only; gửi thử thật đã đạt nhưng lịch gửi toàn cục vẫn OFF.

## 3. Cấu trúc repository

| Thư mục | Nội dung |
| --- | --- |
| [apps/web](apps/web/) | Web Customer, Seller và Admin |
| [apps/mobile](apps/mobile/) | Ứng dụng Mobile Customer, Seller |
| [supabase/functions](supabase/functions/) | Edge Functions và mã backend dùng chung |
| [supabase/migrations](supabase/migrations/) | Migration PostgreSQL (19 bản tại release candidate) |
| [supabase/workers/order-email](supabase/workers/order-email/) | Worker thông báo đơn hàng |
| [ml](ml/) | Nghiên cứu, benchmark và mã ML |
| [specs](specs/) | Đặc tả tính năng theo Spec Kit |
| [docs](docs/) | Tài liệu thiết kế, API và bàn giao |

Tài liệu này là hướng dẫn chạy bản Demo tích hợp. Không dùng hướng dẫn reset project mặc định trong các README mẫu của framework.

## 4. Hướng dẫn chạy project cho thành viên A (Windows)

### 4.1. Chuẩn bị

- Git và Node.js 22.x từ **22.13.0 trở lên** trong nhánh 22 (phù hợp engine của Expo/React Native đang ghim trong lockfile), npm đi kèm. Có thể kiểm tra bằng `git --version`, `node --version`, `npm --version`.
- Điện thoại Android có Expo Go hỗ trợ **Expo SDK 58**, kết nối cùng mạng Wi-Fi với máy tính. Xem [Expo Go](https://expo.dev/go) nếu bản cài đặt hiện tại không tương thích.
- Nhận từ Lead: URL Supabase Hosted Test, **publishable key** công khai của đúng project và thông tin đăng nhập Seller được phân công. Mật khẩu trao đổi riêng, không ghi vào repository.
- Không cần Supabase CLI, Docker, Java, Android Studio hoặc khóa nhà cung cấp AI/email chỉ để chạy giao diện kết nối backend đã triển khai.

### 4.2. Lấy mã nguồn

Sau khi Lead thông báo PR release đã merge vào `main`:

```powershell
git clone https://github.com/CongHien05/smartshop-ai.git
cd smartshop-ai
```

Nếu đã clone từ trước, vào thư mục repository, kiểm tra không có thay đổi chưa lưu rồi chạy:

```powershell
git status
git switch main
git pull --ff-only origin main
```

Nếu còn công việc chưa commit hoặc pull bị chặn, lưu công việc ở nhánh riêng và trao đổi với Lead; không `reset --hard`, không force push.

### 4.3. Cấu hình Supabase dùng chung

Hosted Test hiện tại: `https://fflaqgakytndxbmrhlkt.supabase.co`. Web và Mobile phải dùng cùng URL và publishable key của project này thì sẽ đọc được chung dữ liệu Demo và các thay đổi của Seller.

Tạo hai tệp cấu hình cục bộ dưới đây. Thay giá trị `<PUBLISHABLE_KEY_TU_LEAD>` bằng publishable key thực tế do Lead cấp. Không giữ dấu ngoặc nhọn và không dùng service-role key.

**Web — `apps/web/.env.local`:**

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://fflaqgakytndxbmrhlkt.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<PUBLISHABLE_KEY_TU_LEAD>
```

**Mobile — `apps/mobile/.env.local`:**

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://fflaqgakytndxbmrhlkt.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<PUBLISHABLE_KEY_TU_LEAD>
```

Có thể tạo/chỉnh sửa tệp bằng VS Code hoặc Notepad. Kiểm tra tên tệp không bị thêm đuôi `.txt`. Các tệp môi trường thực tế được bỏ qua bởi Git; không ép thêm chúng vào commit.

**Không** đưa DB password/DSN, Supabase service_role hoặc secret key, Redis token, Gemini/Resend API key, vault DPAPI hoặc mật khẩu Demo vào biến `NEXT_PUBLIC_*`/`EXPO_PUBLIC_*`, repository hoặc ảnh hướng dẫn. Member A không cần quyền quản trị database, không chạy migration/seed lại, không đổi Storage policy hoặc Auth settings.

### 4.4. Chạy Web

Trong PowerShell tại thư mục gốc repo:

```powershell
cd apps/web
npm ci
npm run dev
```

Mở [http://localhost:3000](http://localhost:3000) bằng trình duyệt trên máy tính. Cổng 3000 là origin Web đã nghiệm thu; không tự chuyển sang origin khác mà chưa kiểm tra CORS/Auth.

Một số trang chính: [sản phẩm](/apps/web/src/app/san-pham), tài khoản, đơn hàng, Seller và Admin. Trên ứng dụng đang chạy, các đường dẫn quản lý là `/seller`, `/seller/san-pham`, `/seller/video`, `/seller/don-hang` và `/admin` (yêu cầu vai trò tương ứng).

### 4.5. Chạy Mobile trên Android thật

Mở PowerShell **khác**, tại thư mục gốc repo:

```powershell
cd apps/mobile
npm ci
npx expo start --lan
```

1. Điện thoại và máy tính cùng Wi-Fi, giữ Metro đang chạy.
2. Mở Expo Go, quét QR hiển thị trong terminal hoặc mở địa chỉ `exp://...` hiện tại do Metro cung cấp.
3. Chờ tải bundle, đăng nhập Buyer hoặc Seller rồi sử dụng ứng dụng.
4. Nếu sửa `.env.local`, dừng Metro (Ctrl+C) rồi khởi động lại. Nếu cần xóa cache Metro, dùng `npx expo start --lan --clear`.

Mobile gọi trực tiếp Edge Functions của Supabase, **không phụ thuộc Web localhost:3000**. Không cần chạy Web song song nếu chỉ demo Mobile. Expo Go cần Metro và Internet để tải dữ liệu backend; không phải bản APK độc lập.

## 5. Tài khoản Demo và bổ sung dữ liệu

Dữ liệu chung đã được seed và giữ lại: 3 shop, 6 danh mục, 30 sản phẩm có ảnh, 6 video, đơn COD và đánh giá mẫu. Số lượng có thể thay đổi khi nhóm bổ sung dữ liệu hoặc thực hiện demo.

| Vai trò | Email Demo |
| --- | --- |
| Admin | `admin@demo.test` |
| Seller 1 | `seller1@demo.test` |
| Seller 2 | `seller2@demo.test` |
| Seller 3 | `seller3@demo.test` |
| Buyer | Tự đăng ký bằng email thật có thể nhận thư xác nhận |

Mật khẩu các tài khoản Demo do Lead bàn giao qua kênh riêng. Member A chỉ sử dụng tài khoản Seller được phân công; không cần mật khẩu Admin. Các địa chỉ `demo.test` là fixture Test đã xác nhận, không phải hộp thư thật.

**Quy trình thành viên A thêm dữ liệu (khuyến nghị dùng Seller Web để quản lý nội dung):**

1. Mở Web, đăng nhập Seller được cấp và vào trang quản lý gian hàng.
2. Vào quản lý sản phẩm; tạo sản phẩm với tên/mô tả tiếng Việt, danh mục, giá VNĐ, tồn kho và ảnh JPEG/PNG có quyền sử dụng. Lưu và xác minh sản phẩm hiển thị đúng trạng thái.
3. Vào quản lý video; chọn MP4 tương thích (H.264, tối đa 60 giây, giới hạn upload 50 MB), tải lên, liên kết sản phẩm của chính gian hàng và xuất bản. Chờ upload/finalize hoàn tất rồi kiểm tra phát từ feed.
4. Mở Web/Mobile bằng Guest hoặc Buyer, làm mới danh sách, kiểm tra ảnh, giá, tồn kho, video và liên kết sản phẩm. Tài nguyên ký có hạn sử dụng; không lưu URL tạm thời làm URL vĩnh viễn.
5. Chỉ thêm/chỉnh nội dung của shop được phân công; không xóa fixture, đơn mẫu hay nội dung shop khác. Không tải dữ liệu cá nhân hoặc media không có quyền sử dụng. Không tăng quota bằng cách thay đổi security policy.

Thay đổi dữ liệu qua giao diện sẽ lưu trên database Hosted Test chung; **không cần commit Git khi chỉ thêm sản phẩm/video**. Khi Lead đang bảo trì hoặc đang kiểm thử ghi, không tạo dữ liệu mới cho đến khi có thông báo mở lại.

## 6. Kịch bản trình diễn

- Guest: mở trang chủ, tìm kiếm sản phẩm, chi tiết, đánh giá và video liên kết.
- Buyer: đăng nhập, thêm sản phẩm còn tồn kho vào giỏ, đặt hàng COD, xem đơn.
- Seller: mở đơn thuộc shop, xác nhận → giao hàng → hoàn tất giao theo hành vi được hỗ trợ. Buyer thấy trạng thái cập nhật và có thể đánh giá từ đơn đã giao.
- Admin Web: trình diễn duyệt Seller/kiểm duyệt trên tài nguyên Demo được Lead chọn; không sửa quyền tài khoản khác.
- AI: hỏi Gemini một sản phẩm cụ thể và ngân sách, chọn sản phẩm có trong danh mục; kiểm tra Recommendation. Tránh câu hỏi nhiều lựa chọn trong một lượt vì parser hiện còn giới hạn.
- Email: dùng bằng chứng nhận email thật đã lưu; không bật lịch gửi toàn bộ chỉ để demo. COD là luồng đặt đơn, không phải thanh toán trực tuyến.

## 7. Phối hợp Git và kiểm tra nhanh

Nếu Member A thay đổi mã nguồn (không phải dữ liệu Hosted), cập nhật main trước rồi tạo nhánh riêng:

```powershell
git switch main
git pull --ff-only origin main
git switch -c feat/member-a-ui-polish
# Sau khi sửa và kiểm tra đúng phạm vi:
git add <duong-dan-tep-da-sua>
git commit -m "feat: improve demo UI"
git push -u origin feat/member-a-ui-polish
```

Mở Pull Request vào `main` và để Lead duyệt. Không push trực tiếp lên main, không tự sửa schema/API/RBAC, không push file dotenv thực tế, node_modules, bundle hay credential. Giữ feature freeze; chỉ sửa lỗi ảnh hưởng trình diễn hoặc nội dung được duyệt.

Các kiểm tra có sẵn (chạy trong thư mục app tương ứng, sau khi cài dependencies):

```powershell
npm run lint
npx tsc --noEmit
```

Riêng Web có `npm run build`. Không chạy reset-project, prebuild/native Gradle hoặc migration chỉ để kiểm tra giao diện. Repository chưa có GitHub Actions CI tại thời điểm release candidate; kết quả nghiệm thu cục bộ và Hosted được ghi trong tài liệu bàn giao.

## 8. Xử lý sự cố nhanh

| Hiện tượng | Cách kiểm tra |
| --- | --- |
| Không có sản phẩm / lỗi kết nối | Kiểm tra URL và publishable key trùng Hosted Test; khởi động lại dev server sau khi đổi env. |
| Expo Go không tải QR | Kiểm tra SDK 58, Wi-Fi cùng mạng, firewall/Metro, dùng địa chỉ QR hiện tại; không dùng địa chỉ IP cũ của máy Lead. |
| Xác nhận email Mobile mở localhost | Với Expo Go, callback tự động có giới hạn. Sau khi xác nhận email, quay lại app và đăng nhập thủ công; không tắt xác minh email. |
| Seller không thấy đơn hoặc sản phẩm của shop khác | Đây có thể là RBAC đúng thiết kế. Kiểm tra đang đăng nhập đúng Seller. |
| Không được đánh giá | Cần đơn đã giao có sản phẩm; mỗi Buyer chỉ đánh giá một lần cho sản phẩm. |
| Không nhận email đơn hàng | Scheduler toàn cục OFF; email thật chỉ đã kiểm thử trong phạm vi sender Resend và inbox được duyệt. Không phải lỗi checkout. |
| Câu hỏi Gemini không có kết quả | Dùng câu hỏi một sản phẩm, kiểm tra hàng tồn và ngân sách; không giả định mọi câu hỏi đều có ứng viên. |

## 9. Trạng thái release và giới hạn

Theo [bằng chứng Sprint 19B](docs/plans/SPRINT-19B-RELEASE-NOTES.md):

- Hosted Test áp 19/19 migration; public Edge v2 và private Edge v3 hoạt động. Auth/RBAC, Web E2E và luồng Android trên thiết bị thật bằng Expo Go đã được nghiệm thu. Mobile phát 6/6 video trong lượt kiểm thử.
- Sửa lỗi tên hiển thị: tên đăng ký được khởi tạo khi hồ sơ chưa có tên và giữ nguyên sau đăng nhập lại; không ghi đè tên đã chỉnh hoặc cấp role từ metadata.
- Đã nhận một email đơn hàng thật từ Resend trong lượt E2E có giới hạn. Chế độ gửi toàn bộ khách hàng chưa bật; cần sender/domain đã xác minh, phê duyệt lịch worker và phương án xử lý event lịch sử trước khi bật.
- Gemini Hosted đã được thử; Android đã chứng minh đường trả phản hồi, nhưng tiêu chí Karatsu dưới 35.000 VNĐ trên Android còn **NOT VERIFIED**. Frame2Shop gated OFF.
- APK/native callback chính thức hoãn; phương án bảo vệ là Web và Expo Go. TUS resume ở offset khác 0 chưa được xác minh.
- Khôi phục backup T011 **NOT VERIFIED** theo miễn trừ chỉ dành cho Hosted Test. Không coi bản Demo là release Production.

### Tài liệu tham chiếu

- [API Design v1.0](docs/api/API-DESIGN-v1.0.md)
- [Release notes Sprint 19B](docs/plans/SPRINT-19B-RELEASE-NOTES.md)
- [Backend state](docs/plans/BACKEND-STATE.md)
- [Agent handoff](docs/plans/AGENT-HANDOFF.md)
- [ML research](ml/README.md)
