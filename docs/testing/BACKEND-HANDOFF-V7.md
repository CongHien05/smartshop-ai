# SMARTSHOP AI — BACKEND INTEGRATION HANDOFF V7

**Nhánh Frontend:** `fix/member-a-final-ui-qa`  
**Phạm vi:** Tài liệu bàn giao cho Thành viên B (Backend) — Frontend chưa chỉnh sửa `supabase/`, migrations, RLS hay database.

Web và Mobile đã được nâng cấp phần media, AI Chat và giao diện so sánh sản phẩm. Hiện cần Backend phối hợp thống nhất 3 hạng mục:

---

## 1. Video Cover (`poster_url`)

- **Đề xuất:** Trả thêm `poster_url: string | null` trong `GET /videos/feed` và API chi tiết video nếu phù hợp.
- **Yêu cầu:**
  - Ảnh bìa tương ứng với video thật.
  - Có quyền truy cập phù hợp và xử lý thời hạn URL nếu dùng signed URL.
- **Hiện trạng Frontend:** Đang dùng fallback tạm là ảnh sản phẩm liên kết (`firstProd?.thumbnail_url`) trên Mobile Home; sẽ ưu tiên `poster_url` ngay khi Backend hỗ trợ.

## 2. AI Chat Product Thumbnail (`thumbnail_url`)

- **Đề xuất:** Trả thêm `thumbnail_url: string | null` trong từng sản phẩm thuộc response `POST /ai/chat` (`products[]`).
- **Mục tiêu:** Web/Mobile hiển thị ảnh sản phẩm trực tiếp trong thẻ gợi ý AI mà không phải gọi bổ sung `GET /products?limit=100` để ghép ảnh.

## 3. Seller Reject Test (dữ liệu test riêng)

- **Endpoint hiện tại:** `PATCH /admin/seller-applications/{id}`
- **Payload:** `{ "decision": "rejected" }`
- **Yêu cầu:** Cung cấp 1 hồ sơ Seller test riêng ở trạng thái `pending`, được phép từ chối để kiểm thử E2E mà không ảnh hưởng Seller và dữ liệu thật đang dùng chung trên Hosted Test.
- **Hỗ trợ debug từ Frontend:** `requestBusiness` tại `apps/web/src/lib/api/commerce.ts` đã hiển thị kèm `Mã lỗi` và `Request ID` khi thao tác thất bại.

---

## Yêu cầu phối hợp

- Kiểm tra sự phù hợp với API Design đã duyệt.
- Đánh giá tương thích ngược cho Web/Mobile.
- Thống nhất phạm vi thay đổi trước khi triển khai.
- Không phá dữ liệu Hosted Test.
- Cung cấp kết quả kiểm thử và thông báo khi sẵn sàng tích hợp.

Sau khi Backend hoàn tất, Frontend sẽ cập nhật adapter và kiểm thử lại Real Mode trên cả Web và Mobile.

Xem thêm báo cáo Frontend V7: [MEMBER-A-V7-UX-FUNCTIONAL-RECOVERY.md](MEMBER-A-V7-UX-FUNCTIONAL-RECOVERY.md).
