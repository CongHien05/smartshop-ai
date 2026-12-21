# Nhiệm vụ — Đánh giá sản phẩm

Chỉ bắt đầu sau khi Project Lead duyệt. Các đường dẫn mới dùng cho triển khai dự kiến.

## Giai đoạn 1 — Thiết lập

- [X] T001 Khóa hợp đồng REV-01–06 và các ca RV-T01–05 trong `specs/008-product-reviews/contracts/reviews-v1.md` và `specs/008-product-reviews/quickstart.md`.

## Giai đoạn 2 — Nền tảng

- [X] T002 Tạo migration `supabase/migrations/20261220180000_product_reviews.sql` với PK/FK/UNIQUE, index, chuẩn hóa văn bản và CHECK theo [data-model.md](data-model.md) cho ProductReview.id, ProductReview.product_id, ProductReview.order_id, ProductReview.buyer_id, ProductReview.stars, ProductReview.body, ProductReview.created_at, ProductReview.hidden_at. Định nghĩa RLS/ACL cho bảng và RPC, cùng helper boolean tái sử dụng RLS của catalogue reader.
- [X] T003 Thêm kiểm thử bảng, ràng buộc, RLS và ACL trong `supabase/tests/database/product_reviews_test.sql` (RV-T02/03/05).

## Giai đoạn 3 — US1 / Đọc công khai

- [X] T004 [US1] Bổ sung RPC công khai, phân trang và thống kê trong `supabase/migrations/20261220180000_product_reviews.sql`. Đăng ký GET ở `supabase/functions/_shared/router.ts` và `supabase/functions/api-v1-public/index.ts`.
- [X] T005 [P] [US1] Gắn mục đánh giá vào `apps/web/src/app/san-pham/[id]/page.tsx` qua `apps/web/src/lib/api/commerce.ts` và allowlist `apps/web/src/lib/api/routing.ts`. Áp dụng fetch không cache.
- [X] T006 [P] [US1] Gắn mục đánh giá vào `apps/mobile/src/app/product/[id].tsx` qua `apps/mobile/src/lib/api/endpoints.ts` và phân luồng theo phương thức trong `apps/mobile/src/lib/api/routing.ts`.
- [X] T007 [US1] Kiểm tra trang, thống kê, visibility, cache và trường công khai trong `supabase/tests/edge/product_reviews_test.ts` và `specs/008-product-reviews/quickstart.md` (RV-T01).

## Giai đoạn 4 — US2 / Đăng đánh giá

- [X] T008 [US2] Bổ sung RPC Customer và kiểm tra dòng đơn trong `supabase/migrations/20261220180000_product_reviews.sql`, đăng ký POST trong `supabase/functions/_shared/router.ts` và `supabase/functions/api-v1-private/index.ts`.
- [X] T009 [P] [US2] Thêm biểu mẫu và thao tác BFF có CSRF tại `apps/web/src/app/don-hang/[id]/page.tsx`, `apps/web/src/lib/api/commerce.ts` và `apps/web/src/lib/api/routing.ts`.
- [X] T010 [P] [US2] Thêm biểu mẫu tại `apps/mobile/src/app/orders/[id].tsx` và POST vào gateway riêng qua `apps/mobile/src/lib/api/endpoints.ts` và `apps/mobile/src/lib/api/routing.ts`.
- [X] T011 [US2] Kiểm tra hợp đồng ghi và xung đột tại `supabase/tests/edge/product_reviews_test.ts`, `supabase/tests/database/product_reviews_test.sql` và `specs/008-product-reviews/quickstart.md` (RV-T02/03/05).

## Giai đoạn 5 — US3 / Kiểm duyệt

- [X] T012 [US3] Thêm RPC Admin và audit nguyên tử theo [data-model.md](data-model.md) với AuditLog.action, AuditLog.target_type, AuditLog.target_id, AuditLog.actor_id, AuditLog.request_id trong `supabase/migrations/20261220180000_product_reviews.sql`. Đăng ký hai route trong `supabase/functions/_shared/router.ts` và `supabase/functions/api-v1-private/index.ts`.
- [X] T013 [US3] Thêm tab đánh giá ở `apps/web/src/app/admin/noi-dung/page.tsx` và BFF tại `apps/web/src/lib/api/routing.ts` với client `apps/web/src/lib/api/commerce.ts`.
- [X] T014 [US3] Kiểm tra phân quyền, thao tác lặp/cạnh tranh và rollback audit trong `supabase/tests/database/product_reviews_test.sql`, `supabase/tests/edge/product_reviews_test.ts` và `specs/008-product-reviews/quickstart.md` (RV-T04/05).

## Giai đoạn 6 — Nghiệm thu

- [X] T015 Ghi kết quả các ca và bằng chứng Web/Android tại `specs/008-product-reviews/quickstart.md`.

## Thứ tự thực hiện

T001 → T002 → US1 → US2 → US3 → T015. T003 bổ sung theo từng RPC. Với mỗi câu chuyện, Web và Android có thể triển khai song song sau khi khóa hợp đồng tương ứng. Giữ toàn bộ SQL trong một migration được hoàn thiện trước khi chạy.
