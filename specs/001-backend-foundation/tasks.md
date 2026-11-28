# Công việc triển khai — Backend Foundation

**Đầu vào** — [Spec](spec.md) · [Plan](plan.md) · [Mô hình dữ liệu](data-model.md) · [Hợp đồng](contracts/api-v1.md) · [Quickstart](quickstart.md)
**Trạng thái** — Tất cả nhiệm vụ chờ triển khai. Các đường dẫn mã bên dưới là dự kiến. Tệp migration dùng tiền tố thời gian do CLI cấp, giữ thứ tự như liệt kê.

## Giai đoạn 1 — Chuẩn bị

- [ ] T001 **B** xác nhận quyền, môi trường được phép, toolchain, chủ secrets, tài khoản giả và lịch thông báo A trong `docs/testing/backend-foundation-environment.md`. **Phụ thuộc** cổng triển khai của plan. **AC** BF-AC-01/02/08, có hướng dẫn tái lập và mẫu evidence đã lọc. **Kiểm** kiểm kê phiên bản và phạm vi quyền, review thiết lập local/hosted và điều kiện trước khi cấp quyền. **Yêu cầu** BF-FR-01/07, BF-SR-01.
- [ ] T002 [P] **B** khởi tạo local stack trong `supabase/config.toml` và cấu hình Deno cho tác vụ `test:foundation` tại `supabase/functions/deno.json`. **Phụ thuộc** T001. **AC** BF-AC-01/08, local stack dựng được theo phiên bản ghi và cấu hình test có điểm chạy ổn định. **Kiểm** khởi động trên môi trường thử sạch, ghi lỗi và phiên bản. **Yêu cầu** BF-FR-01/07.
- [ ] T003 [P] **B** đặt quy tắc ignore và mẫu cấu hình đã lọc tại `.gitignore`, `.env.example`. **Phụ thuộc** T001. **AC** BF-AC-02, chỉ công khai URL/publishable key ở phần client, 0 giá trị bí mật xuất hiện. **Kiểm** `git check-ignore` với env thật và rà placeholder, fixture, log và đầu ra build hiện có. **Yêu cầu** BF-SR-01.

## Giai đoạn 2 — Nền dùng chung

- [ ] T004 **B** tạo migration `supabase/migrations/*_foundation_schema_roles.sql` cho schema `app`, vai trò, chủ đối tượng và quyền mặc định từ chối. **Phụ thuộc** T002/T003. **AC** BF-AC-01/03, schema ngoài Data API, runtime/writer tách biệt và không có quyền rộng. **Kiểm** cấu hình Data API, pgTAP kiểm chủ/quyền mặc định, đối chiếu Database §8.1. **Yêu cầu** BF-FR-02, BF-SR-03.

## Giai đoạn 3 — US1 · Tái lập môi trường và dữ liệu mẫu (P0)

Có thể nghiệm thu độc lập bằng DB local, không phụ thuộc UI.

- [ ] T005 [US1] **B** viết ca kiểm kê và ràng buộc trong `supabase/tests/database/schema_test.sql`. **Phụ thuộc** T004. **AC** BF-AC-01, ca sai FK/CHECK/UNIQUE bị từ chối và có kiểm đúng 16 bảng. **Kiểm** xác nhận bộ ca nhận ra schema thiếu trước khi áp dụng các nhóm T006–T009. **Yêu cầu** BF-FR-02.
- [ ] T006 [US1] **B** thêm `supabase/migrations/*_foundation_identity.sql` cho danh tính, vai trò và hồ sơ Seller theo DB §4.1–4.3. Đối chiếu cột tại [data-model.md](data-model.md) — `profiles.id`, `user_roles.user_id`, `user_roles.role`, `seller_applications.customer_id`, `seller_applications.status`. **Phụ thuộc** T005. **AC** BF-AC-01, kiểu, khóa và mặc định khớp nguồn. **Kiểm** nhóm identity của T005 với UUID Auth thử. **Yêu cầu** BF-FR-02/03.
- [ ] T007 [US1] **B** thêm `supabase/migrations/*_foundation_catalog.sql` cho shop/danh mục/sản phẩm/ảnh theo DB §4.4–4.7. Đối chiếu cột tại [data-model.md](data-model.md) — `shops.owner_id`, `categories.slug`, `products.shop_id`, `products.category_id`, `products.price_amount`, `products.stock_quantity`, `products.status`, `product_images.product_id`, `product_images.position`, `product_images.storage_path`. **Phụ thuộc** T006. **AC** BF-AC-01, liên kết chủ/shop và dữ liệu catalog đúng nguồn. **Kiểm** nhóm catalog của T005, gồm khóa, giá và tồn. **Yêu cầu** BF-FR-02.
- [ ] T008 [US1] **B** thêm `supabase/migrations/*_foundation_orders.sql` cho địa chỉ, giỏ, checkout_requests và đơn theo DB §4.8–4.13. Đối chiếu cột tại [data-model.md](data-model.md) — `addresses.customer_id`, `carts.customer_id`, `cart_items.cart_id`, `cart_items.product_id`, `cart_items.quantity`, `checkout_requests.id`, `checkout_requests.customer_id`, `checkout_requests.idempotency_key`, `checkout_requests.request_hash`, `checkout_requests.status`, `orders.shop_id`, `orders.buyer_id`, `orders.checkout_request_id`, `orders.status`, `orders.payment_method`, `orders.total_amount`, `order_items.order_id`, `order_items.product_id`, `order_items.shop_id`, `order_items.product_name`, `order_items.unit_price`, `order_items.quantity`. **Phụ thuộc** T007. **AC** BF-AC-01, khóa cùng buyer/shop đúng, trạng thái và snapshot theo nguồn. **Kiểm** nhóm giỏ/đơn của T005, gồm tham chiếu chéo. **Yêu cầu** BF-FR-02.
- [ ] T009 [US1] **B** thêm `supabase/migrations/*_foundation_media_audit.sql` theo DB §4.14–4.16. Đối chiếu cột tại [data-model.md](data-model.md) — `videos.shop_id`, `videos.storage_path`, `videos.upload_status`, `videos.is_public`, `video_products.video_id`, `video_products.product_id`, `video_products.shop_id`, `audit_logs.actor_id`, `audit_logs.request_id`, `audit_logs.action`, `audit_logs.target_type`. **Phụ thuộc** T008. **AC** BF-AC-01, metadata media và audit đúng ranh giới, đủ 16 bảng. **Kiểm** T005, nhất là FK cùng shop và kiểm kê. **Yêu cầu** BF-FR-02.
- [ ] T010 [US1] **B** bổ sung `supabase/seed.sql` và `supabase/tests/fixtures/bootstrap.ts` theo dữ liệu giả và UUID Auth thực của người dùng thử. **Phụ thuộc** T009. **AC** BF-AC-01/02, tạo đủ vai trò và ít nhất hai người mua, hai shop, không chứa secrets. **Kiểm** tái tạo fixture từ DB trống, kiểm FK và rà dữ liệu nhạy cảm. **Yêu cầu** BF-FR-01/02, BF-SR-01.
- [ ] T011 [US1] **B** ghi diễn tập khôi phục tại `supabase/tests/database/restore.md` và bằng chứng local tại `docs/testing/backend-foundation-local.md`. **Phụ thuộc** T010. **AC** BF-AC-01/08, có một lần dựng từ trắng và một lần khôi phục riêng DB/seed. **Kiểm** khôi phục vào DB local cô lập, kiểm kê và chạy lại ràng buộc theo Quickstart. **Yêu cầu** BF-FR-01/02/07.

## Giai đoạn 4 — US2 · Phân quyền và cô lập theo giao dịch (P0)

Nghiệm thu local và trên Supabase được phép bằng JWT thật. Đối chiếu các ca SRS phù hợp `TC-AUTH-01/06/07` và các ca UC-01 được phân cho feature tài khoản.

- [ ] T012 [US2] **B** đặt ma trận quyền, ACL và ngữ cảnh local trong `supabase/tests/database/access_test.sql`. **Phụ thuộc** T010. **AC** BF-AC-03/04, phân biệt vai trò, chéo chủ/shop và ngữ cảnh thiếu/sai. **Kiểm** chạy pgTAP bằng vai trò thực thi tương ứng, gồm kết nối dùng lại qua commit/rollback. **Yêu cầu** BF-FR-03, BF-SR-03/04.
- [ ] T013 [US2] **B** hoàn tất RLS, giới hạn hàm và grants theo DB §8 tại `supabase/migrations/*_foundation_rls.sql`. **Phụ thuộc** T012. **AC** BF-AC-03, quyền theo hàng/cột đúng phạm vi, runtime không ghi trực tiếp hoặc đổi role. **Kiểm** chạy T012 và đối chiếu quyền mặc định, allowlist EXECUTE và schema Data API. **Yêu cầu** BF-FR-03, BF-SR-03.
- [ ] T014 [P] [US2] **B** triển khai giao dịch cùng kết nối và ngữ cảnh cục bộ trong `supabase/functions/_shared/db.ts`. **Phụ thuộc** T013. **AC** BF-AC-04, hai danh tính và Guest độc lập sau commit/rollback. **Kiểm** T012 và ca transaction ở `supabase/tests/edge/db_context_test.ts`. **Yêu cầu** BF-SR-03/04.
- [ ] T015 [P] [US2] **B** chốt phiên bản SDK/cấu hình Auth và thực hiện xác minh JWT trong `supabase/functions/_shared/auth.ts`. **Phụ thuộc** T013. **AC** BF-AC-03, xác minh dự án/chữ ký/audience/expiry/sub và quyền server. **Kiểm** `supabase/tests/edge/auth_test.ts` với thiếu JWT, sai dự án, hết hạn và role sai. Ghi ca UC-01 thuộc feature tài khoản. **Yêu cầu** BF-FR-03, BF-SR-02.
- [ ] T016 [US2] **B** kiểm DB/pool/Auth trên Supabase Dev/Test qua `supabase/tests/hosted/access_test.ts` và ghi `docs/testing/backend-foundation-hosted.md`. **Phụ thuộc** T014/T015, môi trường và quyền được xác nhận. **AC** BF-AC-03/04/08, 100% ca quyền Foundation đạt và 0 ca lẫn ngữ cảnh. **Kiểm** JWT thật, ghi thời hạn Dev/Test, xác minh chặn Data API và role/grant, hai tài khoản/hai shop/Guest trên pool qua commit/rollback. Ghi phạm vi chứng minh của mỗi lớp. **Yêu cầu** BF-FR-03/07, BF-SR-02/03/04.

## Giai đoạn 5 — US3 · Hợp đồng Edge, Web và Expo (P0)

B có thể kiểm routing bằng fixture độc lập. A/B nghiệm thu chặng client tại T023 khi đủ handler và adapter.

- [ ] T017 [US3] **B** tạo ca hợp đồng ở `supabase/tests/edge/contract_test.ts` và fixture giả đã lọc tại `supabase/tests/fixtures/api-v1.json`. **Phụ thuộc** T002/T003. **AC** BF-AC-05, có 38 cặp đúng nhóm, ca thành công, validation, quyền và gateway/mạng. **Kiểm** so ma trận với API §4, so lỗi/header/status theo §2–6 và đối chiếu phạm vi route. **Yêu cầu** BF-FR-04/05/06, BF-SR-01.
- [ ] T018 [US3] **B** triển khai routing và helper response tại `supabase/functions/_shared/router.ts`, `supabase/functions/_shared/http.ts`. **Phụ thuộc** T017. **AC** BF-AC-05, phương thức/đường dẫn hợp lệ, validation và lỗi dùng chung, không đăng ký route mới. **Kiểm** chạy T017, gồm `204`, `400`, `401`, `403`, `404` và các header áp dụng. **Yêu cầu** BF-FR-04/05.
- [ ] T019 [US3] **B** nối hai điểm vào ở `supabase/functions/api-v1-public/index.ts`, `supabase/functions/api-v1-private/index.ts` và cờ riêng trong `supabase/config.toml`. **Phụ thuộc** T014/T015/T018. **AC** BF-AC-03/05, 7 PUB theo Guest và 31 route bảo vệ, chỉ gắn handler đã được feature duyệt. **Kiểm** T017 và ca gateway đã được phép trong `supabase/tests/hosted/edge_gateway_test.ts`, ghi nơi trả lỗi và bề mặt đã chạy. **Yêu cầu** BF-FR-04/05, BF-SR-02/04.

## Giai đoạn 6 — US4 · Quyền Storage theo đối tượng (P0)

Dùng bucket và đối tượng thử, đối chiếu hành vi local và Dev/Test, giữ nguyên bề mặt API Approved.

- [ ] T020 [US4] **B** đặt ca quyền Storage theo fixture tại `supabase/tests/edge/storage_test.ts`. **Phụ thuộc** T010/T013. **AC** BF-AC-06, ca đúng/sai đối tượng, chéo shop, thiếu quyền, hết hạn, ghi đè và chưa xác minh. **Kiểm** phân biệt hạn phiên, hạn quyền Storage và cache link cũ. **Yêu cầu** BF-SR-05.
- [ ] T021 [US4] **B** thiết lập bucket, policy và giới hạn ký theo đối tượng tại `supabase/migrations/*_foundation_private_storage.sql`, `supabase/functions/_shared/storage.ts`. **Phụ thuộc** T015/T020 và môi trường được phép khi thử hosted. Phần ghi báo cáo nối sau T016. **AC** BF-AC-06, bucket private và 0 ca truy cập trái quyền. **Kiểm** chạy T020 local và bộ `supabase/tests/hosted/storage_test.ts`, lưu bằng chứng trong `docs/testing/backend-foundation-hosted.md`. **Yêu cầu** BF-SR-01/05, BF-FR-07.

## Giai đoạn 7 — Bàn giao và kiểm chứng chung

- [ ] T022 **B** chuẩn bị bàn giao trong `docs/testing/backend-foundation-handoff.md` theo [mẫu contract](contracts/api-v1.md). **Phụ thuộc** T016/T019/T021. **AC** BF-AC-05/07/08, có ma trận, ca PUB/bảo vệ/lỗi, ví dụ, fixture, cấu hình công khai, trạng thái route và bằng chứng đã lọc. **Kiểm** đối chiếu API, GitHub và các kết quả từ local/hosted, rà dữ liệu nhạy cảm. **Yêu cầu** BF-FR-04/05/06/07, BF-SR-01.
- [ ] T023 **A chủ trì, B đối chiếu** ghi kết quả ở `docs/testing/backend-foundation-integration.md` khi có handler Approved, Web proxy, Expo adapter và môi trường/thiết bị đã xác nhận. **Phụ thuộc** T022 và điều kiện tích hợp của A. **AC** BF-AC-07/08, cùng ca PUB, bảo vệ và lỗi qua Edge, Web, Android. Kết quả iOS theo bản dựng và ca thực chạy. **Kiểm** `TC-PLAT-01/02` theo phạm vi đại diện, so status/body/mã lỗi/header. **Yêu cầu** BF-FR-06/07.
- [ ] T024 **B** tổng hợp ca và phạm vi nghiệm thu ở `docs/testing/backend-foundation-evidence.md`, liên kết báo cáo của A. **Phụ thuộc** T011/T016/T019/T021/T023, ghi rõ ca chưa kiểm chứng nếu bị chặn. **AC** BF-AC-02/08, mọi yêu cầu có AC/ca và trạng thái, 0 bí mật trong tài liệu, log, fixture và gói đã kiểm. **Kiểm** rà evidence theo lớp, so checklist và phạm vi route sẵn sàng. **Yêu cầu** BF-FR-07, BF-SR-01.

## Phụ thuộc và thứ tự thực hiện

- T001 mở T002 và T003 chạy song song. T004 chốt nền của US1. Bốn nhóm migration US1 có thứ tự FK bắt buộc. T011 có thể chạy cùng US2 sau khi có fixture T010.
- Sau T013, T014 và T015 có thể chạy song song. T016 cần cả hai và quyền Dev/Test. US3 có thể viết bộ ca T017/T018 song song với US2 khi T002/T003 đã đạt, T019 cần DB/Auth trước khi nối.
- US4 dùng nền quyền và fixture đã có. T021 và T016 phối hợp ghi cùng file bằng chứng, hoàn tất phần ghi T016 trước khi ghép phần chứng minh Storage. T022 chờ xác minh theo từng lớp.
- US1 là mốc local độc lập đầu tiên. Mốc hosted theo sau với US2–US4. T023 là mốc tích hợp do A/B phối hợp, có thể chờ các feature cung cấp handler đã duyệt. Trạng thái chưa kiểm chứng được ghi ở mốc liên quan.
