<div align="center">

![SmartShop AI — Cross-platform commerce, video shopping and AI assistance](docs/assets/readme-hero.svg)

**Thương mại điện tử đa nền tảng · Video bán hàng · Trợ lý mua sắm AI**

[![Next.js 16](https://img.shields.io/badge/Next.js-16-111827?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![Expo SDK 58](https://img.shields.io/badge/Expo-SDK%2058-1B1F23?style=flat-square&logo=expo&logoColor=white)](https://expo.dev/)
[![React Native](https://img.shields.io/badge/React%20Native-0.88-087EA4?style=flat-square&logo=react&logoColor=white)](https://reactnative.dev/)
[![Supabase](https://img.shields.io/badge/Supabase-Hosted%20Test-3ECF8E?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

[Quick start](#quick-start) · [Tính năng](#features) · [Kiến trúc](#architecture) · [Demo](#demo) · [Hướng dẫn nhóm](#contributing) · [Trạng thái](#release-status)

</div>

---

## Overview

**SmartShop AI** là đồ án xây dựng nền tảng mua sắm trên Web và Mobile kết hợp danh mục thương mại điện tử, video ngắn liên kết sản phẩm, trợ lý Gemini và Recommendation. Buyer, Seller và Admin sử dụng chung một backend trên Supabase; dữ liệu và quyền truy cập được quản lý tập trung.

| 🛍️ Commerce | 🎬 Video shopping | ✨ AI assistance |
| :--- | :--- | :--- |
| Tìm kiếm, giỏ hàng, COD, trạng thái đơn, đánh giá. | Xem video bán hàng, mở sản phẩm liên kết, quản lý nội dung Seller. | Hỏi Gemini theo ngân sách, nhận gợi ý sản phẩm từ Recommendation. |

> [!NOTE]
> Bản hiện tại là **Demo Release** trên Hosted Test, đã nghiệm thu Web và Android thật bằng Expo Go. Không cần build APK hoặc dựng lại database để thành viên A chạy và bổ sung dữ liệu.

## Quick start

### 01 · Chuẩn bị

| Yêu cầu | Chi tiết |
| --- | --- |
| Git và Node.js | Node.js **22.x từ 22.13.0 trở lên** trong nhánh 22, npm đi kèm; phù hợp engine đã ghim trong lockfile. |
| Web | Trình duyệt, PowerShell hoặc terminal, VS Code nếu cần. |
| Android | Expo Go tương thích **SDK 58**, điện thoại và máy tính cùng Wi-Fi. [Kiểm tra phiên bản Expo Go](https://expo.dev/go). |
| Cấu hình | Nhận publishable key của Hosted Test và tài khoản Seller được phân công từ Lead. |

Kiểm tra công cụ:

```powershell
git --version
node --version
npm --version
```

### 02 · Lấy mã nguồn

Clone lần đầu:

```powershell
git clone https://github.com/CongHien05/smartshop-ai.git
cd smartshop-ai
```

Nếu đã có repository, sau khi lưu các thay đổi đang làm:

```powershell
git status
git switch main
git pull --ff-only origin main
```

Không dùng force pull/reset để ghi đè phần việc chưa commit.

### 03 · Kết nối Supabase chung

Tạo hai tệp môi trường cục bộ với **cùng** Supabase URL và publishable key. Thay placeholder bằng khóa công khai chính xác từ Lead; không thêm dấu ngoặc nhọn vào giá trị thật. 

| Web — ứng dụng Next.js | Mobile — ứng dụng Expo |
| --- | --- |
| `apps/web/.env.local` | `apps/mobile/.env.local` |

**Web — `apps/web/.env.local`**

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://fflaqgakytndxbmrhlkt.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<PUBLISHABLE_KEY_TU_LEAD>
```

**Mobile — `apps/mobile/.env.local`**

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://fflaqgakytndxbmrhlkt.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<PUBLISHABLE_KEY_TU_LEAD>
```

> [!IMPORTANT]
> Các biến public chỉ chứa URL và publishable key. Tuyệt đối không đưa service-role key, DB password/DSN, Redis/Gemini/Resend secret, DPAPI vault hoặc mật khẩu Demo vào frontend/Git. Không cần chạy Supabase CLI, Docker, migration/seed hoặc sửa Auth/Storage policy để chạy giao diện. Các tệp dotenv thực tế đã bị Git ignore; đảm bảo editor không thêm đuôi `.txt`.

### 04 · ▶ Chạy Web

Mở terminal ở thư mục gốc repository:

```powershell
cd apps/web
npm ci
npm run dev
```

Truy cập **[http://localhost:3000](http://localhost:3000)** trên máy tính.

Các route quản lý hữu ích (phải có role tương ứng):

| Quản lý | Đường dẫn local |
| --- | --- |
| Dashboard Seller | [`/seller`](http://localhost:3000/seller) |
| Sản phẩm Seller | [`/seller/san-pham`](http://localhost:3000/seller/san-pham) |
| Video Seller | [`/seller/video`](http://localhost:3000/seller/video) |
| Đơn hàng Seller | [`/seller/don-hang`](http://localhost:3000/seller/don-hang) |
| Admin Web | [`/admin`](http://localhost:3000/admin) |

Giữ cổng 3000 là origin Web đã nghiệm thu, không tự đổi origin khi chưa kiểm tra CORS/Auth.

### 05 · ▶ Chạy Mobile Android

Mở **terminal thứ hai** tại thư mục gốc repository:

```powershell
cd apps/mobile
npm ci
npx expo start --lan
```

1. Mở Expo Go trên điện thoại Android.
2. Quét QR từ Metro, hoặc mở địa chỉ `exp://...` đang được Metro hiển thị.
3. Chờ giao diện SmartShop AI tải xong, đăng nhập và sử dụng app.
4. Giữ Metro hoạt động và điện thoại cùng Wi-Fi; cần Internet để gọi Hosted Test.

Mobile kết nối trực tiếp Edge Functions, **không cần Web localhost:3000 chạy song song**. Không cần SDK Android, Gradle, Java hoặc APK chỉ để chạy Expo Go.

<details>
<summary><b>Gặp sự cố khi khởi chạy?</b></summary>

| Hiện tượng | Xử lý |
| --- | --- |
| Không có dữ liệu / lỗi kết nối | Xác minh cả URL và publishable key, khởi động lại server sau khi đổi env. |
| QR không tải | Kiểm tra SDK 58, Wi-Fi, firewall và Metro; dùng QR/IP hiện tại của máy mình. |
| Cache Metro cũ | Thoát bằng Ctrl+C, chạy `npx expo start --lan --clear`. |
| Xác nhận email Mobile mở localhost | Expo Go còn giới hạn callback. Sau khi xác nhận email, quay lại app và login thủ công; **không tắt xác minh email**. |
| Seller không thấy dữ liệu shop khác | Kiểm tra đúng tài khoản Seller; cách ly gian hàng là RBAC đúng thiết kế. |
| Không thể đánh giá | Buyer cần đơn đã giao chứa sản phẩm và chưa đánh giá sản phẩm đó. |
| Không nhận email đơn | Scheduler toàn cục đang OFF. Gửi thử đã đạt, không đồng nghĩa gửi tự động cho mọi Buyer. |

</details>

## Features

| Vai trò | Các chức năng chính |
| --- | --- |
| 👤 **Guest** | Danh mục, tìm kiếm, chi tiết sản phẩm, đánh giá công khai, video và sản phẩm liên kết. |
| 🛒 **Customer** | Đăng ký/xác minh email, đăng nhập, hồ sơ/địa chỉ, giỏ hàng, checkout COD, đơn hàng, đánh giá, Gemini và Recommendation. |
| 🏪 **Seller** | Hồ sơ đăng ký Seller, quản lý gian hàng, sản phẩm, ảnh/video, liên kết sản phẩm, theo dõi và chuyển trạng thái đơn của shop. |
| 🛡️ **Admin · Web** | Duyệt hồ sơ Seller, quản trị và kiểm duyệt sản phẩm, video, đánh giá trong phạm vi quyền. |

Phiên Web dùng cookie HttpOnly và kiểm tra Origin/CSRF; Mobile dùng SecureStore. Backend lấy role từ dữ liệu nghiệp vụ, không tin role do client tự khai báo. RPC/RLS cách ly người dùng và gian hàng.

## Architecture

```mermaid
flowchart LR
    W["Web<br/>Next.js 16"] --> B["Web BFF<br/>/api/v1"]
    M["Mobile<br/>Expo / React Native"] --> E["Supabase Edge<br/>Public | Private"]
    B --> E
    W --> AU["Supabase Auth"]
    M --> AU
    E --> DB[("PostgreSQL<br/>RPC + RLS")]
    E --> ST["Private Storage<br/>Signed URLs"]
    E --> R["Redis<br/>Quota"]
    E --> G["Gemini + Recommendation"]
    DB --> O["Email Outbox"]
    O -.-> X["Resend Worker<br/>scheduler OFF"]
```

| Layer | Stack / trách nhiệm |
| --- | --- |
| Web | Next.js 16 · React 19 · Tailwind CSS · TypeScript; BFF bảo vệ phiên. |
| Mobile | Expo SDK 58 · React Native 0.88 · Expo Router · Supabase Auth · SecureStore. |
| API | Deno Edge Functions public/private, JWT tại API private, hợp đồng API v1. |
| Data & media | Supabase PostgreSQL, RPC, RLS, Storage private, signed URLs, Redis quota. |
| AI | Gemini hỏi đáp mua sắm, Recommendation; nghiên cứu ML được tổ chức riêng. |
| Notification | Transactional outbox, lease/retry/idempotency, Resend worker server-only. |

<details>
<summary><b>📂 Cấu trúc mã nguồn và tài liệu thiết kế</b></summary>

```text
smartshop-ai/
├── apps/
│   ├── web/                  # Customer / Seller / Admin Web
│   └── mobile/               # Customer / Seller Mobile
├── supabase/
│   ├── functions/            # Edge API và gateway
│   ├── migrations/           # PostgreSQL schema / RPC / RLS
│   └── workers/order-email/  # Notification worker
├── ml/                       # Nghiên cứu và benchmark ML
├── specs/                    # Đặc tả theo Spec Kit
└── docs/                     # Thiết kế, API và handoff
```

- [API Design v1.0](docs/api/API-DESIGN-v1.0.md)
- [Backend State](docs/plans/BACKEND-STATE.md)
- [Agent Handoff](docs/plans/AGENT-HANDOFF.md)
- [Sprint 19B — Release Notes](docs/plans/SPRINT-19B-RELEASE-NOTES.md)
- [ML Research](ml/README.md)

Kết quả nghiên cứu ML không được đồng nhất với hiệu năng của Recommendation đang triển khai.

</details>

## Demo

### Bộ dữ liệu Demo đã chuẩn bị

<div align="center">

| 🏪 | 🏷️ | 📦 | 🎥 |
| :---: | :---: | :---: | :---: |
| **3 shop** | **6 danh mục** | **30 sản phẩm có ảnh** | **6 video** |

</div>

Bộ fixture còn có đơn COD và đánh giá hợp lệ. Số lượng hiển thị có thể thay đổi khi nhóm cập nhật Hosted Test qua giao diện.

### Tài khoản trình diễn

| Role | Tài khoản |
| --- | --- |
| Admin | `admin@demo.test` |
| Seller 1 | `seller1@demo.test` |
| Seller 2 | `seller2@demo.test` |
| Seller 3 | `seller3@demo.test` |
| Buyer | Tự đăng ký bằng email cá nhân có thể nhận thư xác nhận. |

Mật khẩu tài khoản Demo nhận từ Lead qua kênh riêng, không đưa vào README. Các địa chỉ `demo.test` là fixture đã xác nhận, không phải hộp thư thật. Member A chỉ cần tài khoản Seller được cấp.

### Kịch bản bảo vệ

1. **Discover:** Guest xem catalogue, mở sản phẩm, đánh giá và video liên kết.
2. **Shop:** Buyer đăng nhập, thêm sản phẩm còn tồn kho vào giỏ và checkout COD.
3. **Fulfill:** Seller xác nhận, giao và hoàn tất đơn theo luồng nghiệp vụ; Buyer theo dõi trạng thái, đánh giá sản phẩm đã giao.
4. **Moderate:** Admin Web duyệt và kiểm duyệt tài nguyên Demo được chỉ định.
5. **Assist:** hỏi Gemini một món cụ thể có trong danh mục với ngân sách phù hợp, mở Recommendation.
6. **Notify:** trình bày bằng chứng email đơn hàng thật đã nhận; không bật scheduler hoặc gửi lại các event cũ.

COD ở đây là luồng đặt hàng thanh toán khi nhận, không phải thanh toán trực tuyến.

## Contributing

### Hướng dẫn thành viên A bổ sung sản phẩm và video

Sau khi kéo `main` và chạy Web:

1. Đăng nhập Seller được phân công, mở [trang quản lý Seller](http://localhost:3000/seller).
2. Tạo sản phẩm: tên, mô tả tiếng Việt, danh mục, giá VNĐ, tồn kho, ảnh JPEG/PNG có quyền sử dụng.
3. Tạo video tại Seller → Video: dùng MP4 H.264, tối đa 60 giây và 50 MB, tải lên, liên kết sản phẩm chính shop và xuất bản.
4. Chờ upload/finalize thành công. Mở Guest hoặc Buyer trên Web/Mobile để đối chiếu ảnh, giá, tồn kho, video, liên kết.
5. Chỉ sửa dữ liệu shop được giao. Giữ nguyên đơn mẫu, fixture và nội dung của shop khác. Không tải dữ liệu cá nhân hoặc media không có quyền sử dụng.

> [!TIP]
> **Thêm sản phẩm/video qua giao diện không cần Git commit.** Web và Mobile sẽ đọc cùng database Hosted Test. Member A không cần quyền Admin, Supabase service role hay DB credentials.

### Nếu cần chỉnh mã nguồn

Sau khi feature freeze, chỉ sửa blocker Demo hoặc nội dung được Lead duyệt:

```powershell
git status
git switch main
git pull --ff-only origin main
git switch -c feat/member-a-ui-polish
# Chỉnh sửa đúng phạm vi, kiểm tra rồi stage những tệp liên quan
git add <duong-dan-tep-da-sua>
git commit -m "feat: improve demo UI"
git push -u origin feat/member-a-ui-polish
```

Mở PR → `main` để Lead duyệt. Không push trực tiếp main, không tự đổi API, schema, quyền hoặc Storage policy. Khi sửa tài liệu, quy trình branch/PR tương tự.

### Lệnh kiểm tra nhanh

Trong thư mục app tương ứng, sau khi cài dependencies:

```powershell
npm run lint
npx tsc --noEmit
```

Riêng Web: `npm run build`. Không chạy `reset-project`, prebuild/native Gradle hoặc migration chỉ để kiểm tra giao diện. Các README mẫu bên trong apps không phải hướng dẫn onboarding chuẩn; ưu tiên tài liệu này.

## Release status

| Hạng mục | Bằng chứng / giới hạn |
| --- | --- |
| ✅ Hosted Test | 19/19 migrations, public Edge v2 và private Edge v3, RLS/RBAC đã kiểm thử. |
| ✅ Web | Auth, catalogue, checkout COD, Seller/Admin, reviews, video và AI đã nghiệm thu. |
| ✅ Physical Android | Expo Go chạy trên thiết bị thật, luồng Customer/Seller, reviews, Recommendation và 6/6 video đã nghiệm thu. |
| ✅ Profile | Tên được lưu khi hồ sơ còn thiếu và giữ nguyên sau đăng nhập lại; không ghi đè tên đã sửa. Email account do Supabase Auth quản lý. |
| ✅ Email thử nghiệm | Một email đơn hàng thật đã được nhận; outbox/idempotency được kiểm thử. |
| ⚠️ Email toàn cục | Scheduler OFF, sender thử nghiệm giới hạn người nhận. Cần domain/sender xác minh và kế hoạch xử lý lịch sử để bật chính thức. |
| ⚠️ Gemini Android | Đã có đường trả phản hồi thật. Tiêu chí Karatsu dưới 35.000 VNĐ trên Android còn NOT VERIFIED. Parser nhiều lựa chọn có giới hạn. Frame2Shop gated OFF. |
| ⏳ APK / callback native | Hoãn; dùng Web + Expo Go để bảo vệ. |
| ⏳ Recovery / TUS | T011 recovery và TUS resume tại offset khác 0 chưa được xác minh. |
| ⏳ CI | Repository chưa có GitHub Actions CI; sử dụng bằng chứng kiểm thử cục bộ/Hosted. |

Chi tiết: [Sprint 19B release notes](docs/plans/SPRINT-19B-RELEASE-NOTES.md). Đây là phiên bản **Demo trên môi trường Test**, không tuyên bố đã sẵn sàng Production.

---

<div align="center">

**SmartShop AI** · Web, Mobile & AI-powered commerce

[Mở mã nguồn](https://github.com/CongHien05/smartshop-ai) · [Quick start](#quick-start) · [Bàn giao kỹ thuật](docs/plans/AGENT-HANDOFF.md)

</div>
