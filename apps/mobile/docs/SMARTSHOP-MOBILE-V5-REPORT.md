# SMARTSHOP AI V5 — BÁO CÁO KIẾN TRÚC & TRIỂN KHAI ỨNG DỤNG DI ĐỘNG NATIVE (EXPO)

**Nhánh triển khai:** `feat/mobile-smartshop-v5` · **Phạm vi:** `apps/mobile/` (Android-first, tương thích iOS)

---

## 1. Kiến trúc Mobile
Ứng dụng sử dụng **Expo SDK 58 + React Native 0.88 + TypeScript Strict + Expo Router** với 5 tab chính:
- `/(tabs)/index` (**Trang chủ**): Tìm kiếm, lọc danh mục, sắp xếp giá, lưới 2 cột, dải khám phá Video và Gợi ý AI.
- `/(tabs)/video` (**Khám phá**): Feed video dọc 9:16 toàn màn hình dùng `FlatList` + `expo-video`.
- `/(tabs)/ai` (**AI Shopping**): Tư vấn tìm sản phẩm, giải thích xếp hạng, opt-in quyền riêng tư và điều khiển **FairFeed**.
- `/(tabs)/cart` (**Giỏ hàng**): Giỏ hàng đa Seller, gom nhóm theo từng shop, kiểm tra ngân sách.
- `/(tabs)/account` (**Tài khoản**): Quản lý phiên (`expo-secure-store`), Đơn hàng, Kênh Người bán và các công cụ nghiên cứu.

Các màn hình Stack phụ trợ: `/product/[id]`, `/shop/[id]`, `/checkout`, `/orders`, `/orders/[id]`, `/account/addresses`, `/auth/login`, `/auth/register`, `/auth/forgot-password`, `/seller`, `/seller/apply`, `/research/trustlens`, `/research/compare`, `/research/intent-pilot`, `/research/budget`, `/research/ai-lab`.

---

## 2. Trạng thái triển khai thực tế
| Nhóm tính năng | Trạng thái | Ghi chú |
| --- | --- | --- |
| Navigation 5 Tab, Design Tokens, UI Kit | **Đã hoàn thành & Kiểm tra tĩnh** | React Native StyleSheet chuẩn, Obsidian & Studio Visuals, SafeArea |
| Storefront, Product Detail, Shop, Cart, Seller-scoped Checkout, Orders, Addresses | **Đã hoàn thành (Demo Mode)** | State trong `AppStoreProvider`, 1 Seller/1 đơn, thử `202 Retry`, `QUOTE_EXPIRED`, `INSUFFICIENT_STOCK` |
| Native Video Feed (`expo-video` + `FlatList` paging) | **Đã hoàn thành (Demo MP4)** | Cần kiểm tra thực tế trên Emulator/Thiết bị Android |
| Product Bottom Sheet & Mua hàng từ Video | **Đã hoàn thành (Demo)** | Chọn số lượng, thêm giỏ, mở chi tiết |
| TrustLens & TrustLens Evidence Hub (`/research/trustlens`) | **Đã hoàn thành (Verified Demo Fixtures)** | Phân biệt 4 trạng thái & nguồn, radar minh bạch Shop, tua đúng giây video |
| FairFeed, Smart Compare Matrix, IntentPilot Combo, Budget Guardian, AI Lab | **Đã hoàn thành (Deterministic Demo)** | Không hardcode kết quả |
| Seller Mobile (`seller/index`) & Đăng ký Seller (`seller/apply`) | **Đã hoàn thành (Demo)** | Sửa SP, chỉnh tồn kho, tạo nháp, gắn SP vào video; upload video thực chờ Backend Storage |
| Ask This Moment (Demo grounded) & Frame2Shop | **Demo dựa trên chú thích / Đề xuất tương lai** | `Ask This Moment` trả lời chỉ từ chú thích có sẵn; Frame2Shop chờ Backend multimodal |

---

## 3. Thiết kế phát Video Native
- Sử dụng `FlatList` cấu hình `pagingEnabled`, `snapToInterval={containerHeight}`, `windowSize={3}`, `maxToRenderPerBatch={2}`, `initialNumToRender={1}`, `removeClippedSubviews` để tối ưu RAM trên máy Android tầm trung.
- Mỗi item dùng `useVideoPlayer` + `VideoView` từ `expo-video`.
- Điều kiện phát duy nhất (`isActive`): `index === activeIndex && isScreenFocused && appStateActive` (`useIsFocused` + `AppState`). Khi cuộn video khác, đổi tab hoặc thu nhỏ app, video lập tức `pause()`.
- Hỗ trợ tua chính xác (`player.currentTime = timestampSeconds`) khi người dùng chọn mốc **TrustLens** hoặc mở deep-link `?v=<id>&t=<giây>`.

---

## 4. Thiết kế AI Gợi ý, FairFeed & Quyền riêng tư
- Theo dõi hành vi mặc định **TẮT** (`consentGranted = false`). Chỉ ghi tín hiệu xem/thích/click trong bộ nhớ phiên khi người dùng bật công tắc đồng ý; có nút xóa tín hiệu bất kỳ lúc nào.
- Thuật toán xếp hạng heuristic tất định kết hợp 5 trọng số điều chỉnh được từ **FairFeed** (`personalRelevance`, `priceSuitability`, `discoveryDiversity`, `evidenceQuality`, `repetitionAvoidance`).
- Mọi sản phẩm đều có danh sách đóng góp điểm cụ thể (`contributions`) và thông tin còn thiếu (`missingInfo`).

---

## 5. Thiết kế TrustLens & Hướng Multimodal tương lai
- `TrustLensClaim` gán nguồn (`seller_claim`, `visual_demo`, `catalog_spec`, `ai_interpretation`) và trạng thái (`supported`, `contradicted`, `insufficient`, `not_evaluated`).
- **Ask This Moment & Frame2Shop:** Đề xuất chạy qua hàng đợi xử lý video bất đồng bộ phía Backend (ASR/OCR/Embeddings) sau khi upload hoàn tất; không chạy mô hình nặng đồng bộ trên điện thoại khi chưa đo hiệu năng.

---

## 6. Bản đồ tích hợp API (`API-DESIGN-v1.0.md`)
Khác với Next.js Web gọi `/api/v1/*` proxy, Expo Mobile sẽ gọi trực tiếp tới Supabase Edge Functions khi bật Real Mode (`EXPO_PUBLIC_SUPABASE_URL` + `EXPO_PUBLIC_SUPABASE_ANON_KEY`):
- Công khai (`api-v1-public`): `GET /products`, `GET /products/{id}`, `GET /shops/{id}`, `GET /videos/feed`, `GET /videos/{id}/playback`, `GET /videos/{id}/products`.
- Xác thực (`api-v1-private` kèm Bearer JWT từ Supabase Auth SDK lưu qua `expo-secure-store`): `GET/PUT /cart`, `POST /checkout/quote`, `POST /checkout` (kèm `Idempotency-Key`), `GET /orders`, `PATCH /orders/{id}/cancel`, `POST /ai/chat`, và các route `/seller/*`.

---

## 7. Hướng dẫn kiểm tra trên Android & Build APK (EAS)
1. **Kiểm tra tĩnh trên máy dev (Windows, cache ổ D):**
   ```powershell
   $env:npm_config_cache = "D:\dev-cache\npm"
   cd d:\dongve\smartshop-ai\apps\mobile
   npx tsc --noEmit
   npx expo lint
   npx expo-doctor
   ```
2. **Chạy trên Android (Expo Go hoặc Development Build):**
   - Lưu ý: Do dùng native module `expo-video` và `expo-secure-store`, khuyến nghị tạo **Development Build** qua EAS nếu Expo Go không khớp phiên bản native.
   ```powershell
   npx expo start --android
   ```
3. **Quy trình build APK nội bộ bằng EAS Build:**
   ```powershell
   npx eas-cli@latest login
   npx eas-cli@latest build -p android --profile preview
   ```
   *(Cần đăng nhập tài khoản Expo và cấu hình `eas.json` với `buildType: "apk"` trong profile `preview`; không lưu thông tin xác thực trong mã nguồn.)*

---

## 8. Hạn chế đã biết
- Không có điện thoại Android thật hoặc Android Emulator cài sẵn trên môi trường hiện tại (`adb` và `ANDROID_HOME` không tồn tại), nên kiểm chứng phát video native thực tế trên phần cứng Android vẫn cần chạy bổ sung.
- Dữ liệu giỏ hàng, đơn hàng, TrustLens và gợi ý AI hiện hoạt động ở chế độ Demo trong bộ nhớ phiên.

---

## 9. Kịch bản Demo 5–7 phút trước Giảng viên
1. **Mở app (Trang chủ):** Giới thiệu giao diện Native SmartShop AI, tìm kiếm và lọc danh mục.
2. **Mở Tab Khám phá (Video Feed 9:16):** Lướt dọc chuyển video mượt mà, chỉ ra nút tắt/bật tiếng và thanh tiến trình.
3. **Mua từ Video & TrustLens:** Chạm **"Kiểm tra thông tin sản phẩm"**, chỉ ra tuyên bố *"Mâu thuẫn bằng chứng"* ở `vid-03` và chạm để video tự tua tới đúng giây `00:12`; sau đó mở Bottom Sheet sản phẩm và bấm **"+ So sánh"** / **"Thêm vào giỏ"**.
4. **Tab AI Shopping & FairFeed:** Bật công tắc **Opt-in**, mở giải thích *"Tại sao tôi thấy sản phẩm này?"*, điều chỉnh trọng số **FairFeed** để chứng minh thứ hạng thay đổi trực tiếp.
5. **IntentPilot & Budget Guardian:** Mở IntentPilot nhập nhiệm vụ *"Tôi có 2 triệu đồng, muốn mua tai nghe, webcam và đèn bàn"*, chỉ ra cảnh báo thiếu `webcam`, phân tích trade-offs và phân nhóm theo Seller.
6. **Giỏ hàng & Checkout Demo:** Mở tab Giỏ hàng, chọn thanh toán cho 1 Seller (`shop-01`), đặt hàng Demo, kiểm tra giỏ hàng chỉ xóa đúng món của `shop-01` và giữ nguyên món của `shop-02`.

*(Kịch bản rút gọn 2 phút nếu trình bày nhanh: Trang chủ → Tab Khám phá Video → Mở TrustLens tua video → Thêm giỏ từ Video → Checkout 1 Seller ở Giỏ hàng.)*
