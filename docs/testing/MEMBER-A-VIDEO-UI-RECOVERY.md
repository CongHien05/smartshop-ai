# BÁO CÁO TIẾP QUẢN & PHỤC HỒI FRONTEND SMARTSHOP AI (MEMBER A)

**Nhánh Git:** `fix/member-a-final-ui-qa` (base `4e52faa`)  
**Trạng thái Git:** Chưa commit/push/merge (theo đúng ràng buộc bàn giao)  
**Bản sao lưu Codex diff:** `D:\dev-cache\smartshop-backup\codex-handoff-20261223-173750`

---

## 1. Tóm tắt các lỗi đã xử lý

1. **Web Video Player Retry (`VideoPlayer.tsx`, `VideoFeedItem.tsx`, `VideoDetailWorkspace.tsx`, `commerce.ts`):**
   - Giữ phần tử `<video>` luôn được mount khi hiển thị lớp phủ lỗi để nút **"Thử lại"** hoạt động thực sự.
   - Khi nhấn **"Thử lại"** (hoặc **"Thử tải lại"** khi lỗi API `/playback`), client truyền `{ forceRefresh: true }` bỏ qua cache TTL cũ và xin signed URL mới từ backend, đồng thời reset trạng thái `error`/`loading` qua `onLoadStart`, `onCanPlay` và nút retry.
   - Bổ sung `.catch()` cho `commerceApi.getVideoProducts(video.id)` để tránh unhandled promise rejection khi BFF trả về `503`.
   - Thêm TTL cache (`expires_at` trừ buffer 15s cho playback; 120s cho products) + chống gọi trùng lặp (`inFlight`) trong `apps/web/src/lib/api/commerce.ts`.
   - Giãn tải preload video kế cận (`400ms`) và chỉ tải `getVideoProducts` cho video đang active (`isActive`) để giảm burst request đồng thời lên Edge Function.
   - Dọn dẹp `video.pause()` và `clearTimeout(hideControlsTimer.current)` khi unmount.

2. **Định danh Seller thật trong Video (`VideoFeedItem.tsx`, `VideoDetailWorkspace.tsx`, `video/[id]/page.tsx`, `NativeVideoItem.tsx`):**
   - Loại bỏ fallback `@SmartShop Seller` trong `VideoFeedItem.tsx` (thay bằng fallback trung tính `@Cửa hàng` khi chưa có tên shop).
   - Tại `apps/web/src/app/video/[id]/page.tsx`, fetch `ShopDetail` (`shop?.shop?.name`) và truyền xuống `VideoDetailWorkspace.tsx` để hiển thị liên kết `Cửa hàng: <tên shop>` thay vì raw `shop_id` UUID.
   - Tại Mobile `NativeVideoItem.tsx`, loại bỏ việc dùng `MOCK_SHOPS` khi `media_kind === 'backend_signed'`; bổ sung cache + dedupe `fetchShopNameCached` qua `mobileApi.getShop(video.shop_id)` và dùng fallback trung tính `'Cửa hàng'` thay cho raw UUID.

3. **Thumbnail sản phẩm (`ProductThumbnail` & `ProductVisual`):**
   - Giữ nguyên và tích hợp `ProductThumbnail` từ bản Codex tại Home, Catalog (`/san-pham`), `VideoProductOverlay`, `ProductBottomSheet`, đồng thời thay ô chữ cái đầu trong `VideoDetailWorkspace.tsx` bằng `ProductThumbnail`.
   - Tại Mobile: bổ sung `thumbnailUrl={primaryProduct?.thumbnail_url}` cho poster backdrop trong `NativeVideoItem.tsx` và `thumbnailUrl={prod.thumbnail_url}` + state số lượng riêng theo từng `productId` (`qtyByProductId`) trong `VideoProductSheet.tsx`.

4. **Header Responsive (`apps/web/src/components/layout/Header.tsx`):**
   - Khôi phục thanh điều hướng desktop ở breakpoint `lg:flex` (`1024px+`) thay vì `2xl:flex` (trước đây làm mất menu ở `1280px` và `1440px`).
   - Gom các mục phụ (`So sánh`, `IntentPilot`, `Ngân sách`, `AI Lab`) vào dropdown **`Công cụ`** (đóng khi click ngoài hoặc nhấn `Escape`), giữ `Sản phẩm`, `Video`, `AI`, `Công cụ` với `whitespace-nowrap shrink-0` để hiển thị gọn trên một hàng ở `1024px`, `1280px`, `1440px`.

---

## 2. Kết quả kiểm tra tự động (Static, Build & Unit Test)

| Hạng mục | Lệnh thực thi | Kết quả | Ghi chú |
| --- | --- | --- | --- |
| Web ESLint | `apps/web`: `npm run lint` | **PASS** (0 errors) | Còn 7 warning có sẵn từ trước |
| Web Typegen & TypeScript | `apps/web`: `npx next typegen` & `npx tsc --noEmit` | **PASS** | 0 lỗi |
| Web Production Build | `apps/web`: `npm run build` | **PASS** | Compile 2.3s, TS 3.5s, 37/37 routes |
| Mobile TypeScript | `apps/mobile`: `npx tsc --noEmit` | **PASS** | 0 lỗi |
| Mobile Expo Lint | `apps/mobile`: `npx expo lint` | **PASS** | 0 lỗi |
| Mobile Expo Doctor | `apps/mobile`: `npx expo-doctor` | **PASS** (20/20 checks) | Không có cảnh báo |
| Mobile Unit Tests | `apps/mobile`: `npx --yes tsx --test src/tests/*.test.ts` | **PASS** (53/53) | Toàn bộ 53 test pass |

---

## 3. Kết quả kiểm thử trình duyệt thực tế (`headless: false`, `http://localhost:3005`)

- **Header & Responsive (Home `/`):**
  - `375x812`: `overflowX: false` (**PASS**)
  - `768x1024`: `overflowX: false` (**PASS**)
  - `1024x768`: `overflowX: false`, `navVisible: true`, dropdown `Công cụ` mở đủ 4 mục (**PASS**)
  - `1280x800`: `overflowX: false`, `navVisible: true`, dropdown `Công cụ` mở đủ 4 mục (**PASS**)
  - `1440x900`: `overflowX: false`, `navVisible: true`, dropdown `Công cụ` mở đủ 4 mục (**PASS**)
- **Catalog (`/san-pham`):**
  - `20/20` ảnh sản phẩm tải thành công (`naturalWidth > 0`) (**PASS**).
- **Video Feed (`/video`):**
  - Video phát thật (`mountedVideoCount: 1`, `playingCount: 1`, `audioActiveCount: 0`, `currentTime: 1.185574`, `readyState: 4`).
  - Không xuất hiện `@SmartShop Seller` giả (`hasFakeSellerName: false`); hiển thị tên shop thật (`@Cong hien`).
  - Khi chuyển video kế cận: `mountedVideoCount: 2`, `audioActiveCount: 0`.
  - Ghi nhận môi trường Hosted Test đôi khi trả `503` nếu nhiều request đồng thời vượt ngưỡng 14s của BFF, nhưng client xử lý an toàn (`pageErrors: []`) và nút **"Thử tải lại"** khôi phục được luồng phát.
- **Video Detail & Retry (`/video/ffd6ed6e-44c8-4951-bc88-96467996c011`):**
  - Khi chặn request `.mp4` lần đầu: hiển thị `"Không thể phát video"` trong khi `<video>` vẫn được mount (`videoStillMountedOnError: true`).
  - Khi nhấn **"Thử lại"**: `<video>` tải lại và phát bình thường (`readyState: 3`, `hasError: false`, `errorOverlayGone: true`).
  - Hiển thị tên shop thật qua link `Cửa hàng: Cong hien` (`hasShopLink: true`).
- **Ảnh chụp kiểm thử lưu ngoài repo:** `D:\dev-cache\smartshop-backup\v8-qa-screenshots\`.

---

## 4. Phạm vi chưa kiểm chứng (`NOT VERIFIED`)

- **Mobile Native Runtime (Android/iOS thật hoặc Emulator/Expo Go):** Chưa chạy kiểm thử trực tiếp trên thiết bị thật hoặc trình giả lập; mới xác minh qua `tsc`, `expo lint`, `expo-doctor` (20/20) và 53/53 unit test.
- **Backend / Supabase:** Không chỉnh sửa `supabase/`, migrations, RLS, Edge Functions hay Auth policies.
