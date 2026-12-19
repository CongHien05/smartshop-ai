# Hạn chế đã biết (Mobile V5)

## Chưa kiểm chứng
- **Chưa chạy trên emulator/thiết bị Android thật** (máy phát triển không có Android SDK/`adb`). Các điều sau **chưa được xác minh trên thiết bị**: phát video thực, vuốt snap, hành vi dừng khi ở nền, bàn phím/safe-area, nút Back, hiệu năng, mức tiêu thụ pin.
- **Chưa build APK**; `eas.json` đã có nhưng cần tài khoản Expo để chạy.
- Chưa có kiểm thử giao diện tự động (component/e2e). Kiểm thử hiện có là unit test cho logic thuần (`src/tests/`).
- Chưa đo FPS; **không** khẳng định 60 FPS.

## Đang là Demo (không phải dữ liệu/giao dịch thật)
- Catalog, giỏ hàng, địa chỉ, đơn hàng, thao tác Seller đều ở bộ nhớ phiên (`AppStoreProvider`), mất khi mở lại app. Chỉ trạng thái phiên Demo dùng `expo-secure-store`.
- Đăng nhập/đăng ký/quên mật khẩu **không** tạo phiên Supabase thật.
- Checkout Demo **không** gọi `POST /checkout/quote`; số tiền hiển thị là ước tính. Backend là nguồn xác thực cuối cùng cho giá, tồn kho, phí vận chuyển.
- Video là MP4 mẫu công khai từ `commondatastorage.googleapis.com`; **không** có link ký hết hạn như Real mode. Cần mạng để phát. Chú thích TrustLens là dữ liệu biên soạn thủ công gắn theo video mẫu — các video mẫu có thể không minh họa đúng nội dung được mô tả; đây là fixture để kiểm thử giao diện, không phải nội dung đã kiểm chứng.
- Nút Thích chỉ là hành vi Demo cục bộ; không có API Like/Comment.
- Upload video của Seller chưa hoạt động (cần `POST /seller/videos/upload-session` + Storage).

## Về AI
- Gợi ý là **thuật toán xếp hạng heuristic có trọng số**, không phải mô hình học máy đã huấn luyện.
- "AI Shopping" Demo là bộ lọc từ khóa + ngưỡng giá, **không phải LLM**.
- "Hỏi video" chỉ truy xuất chú thích có sẵn, **không** nhận dạng hình ảnh/giọng nói.
- Đánh giá trong AI Lab (mobile) là bản rút gọn; bản đầy đủ 4 mô hình ở Web `/ai-lab`. Tập dữ liệu nhỏ (10 sản phẩm, 6 video) nên số liệu chỉ có giá trị minh họa.

## Chưa triển khai
- Frame2Shop; Ask This Moment dựa trên đa phương thức thật (xem `MULTIMODAL-RESEARCH-PROPOSAL.md`).
- Màn hình Admin trên mobile (Admin chỉ ở Web theo phạm vi đã duyệt).
- Chỉnh sửa/tạo sản phẩm Seller đầy đủ, quản lý đơn của Seller, quản lý địa chỉ độc lập.
