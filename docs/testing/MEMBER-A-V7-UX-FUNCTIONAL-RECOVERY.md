# BÁO CÁO SMARTSHOP AI V7 — PHỤC HỒI CHỨC NĂNG, MEDIA, AI CHAT & UI/UX (MEMBER A)

**Nhánh Git:** `fix/member-a-final-ui-qa` (base commit `a285c4a`)  
**Trạng thái Git:** Chưa commit / push / merge (theo ràng buộc bảo toàn mã nguồn)

---

## 1. Điều tra môi trường & Server (Stage 1)

- **Các server Node.js đang chạy:**
  - Cổng `3000` (PID `24700`): `apps/web` (`next dev`) — kết nối đúng `.env.local` Hosted Test (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`).
  - Cổng `8081` (PID `26552`): `apps/mobile` (`expo start --web --port 8081`).
  - Tunnel Expo (PID `30488`): `expo start --tunnel --clear`.
- **Xác minh API trên `localhost:3000`:** `GET /api/v1/products?limit=5` trả `200 OK`, cả 5/5 sản phẩm đều có `thumbnail_url` hợp lệ.
- **Trạng thái kiểm tra:** **PASS** (đã xác nhận không có server cũ chiếm cổng 3000).

---

## 2. Sửa lỗi Product Images & Video Poster (Stage 2)

### Web (`apps/web`)
- Thay thế các ô placeholder chữ cái (`charAt(0)`) bằng `<ProductThumbnail>` tại:
  - `apps/web/src/app/cua-hang/[id]/page.tsx`
  - `apps/web/src/app/gio-hang/page.tsx`
  - `apps/web/src/app/thanh-toan/page.tsx`
  - `apps/web/src/app/ngan-sach/page.tsx`
  - `apps/web/src/app/ai/page.tsx` (bổ sung enrich `thumbnail_url` từ `GET /products?limit=100` do `POST /ai/chat` không trả trường này)
  - `apps/web/src/app/so-sanh/page.tsx`
- Kết quả trên `localhost:3000/san-pham`: **20/20 ảnh tải thành công** (`naturalWidth > 0`, **PASS**).

### Mobile (`apps/mobile`)
- Nâng cấp `ProductVisual` trong `apps/mobile/src/components/ui/MobileUI.tsx`: thêm state `failedUrl` + `onError` để fallback mượt về icon khi ảnh lỗi, dùng `contentFit="cover"` và `transition={180}`.
- Truyền đầy đủ `thumbnailUrl` cho toàn bộ màn hình đang thiếu:
  - `apps/mobile/src/app/(tabs)/cart.tsx`
  - `apps/mobile/src/app/checkout/index.tsx`
  - `apps/mobile/src/app/(tabs)/ai.tsx` (cả thẻ sản phẩm trong Chat và danh sách gợi ý)
  - `apps/mobile/src/app/research/budget.tsx`
  - `apps/mobile/src/app/research/compare.tsx`
  - `apps/mobile/src/app/research/intent-pilot.tsx`
  - `apps/mobile/src/app/research/trustlens.tsx`
  - `apps/mobile/src/app/orders/index.tsx`
  - `apps/mobile/src/app/orders/[id].tsx`
- **Video Cover/Poster trên Mobile Home (`apps/mobile/src/app/(tabs)/index.tsx`):**
  - Hiển thị ảnh sản phẩm liên kết (`firstProd?.thumbnail_url`) làm cover cho thẻ Video nổi bật tỷ lệ dọc (132×196) kèm lớp phủ scrim tối để nổi bật nút Play, thời lượng và caption 2 dòng.
  - Thay raw `vid.shop_id` UUID bằng fallback trung tính `@Cửa hàng` trong Real Mode.
  - *Ghi chú Backend:* Bảng/API video chưa có trường `poster_url` riêng (cần Thành viên B bổ sung nếu muốn frame trích xuất trực tiếp từ file MP4).

---

## 3. Tái thiết kế Web AI & Nâng cấp Mobile AI Chat (Stage 3)

- **Nguyên nhân gốc đã phát hiện (`supabase/functions/_shared/ai_chat.ts` — chỉ đọc):**
  1. `POST /api/v1/ai/chat` yêu cầu đăng nhập Buyer (`401 UNAUTHENTICATED`) và áp giới hạn `6 câu / 60 giây`.
  2. Response `AiAnswer.products` không chứa `thumbnail_url` → Frontend cần ánh xạ từ public catalog.
  3. Trước đây UI Web gom tất cả lỗi vào một thông báo chung `"Đã có lỗi xảy ra"`.
- **Web (`apps/web/src/app/ai/page.tsx`):**
  - Tái thiết kế giao diện Chat hiện đại, gọn gàng: header ngắn gọn, luồng tin nhắn User/Assistant rõ ràng, composer dính đáy (`Enter` gửi, `Shift+Enter` xuống dòng), nút `Cuộc trò chuyện mới`, gợi ý tiếng Việt tự nhiên (bao gồm `"Có món công nghệ nào dưới 200k không?"`).
  - Phân loại lỗi trung thực (`401` yêu cầu đăng nhập, `429` giới hạn 6 câu/phút, `503`/`AI_UNAVAILABLE`/timeout báo lỗi dịch vụ — tuyệt đối không biến lỗi API thành `"Không tìm thấy sản phẩm"`).
  - Hiển thị thẻ sản phẩm gợi ý kèm ảnh thật (`ProductThumbnail`), nút **Xem chi tiết**, **+ So sánh**, và liên kết **Video** khi có bằng chứng.
  - *Kiểm thử trực tiếp trên `localhost:3000/ai` ở trạng thái Guest:* Route tự chuyển hướng về `/dang-nhap` (`"Chào mừng trở lại"`) theo guard xác thực hiện có (**PASS** bảo vệ route).
- **Mobile (`apps/mobile/src/app/(tabs)/ai.tsx`):**
  - Nâng cấp lên giao diện chat hội thoại nhiều lượt (`messages` state với User/Assistant bubbles, `ActivityIndicator`, nút **Thử lại** khi lỗi, `KeyboardAvoidingView`, multiline `TextInput`).
  - Hiển thị `thumbnailUrl` thật cho thẻ sản phẩm gợi ý và danh sách Recommendation.
  - Giữ nguyên FairFeed controls dạng sheet thu gọn để không làm rối màn hình.

---

## 4. Điều tra lỗi Admin Seller Reject (Stage 4)

- **Kiểm tra hợp đồng Frontend ↔ Backend (chỉ đọc Backend):**
  - `apps/web/src/lib/api/routing.ts` (line 79) đã ánh xạ `PATCH /admin/seller-applications/{id}`.
  - `apps/web/src/app/admin/seller/page.tsx` gửi `{ decision: 'approved' | 'rejected' }`, khớp `supabase/functions/_shared/admin.ts` (line 107).
  - Trước đây `requestBusiness` trong `apps/web/src/lib/api/commerce.ts` chỉ ném `result.error.message`, làm mất `code` và `request_id` khi Backend từ chối thao tác.
- **Sửa lỗi Frontend:**
  - Cập nhật `requestBusiness` để kèm `Mã lỗi` và `Request ID` trong thông báo lỗi hiển thị tại `ManagementDirectory` (`role="alert"`), không tự cập nhật trạng thái giả.
- **Trạng thái kiểm thử mutation trên Hosted Test DB:** **BLOCKED** (không tự ý từ chối hồ sơ Seller thật trên DB dùng chung; cần bản ghi test chuyên dụng để kiểm chứng runtime).

---

## 5. Thiết kế lại Smart Compare (Stage 5)

- **Web (`apps/web/src/app/so-sanh/page.tsx`):**
  - Loại bỏ 2 hàm `handleCopySummary` trùng lặp bị lồng nhầm bên trong `.map()` (giảm cảnh báo ESLint).
  - Nâng cấp bộ chọn sản phẩm từ dạng chip dày đặc sang **lưới thẻ sản phẩm có ô tìm kiếm và `ProductThumbnail`**, đánh dấu chọn trực quan (`✓` / `+`).
  - Ghi chú trung thực: `MOCK_PRODUCTS` trong chế độ Demo chưa có URL ảnh thật nên fallback gọn về thẻ chữ cái.
- **Mobile (`apps/mobile/src/app/research/compare.tsx`):**
  - Chuyển danh sách chip dọc sang dải thẻ chọn sản phẩm cuộn ngang có `ProductVisual` (`thumbnailUrl`), tên và giá rõ ràng.
  - Bổ sung `thumbnailUrl` cho các thẻ phân tích chi tiết.

---

## 6. Kết quả kiểm thử tổng hợp

| Hạng mục | Kết quả | Ghi chú |
| --- | --- | --- |
| Web `npm run lint` | **PASS** (0 errors) | 6 warnings (giảm từ 7 sau khi dọn duplicate trong `so-sanh/page.tsx`) |
| Web `npx next typegen` & `npx tsc --noEmit` | **PASS** | 0 lỗi |
| Web `npm run build` | **PASS** | 37/37 routes, compile 2.5s, TS 3.8s |
| Mobile `npx tsc --noEmit` | **PASS** | 0 lỗi |
| Mobile `npx expo lint` | **PASS** | 0 lỗi |
| Mobile `npx expo-doctor` | **PASS** | 20/20 checks |
| Mobile Unit Tests (`src/tests/*.test.ts`) | **PASS** | 53/53 passed |
| Live Browser `localhost:3000/san-pham` | **PASS** | 20/20 ảnh load, không tràn ngang |
| Live Browser `localhost:3000/ai` (Guest) | **PASS** | Redirect `/dang-nhap` đúng guard |
| Live Browser `localhost:3000/so-sanh` | **PASS** | Có ô tìm kiếm, không tràn ngang |
| Admin Seller Reject mutation thật | **BLOCKED** | DB dùng chung — không tự ý thao tác hồ sơ thật |
| Mobile Native Runtime (iOS/Android thật) | **NOT VERIFIED** | Chưa chạy trên thiết bị thật / Emulator |

---

## 7. Blocker / Đề xuất cho Thành viên B (Backend)

1. Bổ sung trường `poster_url` (hoặc quy trình trích frame bìa) cho `VideoCard` để hiển thị ảnh bìa video gốc thay vì dùng fallback ảnh sản phẩm liên kết.
2. Cân nhắc trả kèm `thumbnail_url` trong `POST /ai/chat` (`AiAnswer.products`) để Frontend không phải gọi thêm `GET /products?limit=100` để ghép ảnh.
3. Cung cấp 1 hồ sơ Seller test chuyên dụng nếu cần nghiệm thu end-to-end nút **Từ chối** ở `/admin/seller`.
