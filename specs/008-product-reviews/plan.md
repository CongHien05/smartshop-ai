# Kế hoạch — Đánh giá sản phẩm

**Nhánh Git** `codex/sprint-17a-product-reviews` · **Mốc** `d314550e` · **Cổng** thiết kế đã duyệt

## Tóm tắt và bối cảnh kỹ thuật

Một migration PostgreSQL, API v1 trên Supabase Edge/Deno, giao diện Next.js và Expo Android hiện có. Tách đọc và ghi theo gateway công khai/riêng hiện tại. Dùng chung hợp đồng, bộ phân trang và định dạng lỗi. Hiển thị đánh giá tại chi tiết sản phẩm, mở biểu mẫu từ dòng đơn đã giao, thêm tab Đánh giá trong Admin Web.

## Kiểm tra Hiến chương

| Nguyên tắc | Trước thiết kế | Sau thiết kế |
|---|---|---|
| I | Chờ duyệt Sprint 17A | Spec, hợp đồng và phân tích đã được duyệt |
| II | Dùng Auth, RBAC và RLS hiện có | Phân quyền gateway, RPC, RLS/ACL và loại trường định danh khỏi phản hồi |
| III | Dùng đơn và dòng đơn hiện có | FK kép, UNIQUE và audit cùng giao dịch |
| IV | Giữ hợp đồng catalogue và AI | Thống kê tính từ dữ liệu đánh giá, không đưa vào Gemini/Recommendation |
| V | Web và Android dùng API v1 | Cùng hợp đồng đọc/ghi, quyền Admin qua giao diện Web |
| VI | Xác định các nhánh nghiệp vụ bắt buộc | Đề xuất ca DB, Edge, Web/Android và ghi trạng thái thực tế |
| VII | Chỉ đọc, đăng và ẩn | Một bảng, một migration và bốn endpoint |
| VIII | Đánh dấu phạm vi mở rộng SRS | REV-01–06 nối tới câu chuyện, nhiệm vụ và tiêu chí nghiệm thu |

## Cấu trúc và thứ tự

1. Sau duyệt, tạo `supabase/migrations/20261220180000_product_reviews.sql`. Thêm bảng/index, cập nhật ràng buộc audit theo hướng thêm đúng một cặp hợp lệ, sau đó cấp RLS/ACL và RPC vào cùng migration.
2. Tái sử dụng gateway trong `supabase/functions`. Đăng ký trong `_shared/router.ts`, dùng `api-v1-public/index.ts` để đọc và `api-v1-private/index.ts` để ghi/kiểm duyệt. Giữ kiểm tra Auth/RBAC hiện có; đăng ký định tuyến theo phương thức ở Web BFF và Android. Áp dụng CSRF hiện có cho mọi ghi qua BFF.
3. Tại Web, dùng API module `apps/web/src/lib/api/commerce.ts` và trang `san-pham/[id]`, `don-hang/[id]`, `admin/noi-dung`. Tại Android, dùng `apps/mobile/src/lib/api/endpoints.ts`, `product/[id].tsx` và `orders/[id].tsx`. Dùng component/kiểu hiện tại, trạng thái tải/rỗng/lỗi, safe area và vùng chạm 44×44 hiện có.
4. Chạy các ca cục bộ trong quickstart sau duyệt và ghi kết quả theo nền tảng. Với API GET đánh giá bỏ cache tại HTTP và Web fetch. Làm mới danh sách và thống kê cùng lúc sau tạo, khi trở lại màn hình, hoặc khi người dùng yêu cầu.

## Tài liệu và quyết định

[Đặc tả](spec.md) · [Nghiên cứu](research.md) · [Dữ liệu](data-model.md) · [Hợp đồng](contracts/reviews-v1.md) · [Nghiệm thu](quickstart.md) · [Nhiệm vụ](tasks.md)

Không cần dịch vụ mới. Tham chiếu quy tắc PostgreSQL cho [RLS](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) và [hàm có quyền của chủ sở hữu](https://www.postgresql.org/docs/current/sql-createfunction.html).
