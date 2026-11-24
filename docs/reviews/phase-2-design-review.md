# SMARTSHOP AI — RÀ SOÁT THIẾT KẾ GIAI ĐOẠN 2

- **Ngày rà soát** — 24/11/2026
- **Kết luận** — **READY WITH CONDITIONS**
- **Trạng thái** — Chờ hai thành viên xem xét và phê duyệt.

## 1. Tài liệu đã kiểm tra

- **Giai đoạn 1 đã phê duyệt.** [SRS 1.1](../SRS-SmartShop-AI-v1.1.md) · [Hiến chương 0.3.0](../../.specify/memory/constitution.md) · [ADR-001](../decisions/ADR-001-mvp-scope.md)
- **Thiết kế Giai đoạn 2 ở trạng thái Draft.** [Kiến trúc hệ thống 1.0](../architecture/SYSTEM-ARCHITECTURE-v1.0.md) · [Thiết kế cơ sở dữ liệu 1.0](../database/DATABASE-DESIGN-v1.0.md) · [Thiết kế API 1.0](../api/API-DESIGN-v1.0.md)

## 2. Ma trận nhất quán

| Chủ đề | Kiến trúc | Database | API | Căn cứ và kết quả rà soát |
| --- | --- | --- | --- | --- |
| Mô-đun và phân quyền | §4, §6. Tám mô-đun. Guest đọc công khai, Seller kế thừa quyền mua và quản lý shop mình, Admin có quyền P0 riêng. | §4, §8. `auth.users` là nguồn danh tính, `user_roles` và quan hệ sở hữu làm căn cứ kiểm tra. | §3–4. Auth SDK và nhóm PUB/U/C/S/A khớp quyền theo thao tác. | `FR-001`–`FR-013`, `FR-036`–`FR-038`, `NFR-004`, `NFR-014`. Theo dõi hồ sơ phía Admin đã có. Quản lý hồ sơ shop và tra cứu kết quả duyệt riêng phía Customer chưa thuộc P0 đã duyệt. |
| Web, Expo và Supabase | §2–3, §6. Web qua Next.js proxy, Expo gọi Edge theo cùng hợp đồng. Auth và Storage có đường gọi riêng. | §8. Schema `app` nằm ngoài Data API, Edge dùng Supavisor transaction mode với `app_runtime`. Hàm ghi do `app_writer` hạn quyền sở hữu. | §1–3. `api-v1-public` nhận 7 route công khai, `api-v1-private` nhận 31 route bảo vệ. | `NFR-001`, `NFR-004`, `NFR-005`, `NFR-010` và nguyên tắc II, V của hiến chương. Thống nhất thiết kế, chờ thử tích hợp. |
| Mô hình và phạm vi | §1, §4. Web có Admin, Android có Customer và Seller. iOS dùng chung Expo và ghi bằng chứng riêng. | §3–5. 16 bảng nghiệp vụ P0 và 4 bảng dự kiến P1, ngoài các bảng Supabase quản lý. | §4. 38 endpoint P0 trên Edge, tách thao tác SDK và Storage khỏi số đếm. | Bao phủ 35 yêu cầu `FR` mức P0 ở mức thiết kế. `FR-028`, `FR-029`, `FR-035`, `FR-039` vẫn là P1. Giữ giỏ đa Seller, một Seller mỗi checkout và thanh toán mô phỏng. |
| Checkout, retry và tồn kho | §7. Báo giá đã ký, khóa hàng, đối soát cùng khóa sau timeout. | §6, §9–10. Một đơn mỗi khóa, snapshot và tồn nguyên tử, giữ kết quả ít nhất 24 giờ. Chỉ hủy đơn `pending` mới hoàn kho. | §5–7. `202` khi đang xử lý, trả kết quả đã ghi khi còn hạn, `409` khi khác nội dung, `410` sau hạn. | `FR-014`–`FR-021`, `NFR-006`, `UC-06`–`UC-08`, `BR-003`–`BR-009`. Đồng bộ phương án xóa đúng dòng đã mua trong giao dịch. Nhóm vẫn cần xác nhận theo `D-003` và ADR-001. |
| Video và kiểm duyệt | §8. Xác minh tệp trước công khai. Feed và link phát có đường gọi riêng. | §4.14–4.15, §11. Bucket riêng tư, khóa đối tượng và metadata. FK ghép bảo đảm cùng shop. | §4.5, §8. Phiên tải, hoàn tất, cập nhật, feed, link phát và ẩn hoặc xóa mềm. | `FR-022`–`FR-027`, `FR-037`, `NFR-003`, `NFR-013`, `UC-09`, `UC-10`, `BR-010`. Link đã phát có thể còn dùng tới hạn hoặc theo cache. |
| Trợ lý AI | §9. Edge gọi LLM bằng khóa server, kiểm tra lại dữ liệu trước khi trả. | §3, §13. AI P0 đọc danh mục công khai. Lưu hội thoại thuộc P1. | §9, §12.1. Xác minh ID, giá, tồn và trạng thái. Có kết quả rỗng và mã lỗi ổn định. | `FR-030`–`FR-034`, `NFR-005`, `NFR-007`, `UC-12`, `BR-012`. Cấu hình AI ở mức đề xuất. |

## 3. Mâu thuẫn và thay đổi đã thực hiện

| Phát hiện | Tệp và thay đổi | Lý do |
| --- | --- | --- |
| Kiến trúc vẫn có phương án giữ quyền xử lý có thời hạn. Phần ghi đơn chưa mô tả xóa dòng giỏ đã mua. | **Architecture §7, §13.** Bỏ luồng giữ quyền có thời hạn khỏi phần mô tả và sơ đồ. Ghi `FOR UPDATE NOWAIT`, đối soát, hết hạn và xóa đúng dòng đã mua trong giao dịch. **API §12.2.** Bỏ ghi chú kiến trúc còn lệch và giữ vấn đề nhóm cần xác nhận về dòng giỏ. | Theo Database §9 và API §7. Ghi quyết định kỹ thuật ở mức Draft. |
| Sơ đồ kiến trúc gom Edge thành một điểm vào, phần kết nối còn để ngỏ cách truyền ngữ cảnh RLS. | **Architecture §2–3, §6, §13.** Thể hiện Next.js proxy, hai Edge Functions dùng chung mô-đun, Expo gọi trực tiếp và kết nối PostgreSQL qua Supavisor. Nêu vai trò và ngữ cảnh theo giao dịch, dẫn đến Database §8 và API §2.1. | Theo phương án kết nối và routing đã mô tả trong thiết kế mới nhất. |
| Kiến trúc gộp feed với cấp link phát. Luồng mở phiên tải trong thiết kế chưa nêu rõ điều kiện Seller có sản phẩm đang hoạt động. | **Architecture §8, Database §11, API §4.5, §8, §10.3.** Tách feed khỏi cấp link phát, ghi điều kiện `UC-10` ở bước mở phiên tải và cập nhật mô tả, lỗi và sơ đồ tương ứng. | Bám hợp đồng phát công khai P0 và tiền điều kiện đã có trong SRS. Giữ nguyên các đường dẫn API. |
| API mô tả fallback AI như hành vi có thể dùng ngay khi đầu ra lỗi, trong khi kiến trúc còn chờ duyệt fallback. | **API §9.** Dùng `503 AI_UNAVAILABLE` khi đầu ra không xác minh được. Fallback từ PostgreSQL cần nhóm duyệt và dữ liệu có căn cứ. | Giữ hành vi lỗi rõ ràng và nguyên tắc dữ liệu có thật. |

Mục 12.1 của API đã đánh dấu mặc định media, AI, timeout và rate limit là **chưa kiểm chứng**.
Các ngưỡng `NFR-002` và `NFR-003` trong kiến trúc là mục tiêu nghiệm thu.

## 4. Vấn đề còn mở

- **Cần hai thành viên quyết định khi duyệt Giai đoạn 2.** Xác nhận phương án xóa dòng giỏ đã mua. Chốt phạm vi thu hồi phiên, trường dữ liệu Admin và Seller cần đọc, cơ chế xác minh tệp, giới hạn media và AI, bộ đếm rate limit dùng chung, nhà cung cấp LLM và việc có dùng fallback AI hay không.
- **Cần ghi kế hoạch kiểm chứng.** Chốt môi trường, trình duyệt và thiết bị, điều kiện thử iOS, ngân sách demo và phân công người thu bằng chứng. Giữ các giá trị thời hạn, timeout và cache ở trạng thái đề xuất cho tới khi có số đo.

## 5. Giả định cần kiểm chứng trên Supabase thật

| Ưu tiên | Kiểm chứng và điều kiện đạt |
| --- | --- |
| Cao · Quyền và kết nối | Dùng JWT thật và role PostgreSQL hạn quyền qua Supavisor. Thử Guest gọi route ghi, truy cập chéo shop, gọi bảng `app` qua Data API và ngữ cảnh sau commit/rollback trên kết nối dùng lại. Yêu cầu trái quyền bị từ chối, ngữ cảnh không lẫn giữa hai người dùng. Nghiệm thu quyền theo `NFR-004`. |
| Cao · Checkout và hoàn kho | Thử cùng khóa cùng và khác payload, timeout trước/sau commit, khóa hết hạn, tranh sản phẩm tồn một và hủy cạnh tranh xác nhận. Kiểm tra số đơn, tồn và dòng giỏ bằng `TC-ORDER-01`–`TC-ORDER-08` và các ca `DB-CONC` trong Database §10.2. |
| Cao · Video | Dùng tệp hợp lệ, quá cỡ, sai metadata, hết hạn và liên kết khác shop. Sau khi ẩn, feed và endpoint cấp link mới loại video. Đo riêng hiệu lực link cũ và độ trễ khung hình đầu theo `NFR-003`, `NFR-013`. |
| Cao · AI | Chạy ít nhất 30 truy vấn theo `NFR-007`. Mọi ID gợi ý thuộc tập truy xuất hợp lệ, giá và thuộc tính có căn cứ. Thử LLM timeout, hết hạn mức và đầu ra sai. Kiểm tra bundle và log không lộ API key hay dữ liệu riêng tư. |
| Theo kế hoạch · Đa nền tảng và demo | Kiểm tra cùng request, mã lỗi, header và phân quyền qua Web proxy và Expo. Ghi `NFR-002` P95 của API, môi trường iOS thực tế và thử khôi phục dữ liệu demo theo `NFR-015`. |

[Định tuyến Edge Functions](https://supabase.com/docs/guides/functions/routing) ·
[Header và kiểm tra JWT của Edge](https://supabase.com/docs/guides/functions/auth-headers) ·
[Kết nối Supavisor](https://supabase.com/docs/guides/database/connecting-to-postgres) ·
[Khóa hàng PostgreSQL](https://www.postgresql.org/docs/current/sql-select.html) ·
[Cache URL ký Supabase Storage](https://supabase.com/docs/guides/storage/cdn/smart-cdn)

## 6. Đánh giá sẵn sàng

**READY WITH CONDITIONS.** Bộ tài liệu đủ nhất quán để trình hai thành viên. Sau khi đồng bộ,
chưa thấy mâu thuẫn thiết kế nghiêm trọng còn tồn tại. Điều kiện phê duyệt là xác nhận các
điểm ở mục 4 và thống nhất kế hoạch thử các rủi ro mức cao ở mục 5. RLS, giao dịch đồng thời,
media và AI chưa có kết quả chạy thực tế trong lượt rà soát này.

Kiểm tra tài liệu đã đạt cho cú pháp 12 sơ đồ Mermaid, 25 liên kết nội bộ và
`git diff --check`. Đối chiếu giữ nguyên 16 bảng P0, 38 đường dẫn API theo method và
35 yêu cầu chức năng P0. Ba tài liệu Giai đoạn 1 giữ nguyên.

## 7. Checklist phê duyệt cho hai thành viên

- [ ] **Thành viên 1 — Backend và dữ liệu.** Kiểm tra 16 bảng P0, grants/RLS, thứ tự khóa, ranh giới giao dịch, hành vi idempotency và hoàn kho.
- [ ] **Thành viên 2 — Client và nghiệm thu.** Kiểm tra 38 endpoint P0, routing Web/Expo, xử lý checkout khi mất mạng, upload/phát video, AI và truy vết SRS.
- [ ] **Cả hai.** Xác nhận phương án xóa dòng đã mua, chốt hoặc ghi rõ cách xử lý các vấn đề còn mở, thống nhất môi trường và người phụ trách kiểm chứng.
- [ ] **Cả hai.** Ghi quyết định phê duyệt Giai đoạn 2 sau khi hoàn tất rà soát.

## 8. Điều kiện bắt đầu Giai đoạn 3

1. Hai thành viên ghi nhận phê duyệt Giai đoạn 2 và giải quyết các quyết định ảnh hưởng đến phạm vi hoặc hợp đồng của tính năng đầu tiên.
2. Nhóm thống nhất người phụ trách, môi trường Supabase được phép và tiêu chí đạt cho các kiểm thử ưu tiên cao. Các mặc định chưa đo được ghi là giả định triển khai.
3. Khi được yêu cầu bắt đầu, chuẩn bị và phê duyệt đặc tả tính năng với mã truy vết SRS, rồi lập kế hoạch và ca nghiệm thu theo hiến chương trước khi viết mã.
