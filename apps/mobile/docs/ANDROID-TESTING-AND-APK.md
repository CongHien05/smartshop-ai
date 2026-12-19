# Hướng dẫn kiểm thử Android & Build APK

> **Trạng thái thực tế:** Máy phát triển hiện **không có** Android Studio/SDK/`adb` (`ANDROID_HOME` trống). Vì vậy **chưa có** kết quả kiểm thử trên emulator hoặc thiết bị thật, và **chưa có APK nào được build**. Tài liệu này mô tả quy trình để thực hiện khi có môi trường.

## 1. Kiểm tra tĩnh (đã chạy được trên máy hiện tại)
```powershell
$env:npm_config_cache = "D:\dev-cache\npm"
$env:TEMP = "D:\dev-cache\temp"; $env:TMP = "D:\dev-cache\temp"
cd d:\dongve\smartshop-ai\apps\mobile
npx tsc --noEmit
npx expo lint
npx expo-doctor
npx expo export --platform android --output-dir .tmp-export   # kiểm tra Metro bundle, xóa thư mục sau khi chạy
```

## 2. Cách A — Máy Android thật (không cần cài Android Studio)
1. Cài **Expo Go** (hoặc Development Build, xem mục 4) trên điện thoại.
2. Điện thoại và máy tính cùng mạng Wi‑Fi.
3. Chạy `npx expo start`, quét mã QR bằng Expo Go.
4. Lưu ý: `expo-video` và `expo-secure-store` là native module. Nếu Expo Go không khớp phiên bản SDK, dùng Development Build.

## 3. Cách B — Android Emulator
1. Cài Android Studio → SDK Manager → tạo AVD (khuyến nghị Pixel 6, API 34+).
2. Đặt `ANDROID_HOME` (thường `%LOCALAPPDATA%\Android\Sdk`) và thêm `platform-tools` vào `PATH`.
3. Khởi động AVD, chạy `npx expo start --android`.
4. Lưu ý dung lượng: ổ C có thể thiếu chỗ — đặt AVD/SDK sang ổ D qua `ANDROID_AVD_HOME`/SDK location trước khi cài.

## 4. Build APK nội bộ bằng EAS (cần tài khoản Expo)
`eas.json` đã có profile `preview` (APK, phân phối nội bộ) và `development` (dev client).
```powershell
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview
```
- Không đưa keystore/credentials vào mã nguồn (`*.jks` đã nằm trong `.gitignore`).
- Không tự động đưa lên Google Play.

## 5. Danh sách kiểm thử thủ công cần chạy khi có thiết bị
| # | Kịch bản | Kết quả mong đợi |
|---|---|---|
| 1 | Tab **Khám phá**, vuốt lên/xuống | Mỗi lần snap đúng 1 video, chỉ video đang hiển thị phát |
| 2 | Chuyển sang tab khác | Video dừng ngay |
| 3 | Đưa app về nền rồi mở lại | Video dừng khi ở nền |
| 4 | Chạm mốc TrustLens | Video tua đúng giây |
| 5 | Mất mạng khi đang xem | Hiện trạng thái lỗi + nút **Thử lại** |
| 6 | Bàn phím + form Checkout | Không che ô nhập, không chồng vùng an toàn |
| 7 | Nút Back của Android | Quay lại màn hình trước, không thoát đột ngột |
| 8 | Màn hình nhỏ (5") và lớn (6.7") | Không tràn, bottom sheet cuộn được |
