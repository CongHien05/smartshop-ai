# SMARTSHOP AI V6 — BÁO CÁO SỬA LỖI HỆ THỐNG, NÂNG CẤP UI/UX & KIỂM THỬ TOÀN DIỆN

- **Nhánh làm việc:** `fix/mobile-v6-stability-ui` (tách từ commit V5 `44d4b89` trên `feat/mobile-smartshop-v5`)
- **Phạm vi thay đổi:** Chỉ trong `apps/mobile/` (không chỉnh sửa `supabase/`, `apps/web/`, hay hợp đồng API P0)
- **Mục tiêu V6:** Điều tra nguyên nhân gốc và sửa dứt điểm lỗi phát video, lỗi cắt/mất icon thanh điều hướng đáy, lỗi phình bố cục AI Shopping, lỗi xung đột modal/bàn phím/overlay và bất nhất trạng thái giỏ hàng/checkout; sau đó xác minh lại bằng kiểm tra tĩnh, unit/integration test và kiểm tra bổ trợ trên trình duyệt.

---

## A. Danh sách lỗi (Defect Inventory)

### Defect 1 — Lỗi phát Video (`"Không thể tải luồng phát video"`) [CRITICAL]
- **Triệu chứng:** Toàn bộ video trong tab `Khám phá` hiện nền đen kèm thông báo `"Không thể tải luồng phát video"` và nút `Thử lại`.
- **Nguyên nhân gốc (đã kiểm chứng bằng request thực tế):**
  1. Cả 5 URL cũ trên `https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/*.mp4` đều trả về **`HTTP/1.1 403 Forbidden`** kèm XML `AccessDenied` (`Content-Type: application/xml`) thay vì dữ liệu MP4.
  2. Chưa có luồng dự phòng cục bộ (`bundled asset`) cho Demo Mode; nút `Thử lại` trước đây gọi đồng bộ `player.replace(...)` trên đúng URL `403` bị chặn.
  3. `FlatList` trong `(tabs)/video.tsx` bật `removeClippedSubviews` kết hợp `surfaceType` mặc định (`surfaceView`) dễ gây kẹt/đen khung hình khi cuộn nhanh trên Android.
  4. Khi bấm 2 mốc thời gian TrustLens khác nhau trên **cùng một video** (`?v=vid-03&t=...`), cờ `hasAppliedInitialSeek.current` chỉ áp dụng đúng 1 lần và bỏ qua lần tua tiếp theo; đồng thời vài `timestampSeconds` cũ (`13s`) lớn hơn thời lượng clip ngắn thay thế (`5.05s`/`10s`).
- **Tệp bị ảnh hưởng:** `src/lib/mocks/catalog.ts`, `src/lib/types.ts`, `src/lib/video/diagnostics.ts` (mới), `assets/videos/demo-cc0-fallback.mp4` (mới), `assets/videos/ATTRIBUTION.md` (mới), `src/components/video/NativeVideoItem.tsx`, `src/app/(tabs)/video.tsx`.
- **Cách khắc phục:**
  1. Thay toàn bộ URL chết `403` bằng các luồng MP4 mở/CC0/Pexels đã kiểm tra trả về `HTTP 200 OK`, `Accept-Ranges: bytes`, chuẩn H.264 (`avc1`), `fastStart` (`moov` trước `mdat`), và cập nhật `duration_ms` + mốc TrustLens khớp chặt thời lượng thực (`<= duration_ms / 1000`).
  2. Đóng gói thêm 1 tệp dự phòng nhỏ `assets/videos/demo-cc0-fallback.mp4` (`1.1MB`, CC0, H.264 + AAC `fastStart`) làm fallback **chỉ dành cho Demo placeholder** qua `await player.replaceAsync(...)` — tuyệt đối không che lỗi của signed URL Backend ở Real Mode.
  3. Tạo module chuẩn hóa chẩn đoán [diagnostics.ts](file:///d:/dongve/smartshop-ai/apps/mobile/src/lib/video/diagnostics.ts) lọc sạch query token/signature khi ghi nhận lỗi.
  4. Cấu hình `surfaceType={Platform.OS === 'android' ? 'textureView' : undefined}`, bỏ `removeClippedSubviews`, thêm `width: '100%', height: '100%'` cho `VideoView`, và bổ sung `seekRequestKey` để tua lại đúng giây kể cả khi lặp lại cùng video.
- **Test hồi quy:** Test 14, 16, 17, 18, 19 trong `v6-navigation-ui.test.ts` & `v6-video-commerce.test.ts` + test 3 trong `mobile-engine.test.ts` (`mountedRef`/`isActiveRef` chặn async fallback lỗi thời khi vuốt nhanh).
- **Kết quả xác minh:** 22/22 unit/integration test `PASS`; kiểm tra bổ trợ Chrome `375x812` xác nhận `<video>` tải và phát (`width = 375.2px`, `height = 734px`), `TrustLens` tua chính xác tới `00:08 / 00:10`, `Hỏi video` phản hồi theo mốc, `+ Giỏ` tăng huy hiệu `2 → 3`, không có thông báo lỗi. **Chưa xác minh runtime Android/iOS thật** do thiếu thiết bị/Emulator.

### Defect 2 — Lỗi thanh điều hướng đáy (Bottom Navigation Tab Bar) [CRITICAL]
- **Triệu chứng:** Icon trên tab bar bị cắt mép, khuất hoặc hiển thị sai; ở màn hình hẹp `375x812`, nhãn tab `AI Shopping` bị cắt thành `AI Shopp...`.
- **Nguyên nhân gốc (đọc trực tiếp trong `expo-router` & `@expo/vector-icons`):**
  1. `TabBarIcon.js` của `expo-router` cố định kích thước wrapper `wrapperUikit: { width: 31, height: 28 }` với lớp `position: 'absolute'`. `TabIconPill` cũ đặt `paddingHorizontal: 14, paddingVertical: 3` quanh icon `21–23px` tạo kích thước `~51x29px` vượt quá hộp `31x28`, gây cắt mép icon.
  2. `_layout.tsx` gọi `SplashScreen.hideAsync()` ngay khi mount mà chưa đợi `Ionicons.font` tải xong qua `expo-font`, khiến lần render đầu có thể ra `<Text />` rỗng.
  3. Độ dài chuỗi `'AI Shopping'` vượt chiều rộng khả dụng (`~69.4px`) ở khung nhìn `375px`.
- **Tệp bị ảnh hưởng:** `src/app/_layout.tsx`, `src/app/(tabs)/_layout.tsx`.
- **Cách khắc phục:**
  1. Dùng `useFonts({ ...Ionicons.font })` trong `_layout.tsx` trước khi ẩn `SplashScreen`.
  2. Gỡ `TabIconPill` bên trong `tabBarIcon`; render `<Ionicons size={22} />` trực tiếp trong `tabBarIconStyle: { width: 30, height: 26 }`, chuyển vùng nền active ra `tabBarItemStyle` (`tabBarActiveBackgroundColor`) + thống nhất `buildTabBarStyle(dark, insets.bottom)` (`height: 58 + Math.max(insets.bottom, 10/8)`) + bật `tabBarHideOnKeyboard: true`.
  3. Đổi nhãn tab thứ 3 thành **`Trợ lý AI`** (`fontSize: 10.5`, `marginHorizontal: 1`) để hiển thị trọn vẹn ở `375px`.
- **Test hồi quy:** Test 13 trong `v6-navigation-ui.test.ts` + đo `boundingBox` thực tế trên Chrome `375x812` & `412x915`.
- **Kết quả xác minh:** `71.44x49.2px` cho cả 5 tab ở `375x812`, không còn `AI Shopp...` hay icon bị cắt.

### Defect 3 — Phân cấp thông tin cồng kềnh trên AI Shopping & Home [HIGH]
- **Triệu chứng:** Màn hình AI Shopping mở ra tràn ngập banner, 5 chip, ô chat và cả bảng 5 thanh FairFeed + Opt-in trước khi thấy được sản phẩm gợi ý. Trang chủ đẩy lưới sản phẩm xuống quá sâu.
- **Tệp bị ảnh hưởng:** `src/app/(tabs)/ai.tsx`, `src/app/(tabs)/index.tsx`.
- **Cách khắc phục:**
  1. Thiết kế lại `(tabs)/ai.tsx` theo chuẩn mobile-first: Header gọn kèm nút `FairFeed` ở góc phải, thanh hỏi đáp ngắn gọn + chip gợi ý 1 dòng, đưa danh sách **Đề xuất cho bạn** lên ngay phần nhìn đầu tiên (*above-the-fold*), dồn toàn bộ 5 điều khiển FairFeed + Opt-in vào Bottom Sheet modal thu gọn mặc định (`useState(false)`), và giữ công cụ mở rộng ở thanh cuộn ngang cuối trang.
  2. Tinh gọn `(tabs)/index.tsx`: đưa chip danh mục lên ngay dưới thanh tìm kiếm, thay Hero banner cồng kềnh bằng thẻ slim Video Shopping 9:16 và đẩy lưới 2 cột sản phẩm lên sớm hơn.
- **Test hồi quy:** Test 15 trong `v6-navigation-ui.test.ts` + kiểm tra trực quan ở `375x812` (thay đổi preset `Ưu tiên TrustLens` đẩy `#1` từ `20%` lên `40%` thực tế).

### Defect 4 — Xung đột Overlay, Bottom Sheet, Safe Area & Bàn phím [HIGH]
- **Triệu chứng:** Rail nút bên phải video quá chật (6 nút dọc); modal `Hỏi video` và nhiều form nhập liệu (`auth/*`, `seller`, `research/budget`, `research/intent-pilot`) thiếu `KeyboardAvoidingView` dễ bị bàn phím che ô nhập; các màn hình con ngoài Tab Bar thiếu cạnh an toàn đáy `edges={['top', 'bottom']}`; `VideoView` trên web không ghi `width/height: 100%`; `GlobalToast` cố định `bottom: 92`.
- **Tệp bị ảnh hưởng:** `src/components/video/NativeVideoItem.tsx`, `src/components/ui/MobileUI.tsx`, `src/app/checkout/index.tsx`, `src/app/account/addresses.tsx`, `src/app/auth/*.tsx`, `src/app/seller/*.tsx`, `src/app/research/*.tsx`, `src/app/orders/*.tsx`, `src/app/shop/[id].tsx`.
- **Cách khắc phục:** Rút gọn rail video còn 4 nút cốt lõi (`Shop`, `Thích`, `Sản phẩm`, `Hỏi video`) và đưa `So sánh`/`AI Gợi ý` vào Product Bottom Sheet; bọc `KeyboardAvoidingView` + `edges={['top', 'bottom']}` thống nhất cho toàn bộ màn hình nhập liệu & stack ngoài Tab Bar; tự động tạm dừng video khi mở modal (`anyModalOpen`); đặt `GlobalToast` theo `Math.max(insets.bottom, 12) + 74`.
- **Test hồi quy:** Test 14 & Test 16 trong `v6-navigation-ui.test.ts` + kiểm tra trực quan ở `375x812`.

### Defect 5 — Lỗi trùng ID giỏ hàng, thiếu Idempotency guard & lệch đồng bộ Seller ↔ Storefront [HIGH]
- **Triệu chứng:** `addToCart` dùng `id: \`ci-${Date.now()}\`` nên khi thêm combo nhiều món trong cùng 1 mili-giây bị trùng React `key`; `placeSellerCheckout` bỏ qua `_key`; ngoài ra sửa giá/tồn kho/ẩn sản phẩm hoặc video trong Kênh Người bán (`/seller`) không đồng bộ sang Trang chủ, Cửa hàng, Chi tiết sản phẩm, Trợ lý AI và Giỏ hàng do các màn hình đọc thẳng mảng tĩnh `MOCK_PRODUCTS`/`MOCK_VIDEOS`.
- **Tệp bị ảnh hưởng:** `src/lib/commerce/cart-logic.ts` (mới), `src/lib/commerce/catalog-sync.ts` (mới), `src/lib/recommendation-engine.ts`, `src/features/store/app-store.tsx`, `src/components/ui/MobileUI.tsx`, `src/app/(tabs)/index.tsx`, `video.tsx`, `ai.tsx`, `cart.tsx`, `src/app/product/[id].tsx`, `shop/[id].tsx`, `orders/*.tsx`, `research/*.tsx`, `src/lib/validation/auth-validation.ts` (mới), `src/app/auth/register.tsx`.
- **Cách khắc phục:** Tách logic giỏ hàng/checkout sang [cart-logic.ts](file:///d:/dongve/smartshop-ai/apps/mobile/src/lib/commerce/cart-logic.ts) (sinh ID tuần tự, giới hạn `[1..10]`, deduplicate `Idempotency-Key`, chặn checkout khi giỏ có món hết hàng/ngừng bán); tạo [catalog-sync.ts](file:///d:/dongve/smartshop-ai/apps/mobile/src/lib/commerce/catalog-sync.ts) hợp nhất thay đổi từ `sellerProducts`/`sellerVideos` vào `catalogProducts`, `allCatalogProducts`, `catalogVideos`, `cartItems` và truyền qua `useAppStore()`; thêm `HeaderCartButton` hiển thị số lượng giỏ hàng đồng bộ ở các màn hình con.
- **Test hồi quy:** Test 20, 21, 22 trong `v6-video-commerce.test.ts` + kiểm thử trực tiếp `/seller` đổi giá `449.000 ₫ → 459.000 ₫` đồng bộ tức thì sang `/shop/shop-01` & `/product/prod-01` ở `375x812`.

---

## B. Cải tiến giao diện & Khả năng truy cập (Visual & Accessibility)
- **Hệ thống thiết kế:** Giữ bảng màu chuẩn `#4F46E5` / `#312E81` / `#8B5CF6` / `#F6F8FC` / `#FFFFFF` / `#0F172A` / `#64748B`, phân tầng rõ sáng (cửa hàng/AI/giỏ hàng) và tối `#09090B` (video feed & modal TrustLens/Hỏi video).
- **Trước → Sau tiêu biểu:**
  - *Tab Bar:* Từ pill `49px` bị cắt trong hộp `31px` và chữ `AI Shopp...` → 5 tab cân xứng `71.4x49.2px` đầy đủ chữ tiếng Việt ở `375px`.
  - *Video Feed:* Từ nền đen `403` + 6 nút chật + `<video>` cao `360px` → phát MP4 thực `HTTP 206` phủ full `746px`, còn 4 nút chính thoáng mắt, scrim đáy dịu hơn.
  - *AI Shopping:* Từ màn hình bị choán bởi 5 slider trước khi thấy sản phẩm → hiện ngay đề xuất `#1–#3` ngay phần trên màn hình, FairFeed nằm gọn trong sheet tùy chỉnh.
- **Accessibility:** Thêm `tabBarAccessibilityLabel` trên cả 5 tab, `accessibilityLabel` cho nút điều khiển video/tìm kiếm/thêm giỏ, kích thước nút chạm rail ≥ `44–46dp`, độ tương phản scrim tối trên khung hình sáng.

---

## C. Phạm vi chức năng theo từng màn hình (Functional Coverage)

| Màn hình / Route | Phân loại | Ghi chú thực tế |
|---|---|---|
| `/(tabs)/index` (Trang chủ) | **Demo functional** | Lọc danh mục, tìm kiếm, sắp xếp giá, thêm giỏ chạy trên Demo store |
| `/(tabs)/video` (Khám phá Video) | **Demo functional** | Phát MP4 CC0/mở + fallback cục bộ, TrustLens, Hỏi video, thêm giỏ |
| `/(tabs)/ai` (Trợ lý AI & FairFeed) | **Demo functional** | Heuristic tất định + FairFeed modal + Opt-in theo dõi trong phiên |
| `/(tabs)/cart` (Giỏ hàng) | **Demo functional** | Nhóm theo từng Seller, tăng/giảm/xóa đồng bộ với Header & Tab badge |
| `/(tabs)/account` (Tài khoản) | **Demo functional** | Hồ sơ Demo (`expo-secure-store`), quyền riêng tư, lối tắt Seller/Research |
| `/product/[id]` & `/shop/[id]` | **Demo functional** | Chi tiết thông số, độ tin cậy TrustLens, tua mốc video, mua ngay |
| `/checkout` (Thanh toán) | **Demo functional** | 1 Seller / 1 đơn, giữ `Idempotency-Key`, thử `202`/`QUOTE_EXPIRED`/`INSUFFICIENT_STOCK` |
| `/orders` & `/orders/[id]` | **Demo functional** | Lọc 6 trạng thái, timeline 4 bước, hủy đơn pending, mua lại đơn |
| `/account/addresses` | **Demo functional** | Thêm/xóa địa chỉ giao nhận, validate SĐT/địa chỉ |
| `/auth/login`, `register`, `forgot-password` | **Demo functional** | Lưu phiên bằng `expo-secure-store`; không giả làm Supabase thật |
| `/seller` & `/seller/apply` | **Partially functional (Demo)** | Sửa SP, chỉnh tồn kho, tạo nháp, duyệt đơn, gắn video; upload video thật **Blocked by Backend** |
| `/research/*` (`trustlens`, `compare`, `intent-pilot`, `budget`, `ai-lab`) | **Demo functional** | Toàn bộ tính toán rule-based trực tiếp trên fixtures, không hardcode điểm |
| `src/lib/api/endpoints.ts` (Real Mode) | **Blocked by Backend / Not verified** | Đã có wrapper & 3 mock-fetch test; chưa chạy đối chiếu server Supabase live |

---

## D. Bằng chứng kiểm thử (Testing Evidence — chạy sau chỉnh sửa mã nguồn cuối)

| Hạng mục | Lệnh chạy thực tế | Kết quả / Exit Code |
|---|---|---|
| **TypeScript strict** | `npx tsc --noEmit` | **PASS** (`TSC_EXIT=0`, 0 lỗi) |
| **ESLint + React Compiler** | `npx expo lint` | **PASS** (`LINT_EXIT=0`, 0 lỗi, 0 cảnh báo) |
| **Expo Doctor** | `npx expo-doctor` | **19/20 PASS (`DOCTOR_EXIT=1`)**: lệch patch upstream mới phát hành cho `@expo/ui` (`~58.1.0` vs `58.0.30`), `expo` (`~58.1.1` vs `58.1.0`), `expo-router` (`~58.0.34` vs `58.0.33`); giữ lockfile ổn định theo nguyên tắc không nâng cấp mù |
| **Unit & Integration Tests (22 tests)** | Biên dịch `tsc` (kèm `expo-env.d.ts`) 5 tệp `src/tests/*.test.ts` + `node --test` | **22/22 PASS** (`fail 0`, `skipped 0`, `187.05ms`, `TEST_EXIT=0`) |
| **Android Hermes Bundle + MP4 Asset** | `npx expo export --platform android --max-workers 1 --output-dir .tmp-export` | **PASS** (`EXPORT_EXIT=0`): 1402 modules, bundle `entry-ce8b766f7bd98936311136519bea549c.hbc (3.6MB)` + `assets\videos\demo-cc0-fallback.mp4 (1.1MB)` *(giới hạn `--max-workers 1` do máy còn ~1.74 GB virtual memory)* |
| **Network MP4 Header/Atom Check** | `curl.exe -I/-r` + phân tích `ftyp/moov/mdat/avc1` bằng Node | Xác nhận các URL cũ `commondatastorage` lỗi `403`, các URL thay thế trả `200` + `fastStart: true` + `avc1` |
| **Browser Visual QA (bổ trợ Expo Web)** | Chrome `375x812` tại `http://localhost:8097` (chạy **sau** toàn bộ chỉnh sửa cuối) | 5 tab `49.2px` không cắt chữ `Trợ lý AI`, `<video>` phát ở `375.2x734px`, 0 console error, FairFeed/TrustLens/Ask/Cart/Checkout hoạt động, Seller đổi giá đồng bộ tức thì sang Shop & Product |
| **Android / iOS Native Runtime** | — | **NOT VERIFIED** (máy không có Android SDK / `adb` / Emulator / thiết bị iOS) |

---

## E. Vấn đề tồn đọng & Giới hạn (Remaining Blockers)
1. **[HIGH] Chưa kiểm chứng runtime native trên phần cứng Android/iOS thật (`adb` / Android Emulator / Xcode không có trên máy):** Bắt buộc chạy nghiệm thu danh sách thủ công (lướt 6 video liên tiếp, xoay màn hình/background, bàn phím Android khi mở `Ask This Moment`, cài APK preview qua `eas build`) trước khi bảo vệ trên điện thoại thật.
2. **[MEDIUM] Video Demo là clip CC0/Creative Commons đại diện:** Luồng phát là video mẫu kỹ thuật để kiểm thử trình phát và tương tác tua mốc TrustLens (không phải video quay sản phẩm thật từ Seller). Khi nối Backend Member B, cần sử dụng signed playback URL và dữ liệu kiểm chứng khớp từng khung hình sản phẩm thật.
3. **[LOW] Lệch patch 3 gói Expo SDK 58 (`expo-doctor` 19/20):** Chưa chạy `npx expo install --fix` để tránh đổi lockfile ngoài phạm vi kiểm soát; có thể cập nhật chủ động bằng `npx expo install @expo/ui expo expo-router` nếu muốn `expo-doctor` về `20/20`.

---

## F. Tóm tắt Git (Git Summary)
- **Nhánh hiện tại:** `fix/mobile-v6-stability-ui` (từ `feat/mobile-smartshop-v5` tại `44d4b89`).
- **Tệp tạo mới:**
  - `apps/mobile/assets/videos/demo-cc0-fallback.mp4`
  - `apps/mobile/assets/videos/ATTRIBUTION.md`
  - `apps/mobile/src/lib/video/diagnostics.ts`
  - `apps/mobile/src/lib/commerce/cart-logic.ts`
  - `apps/mobile/src/lib/commerce/catalog-sync.ts`
  - `apps/mobile/src/lib/validation/auth-validation.ts`
  - `apps/mobile/src/tests/v6-video-commerce.test.ts`
  - `apps/mobile/src/tests/v6-navigation-ui.test.ts`
  - `apps/mobile/docs/V6-STABILITY-AND-UX-REPORT.md`
- **Tệp chỉnh sửa:**
  - `apps/mobile/src/app/_layout.tsx`
  - `apps/mobile/src/app/(tabs)/_layout.tsx`
  - `apps/mobile/src/app/(tabs)/index.tsx`
  - `apps/mobile/src/app/(tabs)/video.tsx`
  - `apps/mobile/src/app/(tabs)/ai.tsx`
  - `apps/mobile/src/app/(tabs)/cart.tsx`
  - `apps/mobile/src/app/product/[id].tsx`
  - `apps/mobile/src/app/shop/[id].tsx`
  - `apps/mobile/src/app/checkout/index.tsx`
  - `apps/mobile/src/app/orders/index.tsx`
  - `apps/mobile/src/app/orders/[id].tsx`
  - `apps/mobile/src/app/account/addresses.tsx`
  - `apps/mobile/src/app/auth/login.tsx`
  - `apps/mobile/src/app/auth/register.tsx`
  - `apps/mobile/src/app/auth/forgot-password.tsx`
  - `apps/mobile/src/app/seller/index.tsx`
  - `apps/mobile/src/app/seller/apply.tsx`
  - `apps/mobile/src/app/research/trustlens.tsx`
  - `apps/mobile/src/app/research/compare.tsx`
  - `apps/mobile/src/app/research/budget.tsx`
  - `apps/mobile/src/app/research/intent-pilot.tsx`
  - `apps/mobile/src/app/research/ai-lab.tsx`
  - `apps/mobile/src/components/video/NativeVideoItem.tsx`
  - `apps/mobile/src/components/ui/MobileUI.tsx`
  - `apps/mobile/src/features/store/app-store.tsx`
  - `apps/mobile/src/lib/recommendation-engine.ts`
  - `apps/mobile/src/lib/mocks/catalog.ts`
  - `apps/mobile/src/lib/types.ts`
  - `apps/mobile/src/tests/node-shims.d.ts`
- **Gợi ý PR khi sẵn sàng:**
  - Base: `feat/mobile-smartshop-v5` (hoặc `main` sau khi gộp V5)
  - Title: `fix(mobile): repair video playback, tab bar icons and V6 mobile-first UI/UX`
- *(Chưa tự động commit, push hay merge theo đúng quy tắc an toàn).*

---

## G. Quyết định phát hành (Release Readiness — Đánh giá độc lập)

| Hạng mục | Trạng thái | Căn cứ |
|---|---|---|
| **VISUAL QUALITY** | **PASS (với lưu ý bổ trợ)** | Kiểm tra Chrome `375x812` sau chỉnh sửa cuối đạt bố cục gọn, hết cắt chữ tab bar, scrim dịu, 0 lỗi console |
| **NAVIGATION** | **PASS (Web/Static) / NOT VERIFIED (Native)** | 5 tab (`49.2px`) đủ icon & label ở `375x812`, `HeaderCartButton` đồng bộ ở 7 màn hình con, bottom safe area đầy đủ; cần kiểm trên thiết bị Android/iOS thật |
| **VIDEO PLAYBACK** | **PASS (Demo Web/Bundle) / NOT VERIFIED (Native)** | Đã thay URL `403`, bundle fallback CC0 `1.1MB`, `mountedRef`/`isActiveRef` chống race, phát ở `375.2x734px` & tua `00:08/00:10`; chưa test ExoPlayer/AVPlayer trên máy thật |
| **COMMERCE WORKFLOWS** | **PASS (Demo)** | Unit test `cart-logic` + `catalog-sync` + kiểm tra trực tiếp `/seller` đổi giá đồng bộ tức thì sang `/shop/shop-01`, `/product/prod-01`, `/cart` & Checkout |
| **AI WORKFLOWS** | **PASS (Demo)** | FairFeed modal đổi thứ hạng/điểm thực tế, Ask This Moment grounded & TrustLens Hub kiểm chứng |
| **ANDROID RUNTIME** | **NOT VERIFIED** | Không có Android SDK/`adb`/Emulator trên môi trường phát triển (mới xác nhận bundle Hermes `.hbc` + asset `.mp4`) |
| **IOS RUNTIME** | **NOT VERIFIED** | Máy chạy Windows, không có Xcode / Simulator iOS |
| **REAL BACKEND INTEGRATION** | **NOT VERIFIED** | Chỉ mới xác minh contract client qua mock-fetch test (`v5-api-contracts.test.ts`); chờ Backend Member B hoạt động |
