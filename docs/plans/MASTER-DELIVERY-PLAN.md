# SmartShop AI · Kế hoạch hoàn tất dự án

> Sprint 15D.3 · Lead đã nghiệm thu 15D.2 cục bộ. RC mới là commit `feat(ai): integrate recommendation API and research lab` trên feat/fullstack-integration. T016 đạt fixture, T049–050 còn nghiệm thu thiết bị, G4.4 BLOCKED. G4.4 là bước Hosted kế tiếp sau khi đủ ba đầu vào bảo vệ và origin Web, duyệt riêng tệp tạm và một lần --yes. [Bàn giao cập nhật](AGENT-HANDOFF.md).

> Sprint 15D.2 · T016 đạt HTTP và PostgreSQL 17.12 cục bộ trên fixture. JWT/quyền C, hai chủ, đơn delivered, thay giá và tồn, quota 30/60 giây, danh mục rỗng và TF-IDF UUID đã kiểm. Lab Web và Android dùng lab.json phiên bản uci352-v1, qua kiểm kiểu và kiểm kết xuất. T049/T050 còn bước nghiệm thu giao diện trên trình duyệt và thiết bị. T017 chờ danh mục Test được phép, RC, quota phân tán, đánh giá tài nguyên và các cổng Hosted. G4.4 BLOCKED, 001/T011 Hosted NOT VERIFIED, Hosted E2E 0/16. [Bằng chứng 15D.2](../../supabase/tests/edge/recommendation_test.ts).

> 15D.1 · Đã đẩy 612401ef7325eb531b1d6f93eeb2f6fa3373a9bc lên origin/feat/fullstack-integration bằng CongHien05, PR #22 mở dạng Draft. [Thử nghiệm cục bộ và đề xuất T016](../../specs/007-recommendation-engine/readiness-15d1.md) sau commit, chưa công bố. Deno 2.9.8 khớp 404/404 top 4 giả lập với Python, Hybrid p95 5,47 ms. ALS láng giềng khác xếp bằng nhân tố trực tiếp (giao 18,25%). T016 vẫn chờ duyệt, chưa triển khai.

> Sprint 15D.1 · Trưởng nhóm đã nghiệm thu T012–015. [Danh mục công bố và hash cục bộ](../../ml/reports/index.md). T016 chờ duyệt riêng. Giữ nguyên G4.4 BLOCKED và 001/T011 Hosted NOT VERIFIED.

Ngày 20/12/2026, giờ Việt Nam UTC+7. **Đã duyệt riêng thực nghiệm ngoại tuyến.** Mốc khóa tính năng cuối 21/12 không khả thi cho toàn bộ P0. Đề nghị giữ ngày 22/12 để bắt đầu báo cáo và diễn tập phần có bằng chứng, giữ mục tiêu khóa tính năng ngày 21/12 theo quyết định trưởng nhóm. Chưa có cơ sở cam kết một bản demo tích hợp trước hạn.

## Bảng điều hành duy nhất

20/12/2026 · Sprint 15B–15C · HEAD 0e584dd trước thay đổi cục bộ. T012–015 đạt ngoại tuyến. UCI 352 có 541.909 dòng, còn 386.326 lượt của 4.334 người trên 3.659 hàng. Đã học 4/4 mô hình, 14/14 kiểm thử, 7 notebook, 16 biểu đồ. Kết hợp đạt Precision@4 0,064152, Recall@4 0,024744, NDCG@4 0,071002, độ phủ 32,92%, p95 CPU 1,070 ms. [Báo cáo](../../ml/README.md) · [Notebook](../../ml/notebooks/) · [Gói mô hình](../../ml/artifacts/) · [Lab](../../ml/reports/lab.json). Dữ liệu riêng ở %LOCALAPPDATA%/SmartShopAI/ml-15a/runs/uci352-v1. Sprint 15D đề xuất chốt phần T011 còn lại trước T016 gồm nguồn Việt Nam, ánh xạ SKU, kiến trúc, quyền, API, ngân sách và cách kiểm Deno. Không đưa mã UCI vào SmartShop. T070 chưa tái lập trên môi trường độc lập.

|Chỉ tiêu|Thực trạng|Điều kiện cập nhật|
|---|---|---|
|Việc P0 sau Sprint 15D.2|73 tổng, 5 hoàn tất, 68 còn lại, 63 bị chặn, 2 đang nghiệm thu giao diện, 3 sẵn về kỹ thuật|T001–073, không tính lại việc lịch sử|
|Hành trình đạt trọn vẹn|0/16|T052–067 đủ mọi nền tảng trong [ma trận](DELIVERY-MATRICES.md)|
|Hạ tầng Test|3/11 cổng lớn đã đóng, G4 đạt 3 bước đầu, bước cuối 0/12 biến|G2 ngoại lệ chỉ Test, G5–11 chưa nghiệm thu|
|Khôi phục Hosted|001/T011 NOT VERIFIED|T010 có hồ sơ riêng|
|Mô hình tự học|4/4 có hồ sơ huấn luyện và đánh giá|T012–015, tách khỏi Gemini|
|Web|0/16 luồng có bằng chứng tích hợp theo sổ|T020–050 phần Web|
|Android|0/15 luồng có bằng chứng tích hợp theo sổ|T020–050 phần Android, không có Admin|
|Hồ sơ bảo vệ|0/3 gói mới được duyệt|T070 tái lập, T071 demo, T072 báo cáo|
|Ba việc trước mắt|T001 B chốt quyết định, T002 A xử lý proxy, T003 A kiểm client Android|T002 rồi T003 sau khi mở sprint cục bộ. Không cần Hosted|

Sau mỗi sprint, chủ việc ghi ngày, SHA, môi trường, kết quả và liên kết bằng chứng đã lọc ngay dưới dòng T. B kiểm tra rồi đổi ô và trạng thái, tính lại số theo ID duy nhất, cập nhật ngày dự báo và bàn giao. Chặn gồm việc thiếu tiền nhiệm hoặc quyền riêng, là tập con của việc còn lại. Sẵn chỉ nói về phụ thuộc, vẫn cần mở sprint. Nếu bằng chứng mất hiệu lực, mở lại việc và hành trình liên quan. Không cộng số màn, cổng hoặc bản trích nhiệm vụ vào tổng. Không lấy phần trăm ước đoán làm tiêu chí.

## Mốc kiểm chứng và nguồn quyết định

Kho CongHien05/smartshop-ai, nhánh feat/fullstack-integration, HEAD 0e584dd0cfc7ce25326c372351d669d5a0369897. Cây ban đầu sạch. PR #22 nháp theo bàn giao, không truy vấn từ xa. RC kỹ thuật 5552e59a4a937aca316a704c9bf7c6a53dd16147 khác commit tài liệu. Không thấy mốc mới hơn trong Git cục bộ.

- [Bàn giao](AGENT-HANDOFF.md) và [trạng thái](BACKEND-STATE.md) ngày 19/12 ưu tiên hơn phần dự kiến cũ trong [quy trình Hosted](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md). Theo hồ sơ và kiểm toán đầu vào, 38/38 handler, 15/15 migration Test, RLS 16/16 bảng nghiệp vụ. Không suy ra mọi quyền đã đạt trên Hosted. G1, G2 theo ngoại lệ Test, G3 đã chấp nhận. G4.1–3 đạt với SCRAM, pooler và CA cục bộ. Quyền --yes của G3 hết hiệu lực.
- Giữ kết quả Q3 Redis thật và Q4/T019 Gemini 32/32 theo [hồ sơ nhà cung cấp](../testing/video-ai-provider.md) và bàn giao. Không thử lại khi không đổi căn cứ. Chưa kiểm thực tế Edge, Storage, nền tảng và hành trình. Không lặp migration. Chưa có bằng chứng mới cho 001/T011.
- Ước lượng lịch sử từ kiểm toán, chỉ để tham khảo gồm backend 92–97%, dữ liệu và bảo mật 85–92%, Web và Mobile mỗi bên 40–50%, Gemini 65–75%, tự huấn luyện 0–5%, Hosted 30–36%, tích hợp 3–10%, học thuật 28–36%. Không dùng để nội suy số giờ.
- Nguồn chuẩn gồm [hiến chương 0.3.0](../../.specify/memory/constitution.md), [SRS 1.1](../SRS-SmartShop-AI-v1.1.md), [ADR-001](../decisions/ADR-001-mvp-scope.md), [kiến trúc](../architecture/SYSTEM-ARCHITECTURE-v1.0.md), [DB](../database/DATABASE-DESIGN-v1.0.md) và [API](../api/API-DESIGN-v1.0.md). Mọi thay đổi cần duyệt trước khi sửa nguồn.

## Cấu trúc và truy vết

Dùng lại [001 nền tảng](../../specs/001-backend-foundation/spec.md), [002 đơn hàng](../../specs/002-checkout-orders/spec.md), [003 danh tính](../../specs/003-identity-gateway/spec.md), [004 quản trị](../../specs/004-admin-governance/spec.md), [005 hàng và ảnh](../../specs/005-seller-catalog-storage/spec.md), [006 video và trợ lý](../../specs/006-video-ai/spec.md). [007 gợi ý](../../specs/007-recommendation-engine/spec.md) là phạm vi mới duy nhất. 007 và 008 từng được gợi ý cho hai ý tưởng video P1 chưa duyệt, chưa có thư mục. Sprint 15A xác nhận 007 cho Recommendation Engine P0, AI Video Copilot giữ P1. Không tự đổi số tài liệu cũ.

|Phần đề xuất|Kế hoạch hoàn tất thay cho đặc tả trùng lặp|
|---|---|
|008 Hosted|T004–010, T017–019, T051, T068 và bảng cổng trong [phụ lục](DELIVERY-MATRICES.md)|
|009 tích hợp|T002–003, T020–050 và bảng tệp trong cùng phụ lục|
|010 E2E|T052–067 theo từng FR và T068–069 theo NFR|
|011 phát hành|T070–073 và điều kiện bên dưới|

Các ô lịch sử còn mở trong 001 không tự động được đánh dấu. Đối chiếu 001/T012–016 và T019 với T006/T008/T019, T020–021 với T005/T009, T022–024 với T051/T068/T069. 003/C1 thuộc G8. 006/T023 thuộc G9 và G11. Nếu thiếu bằng chứng thành phần thì giữ chặn việc tương ứng. FR-001–027, 030–034, 036–038 có ca riêng trong J01–14. ML01–03 có kiểm thử tại T012–016, J15–16 và T070. FR-028/029/035/039 giữ P1.

## Quyết định và đường găng

1. T001 đã chốt số 007, bốn mô hình, Python CPU ngoại tuyến, A phụ trách frontend, B phụ trách ML, Hosted và tích hợp AI. Ưu tiên tiến độ ngày 20/12 và giữ mốc 21/12. Phạm vi demo và quyền thực thi vẫn mở. Nhóm duyệt thay đổi kiến trúc, dữ liệu, bảo mật và công nghệ. B đã duyệt đặc tả 007. Xem [cổng Sprint 15A](../../specs/007-recommendation-engine/sprint-15a.md). T011 của sổ này chốt nguồn có quyền, ngưỡng học thuật, hợp đồng, quota, cách công bố và đồng bộ tài liệu trước mã. Khuyến nghị bảng láng giềng ngoại tuyến, Edge xếp theo lịch sử đúng chủ. [So sánh và phương pháp](../../specs/007-recommendation-engine/research.md).
2. B chốt origin Web chính xác và kênh nạp ba thông tin nhà cung cấp hợp lệ. Ưu tiên Dashboard nếu tránh được tệp tạm. Không gửi giá trị qua chat. Duyệt riêng từng cổng theo phụ lục. Chỉ smartshop-ai-migration-test. Chọn đích phục hồi tách biệt và người giữ bản sao. Không mở rộng ngoại lệ G2.
3. A làm T002 → T003 → T020–046, sau đó T047–050 khi đủ đầu vào. B đã xong T012–015, tiếp T001 → T011 → T016 → T004–009 → T018 → T017 → T019 → T010 → T069 → T070. Nếu chờ duyệt ML thì B chuyển sang cổng Hosted được phép, nếu chờ Hosted thì quay lại ML. Không xếp hai việc B đồng thời. Nếu T017 đổi dữ liệu, phải xác nhận lại T018 trước T019.
4. Hai nhánh gặp ở T051 → T052–067 → T068 → T071 → T072 → T073. A là giới hạn công suất chính. Chậm quyền Hosted, thiếu CA trên Edge, dữ liệu quá thưa hoặc hết quota tác nhân có thể đổi đường găng. Dừng ở cổng lỗi, giữ bản đã kiểm, không hạ yêu cầu. Codex thực hiện chính, Antigravity chỉ thay khi hết hạn mức, bàn giao SHA, việc mở và bằng chứng trước khi chuyển. Không tính như hai người bổ sung.

## Dự báo gốc từ 20/12 theo giờ Việt Nam

Các ước lượng dưới đây được lập trước 15B. Sau 15C đã giảm 11 giờ B và 8 giờ tác nhân theo dự toán gốc. Giữ mốc 21/12, chưa có căn cứ xác nhận đủ P0 đúng hạn.

Giả định lập lịch từ khoảng 13 giờ, còn 5 giờ tập trung ngày 20, sau đó 8 giờ mỗi người mỗi ngày nếu làm liên tục. Một tác nhân tối đa 10 giờ chạy mỗi ngày khi có quota, có thể chạy khi người rà việc độc lập. Giờ máy là thời gian tác nhân, không gồm thời gian học, duyệt, chờ dịch vụ hoặc tải. Khoảng ước lượng lấy tổng cơ sở tới thêm 40% làm tròn lên. Chờ dưới đây là giả định riêng có thể kéo dài vô hạn. Ngày sớm là dự báo thuận lợi có tính thứ tự bàn giao, không phải cam kết.

|Kịch bản|Công việc và điều kiện đạt|Giờ A / B / tác nhân|Chờ và mốc sớm dự kiến|Loại trừ và rủi ro|
|---|---|---|---|---|
|A · Đủ P0|T001–073, đủ điều kiện phát hành, 16/16|100–140 / 47–66 / 106,5–150|Dự trù 1–3 ngày chờ duyệt và hạ tầng, một phần chồng việc độc lập. Khoảng 03–04/01/2027 sớm nhất nếu không có lỗi lớn|Chỉ loại P1/P2. Nghỉ lễ, lỗi giao dịch hoặc quyền có thể dời tiếp|
|B · Demo tích hợp học thuật cục bộ|T001–003, T011–016, T020–023, T047–050, T070. Thêm 3 giờ A và 2 giờ B cùng 2 giờ máy để đối chiếu J01/J02/J15/J16 trên Web và Android với API local, kiểm quyền và quay lại. Đủ bốn mô hình, dữ liệu có quyền, biểu đồ thật, hai hồ sơ và ca lạnh|25–35 / 22–31 / 37–52|Chờ dữ liệu và học 4–12 giờ, sớm khoảng 24–25/12|Xin duyệt tạm hoãn Hosted và các luồng còn lại cho buổi này, không tính VERIFIED E2E. Nếu không có dữ liệu phù hợp thì không đạt|
|C · Cứu tiến độ|T001–003, T011–015, T070, trình bày ngoại tuyến từ gói tái lập, ghi nhãn LOCAL. Dành thêm 2 giờ A và 1 giờ B để diễn tập và ghi lỗi, 1 giờ máy|6–9 / 18–26 / 17–24|Chờ 2–8 giờ nếu đủ dữ liệu, sớm 23/12. Ngày 22 chỉ báo cáo phần đã chứng minh|Chưa phục vụ trực tuyến, chưa nghiệm thu thiết bị. Nếu học cũng trễ, chỉ trình bày hồ sơ backend, Q3/Q4 và nguyên nhân, ghi rõ thiếu ML, không nhận đạt học thuật|

Giờ diễn tập B/C là phần trích theo phạm vi thu hẹp của T071/T072, tính thay cho diễn tập đầy đủ trong từng kịch bản, không cộng vào A. B và C là đề xuất thứ tự trình bày cần B duyệt, giữ nguyên toàn bộ P0. Nếu dùng C, tiếp tục T016 rồi quay về đường găng. Nếu dùng B, hoàn tất các cổng trước khi công nhận E2E.

|Khoảng giờ ICT|A|B theo thứ tự|Đầu ra dự kiến|
|---|---|---|---|
|20/12 13–18|T002 rồi T003, chuẩn bị T020|T001, T011 rồi bắt đầu T012 nếu duyệt, nếu chưa thì rà điều kiện G4.4|Biên bản, danh sách lỗi hợp đồng và nguồn|
|21/12 08–11|T020 rồi T021|Hoàn tất T012 và bắt đầu T013 hoặc T004 nếu đủ quyền|Kiểm danh mục và báo cáo chia tập|
|21/12 13–16|Hoàn tất T021 rồi T022|T013 rồi T014 nếu dữ liệu đạt|Đăng nhập Web cục bộ và log học từng phần|
|21/12 19–21|T022 rồi T023 theo thời lượng còn lại|Tiếp T014, kiểm cổng và báo cáo phần thiếu|Chốt danh sách chưa đạt trước 23 giờ 59, không ký phát hành|
|Từ 22/12|Ưu tiên diễn tập phần có thật rồi tiếp tích hợp theo kịch bản duyệt|Lập khung báo cáo từ bằng chứng đã có, tiếp T015–016 và hàng đợi B|Cập nhật mỗi tối, chỉ tiếp tục phát triển sau mốc nếu lịch được điều chỉnh|

## Điều kiện đóng và phân tích nhất quán

- Demo phải có bản dựng xác định, tài khoản giả danh đúng vai trò, dữ liệu nhiều shop và video có quyền, kịch bản khởi động lại, đường dẫn minh chứng và bản ghi dự phòng được dán nhãn. Trình bày Guest → sản phẩm → đơn → Seller → Admin, video → hàng, tư vấn → gợi ý tự học → Lab. Không dùng dữ liệu demo làm kết quả đo.
- Hồ sơ học thuật phải tái lập được, có nguồn và quyền, mã, cấu hình, phiên bản, bảng so sánh, biểu đồ, giới hạn và câu hỏi trong [hướng dẫn](../../specs/007-recommendation-engine/quickstart.md). Dẫn chứng riêng cho Gemini. Không công bố dữ liệu cá nhân.
- Chỉ đề nghị phát hành khi G1–11 đúng RC, 001/T011 được kiểm chứng, mọi FR P0 và ML đạt, NFR-001–015 đủ bằng chứng, quyền đạt 100%, không còn lỗi P0, có kế hoạch lùi và phê duyệt mới đúng môi trường. Không coi Test là Production. Không tự merge hay triển khai.
- Thực hiện thủ công theo mẫu và kỹ năng Spec Kit đã cài theo thứ tự hiến chương → đặc tả → làm rõ → kế hoạch → danh sách rà → nhiệm vụ → phân tích. Không chạy lệnh slash, script tạo nhánh hoặc ghi đè. [Kiểm tám nguyên tắc](../../specs/007-recommendation-engine/plan.md) và [các ô mở](../../specs/007-recommendation-engine/checklists/requirements.md) áp dụng trước khi chuyển sang thực thi.
- Phát hiện nghiêm trọng là tự huấn luyện chưa có FR và API được duyệt. Trưởng nhóm đã duyệt riêng T012–015 theo dữ liệu UCI, không yêu cầu điểm tối thiểu. T016 vẫn cần T011 đầy đủ. Mức cao gồm chưa chốt quota, origin, đích phục hồi, số mẫu tải và thiết bị. T011, T004, T010, T068 phải chốt tương ứng trước khi chạy. Mức vừa gồm hướng dẫn G10 cũ chỉ nhắc checkout Web trong khi HEAD có apps/mobile. Dùng SHA thực tế mỗi nền tảng. Không hợp nhất kết quả trợ lý, gợi ý sản phẩm và đề xuất xếp video.
- P1 gồm bốn FR và hai việc thẩm định ý tưởng, cơ sở 12 giờ B và 9 giờ máy. P2 chỉ đề xuất khảo sát, 1 giờ B và 1 giờ máy. Chưa có phạm vi xây dựng được duyệt cho ý tưởng hoặc dự toán triển khai UI mở rộng, không đưa vào hạn P0.

## Sổ công việc

Mã T dưới đây thuộc kế hoạch tổng, ví dụ T010 theo dõi **001/T011**. Mã có tiền tố đặc tả là mã lịch sử. Thứ tự trường sau ưu tiên là đặc tả, người và giờ người cộng giờ máy, tiền nhiệm T, quyền, trạng thái, tệp hoặc thành phần, việc và bằng chứng đạt. Khoảng số bao gồm cả hai đầu. [P] chỉ cặp T001 và T002 ở hai người và tệp riêng sau khi mở sprint. Các việc T020–050 kế thừa toàn bộ tệp, ca kiểm và điều kiện trong ma trận, T052–067 lưu phiếu theo mẫu ở đó. Không đánh dấu đạt nếu thiếu bằng chứng.

L cần B mở sprint cục bộ trong phạm vi đã duyệt. M cần B duyệt đặc tả và nhóm duyệt thay đổi, riêng T011 là việc xin duyệt. H cần B duyệt đúng cổng và quyền Test, gồm quyền nhà cung cấp riêng khi cần. R cần quyết định riêng về phục hồi hoặc phát hành. X cần duyệt mở rộng sau P0. T001 là việc tổ chức quyết định, không phải phê duyệt sẵn.


### Chuẩn bị

- [ ] T001 [P] P0 · 001 · B 1h + 1h máy · — · L · Sẵn · `docs/plans/MASTER-DELIVERY-PLAN.md` — Xác nhận ma trận và phạm vi demo còn mở sau quyết định 15A. Biên bản ghi rõ từng quyết định mở hoặc đóng.
- [ ] T002 [P] P0 · 003 · A 2h + 2h máy · — · L · Sẵn · `apps/web/src/app/api/v1/[...route]/route.ts` — Thay 503 cục bộ bằng proxy cho phép đúng tuyến, cookie an toàn, CSRF, chuẩn hóa lỗi relay. Vết HTTP giả lập 200/401/403, chặn origin sai và đường dẫn ngoài danh sách.
- [ ] T003 P0 · 003 · A 2h + 2h máy · — · L · Sẵn · `apps/mobile/src/lib/api/endpoints.ts` — Khớp kiểu trang, Cart và OrderSummary, bổ sung phương thức thiếu, kiểm routing và secure-storage. Báo cáo kiểm hợp đồng có refresh thất bại, không lưu phiên demo.

### Hạ tầng và dữ liệu

- [ ] T004 P0 · 001 · B 1h + 1h máy · 001 · H · Chặn · `supabase/functions` — G4.4 nạp đúng bộ biến Test. Đối chiếu danh sách 12 tên không lộ giá trị, biên bản G4.
- [ ] T005 P0 · 005 · B 1h + 0.5h máy · 004 · H · Chặn · `smartshop-media` — G5 tạo bucket private. Ảnh cấu hình đã che và thử đọc vô danh bị chặn.
- [ ] T006 P0 · 003 · B 2h + 1h máy · 005 · H · Chặn · `supabase/functions` — G6 triển khai lần lượt public và private. Hai phiên bản đúng RC, chứng cứ TLS và cấu hình JWT.
- [ ] T007 P0 · 005 · B 2h + 1h máy · 006 · H · Chặn · `docs/plans/SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md` — G7 nạp mẫu đã duyệt. So hash, số hàng, ảnh và ID trước sau.
- [ ] T008 P0 · 001+003 · B 2h + 1h máy · 007 · H · Chặn · `docs/testing/backend-foundation-access-matrix.md` — G8 kiểm smoke và C1. Bảng mã HTTP, CORS, claims và quyền khớp runbook.
- [ ] T009 P0 · 006+005 · B 2h + 1h máy · 008 · H · Chặn · `docs/testing/video-ai-platform.md` — G9 thử Storage thật. Phiếu TUS, Range, quyền ảnh và dọn đúng ID.
- [ ] T010 P0 · 001 · B 3h + 1h máy · 001 · R · Chặn · `docs/testing/backend-foundation-recovery.md` — T011 phục hồi bản sao trên đích tách biệt. Nhật ký thời gian, so số hàng, RLS, quyền, phục hồi dữ liệu mẫu và giới hạn Auth/Storage.

### Nghiên cứu và tích hợp

- [ ] T011 [US1] P0 · 007 · B 2h + 1h máy · 001 · M · Chặn · `specs/007-recommendation-engine/contracts/recommendations.md` — Duyệt thay đổi SRS, API, kiến trúc và dữ liệu trước mã. Biên bản nhóm và phiên bản tài liệu nguồn đồng bộ, có ngân sách tài nguyên.
- [x] T012 [US1] P0 · 007 · B 3h + 2h máy · 011 (ngoại tuyến) · M · Đạt cục bộ · `ml/prepare.py` — Chuẩn hóa danh mục và sự kiện, chia tập. Bảng nguồn, quyền, hash, số loại bỏ và kiểm giao thời gian.
- [x] T013 [US1] P0 · 007 · B 2h + 2h máy · 012 · M · Đạt cục bộ · `ml/train.py` — Huấn luyện phổ biến và nội dung. Hai tệp điểm, kiểm tay một truy vấn và hash khi lặp.
- [x] T014 [US1] P0 · 007 · B 3h + 2h máy · 013 · M · Đạt cục bộ · `ml/train.py` — Huấn luyện phân rã ma trận và phối hợp. Nhật ký hội tụ, trọng số và kiểm nhánh lạnh.
- [x] T015 [US2] P0 · 007 · B 3h + 2h máy · 014 · M · Đạt cục bộ · `ml/evaluate.py` — Khóa cấu hình, đo độc lập và xuất Lab. Bảng sáu chỉ số, biểu đồ, log tái lập và tệp tổng hợp khớp.
- [x] T016 [US3] P0 · 007 · B 3h + 3h máy · 011,015 · M · Đạt cục bộ 15D.2 · `supabase/functions/api-v1-private` — Phục vụ xếp hạng và lọc lại dữ liệu. Kiểm HTTP cục bộ đúng top K, lỗi phiên, chéo chủ, hết tồn và giới hạn bộ nhớ.
- [ ] T017 [US3] P0 · 007 · B 2h + 1h máy · 016,009 · H · Chặn · `supabase/functions/api-v1-private` — Duyệt RC mới và cập nhật Test có dữ liệu đa sản phẩm riêng. Đối chiếu hash và chạy lại kiểm quyền, TLS, CORS phần thay đổi, ghi p95.
- [ ] T018 P0 · 001 · B 2h + 1h máy · 009 · H · Chặn · `docs/testing/backend-foundation-access-matrix.md` — Chuẩn bị tài khoản, nhiều shop, hàng, địa chỉ và video cho E2E riêng G7. Kiểm danh sách ID, quyền ghi, quota, dọn và cô lập hai chủ.
- [ ] T019 P0 · 001 · B 3h + 2h máy · 018,017 · H · Chặn · `docs/testing/backend-foundation-access-matrix.md` — Kiểm hồi quy toàn bộ quyền P0, giao dịch và bí mật. Bảng từng endpoint đạt 100%, log SQL cạnh tranh, hoàn tác và rà log đã che.

### Nối màn hình cục bộ

- [ ] T020 P0 · 003+005 · A 2h + 2h máy · 002 · L · Chặn · `apps/web/src/app/san-pham/page.tsx` — J01 Web · Danh mục, nối G GET /categories, /products, /products/{id}, /shops/{id}. Kiểm cục bộ J01, lưu kết quả và ảnh trạng thái.
- [ ] T021 P0 · 003+005 · A 2h + 2h máy · 003 · L · Chặn · `apps/mobile/src/app/(tabs)/index.tsx` — J01 Android · Danh mục, nối G GET /categories, /products, /products/{id}, /shops/{id}. Kiểm cục bộ J01, lưu kết quả và ảnh trạng thái.
- [ ] T022 P0 · 003 · A 3h + 2h máy · 002 · L · Chặn · `apps/web/src/app/dang-ky/page.tsx` — J02 Web · Danh tính, nối G Auth SDK → U GET/PATCH /me. Kiểm cục bộ J02, lưu kết quả và ảnh trạng thái.
- [ ] T023 P0 · 003 · A 3h + 2h máy · 003 · L · Chặn · `apps/mobile/src/app/auth/register.tsx` — J02 Android · Danh tính, nối G Auth SDK → U GET/PATCH /me. Kiểm cục bộ J02, lưu kết quả và ảnh trạng thái.
- [ ] T024 P0 · 005 · A 2h + 2h máy · 002 · L · Chặn · `apps/web/src/app/san-pham/page.tsx` — J03 Web · Tìm kiếm, nối G GET /products?q với category_id, min_price, max_price. Kiểm cục bộ J03, lưu kết quả và ảnh trạng thái.
- [ ] T025 P0 · 005 · A 2h + 2h máy · 003 · L · Chặn · `apps/mobile/src/app/(tabs)/index.tsx` — J03 Android · Tìm kiếm, nối G GET /products?q với category_id, min_price, max_price. Kiểm cục bộ J03, lưu kết quả và ảnh trạng thái.
- [ ] T026 P0 · 002 · A 2h + 2h máy · 002,022 · L · Chặn · `apps/web/src/app/gio-hang/page.tsx` — J04 Web · Giỏ, nối C GET/PUT /cart. Kiểm cục bộ J04, lưu kết quả và ảnh trạng thái.
- [ ] T027 P0 · 002 · A 2h + 2h máy · 003,023 · L · Chặn · `apps/mobile/src/app/(tabs)/cart.tsx` — J04 Android · Giỏ, nối C GET/PUT /cart. Kiểm cục bộ J04, lưu kết quả và ảnh trạng thái.
- [ ] T028 P0 · 002 · A 2h + 2h máy · 002,022 · L · Chặn · `apps/web/src/app/dia-chi/page.tsx` — J05 Web · Địa chỉ, nối C GET/POST /addresses, PATCH /addresses/{id}. Kiểm cục bộ J05, lưu kết quả và ảnh trạng thái.
- [ ] T029 P0 · 002 · A 2h + 2h máy · 003,023 · L · Chặn · `apps/mobile/src/app/account/addresses.tsx` — J05 Android · Địa chỉ, nối C GET/POST /addresses, PATCH /addresses/{id}. Kiểm cục bộ J05, lưu kết quả và ảnh trạng thái.
- [ ] T030 P0 · 002 · A 3h + 2h máy · 002,022,026,028 · L · Chặn · `apps/web/src/app/thanh-toan/page.tsx` — J06 Web · Đặt hàng, nối C POST /checkout/quote rồi /checkout. Kiểm cục bộ J06, lưu kết quả và ảnh trạng thái.
- [ ] T031 P0 · 002 · A 3h + 2h máy · 003,023,027,029 · L · Chặn · `apps/mobile/src/app/checkout/index.tsx` — J06 Android · Đặt hàng, nối C POST /checkout/quote rồi /checkout. Kiểm cục bộ J06, lưu kết quả và ảnh trạng thái.
- [ ] T032 P0 · 002 · A 2h + 2h máy · 002,022 · L · Chặn · `apps/web/src/app/don-hang/page.tsx` — J07 Web · Theo dõi, nối C GET /orders và /orders/{id}, PATCH /orders/{id}/cancel. Kiểm cục bộ J07, lưu kết quả và ảnh trạng thái.
- [ ] T033 P0 · 002 · A 2h + 2h máy · 003,023 · L · Chặn · `apps/mobile/src/app/orders/index.tsx` — J07 Android · Theo dõi, nối C GET /orders và /orders/{id}, PATCH /orders/{id}/cancel. Kiểm cục bộ J07, lưu kết quả và ảnh trạng thái.
- [ ] T034 P0 · 003+004 · A 3h + 2h máy · 002,022 · L · Chặn · `apps/web/src/app/dang-ky-seller/page.tsx` — J08 Web · Mở shop, nối C POST /seller-applications, D GET /admin/seller-applications và PATCH theo ID trên Web. Kiểm cục bộ J08, lưu kết quả và ảnh trạng thái.
- [ ] T035 P0 · 003+004 · A 3h + 2h máy · 003,023 · L · Chặn · `apps/mobile/src/app/seller/apply.tsx` — J08 Android · Mở shop, nối C POST /seller-applications, D GET /admin/seller-applications và PATCH theo ID trên Web. Kiểm cục bộ J08, lưu kết quả và ảnh trạng thái.
- [ ] T036 P0 · 005 · A 3h + 2h máy · 002,022 · L · Chặn · `apps/web/src/app/seller/san-pham/page.tsx` — J09 Web · Hàng bán, nối S GET/POST /seller/products, POST /seller/products/{id}/image-upload-session, PATCH theo ID. Kiểm cục bộ J09, lưu kết quả và ảnh trạng thái.
- [ ] T037 P0 · 005 · A 3h + 2h máy · 003,023 · L · Chặn · `apps/mobile/src/app/seller/index.tsx` — J09 Android · Hàng bán, nối S GET/POST /seller/products, POST /seller/products/{id}/image-upload-session, PATCH theo ID. Kiểm cục bộ J09, lưu kết quả và ảnh trạng thái.
- [ ] T038 P0 · 002 · A 2h + 2h máy · 002,022 · L · Chặn · `apps/web/src/app/seller/don-hang/page.tsx` — J10 Web · Xử lý đơn, nối S GET /seller/orders và GET/PATCH /seller/orders/{id}. Kiểm cục bộ J10, lưu kết quả và ảnh trạng thái.
- [ ] T039 P0 · 002 · A 2h + 2h máy · 003,023 · L · Chặn · `apps/mobile/src/app/seller/index.tsx` — J10 Android · Xử lý đơn, nối S GET /seller/orders và GET/PATCH /seller/orders/{id}. Kiểm cục bộ J10, lưu kết quả và ảnh trạng thái.
- [ ] T040 P0 · 006 · A 3h + 2h máy · 002,022 · L · Chặn · `apps/web/src/app/seller/video/page.tsx` — J11 Web · Đăng video, nối S POST /seller/videos/upload-session, TUS, GET/POST /seller/videos, PATCH/DELETE theo ID. Kiểm cục bộ J11, lưu kết quả và ảnh trạng thái.
- [ ] T041 P0 · 006 · A 3h + 2h máy · 003,023 · L · Chặn · `apps/mobile/src/app/seller/index.tsx` — J11 Android · Đăng video, nối S POST /seller/videos/upload-session, TUS, GET/POST /seller/videos, PATCH/DELETE theo ID. Kiểm cục bộ J11, lưu kết quả và ảnh trạng thái.
- [ ] T042 P0 · 006 · A 2h + 2h máy · 002 · L · Chặn · `apps/web/src/app/video/page.tsx` — J12 Web · Xem video, nối G GET /videos/feed, /videos/{id}/playback và /videos/{id}/products. Kiểm cục bộ J12, lưu kết quả và ảnh trạng thái.
- [ ] T043 P0 · 006 · A 2h + 2h máy · 003 · L · Chặn · `apps/mobile/src/app/(tabs)/video.tsx` — J12 Android · Xem video, nối G GET /videos/feed, /videos/{id}/playback và /videos/{id}/products. Kiểm cục bộ J12, lưu kết quả và ảnh trạng thái.
- [ ] T044 P0 · 004 · A 2h + 2h máy · 002,022 · L · Chặn · `apps/web/src/app/admin/nguoi-dung/page.tsx` — J13 Web · Quản trị, nối D GET /admin/users, /admin/orders, PATCH /admin/content/{id}/visibility. Kiểm cục bộ J13, lưu kết quả và ảnh trạng thái.
- [ ] T045 P0 · 006 · A 2h + 2h máy · 002,022 · L · Chặn · `apps/web/src/app/ai/page.tsx` — J14 Web · Tư vấn, nối C POST /ai/chat. Kiểm cục bộ J14, lưu kết quả và ảnh trạng thái.
- [ ] T046 P0 · 006 · A 2h + 2h máy · 003,023 · L · Chặn · `apps/mobile/src/app/(tabs)/ai.tsx` — J14 Android · Tư vấn, nối C POST /ai/chat. Kiểm cục bộ J14, lưu kết quả và ảnh trạng thái.
- [ ] T047 [US3] P0 · 007 · A 2h + 2h máy · 002,022,016 · M · Chặn · `apps/web/src/app/san-pham/[id]/page.tsx` — J15 Web · Cá nhân hóa, nối U GET /recommendations đề xuất. Kiểm cục bộ J15, lưu kết quả và ảnh trạng thái.
- [ ] T048 [US3] P0 · 007 · A 2h + 2h máy · 003,023,016 · M · Chặn · `apps/mobile/src/app/product/[id].tsx` — J15 Android · Cá nhân hóa, nối U GET /recommendations đề xuất. Kiểm cục bộ J15, lưu kết quả và ảnh trạng thái.
- [ ] T049 [US2] P0 · 007 · A 2h + 2h máy · 002,015 · M · Đã nối số liệu, đang nghiệm thu giao diện · `apps/web/src/app/ai-lab/page.tsx` — J16 Web · Phòng nghiên cứu, nối Bản công bố tổng hợp đã duyệt, không cần phiên. Kiểm cục bộ J16, lưu kết quả và ảnh trạng thái.
- [ ] T050 [US2] P0 · 007 · A 2h + 2h máy · 003,015 · M · Đã nối số liệu, đang nghiệm thu giao diện · `apps/mobile/src/app/research/ai-lab.tsx` — J16 Android · Phòng nghiên cứu, nối Bản công bố tổng hợp đã duyệt, không cần phiên. Kiểm cục bộ J16, lưu kết quả và ảnh trạng thái.

### Nghiệm thu và phát hành

- [ ] T051 P0 · 001–007 · A 2h + 1h máy · 019,020,021,022,023,024,025,026,027,028,029,030,031,032,033,034,035,036,037,038,039,040,041,042,043,044,045,046,047,048,049,050 · H · Chặn · `apps/web + apps/mobile` — G10 nối hai bản dựng với Test. Ảnh và vết HTTP cùng ID, phiên và lỗi hai nền tảng.
- [ ] T052 P0 · 003+005 · A 1h + 0.5h máy · 051 · H · Chặn · `docs/testing/J01.md` — J01 · Danh mục trên Web và Android. Phân trang và mở đúng shop, đối chiếu giá và ID, ẩn hàng ngừng bán · phiếu E2E.
- [ ] T053 P0 · 003 · A 1h + 0.5h máy · 051 · H · Chặn · `docs/testing/J02.md` — J02 · Danh tính trên Web và Android. Đăng ký, sai mật khẩu, lưu hồ sơ đúng chủ, liên kết hết hạn bị từ chối, đặt lại hợp lệ, xóa phiên và thử riêng refresh bị thu hồi cùng hạn access token · phiếu E2E.
- [ ] T054 P0 · 005 · A 1h + 0.5h máy · 051 · H · Chặn · `docs/testing/J03.md` — J03 · Tìm kiếm trên Web và Android. So kết quả theo từ khóa tiếng Việt và biên giá, trang rỗng, bỏ phản hồi cũ · phiếu E2E.
- [ ] T055 P0 · 002 · A 1h + 0.5h máy · 051 · H · Chặn · `docs/testing/J04.md` — J04 · Giỏ trên Web và Android. Thêm hai shop, đặt lượng tuyệt đối hai lần, xóa bằng 0, tải lại và đổi tài khoản không lộ giỏ · phiếu E2E.
- [ ] T056 P0 · 002 · A 1h + 0.5h máy · 051 · H · Chặn · `docs/testing/J05.md` — J05 · Địa chỉ trên Web và Android. Tạo, sửa và đọc lại, từ chối sửa chéo và dữ liệu sai · phiếu E2E.
- [ ] T057 P0 · 002 · A 2h + 0.5h máy · 051 · H · Chặn · `docs/testing/J06.md` — J06 · Đặt hàng trên Web và Android. Một shop, thanh toán giả lập, thử 202 và gửi lại cùng khóa chỉ một đơn, loại nhiều shop, báo lại giá thay đổi, tranh tồn và lỗi giữa giao dịch không âm kho hay ghi dở · phiếu E2E.
- [ ] T058 P0 · 002 · A 1h + 0.5h máy · 051 · H · Chặn · `docs/testing/J07.md` — J07 · Theo dõi trên Web và Android. So snapshot sau đổi giá, chặn đọc chéo, chỉ hủy pending và hoàn đúng một lần khi đua xác nhận · phiếu E2E.
- [ ] T059 P0 · 003+004 · A 1h + 0.5h máy · 051 · H · Chặn · `docs/testing/J08.md` — J08 · Mở shop trên Web và Android. Hai hồ sơ pending, từ chối một, duyệt một có log, chỉ bên được duyệt có quyền sau tải lại · phiếu E2E.
- [ ] T060 P0 · 005 · A 1h + 0.5h máy · 051 · H · Chặn · `docs/testing/J09.md` — J09 · Hàng bán trên Web và Android. Tạo nháp, tải ảnh, bán, cập nhật giá và tồn, ẩn, chặn số âm và shop khác · phiếu E2E.
- [ ] T061 P0 · 002 · A 1h + 0.5h máy · 051 · H · Chặn · `docs/testing/J10.md` — J10 · Xử lý đơn trên Web và Android. pending → confirmed → shipping → delivered đồng bộ bên mua, chặn nhảy bước và chéo shop · phiếu E2E.
- [ ] T062 P0 · 006 · A 1h + 0.5h máy · 051 · H · Chặn · `docs/testing/J11.md` — J11 · Đăng video trên Web và Android. Tải thật, gắn hai hàng cùng shop, ẩn và xóa, từ chối sai MIME, cỡ, thời lượng, gắn chéo và sửa chéo · phiếu E2E.
- [ ] T063 P0 · 006 · A 1h + 0.5h máy · 051 · H · Chặn · `docs/testing/J12.md` — J12 · Xem video trên Web và Android. Cuộn, phát, làm mới URL hết hạn, mở đúng hàng, video ẩn biến mất và không ký mới · phiếu E2E.
- [ ] T064 P0 · 004 · A 1h + 0.5h máy · 051 · H · Chặn · `docs/testing/J13.md` — J13 · Quản trị trên Web. Giới hạn trường riêng tư, ẩn cả hàng và video có log, kiểm lại công khai, từ chối ngoài Admin · phiếu E2E.
- [ ] T065 P0 · 006 · A 1h + 0.5h máy · 051 · H · Chặn · `docs/testing/J14.md` — J14 · Tư vấn trên Web và Android. Hỏi tiếng Việt có ngân sách và thuộc tính, so ID, liên kết, tồn và giá thật, thử không khớp và lỗi dịch vụ · phiếu E2E.
- [ ] T066 [US3] P0 · 007 · A 1h + 0.5h máy · 051 · H · Chặn · `docs/testing/J15.md` — J15 · Cá nhân hóa trên Web và Android. So hai lịch sử với kết quả chuẩn, mở đúng ID, thử khách hàng mới và hàng vừa ẩn · phiếu E2E.
- [ ] T067 [US2] P0 · 007 · A 1h + 0.5h máy · 051 · H · Chặn · `docs/testing/J16.md` — J16 · Phòng nghiên cứu trên Web và Android. Đối chiếu từng cột và biểu đồ bốn mô hình với tệp test cùng phiên bản, thiếu tệp không hiện điểm · phiếu E2E.
- [ ] T068 P0 · 006 · A 3h + 1h máy · 051 · H · Chặn · `docs/testing/video-ai-platform.md` — G11 đo T023, ba cỡ màn hình và lỗi mạng. Bảng mẫu P50/P95, ảnh không cắt, ghi riêng iOS.
- [ ] T069 P0 · 001–007 · B 2h + 1h máy · 019,015 · L · Chặn · `docs/testing` — Đối chiếu nguồn, kiểm kiểu, lint, test, phiên bản và log Q3/Q4. Bảng FR và NFR có ca, lệnh, SHA, kết quả và sai khác.
- [ ] T070 [US2] P0 · 007 · B 3h + 2h máy · 015 · M · Chặn · `ml/README.md` — Đóng gói nghiên cứu và chạy lại độc lập. So hash dữ liệu, điểm và bảng sai số, ghi hạn chế.
- [ ] T071 P0 · 001–007 · A 2h + 1h máy · 052–067,068 · L · Chặn · `docs/testing` — Quay minh họa và diễn tập trên bản dựng khóa. Video có mốc thời gian, kịch bản dự phòng và phiếu 16 luồng.
- [ ] T072 P0 · 001–007 · B 3h + 2h máy · 070,071 · L · Chặn · `docs/plans` — Hoàn thiện báo cáo, slide và câu hỏi phản biện. Rà nguồn từng biểu đồ, tách Gemini và ML, biên bản tập bảo vệ.
- [ ] T073 P0 · 001–007 · B 2h + 1h máy · 010,069,072 · R · Chặn · `docs/plans/MASTER-DELIVERY-PLAN.md` — Xét đóng băng, phương án lùi và phát hành. Biên bản duyệt đúng SHA, đủ cổng và không lỗi P0.

### Sau P0

- [ ] T074 P1 · 006 · B 2h + 1h máy · 073 · X · Hoãn · `specs/006-video-ai` — FR-028 thích và bỏ thích. Kiểm lặp tối đa một lượt mỗi người, log HTTP.
- [ ] T075 P1 · 006 · B 3h + 2h máy · 073 · X · Hoãn · `specs/006-video-ai` — FR-029 bình luận. Kiểm nội dung và quyền tạo xóa, log HTTP.
- [ ] T076 P1 · 006 · B 3h + 2h máy · 073 · X · Hoãn · `specs/006-video-ai` — FR-035 lịch sử chat. Kiểm hai chủ không đọc chéo, bảng quyền.
- [ ] T077 P1 · 004 · B 2h + 2h máy · 073 · X · Hoãn · `specs/004-admin-governance` — FR-039 thống kê. So ba tổng với SQL, ảnh Web Admin.
- [ ] T078 P1 · 006 · B 1h + 1h máy · 073 · X · Hoãn · `specs/006-video-ai` — Thẩm định AI Video Copilot. Phiếu phạm vi và quyết định có lập đặc tả.
- [ ] T079 P1 · 006 · B 1h + 1h máy · 073 · X · Hoãn · `specs/006-video-ai` — Thẩm định Hybrid Video Feed. Biên bản phân biệt xếp video với gợi ý sản phẩm.
- [ ] T080 P2 · 007 · B 1h + 1h máy · 073 · X · Hoãn · `specs/007-recommendation-engine` — P2 khảo sát cập nhật mô hình trực tuyến. Bảng chi phí, rủi ro và quyết định có nghiên cứu.
