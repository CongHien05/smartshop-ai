# Bàn giao SmartShop AI · Đêm 19/12/2026 · G3 ACCEPT · G4.1–G4.3 PASS · Chờ hoàn tất G4.4

## Final defense hotfix · 23/12/2026

Baseline origin/main 1fef30f, worktree sprint24b. Web/Mobile Compare chỉ dùng thông số công bố, loại metadata và thanh % suy diễn; Budget/IntentPilot dùng catalogue thật theo cursor, Web đọc giỏ thật, nhóm theo cửa hàng; ba câu kế hoạch 698k/508k/938k đã đạt Web smoke, có ca hồi quy phân biệt giày/giấy. Expo Web smoke IntentPilot và Kiểm chứng thông tin đạt qua cầu đọc catalogue cục bộ (không thay đổi CORS Hosted). TrustLens Hosted không hiện fixture; Frame2Shop vẫn OFF. Việt hóa menu và nhãn chính, giữ API và thiết kế. Web build Turbopack, Web 18 test, Mobile 13 test và typecheck đã đạt. Patch 14 mô tả trong docs/testing/DEFENSE-PRODUCT-DESCRIPTIONS.sql, rollback tương ứng đã đối chứng local; **chưa áp dụng Hosted**. Không deploy backend, email/scheduler OFF, Android native và APK DEFERRED. Chạy từ sprint24b/apps/web (3000), sprint24b/apps/mobile (Expo Go 8084, Expo Web 8085), sử dụng .env.local hiện có. Lead đã duyệt Git publish/merge; giữ lại tài liệu bảo vệ cục bộ.

## Bổ sung trước bảo vệ · Admin danh mục và dữ liệu demo

Admin Web tại http://localhost:3000/admin/danh-muc; thêm tên danh mục, slug tự sinh. RPC có RBAC/RLS và audit; kiểm quyền, trùng slug, public category đạt. Hosted journal 22 / private Edge v7 JWT bật / public v2. Thêm Đồ chơi, Giải trí, 6 đơn và 3 review qua nghiệp vụ được Lead duyệt; giữ dữ liệu trước đó. 3 Buyer có Recommendation cá nhân hóa, Gemini 200 với 3 mặt hàng đúng ngân sách. Số liệu tổng và bằng chứng xem [BACKEND-STATE.md](BACKEND-STATE.md). Worker/scheduler OFF. Chạy Web từ sprint24b/apps/web, Mobile từ sprint24b/apps/mobile. Code chưa push/merge, APK và thiết bị Android DEFERRED. Giày thể thao CT3 nên chọn Thời trang; nhóm Đồ chơi phù hợp Rubik, nhóm Công nghệ phù hợp chuột/cáp USB-C.


## Sprint 24B · Final Integration & AI Image Hotfix

Đã fetch remote, xác thực PR #30 Member A và PR #29 Backend nằm trong `a4d6feda3caf4b37cf79df6906abf3ff1db44e53`. Worktree cô lập `sprint24b` tại nhánh `fix/sprint-24b-final-integration`; nguồn chính và các worktree khác giữ nguyên. Đã đối chiếu Constitution, API Design, spec 006, handoff V7 và hai báo cáo QA Member A.

Bản sửa local thêm ảnh AI đã ký từ service catalogue sau re-validation, cả hai frontend đọc `thumbnail_url`, fallback khi null/expired, không gửi URL cho Gemini. Bỏ fetch limit=100 trên Web. Khung ảnh chung được giới hạn vì browser tái hiện ảnh giỏ phủ nút chọn shop. Giữ thiết kế hiện có. Web/Expo Web hiển thị đúng ảnh thật từ Storage trong AI fixture; PostgreSQL kiểm đúng ảnh đầu, không resolve được ảnh của sản phẩm ẩn hoặc ảnh của sản phẩm khác. Web cart quote COD và xác nhận qua fixture đạt.

Test chi tiết, giới hạn Compare Web Demo và các bước chưa xác minh xem [BACKEND-STATE.md](BACKEND-STATE.md). Bằng chứng local trong thư mục ignored `.s24b.env.ops` gồm `ai.png`, `mobile-ai.png`, `catalog.png`, `video.png`, `cart.png`, `checkout.png` và `mobile-video.png` (bridge đọc Hosted qua BFF). Web QA http://127.0.0.1:3004, Expo Web QA http://localhost:8083. Expo Web direct public API trên origin 8083 bị 403 CORS; video thật đạt qua bridge cục bộ chỉ đọc. Android physical DEFERRED.

Lead đã duyệt [SPRINT-24B-APPROVAL.md](SPRINT-24B-APPROVAL.md). Hosted Test private Edge v6 JWT bật đã đạt ở commit mã triển khai `0d8aaecdd8ad6ee134a7ccc2f583cb622b47aa9e`. Gemini trả 3/3 ảnh ký tải được sau một lỗi tạm thời 503. Journal 21 và snapshot nghiệp vụ trước/sau khớp. Matrix 56 route và 122 kiểm tra Edge đạt. Merge theo yêu cầu phát hành của Lead sau các kiểm tra trên. Điểm mở QA dự kiến `http://localhost:3000` và Expo Go `exp://192.168.1.2:8084` trên cùng Wi-Fi. Không migration, không ghi dữ liệu nghiệp vụ Hosted, không email/scheduler hoặc APK.

## Sprint 24 · Final Defense Hotfix · Chờ duyệt merge

Baseline origin/main `4e52faa`, nhánh `fix/final-ai-seller-status`. Sửa parser AI để tách danh mục khỏi từ khóa tên, bỏ từ hội thoại, nhận ngân sách tiếng Việt và lọc tồn kho ở cả truy vấn ứng viên lẫn đọc lại sau Gemini. Danh mục gia dụng bao phủ các nhóm bát trà, bình gốm, giỏ đan, gương trang trí và tranh in hiện có. Giữ dữ liệu tên/thuộc tính tự do khỏi Gemini theo cơ chế bảo vệ dữ liệu trước đó. LLM trả no_match mâu thuẫn với ứng viên phù hợp sẽ trả lỗi AI_UNAVAILABLE để người dùng thử lại.

Buyer đọc hồ sơ đăng ký qua GET /seller-applications, làm mới khi quay lại màn hình, foreground hoặc bấm Làm mới trên Web/Mobile. Hiển thị pending/approved/rejected từ trạng thái backend và tải lại quyền khi hồ sơ được duyệt. Hợp đồng hiện tại không có trường lý do từ chối. API AiAnswer chưa có thumbnail_url/image_url. Đề xuất cho Member A mở rộng AiProductSuggestion với thumbnail_url được ký từ Storage bằng cùng cách như API catalogue; giao diện ảnh thuộc Member A.

Hosted Test đã áp dụng migration 21 và private Edge v5 (public v2). Năm câu AI thật đều đạt, câu gia dụng từng nhận HTTP 503 AI_UNAVAILABLE và đạt khi thử lại. Đối chiếu từng ID kết quả qua API chi tiết công khai, kiểm tra giá, tồn kho và danh mục. SQL cục bộ cùng tài khoản fixture Hosted xác nhận hồ sơ bị từ chối không có quyền Seller, hồ sơ đã duyệt có quyền Seller và Buyer chỉ thấy hồ sơ của mình. Không có dữ liệu mới trong lượt nghiệm thu. Xem Backend state để biết kết quả chi tiết. UI fixture Web và Expo Web đều hiển thị pending → rejected → approved và cập nhật quyền; Web kiểm thêm reload. Metro trả bundle Android HTTP 200 chứa code mới và Hosted Test. QA Web http://127.0.0.1:3003/dang-ky-seller và Expo Go exp://192.168.1.2:8082 trên cùng Wi-Fi. APK và nghiệm thu Android trên thiết bị hoãn. PR chờ Lead duyệt merge.

## Sprint 23 · Nghiệm thu thủ công Seller Mobile và tích hợp main

Project Lead xác nhận đã thử nghiệm đạt và yêu cầu cập nhật main. Bản Mobile tại cổng 8082 gồm quản lý sản phẩm (thêm, sửa, chọn nhiều ảnh, tồn kho, gỡ sang Đã ẩn và khôi phục về nháp) và đăng video (tải MP4, theo dõi trạng thái xác minh, gắn sản phẩm, công khai và gỡ video chưa hoàn tất). Expo Go Android dùng URI gốc được DocumentPicker cấp quyền; ảnh được đọc ngay khi chọn, MP4 được sao chép vào cache riêng để tải từng phần. Chỉ mở bán khi có ảnh và danh mục hợp lệ. Chỉ công khai video sau khi backend xác minh và có sản phẩm hợp lệ.

Luồng UI bằng fixture cục bộ cho cả sản phẩm và video đạt, bao gồm tải ảnh lỗi rồi thử lại cùng bản nháp, kiểm tra video pending và thao tác gỡ có xác nhận. Typecheck, lint và 19 bài kiểm thử tập trung Mobile/Storage đạt ở checkpoint trước merge. Lead xác nhận nghiệm thu thủ công đạt trên bản QA. APK tiếp tục hoãn. Backend và các điều kiện RLS hiện có được dùng cho luồng ảnh, video và trạng thái sản phẩm.

Các lần gửi email demo trước đây cùng giới hạn sender/scheduler được ghi trong Backend state. Chưa có lần kiểm Gemini mới. PR #28 được Lead duyệt tích hợp main theo kết quả nghiệm thu này.

## Sprint 23 · Bản sửa theo dõi đơn · Draft PR #28

Bắt đầu từ RC `b4769e0`, main `5b825c6`. Dùng Web QA `http://127.0.0.1:3003/don-hang`, Seller `/seller/don-hang`, Expo Go `exp://192.168.1.7:8082` cùng Wi-Fi. Metro QA đã khởi động lại với theo dõi thay đổi vì tiến trình CI cũ phục vụ bundle trước khi sửa. Hai cổng 3000/8081 phục vụ RC trước.

Buyer Web/Mobile đọc lại khi vào màn hình, quay lại hoặc bấm Làm mới. Màn hình có đơn đang xử lý kiểm lại sau 8 giây, các màn hình kết thúc dừng polling. Chi tiết Mobile cập nhật AppStore và bảo vệ kết quả mới trước snapshot trả chậm. Seller mở chi tiết để xem mặt hàng, số lượng và đơn giá trước khi chuyển bước. Mã đơn rút gọn thống nhất giữa hai vai trò.

Hosted Web đã đối soát cùng UUID đến màn hình, doanh thu, quyền review, manual reload và dừng polling. Đã nhận đủ ba email thật tại inbox demo. Một ca duyệt mới chỉ cho phép hai đơn và một truy vấn AI. Feed sang trang hai và Recommendation trả sản phẩm. Truy vấn AI trả HTTP 200 nhưng điều kiện nghiệm thu có câu trả lời kèm sản phẩm chưa đạt. Chưa xác minh lần gọi Gemini mới thành công. Các số liệu và quy tắc email cho lần demo kế tiếp nằm trong [Backend state](BACKEND-STATE.md). Mobile Expo Web dùng fixture cục bộ đã hiển thị pending → confirmed → shipping → delivered, dừng polling khi kết thúc và làm mới thủ công thành công. Hosted chặn origin Expo Web `http://localhost:8082` (preflight 403). Metro trả bundle Android hiện hành qua LAN. Kiểm thử chọn lọc đạt 10 Mobile, 6 Web và 15 worker, cùng typecheck, lint và Web production build bằng Turbopack. Android trên thiết bị và APK **DEFERRED**. PR chờ Project Lead nghiệm thu thủ công.

## Sprint 23 · Đã kiểm cục bộ · Chờ duyệt Hosted

Checkpoint trên `codex/sprint-23-management` từ `origin/main` `5b825c6`, trong worktree `sprint23`. Web giữ layout Member A và dùng Turbopack. Đã kiểm trình duyệt với fixture Auth và Edge/PostgreSQL loopback: Admin có 30 đơn, doanh thu 3.450.000 ₫ trước khi thử thao tác. Seller thấy doanh thu 3.000.000 ₫ → 3.250.000 ₫ ngay sau chuyển một đơn sang đã giao. Đã mở chi tiết đơn ở trang 2, kiểm phiên Seller bị chặn rồi đăng nhập lại sau kích hoạt, duyệt/từ chối và kiểm duyệt video kèm audit.

Ảnh kiểm chứng `sprint23-admin.jpg`, `sprint23-seller.jpg`, `sprint23-order-detail.jpg` và `sprint23-audit.jpg` nằm trong thư mục bằng chứng của phiên. Turbopack dev báo chẩn đoán xác minh instant navigation trên route có chặn quyền. Build production và luồng thao tác đều đạt.

Chỉ còn [duyệt release Hosted Test](SPRINT-23-HOSTED-RELEASE.md). Dữ liệu Sprint 22 chưa bị tác động. **Mobile thiết bị, Expo Go và APK: DEFERRED.**

## Sprint 21 · Final demo hotfix

Candidate tách từ origin/main `9efbcfd`, giữ lịch sử Member A. Web/Mobile giải thích Recommendation từ strategy, personalized và fallback_reason; Mobile chỉ hiển thị điểm đóng góp của engine mô phỏng khi dùng engine đó. Auth signup local/Expo Go chuyển đến trang HTTPS Hosted Test `/functions/v1/auth-confirmation`; trang không đọc DB/token và hướng dẫn đăng nhập thủ công. Lead duyệt đúng hai lệnh --yes: deploy callback JWT=false và config push duy nhất thêm URL. Hosted kiểm HTTP 303 với token giả → HTTP 200; Site URL, hai redirect cũ, xác minh email và JWT hai API giữ nguyên. Migration 18 đã xác minh journal 19, RPC chỉ điền NULL. Buyer đã xác minh GET /me có tên đúng metadata và Customer; ba hồ sơ cũ NULL có metadata hợp lệ chưa login sau deploy, sẽ đồng bộ khi login. Web/Mobile báo lỗi nếu lưu tên thất bại, Mobile kiểm lại hồ sơ thiếu tên khi foreground. Deno 20/20, Web/Mobile Auth mock 1/1 mỗi app, typecheck/lint đạt. Recommendation Hosted 200: recent, personalized=false, NO_ELIGIBLE_SIGNAL, 4 items. ADB không kết nối; xác nhận email mới bằng thiết bị còn chờ kiểm thủ công. Scheduler OFF, không tạo đơn/email, không sửa dữ liệu demo.

## Sprint 19B · Email E2E và profile PASS · Chờ tích hợp Git

Hosted Test journal 19, migration 18–19 và private Edge v3 ACTIVE JWT=true, public v2 ACTIVE JWT=false. Một đơn COD pending `57355788-bb54-49db-9090-ee76dc40ccb0`, event `2deaae66-61c3-467e-8e25-554bd83953dc` accepted attempt 1, receipt Resend `01a296f8-1f19-7e22-9619-27edabe60c65`; Lead xác nhận đã nhận email thật. Checkout replay cùng order ID, cart trống, tồn SKU 0. Sáu event cũ giữ nguyên hash `36fb2ec4faa8bacc637281e0602a7967`. Scheduler OFF, worker/resolver 0, kết thúc đóng ghi 05:01:12.179 UTC. Buyer có tên hồ sơ và re-login giữ nguyên; SQL kiểm tên đăng ký, PATCH và RBAC đạt, Web/Mobile typecheck/lint đạt. APK/native redirects hoãn theo Lead; Expo Go đủ cho defense. Android sau reconnect ADB trả câu trả lời AI cho quick query Giày chạy bộ, tiêu chí Karatsu dưới 35.000 VND NOT VERIFIED do chạm nhầm quick query trong lượt thay thế được duyệt. [Release notes và kế hoạch Git](SPRINT-19B-RELEASE-NOTES.md).

## Sprint 19B · Checkpoint trước release Hosted

Lead ưu tiên hoàn tất email/profile và chuẩn bị tích hợp Git; Expo Go đủ cho buổi bảo vệ. APK và native redirects hoãn. Profile tên NULL từ metadata đăng ký đã sửa qua RPC cùng ACL; tên đã cập nhật và RBAC được giữ. Đã phát hiện claim migration 17 tự sweep event cũ, bổ sung migration 19 giới hạn đúng UUID. PostgreSQL scratch 19 migration, kiểm tra SQL profile/claim PASS; 21/21 Deno Auth/one-shot PASS và ca metadata sau sửa lint PASS. Hai script DPAPI inbox mới và mật khẩu Buyer mới đã được Lead xác nhận thành công; test Windows PowerShell 5.1 với blob giả PASS. Lead duyệt hai migration, private deploy và một đơn/một email theo [manifest Sprint 19B](SPRINT-19B-APPROVAL.md). Tiền kiểm 2 snapshot ổn định, 0 phiên cạnh tranh, journal 17, role executor và ADMIN OPTION đúng, 1 failed/5 queued. Scheduler giữ OFF.

## Sprint 19A · Chẩn đoán provider_rejected

Từ `8c7bde7`, đối soát chỉ đọc xác nhận 1 failed, 5 queued, 0 accepted. Vault DPAPI ADMIN hợp lệ, sender `onboarding@resend.dev`, Buyer confirmed khớp inbox cũ. Resend GET /logs trả HTTP 401 `restricted_api_key`, phù hợp với Sending access. Lead xác nhận từ Dashboard Logs rằng POST /emails lúc 04:19:47 UTC ngày 21/12/2026 trả HTTP 403 do testing domain restriction: inbox cũ khác email chủ tài khoản Resend. Giữ key và sender, dùng inbox đúng chủ tài khoản cùng Buyer đã xác minh cho một E2E mới sau duyệt riêng; không xử lý lại sáu event cũ. Adapter đã bổ sung log status, mã lỗi và lý do cố định với event ID; 2/2 test mock, typecheck và lint PASS. Scheduler OFF, không còn worker/resolver. Không gửi thêm, không sửa dữ liệu Hosted.

## Sprint 19A · Lượt worker thay thế dừng do Resend từ chối

Lead duyệt đúng một lượt thay thế từ `c603430`. UTC 04:18:59.763 còn trong cửa sổ đến 05:02:16.872; ledger đủ 6/6 event chưa claim, cutoff ISO UTC đúng. Worker chạy một lần và dừng sau khi Resend từ chối event đầu `e4314b82-b9af-448a-b074-469a0c45149b`. Hậu kiểm: 1/6 yêu cầu gửi, 0 accepted, 1 failed (provider_rejected, attempt_count=1), 5 queued (attempt_count=0). Không có provider message ID. HTTP status/body chi tiết chưa được adapter lưu; inbox delivery NOT VERIFIED. Không reset/requeue hoặc gửi lại. Dừng lúc 04:20:56.296 UTC, không còn worker/resolver hoặc task scheduler. Giữ nguyên hai đơn thử, 30 sản phẩm và 30 liên kết video demo. Muốn tiếp tục phải xác định nguyên nhân trong Resend Logs trước khi xin duyệt lại.

## Sprint 19A · Checkout và outbox PASS · Gửi email dừng trước claim

Từ `efafdf1` trong cửa sổ đã duyệt, credential Buyer được nhập DPAPI; xác thực và đối chiếu Auth Admin đúng inbox. Tạo hai đơn COD 1.000 VND, giao `1dcb7736-8c30-4d09-86c1-f063f2b1181b`, hủy `0e291c5c-237d-4ad4-98f9-5920d7173018`. Replay confirm đầu tiên trả cùng ID; đúng sáu event queued, 0 trùng. Giữ SKU mới và hai đơn. Tồn SKU 1.

Worker one-shot được gọi đúng một lần nhưng exit 1 trước claim. Nguyên nhân xác định qua đối chiếu launcher: PowerShell đọc cutoff JSON thành DateTime và tự chuyển giá trị sang định dạng vùng thay vì ISO UTC; guard cấu hình từ chối. Hậu kiểm 6/6 queued, attempt_count=0, first_send_at=NULL, provider_message_id=NULL. 0/6 yêu cầu Resend, delivery NOT VERIFIED. Đã sửa cách format cutoff cục bộ, giữ marker để ngăn chạy lại. Chờ duyệt riêng một invocation thay thế với nguyên sáu ID, nguyên cutoff `2026-12-21T04:14:36.142Z`, không tạo thêm đơn. Dừng 04:16:28.656 UTC, scheduler OFF, worker/resolver không chạy, fixture cũ còn nguyên.

## Sprint 19A · Migration 17 Hosted PASS · Checkpoint trước E2E

Lead duyệt checkpoint `73101c5`, waiver backup một lần cho Test và cửa sổ đóng ghi theo quy trình 2026-12-21 04:02:16.872 UTC đến 05:02:16.872 UTC. Hai snapshot ổn định, 0 phiên cạnh tranh, executor postgres có ADMIN OPTION. Một lệnh migration up --yes qua Session Pooler TLS verify-full exit 0. Journal 17, outbox rỗng, FORCE RLS, hai definer NOLOGIN, worker không membership, đúng 4 RPC và không quyền bảng/Auth trực tiếp. Đã cấp credential login worker SCRAM mới cùng khóa loopback/fingerprint vào DPAPI ADMIN; login TLS đạt. T011 recovery NOT VERIFIED.

Vault Resend và inbox hợp lệ, khớp đúng một Buyer có email xác minh và không có thay đổi email chờ. Giỏ Buyer trống; chưa có SKU 19A hoặc event. Tạm dừng lúc 04:10:22.714 UTC vì mật khẩu đăng nhập Buyer chưa được nhập vào prompt DPAPI riêng. Chưa tạo hai đơn E2E hoặc gửi email; 0/6 yêu cầu. Worker/resolver và scheduler toàn cục vẫn OFF. 30 sản phẩm và 30 liên kết video demo cùng đơn Android đã được đối soát. Khi có credential, xác nhận cửa sổ đóng ghi còn hiệu lực trước khi tiếp tục manifest; không chạy lại migration.

## Sprint 19A · Order Email chờ duyệt phát hành

Candidate `6f4a04c` đã chứa migration #17 sửa resolver và worker của `24715c0`. Hash #17 khớp `47f2c03445bbef6650977372136addc178580f46d6660cfd8a1f32ed4f3bcd31`. Hosted Test journal 16 và #17 là bản duy nhất pending. Probe chỉ đọc dùng đúng helper Auth Admin của candidate trên Deno 2.9.8 đã đạt. Tái sử dụng 2 nhóm SQL, 10/10 unit, 1/1 tích hợp với provider giả và Deno lint cho năm trạng thái, retry và idempotency.

Lead đã tạo khóa Resend Sending access. Chạy `Set-SmartShopResendTestVault.ps1` dưới Windows ADMIN để nhập khóa và inbox vào một bản ghi DPAPI Test. Người gửi tạm là `onboarding@resend.dev`; guard chỉ nhận sáu event ID đã chốt và inbox trùng tuyệt đối với email xác minh của Buyer. Scheduler toàn cục giữ OFF. Chờ Lead nhập vault, đối chiếu inbox/Buyer qua Auth Admin, duyệt cửa sổ và backup, rồi cho phép migration #17 và một lần chạy worker tối đa sáu email. [Manifest duyệt Sprint 19A](SPRINT-19A-ORDER-EMAIL-APPROVAL.md).

## Sprint 18C · Android E2E trên thiết bị thật

Từ checkpoint `937cd94`, Samsung SM-N950U qua ADB và Expo Go đã đạt đăng nhập Buyer A/Seller 1, catalogue Bát trà (5 sản phẩm), đọc review, chặn đọc đơn của Buyer/shop khác, giỏ hàng, quote COD, đặt đơn và ba bước Seller tới Delivered. Hai blocker cục bộ đã sửa là lọc danh mục trên trang đầu và dấu hai chấm trong khóa SecureStore của checkout. Test idempotency mục tiêu, typecheck và lint đạt.

Chỉ tạo một đơn Android `1bac99a4-b821-44e6-b8da-dc0d056f96b5` cho SKU Oribe `D18-01-03`, 1 món, 49.000 VND, dùng địa chỉ synthetic sẵn có. Review 5 sao `8e30c699-ffa6-4331-b347-7bb60d169c13` đã hiển thị; tồn kho 11, giỏ Buyer A trống theo hậu kiểm chỉ đọc. Giữ đơn và review cho buổi bảo vệ. Email giao dịch giữ OFF.

Android đã phát đủ 6/6 video, xác nhận tiến độ và mở chi tiết đúng sản phẩm gắn với từng video. Recommendation hiện 6 mục và mở đúng trang chi tiết từ gợi ý. Gemini Android NOT VERIFIED vì ADB không nhập nguyên vẹn câu tiếng Việt đã duyệt; chưa gửi yêu cầu. Bước tiếp theo là nhập trên điện thoại “Tìm bát trà men Karatsu dưới 35.000 đồng” và xác minh Karatsu 29.000 VND còn hàng. Hosted Gemini trước đó PASS; còn một lượt trong hạn mức manifest.

## Sprint 18C · Demo Hosted đạt · Checkpoint trước Android E2E

Hosted Test `fflaqgakytndxbmrhlkt` giữ 4 tài khoản demo (`admin@demo.test`, `seller1@demo.test`, `seller2@demo.test`, `seller3@demo.test`), 3 shop, 6 danh mục, 30 sản phẩm active kèm ảnh private, 6 video, 6 đơn COD và 6 review đủ điều kiện. Đăng nhập các tài khoản mới đã xác minh qua Auth SDK. Mật khẩu ở bốn mục DPAPI chỉ ADMIN. Công cụ cục bộ `Show-DemoPassword.ps1` hiển thị đúng mật khẩu cho từng email trong cửa sổ 20 giây.

Android 18B PASS đăng ký, xác minh qua email và đăng nhập thủ công. Android E2E 18C NOT VERIFIED cho toàn bộ hành trình vì ADB thấy 0 thiết bị. Metro LAN `exp://192.168.1.7:8081` trả 200. Lượt kế tiếp kết nối và cấp ADB, dùng tài khoản synthetic cho tự động hóa, để Lead tự đăng ký Buyer riêng. Giữ trạng thái callback tự động chờ native build. Checkpoint Git cục bộ trên `codex/sprint-18c-demo-android`, base `24715c0`.

Hosted smoke PASS cho chặn Guest 401, truy cập chéo Buyer/Seller 404, Recommendation 5 mục strategy content, Gemini 1 kết quả đúng Karatsu 29.000 VND còn hàng. Android chưa tiêu ngân sách còn lại. [Manifest 18C](SPRINT-18C-HOSTED-APPROVAL.md).

## Sprint 18B · Android thiết bị thật · Auth một phần đạt

Lead báo đăng ký, xác minh email và đăng nhập thủ công đã đạt. Callback Expo Go qua IP LAN vẫn về Site URL. Đã tái hiện với hai yêu cầu Hosted không dùng mã thật. [Kịch bản Android, bằng chứng redirect và bộ fixture demo](SPRINT-18B-ANDROID-E2E.md) ghi các bước đã đạt, lượt chỉ đọc kế tiếp và những fixture cần duyệt trước khi tạo.

## Sprint 17B · Auth Admin resolver · Checkpoint cục bộ

Reviews Hosted đã nghiệm thu riêng ở RC f2b8c114, journal 16 theo lần kiểm gần nhất. Checkpoint email mới nằm trên codex/sprint-17b-email-auth-admin và được xác định bằng commit chứa mục này. Migration #17 bỏ truy cập DB Auth; resolver loopback gọi Auth Admin theo buyer và lease. Kết quả tái sử dụng: 17/17 migration local, 2 nhóm SQL, 10/10 unit, 1/1 tích hợp, Deno lint. Chờ duyệt executor, backup, host/lịch, credential, provider và sender. Worker/resolver giữ OFF. Xem [manifest phát hành email](SPRINT-17B-EMAIL-AUTH-ADMIN-RELEASE.md).

## Sprint 17B · Order Email Notifications · Đã nghiệm thu cục bộ

Candidate nằm trên nhánh `codex/sprint-17b-order-email` từ `f2b8c114`. Xem commit chứa mục bàn giao này để lấy SHA checkpoint. PostgreSQL 17.12 áp dụng 17/17 migration, hai nhóm kiểm tra SQL đạt, 6/6 unit và 1/1 tích hợp PostgreSQL với provider giả đạt. Deno lint đạt. Entrypoint mặc định thoát khi không có quyền mạng hoặc kết nối DB. Sprint 17A và PR #23 giữ nguyên.

Release Hosted còn chờ phê duyệt riêng. Test `fflaqgakytndxbmrhlkt` có journal 15 ở lần kiểm tra chỉ đọc gần nhất. Hoàn tất cổng backup/phục hồi của 17A và xác nhận #16 trước khi xem xét #17. Cần duyệt worker server-only, lịch chạy, quyền DB tối thiểu, nguồn xác minh Auth, người gửi và provider. Mặc định giữ `ORDER_EMAIL_ENABLED` tắt. Xem [bằng chứng local và cách chạy](../../specs/009-order-email-notifications/quickstart.md) và [cấu hình backend](BACKEND-STATE.md).

## Sprint 17A · Product Reviews · Xác minh cục bộ

Nhánh codex/sprint-17a-product-reviews từ d314550e trong worktree sprint-17a-product-reviews. Spec 008 đã duyệt và triển khai local. Web/Android đọc đánh giá và điểm trung bình, Customer gửi từ dòng hàng đã giao, Admin Web ẩn và ghi audit. PR #23 và Hosted giữ trạng thái hiện có.

PostgreSQL 17.12 áp dụng 16/16 migration, 3 nhóm kiểm tra SQL đạt. Edge 87/87 (86 hợp đồng + 1 gateway kết nối DB thật), Web 9/9, Mobile 4/4, typecheck hai app đạt. Nghiệm thu bằng trình duyệt/thiết bị và Hosted còn mở. Candidate đã chốt cục bộ. Thực hiện Hosted chỉ sau duyệt [manifest Sprint 17A](SPRINT-17A-HOSTED-RELEASE-APPROVAL.md). Xem [nghiệm thu Sprint 17A](../../specs/008-product-reviews/quickstart.md).

## Sprint 16D · Checkpoint phát hành · Web ACCEPT · Android PENDING

Lead đã nghiệm thu demo Web. Android chưa nghiệm thu trên thiết bị: Expo Go SDK 58 nhận bundle nhưng dừng trước khi UI hiển thị, crash native `SIGSEGV` tại ART JIT (`libart.so`). Không có xác nhận APK hay native login/playback. Dùng [checkpoint và đề nghị Git](SPRINT-16D-RELEASE-CHECKPOINT.md) cùng [sổ Hosted E2E giữ nguyên](SPRINT-16C-HOSTED-E2E-LEDGER.md).

Giới hạn Gemini còn lại: parser áp AND lên từ khóa cả hai nhánh của câu hỏi “hoặc”. Ca gộp ra `no_match` dù giới hạn dưới 35.000 VND được phân tích đúng; câu hỏi một sản phẩm trả đúng SKU A1, 19.000 VND, còn hàng. Khi trình diễn, hỏi từng sản phẩm riêng.

Trước demo fullstack trực tiếp cần tạo fixture MP4 private mới, liên kết sản phẩm và publish để phát; tạo lại địa chỉ tổng hợp cho buyer chạy checkout mới; dùng sản phẩm dư riêng để kiểm duyệt. Hành trình duyệt Seller live cần ứng viên tổng hợp mới vì ứng viên hiện tại đã được duyệt và phải giữ. Không tạo lại đơn đã nghiệm thu hoặc dữ liệu G7.

## Sprint 16D · Web ACCEPT · Android thiết bị BLOCKED · Cleanup hoàn tất

Lead đã chấp nhận các hành trình Web hoàn thành. Gemini lần đầu HTTP 200 nhưng parser RC áp đồng thời 18 từ khóa của hai lựa chọn và phần mô tả, lọc hết ứng viên dù đã hiểu đúng giới hạn dưới 35.000 VND. Một lượt thử được phép với câu hỏi một sản phẩm trả `answered`, đúng SKU A1, còn hàng, 19.000 VND. Tổng Gemini 2/4. Kết quả đã lọc và request ID nằm trong [sổ Hosted E2E](SPRINT-16C-HOSTED-E2E-LEDGER.md).

Web Admin ẩn đúng A2 và video, Guest nhận 404 cho cả hai. Audit còn nguyên. Sau TTL, đã xóa đúng hai hàng sản phẩm không dùng cùng hai ảnh, một video/liên kết, hai địa chỉ synthetic và ba object. Hậu kiểm xác nhận cả hai đơn Demo COD giữ nguyên trạng thái giao/hủy và snapshot giao hàng, sản phẩm A1/B1 cần cho khóa ngoại cùng ảnh đã giữ, buyer mới đã xác nhận và G7 vẫn active. Video dùng để nghiệm thu đã được dọn.

Android Expo Go SDK 58 nhận bundle. AVD ban đầu báo LOW_MEMORY; khi chạy AVD chỉ đọc 4096 MB, Expo Go vẫn thoát trước khi có UI để kiểm tra, log gốc ghi SIGSEGV trong ART JIT (`libart.so`). Android catalogue, playback và hành trình đăng nhập chưa nghiệm thu trên thiết bị. TUS resume offset khác 0 chưa xác minh. Không build SmartShop APK, redeploy hay push.

## Sprint 16D · Auth Admin và Web E2E · Dừng tại nghiệm thu Gemini

Dùng SDK Auth Admin phía máy chủ với khóa Test qua `apikey`, không gửi khóa mới như Bearer JWT. Probe Admin chỉ đọc đạt. Tạo đúng buyer `s16c-demo-applicant@example.test`, UUID `66c4732a-4f9a-4f93-84cf-9c39b35a3561`, email xác nhận, mật khẩu trong vault DPAPI. Không đổi cấu hình Auth hay vai trò của tài khoản có sẵn. Seller application `25b15318-69f6-497b-82ea-897248da3f2b` được duyệt qua Web và sinh shop `bb84d377-04b6-42b6-95d8-a64ae7bf7426`. RBAC ngoài vai trò trả 403; T010/G7 giữ nguyên.

Tái sử dụng danh mục Sprint 16C. Bốn sản phẩm từ hai shop và bốn ảnh PNG private đạt hậu kiểm Guest. Hai đơn Demo COD qua kiểm replay cùng khóa, từ chối chéo buyer/shop và tồn kho. Đơn giao `1953badb-d369-4cae-b570-2f67d94b9d98` giữ lại; đơn `6bb35ca4-bc74-4d8b-b2fb-6b299341af1b` đã hủy. Recommendation Web trả 4 món còn hàng, strategy `content`. Web BFF/TUS ký tải video `423c8d55-6df3-4c1a-9389-5c23c8e0e341`, finalize và Range 206 đạt, TTL playback 300 giây; resume offset khác 0 chưa thử.

Một câu Gemini qua Web trả HTTP 200 nhưng điều kiện `answered` có kết quả còn hàng dưới 35.000 VND không đạt. Không lưu nội dung phản hồi khi dừng nên chưa phân biệt được tiêu chí con. Đã dừng ghi: video mới còn công khai trong Test, chưa chạy Admin moderation, Android journey hoặc cleanup. Định danh chính xác trong [sổ Hosted E2E](SPRINT-16C-HOSTED-E2E-LEDGER.md). Giữ buyer mới, đơn đã giao và audit trail.

## Sprint 16C · Hosted E2E đã dừng tại Auth Admin 401

Phạm vi đã duyệt một lượt trên Hosted Test `fflaqgakytndxbmrhlkt`. [Sổ fixture đã chốt](SPRINT-16C-HOSTED-E2E-LEDGER.md) ghi ID Shop A/B, tài khoản, hash ảnh/video và giá/tồn/ngân sách. Web BFF Guest catalogue 200, Guest cart 401. Năm tài khoản Test hiện có đăng nhập Web 200 với đúng vai trò. Android Expo Go SDK 58 nhận bundle Android cục bộ, chưa có chấp nhận UI trên thiết bị.

Đã tạo đúng danh mục `16c00000-0000-4000-8000-000000000001`. Auth Admin create cho `s16c-demo-applicant@example.test` trả 401 và dừng lượt ghi theo phạm vi. Hậu kiểm TLS chỉ đọc xác nhận 0 buyer mới, 0 sản phẩm 16C, 0 cart item của hai Buyer, sản phẩm G7 vẫn active. Danh mục mới còn trống. Chưa chạy luồng ứng dụng Seller, kiểm duyệt Admin, checkout/orders, upload video, Gemini hoặc Recommendation trong lượt này. Tiếp tục cần cơ chế Auth Admin được Hosted Test chấp nhận để tạo đúng một buyer synthetic đã duyệt.

## Sprint 16C · Tích hợp Demo cục bộ · Chờ Hosted E2E

Candidate `codex/sprint-16a-candidate`, gốc `3553820d56968b118ba1b40ed0ad290e62343459`. Thay dữ liệu nghiệp vụ giả bằng API thật trên các luồng catalogue, shop, giỏ, địa chỉ, báo giá và đặt đơn, lịch sử/hủy đơn, Seller application, quản lý sản phẩm/tồn kho/đơn/video, playback, Gemini và Recommendation. Web Admin đọc danh sách, duyệt Seller và ẩn nội dung qua API. Theo SRS, quản trị dùng Web. Web và Mobile dùng chung transport TUS ký `/resumable/sign`; Mobile chọn MP4 bằng Expo SDK 58. Web dùng replay body và idempotency key cũ trong session trình duyệt; Mobile giữ attempt và request gốc trong SecureStore. Không thay backend/RBAC, dữ liệu và số đo UCI hoặc cờ Frame2Shop.

Xác minh cục bộ gồm 9/9 test Web (6 Auth/BFF và 3 signed TUS), 9/9 test Mobile (API, checkout, benchmark V6.1), build Web, typecheck Mobile, ESLint Mobile và Web (7 cảnh báo Web cũ). Android bundle xuất thành công; APK và thiết bị chưa nghiệm thu. Không gọi API Hosted trong Sprint 16C. Candidate giữ thay đổi cục bộ chưa commit. Workspace gốc không bị sửa trong Sprint này.

G1–G9 Hosted Test `fflaqgakytndxbmrhlkt` đã được Lead chấp nhận. Cần duyệt tài khoản/hàng/ảnh/MP4 và quyền thực thi G10–G11 theo [đề nghị gộp Hosted E2E](SPRINT-16C-HOSTED-E2E-APPROVAL.md). Chỉ sau đó mới xác nhận checkout/order, upload qua trình duyệt/thiết bị, Gemini và Recommendation với fixture đủ. TUS resume offset khác 0 chưa nghiệm thu Hosted.

## Sprint 16A · Ứng viên tích hợp cục bộ

Clone riêng nhánh codex/sprint-16a-candidate từ 1a9995488440b4bf989a06619825138fa90da5df. Mốc 77a789f giữ 60 tệp Auth/RBAC đang làm trong worktree T022/T023. Merge hai cha giữ nguyên Mobile V6.1 ca13aee4512536a057a0c3b3ae84eab45bec05ea. Sáu tệp giao nhau đã xử lý, giữ SecureStore, refresh và kiểm vai trò từ /me. Checkout V6.1 giữ trạng thái idempotency mô phỏng theo tài khoản, hủy callback khi rời phiên và xóa trạng thái mua sắm cục bộ khi đổi chủ. Hợp đồng recommendations Mobile dùng ProductCard[] và cờ phiên bản/cá nhân hóa đúng API. Lab dùng số liệu uci352-v1, có Safe Area và nút quay lại 48 × 48, Frame2Shop đang tắt.

Rà bảo mật cục bộ gồm cookie HttpOnly/SameSite, Origin và CSRF, BFF allowlist, JWT ở route riêng, /me làm nguồn vai trò, lỗi không lộ token, SecureStore và cô lập trạng thái. Sửa giới hạn URL Auth/API Mobile, từ chối khóa sb_secret cấu hình nhầm, chặn chuyển hướng ở fetch và sửa prerender route bảo vệ Web bằng Suspense. Email, callback Android và thu hồi phiên thật cần xác minh trong môi trường đã duyệt.

Kiểm chứng: Web 19/19, Mobile 45/45 và Lab 2/2; 0 lỗi TypeScript/ESLint trên hai app. Next production build đạt 56 trang. HTTP loopback Lab 200 có uci352-v1 và số liệu 18,25%, ba route đơn/Seller/Admin chuyển hướng Guest 307. Expo Android Hermes export 1.465 mô-đun và 47 tài nguyên; bundle 4.417.603 byte, SHA-256 80c3c805fcf4c6b4bf9a5fac585b4b74355412ebd6ad965747fc5a811da965c1. Nghiệm thu APK/thiết bị và Hosted còn mở. Gradle offline thiếu foojay-resolver-1.0.0.jar. Không có thiết bị Android kết nối khi kiểm tra.

Bản dựng/test dùng dependency hiện có. Byte hai tệp Lab trùng báo cáo UCI gốc. Bộ quét staged không phát hiện mẫu bí mật trong phạm vi kiểm. 60/60 hash tệp Auth gốc trùng trước khi sao chép. Nhánh chia sẻ giữ SHA 1a99954 và bằng chứng G4.4; các lệnh Hosted, benchmark và huấn luyện không phát sinh.


## Tích hợp T022–T023 · Xác thực và RBAC Web/Mobile (20/12/2026) · CHỜ RÀ SOÁT KỸ THUẬT

Nhánh `feat/fullstack-auth-t022-t023` (worktree riêng) từ RC `1a9995488440b4bf989a06619825138fa90da5df`. Chưa commit, chưa push, 0 thay đổi Hosted, 0 thay đổi schema. Dependency mới đã được duyệt: `@supabase/supabase-js@2.119.2` (Web và Mobile). Kèm theo phần nền T002 (proxy /api/v1) và T003 (client Mobile) theo duyệt của Lead.

- Web: proxy allowlist 39 tuyến, cookie HttpOnly, CSRF double-submit, kiểm Origin, refresh phía server, chuẩn hóa lỗi relay. Đăng nhập, đăng ký, đăng xuất, quên và đặt lại mật khẩu dùng Auth SDK, vai trò lấy từ GET /me. RequireRole cho tuyến C/S/A.
- Mobile: SecureStore phân mảnh, refresh một lần khi 401 (không tự gửi lại POST /checkout), màn auth/reset-password mới, MobileRoleGuard, xóa phiên demo.
- Kết quả thực tế: Web tsc 0 lỗi, ESLint 0 lỗi/19 cảnh báo cũ, test 19/19. Mobile tsc 0 lỗi, ESLint 0 lỗi, test 26/26.
- Chưa kiểm: Hosted (G8/G10), email khôi phục thật, deep link trên thiết bị, thu hồi refresh token thật, hết hạn access token thật (T053), trình duyệt/thiết bị. Hosted E2E vẫn 0/16, T022/T023 chưa đánh dấu hoàn tất.
- Cần Lead cấu hình Auth Hosted: Redirect URL cho /dat-lai-mat-khau và scheme Mobile, SMTP, và biến Web NEXT_PUBLIC_SUPABASE_URL/PUBLISHABLE_KEY.

## Sprint 15D.3 · Checkpoint AI và cổng G4.4 (20/12/2026)

Trưởng nhóm đã nghiệm thu 15D.2 cục bộ. RC mới là commit trên `feat/fullstack-integration` với tiêu đề `feat(ai): integrate recommendation API and research lab` và cha `612401ef7325eb531b1d6f93eeb2f6fa3373a9bc`. Dùng `git log -1 --format='%H %s'` và đối chiếu SHA từ xa, PR #22 Draft trước khi thực thi. RC migration `5552e59a4a937aca316a704c9bf7c6a53dd16147` và bằng chứng G1–G4.3 được lưu lịch sử. Không có khác biệt trong 15 migration, config.jsonc, deno.json hoặc deno.lock giữa RC migration và RC AI mới. T016 thêm GET /recommendations và quota 30 lượt/phút/tài khoản qua Redis hiện có, không thêm tên secret. Gateway đã hỗ trợ map SUPABASE_PUBLISHABLE_KEYS theo 13D.2. Không lặp migration hoặc benchmark.

Bằng chứng 15D.2 được chấp nhận: Deno 142 PASS/0 fail/75 skip, ma trận hợp đồng 82 ca, PostgreSQL loopback 4/4, Lab 2/2, TypeScript hai ứng dụng PASS. Hai bản Lab khớp SHA-256 của uci352-v1; dữ liệu và kết quả ML gốc giữ nguyên. T049–050 còn nghiệm thu giao diện thiết bị. T016 đã đạt trên fixture; Hosted và danh mục thật còn chờ.

G4.4 vẫn BLOCKED theo kiểm kê cuối 19/12 (0/12 custom secrets). Kiểm tra tên tệp cục bộ ngày 20/12: có app_runtime.dpapi, cursor_secret.dpapi, quote_secret.dpapi, image_token_secret.dpapi; chưa có redis_rest_url.dpapi, redis_rest_token.dpapi, gemini_api_key.dpapi. Chưa giải mã tệp hoặc truy vấn Hosted. Lead nhập kín ba đầu vào Test theo hướng dẫn DPAPI dưới đây và chốt CSV SMARTSHOP_ALLOWED_ORIGINS (không wildcard). Ví dụ cho Web cục bộ là http://localhost:3000, chỉ dùng khi Lead xác nhận.

**Cổng duyệt tiếp theo · Sprint 13D.3 / G4.4 (T004):** Lead duyệt đúng một lần nạp 12 SMARTSHOP_* vào Test smartshop-ai-migration-test, ref fflaqgakytndxbmrhlkt bằng CLI 3.4.0 đã ghim. Trước ghi, xác minh SHA RC và CLI theo runbook, ACL vault và tệp tạm, đúng ref, kiểm kê chỉ đọc tên/digest. Dùng tệp g4-ephemeral.env bảo vệ ngoài Git theo 13D.2, đúng một lệnh secrets set --remote=fflaqgakytndxbmrhlkt --env-file <tệp tạm> --yes; dọn tệp trong finally theo quy trình đã ghi, hậu kiểm tên/digest 12/12 và giữ nguyên SUPABASE_*. Ngoại lệ --yes của G3 đã hết hạn; cần duyệt riêng lần này. Chỉ đóng G4 khi hậu kiểm đạt. G5/G6 cần cổng riêng. T011 Hosted NOT VERIFIED, Hosted E2E 0/16.


> Sprint 15D.2 · T016 đạt HTTP và PostgreSQL 17.12 cục bộ trên fixture. JWT/quyền C, hai chủ, đơn delivered, thay giá và tồn, quota 30/60 giây, danh mục rỗng và TF-IDF UUID đã kiểm. Lab Web và Android dùng lab.json phiên bản uci352-v1, qua kiểm kiểu và kiểm kết xuất. T049/T050 còn bước nghiệm thu giao diện trên trình duyệt và thiết bị. T017 chờ danh mục Test được phép, RC, quota phân tán, đánh giá tài nguyên và các cổng Hosted. G4.4 BLOCKED, 001/T011 Hosted NOT VERIFIED, Hosted E2E 0/16. [Bằng chứng 15D.2](../../supabase/tests/edge/recommendation_test.ts).

> 15D.1 · Đã đẩy 612401ef7325eb531b1d6f93eeb2f6fa3373a9bc lên origin/feat/fullstack-integration bằng CongHien05, PR #22 mở dạng Draft. [Thử nghiệm cục bộ và đề xuất T016](../../specs/007-recommendation-engine/readiness-15d1.md) sau commit, chưa công bố. Deno 2.9.8 khớp 404/404 top 4 giả lập với Python, Hybrid p95 5,47 ms. ALS láng giềng khác xếp bằng nhân tố trực tiếp (giao 18,25%). T016 vẫn chờ duyệt, chưa triển khai.

> Sprint 15D.1 · Trưởng nhóm đã nghiệm thu T012–015. [Danh mục công bố và hash cục bộ](../../ml/reports/index.md). T016 chờ duyệt riêng. Giữ nguyên G4.4 BLOCKED và 001/T011 Hosted NOT VERIFIED.

> 20/12/2026 · Sprint 15B–15C · HEAD 0e584dd trước thay đổi cục bộ. T012–015 đạt ngoại tuyến. UCI 352 có 541.909 dòng, còn 386.326 lượt của 4.334 người trên 3.659 hàng. Đã học 4/4 mô hình, 14/14 kiểm thử, 7 notebook, 16 biểu đồ. Kết hợp đạt Precision@4 0,064152, Recall@4 0,024744, NDCG@4 0,071002, độ phủ 32,92%, p95 CPU 1,070 ms. [Báo cáo](../../ml/README.md) · [Notebook](../../ml/notebooks/) · [Gói mô hình](../../ml/artifacts/) · [Lab](../../ml/reports/lab.json). Dữ liệu riêng ở %LOCALAPPDATA%/SmartShopAI/ml-15a/runs/uci352-v1. Sprint 15D đề xuất chốt phần T011 còn lại trước T016 gồm nguồn Việt Nam, ánh xạ SKU, kiến trúc, quyền, API, ngân sách và cách kiểm Deno. Không đưa mã UCI vào SmartShop. T070 chưa tái lập trên môi trường độc lập. G4.4 BLOCKED, 001/T011 Hosted NOT VERIFIED và 0/16 E2E giữ nguyên. [Sổ điều phối](MASTER-DELIVERY-PLAN.md).

> **Khôi phục phiên:** dùng [SESSION RESTORE PROMPT 13D.3](BACKEND-STATE.md#restore-13d3). Hosted migration 15/15, G1–G3 đã nghiệm thu, G4.4 BLOCKED (0/12 SMARTSHOP_*), T011 Hosted NOT VERIFIED, P0 gợi ý sản phẩm giữ nguyên, hạn 21/12/2026. Hạn mức: Antigravity ~5%, Codex ~8%.

## Sprint 13D.2 · `app_runtime` SCRAM & Supavisor `:6543` PASS · G4.4 chờ đầu vào bảo mật & duyệt nạp secrets

Technical Lead đã nghiệm thu 13D.1 và đóng **G3 (`ACCEPT`)**; ngoại lệ `--yes` một lần của G3 đã hết hạn. Trên `smartshop-ai-migration-test` (`fflaqgakytndxbmrhlkt`), đã hoàn tất **G4.1, G4.2 và G4.3 (`PASS`)**:
- **G4.1:** Xác minh endpoint Supavisor transaction pooler chính xác `aws-0-ap-northeast-2.pooler.supabase.com:6543` (`oid=5`, `system_identifier=7709921036448056681`, `journal=15`). Kiểm kê chỉ đọc 7 biến nền tảng `SUPABASE_*` bằng digest SHA-256: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEYS` (`{"default":"sb_publishable_..."}`) và `SUPABASE_SERVICE_ROLE_KEY` (`sb_secret_...` tương thích `@supabase/supabase-js@2.119.2`) đều khớp yêu cầu mà không cần bật khóa legacy hay sửa biến nền tảng.
- **G4.2:** Sinh mật khẩu `app_runtime` 32 byte (256-bit CSPRNG) và 3 khóa ký độc lập (`cursor`, `quote`, `image_token`), lưu mã hóa DPAPI `CurrentUser` kèm `runtime-pooler.pgpass` trong kho bảo vệ `T010\fflaqgakytndxbmrhlkt-auth` (`14/14` tệp `admin_only_acl=True`), nạp verifier `SCRAM-SHA-256` tính sẵn qua stdin `\getenv` trên kết nối trực tiếp TLS `verify-full` (`0` lộ bí mật, `0` đổi thuộc tính role/grant/policy).
- **G4.3:** Xác thực thực tế `app_runtime.fflaqgakytndxbmrhlkt` qua `aws-0-ap-northeast-2.pooler.supabase.com:6543` đạt cả bằng `psql` (`PGSSLMODE=verify-full`, fail-closed `0` dòng khi thiếu actor context, chặn `P0C02`/`P0V01`/`42501`, direct DML `0`) lẫn `createRuntimePool` + `withActorTransaction` (`Postgres.js` `3.4.10` / Deno `2.9.8` với `--cert=supabase-root-2021.crt`, `max=1, max_pipeline=1, prepare=false, ssl.rejectUnauthorized=true`, `guestActor` thấy đúng `shops=2`, chặn `P0C02`, rollback và tái sử dụng kết nối đơn sạch). Fingerprint T010 giữ nguyên `e13a87e2707312117c1e322795806cbaa311a2d46365e6242dce695d50a89e4a`.

**Điểm dừng G4.4 (`G4` chưa đóng `ACCEPT`):** Hiện Hosted Test có `0/12` biến `SMARTSHOP_*`. Ba thông tin nhà cung cấp (`SMARTSHOP_REDIS_REST_URL`, `SMARTSHOP_REDIS_REST_TOKEN`, `SMARTSHOP_GEMINI_API_KEY`) không có trong môi trường Antigravity, giá trị `SMARTSHOP_ALLOWED_ORIGINS` cần Project Lead chốt rõ, và quy trình tạo tệp `.env` tạm kèm cờ `--yes` một lần cho `secrets set` cần phê duyệt trước. Xem [bằng chứng chi tiết và hướng dẫn 2 phương án hoàn tất G4.4 (DPAPI cục bộ hoặc Dashboard, không gửi bí mật qua chat)](BACKEND-STATE.md#sprint-13d2-g4). Chưa trình mở thực thi G5/G6 cho tới khi G4 đạt `ACCEPT`. Giữ `T011 Hosted NOT VERIFIED` và bảo toàn toàn bộ yêu cầu bắt buộc P0 Hệ thống gợi ý sản phẩm (lộ trình Sprint 13D–17, hạn 21/12/2026).

## Sprint 13D.1 · Hoàn tất G3 Hosted Test (`15/15` journal, Q5 catalog `PASS`) · Lịch sử

Theo phê duyệt ngoại lệ đúng một lần Phương án A của Project Lead cho cờ `--yes`, đã kiểm lại cổng chỉ đọc tức thời (`10/10 PASS`, xác nhận đóng ghi bằng rào chắn cấu trúc + số liệu tích lũy, `Assert-SmartShopJournal 5`, `migration list` đúng 10 bản `#6–15` chờ áp, gói LF `RC-5552e59a4a93` đúng `17` mục) và chạy đúng một lần lệnh `& $cli --workdir $root migration up "--remote=$target" --yes` trên `smartshop-ai-migration-test` (`fflaqgakytndxbmrhlkt`). Lệnh hoàn tất **`exit 0` sau `6,373162` giây** (`2026-12-19T14:53:20.4055171Z` → `14:53:26.8107565Z`), áp dụng đủ 10 migration `#6–15` và dọn sạch `$root\supabase\.temp` về đúng `17` mục. Hai lượt gọi ở phiên 13D trước đã được làm rõ và xác nhận `0` thay đổi Hosted. Ngoại lệ `--yes` một lần đã dùng xong, không nới lỏng lâu dài [runbook 12D.2](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md).

Hậu kiểm chỉ đọc (`13/13 PASS`, `exit 0`) xác nhận: journal **`15/15`**, bảng/RLS/`app_owner` **`16/16/16`**, T005 `PASS|16|16|0|[]`, đúng **`42` chữ ký `EXECUTE`** và **`15` cột `SELECT`** của `app_runtime`, barrier **`15/0`**, direct DML **`0`**, `app_runtime` **`0` đặc quyền/membership**, **`8/8` helper nội bộ** khép kín ACL, hai trigger bảo vệ trên `app.products` và `app.videos` đều bật (`O`), Data API chỉ expose `public` và `graphql_public` (loại `app`), và fingerprint fixture T010 giữ nguyên `e13a87e2707312117c1e322795806cbaa311a2d46365e6242dce695d50a89e4a`. Phân biệt rõ: đây là nghiệm thu catalog/dữ liệu chỉ đọc; kiểm thử chức năng runtime dưới đăng nhập SCRAM `app_runtime` và kích hoạt DML thực tế của trigger vẫn `NOT VERIFIED / PENDING` cho các cổng sau. `T011 Hosted` giữ **`NOT VERIFIED`**.

**Tiếp theo:** Trình Project Lead xét duyệt [đề xuất chi tiết cổng G4 (Runtime DB `app_runtime` qua Supavisor `:6543` & danh sách Custom Edge Secrets `SMARTSHOP_*`)](BACKEND-STATE.md#sprint-13d1-g3-pass). **Chưa thực thi G4.** Các cổng G4–G11 giữ mở (G7 vẫn chờ ảnh hợp lệ và hash theo D3). Bảo toàn toàn bộ yêu cầu bắt buộc P0 Hệ thống gợi ý sản phẩm và lộ trình Sprint 13D–17 (hạn mục tiêu 21/12/2026).

## Sprint 13D · Lịch sử preflight G3 đạt 11/11 & dừng an toàn trước ghi do `HostedMutationConsentRequiredError`

Đã khôi phục phiên tại `C:\Users\ADMIN\Documents\smartshop-ai-video-api` (`feat/fullstack-integration`, RC `5552e59a4a937aca316a704c9bf7c6a53dd16147`, giữ nguyên các thay đổi chưa stage). Đã chẩn đoán và thu dọn an toàn tác vụ cục bộ bị treo `task-73` (lỗi `pg_ctl.exe ... start | Out-Null` giữ pipe `stdout` sang `postgres.exe` PID `19256` ở cổng `55439`, chưa từng chạm `supabase.exe` hay Hosted; đã hủy tác vụ, xóa thư mục tạm `scratch\role-proof-adb1ded2`, kiểm `0` tiến trình sót và nhả cổng `55439`). Giữ nguyên `Recovery13C3` và `Recovery13C3-Retry1`.

Toàn bộ 11 điều kiện tiên quyết bắt buộc trên `smartshop-ai-migration-test` (`fflaqgakytndxbmrhlkt`) đã xác minh thực tế đạt (`exit 0`): đúng đích (`oid=5`, `system_identifier=7709921036448056681`), cửa sổ đóng ghi ứng dụng và Auth (`0` Edge Function, `app` ngoài Data API, `0` bucket/object, `0` phiên Auth/refresh token/audit mới, `0` lock hay kết nối ghi song song, một executor `ADMIN`), TLS `verify-full` với CA đã ghim, journal `#1–5`, preview `migration list` đúng 10 bản `#6–15` chờ áp, fingerprint T010 khớp `e13a87e2707312117c1e322795806cbaa311a2d46365e6242dce695d50a89e4a`, gói LF `RC-5552e59a4a93` khớp `15/15` SHA-256 (`204018` byte, `0` CR), CLI `3.4.0` khớp SHA-256 `8A8C5C9F630881AC2DC943236E3AA905D7336BD0E4ED3A978BAD08D3DEF8C7AA`, quyền executor đầy đủ và `pg_auth_members` thực tế chứng minh `postgres` giữ dòng `grantor=supabase_admin, admin_option=t` trên `app_writer` nên cấp lại được membership xuyên suốt `REVOKE` ở `#11–14`.

Khi chạy đúng lệnh G3 đã chuẩn bị (`& $cli --workdir $root migration up "--remote=$target"`), CLI `3.4.0` dừng ngay trước khi ghi sau `1,7895304` giây (`2026-12-19T14:44:08.8688485Z` → `14:44:10.6686376Z`, `exit 1`) với mã `HostedMutationConsentRequiredError` (*"Confirmation required: Apply 10 migrations... This run can't ask because it is running in agent mode. Nothing was changed"*). Tuân thủ quy tắc không tự thử lại và quy định runbook `12D.2` cấm tự thêm `--yes` / `SUPABASE_YES`, tác nhân giữ nguyên đóng ghi và dừng ngay. Hậu kiểm chỉ đọc (`exit 0`) xác nhận **`0` thay đổi Hosted**: journal vẫn `5/5`, `16/16/16` bảng/RLS/`app_owner`, `0` hàm/policy, `app_catalog_reader` và `app_role_reader` chưa tạo, fingerprint T010 giữ nguyên `e13a87e2707312117c1e322795806cbaa311a2d46365e6242dce695d50a89e4a`. [Chi tiết bằng chứng và 2 phương án tháo gỡ trình Project Lead](BACKEND-STATE.md#sprint-13d-g3).

Nghiệm thu hậu migration `#6–15` (catalog 42 `EXECUTE`, 15 cột `SELECT`, barrier `15/0`, 2 trigger bảo vệ và kiểm thử chức năng thực tế) giữ trạng thái **PENDING / NOT EXECUTED**. Chưa trình thực thi G4 cho tới khi G3 hoàn tất. Giữ `T011 Hosted NOT VERIFIED`, G4–G11 chưa thực thi, và bảo toàn yêu cầu bắt buộc P0 Hệ thống gợi ý sản phẩm (Sprint 13D–17).

## Sprint 13C.6.1 · Đã hoàn tất chuẩn bị 13C · G1 và G2 ACCEPT

Lượt duy nhất tại Recovery13C3-Retry1 đạt T010, T004/T005, quyền, RLS, quan hệ fixture và dọn sạch credential. Exit 0 sau 51,513018 giây gồm shutdown. Giữ nguyên Recovery13C3 cũ. [Bằng chứng](BACKEND-STATE.md#sprint-13c61) và [prompt 13D](BACKEND-STATE.md#restore-13d).

G2 chỉ áp dụng một đợt #6–15 trên smartshop-ai-migration-test có dữ liệu giả tái lập được. T011 Hosted NOT VERIFIED. Chưa được phép kết nối hoặc ghi Hosted. Tiếp theo xin duyệt G3 gồm đóng ghi, A2 cuối, quyền executor, Q5 Hosted, migration và hậu kiểm. Chuyển yêu cầu ảnh D3 sang G7. Bảo toàn P0 gợi ý và lộ trình 14–17.

## Sprint 13C.6 · Lịch sử lần đầu dừng ở seed

Lượt đã duyệt chạy 20 lệnh, exit 1 sau 47,8167388 giây theo đồng hồ quy trình. Đã dựng #1–5 local và tạo năm Auth giả. Get-Command trả hai đường dẫn node.exe nên PowerShell không gọi được bootstrap.ts. Chưa chạy T004/T005 hay nghiệm thu fixture. Đã dừng cluster, kiểm tra 0 tiến trình của đích, nhả cổng và xóa hai tệp mật khẩu tạm. Giữ nguyên Recovery13C3, không tái sử dụng hay xóa. [Bằng chứng và đề nghị duyệt lại](BACKEND-STATE.md#sprint-13c6-execution).

Tiếp theo xin duyệt riêng chạy lại ở thư mục cách ly mới với một binary Node được ghim. Không được tự chạy lại lệnh cũ hoặc chuyển sang G3. Prompt 13D chỉ dùng sau nghiệm thu. Không chạm Hosted, không lặp A2/D2 trong lượt này. T011 Hosted NOT VERIFIED. Giữ yêu cầu P0 gợi ý sản phẩm.

## Sprint 13C.6 · Lịch sử chuẩn bị trước khi chạy

**Hosted NO-GO.** Lead và nhóm đã duyệt đích local theo phương án B cho một đợt #6–15 trên Test. Đã kiểm nguồn 35/35 tệp T006 khớp nội dung bộ cài có chữ ký, quyền thư mục cha, đích chưa tồn tại và bind độc quyền 127.0.0.1:55433 rồi nhả cổng. Chưa tạo Recovery13C3, chưa chạy PostgreSQL hoặc seed. Không lặp A2 hoặc đóng gói D2.

**Tiếp theo** xin Lead duyệt riêng [lệnh 13C.6 và tiêu chí nghiệm thu](BACKEND-STATE.md#sprint-13c6). Chỉ dùng fixture giả với năm UUID mới. Giữ G2 mở cho đến khi có bằng chứng diễn tập đạt và xác nhận điều kiện ngoại lệ. T011 Hosted NOT VERIFIED. Prompt khôi phục phiên 13D nằm ngay sau quy trình local, chỉ dùng sau nghiệm thu G2. Prompt không cấp quyền thao tác Hosted. Giữ P0 mô hình gợi ý và lộ trình đến Sprint 17.

## Sprint 13C.5 · Lịch sử

**Hosted NO-GO.** A2 chỉ đọc trên Test đạt trong phạm vi lệnh đã duyệt, journal #1–5, 16/16 bảng và RLS, 6 ACL đạt, 5 Auth đúng fixture, fingerprint khớp, không thấy dữ liệu nghiệp vụ ngoài fixture trong phạm vi kiểm. Gói D2 tại `%LOCALAPPDATA%\SmartShopAI\RC-5552e59a4a93\supabase\migrations` khớp 15/15 hash LF từ `5552e59a4a937aca316a704c9bf7c6a53dd16147`. Không dùng SQL CRLF trong repo.

Tiếp theo Lead xác nhận đích phục hồi cách ly và duyệt kiểm tra riêng. Chưa đóng G2, T011 Hosted NOT VERIFIED. [Bằng chứng, dự thảo lệnh 13D và D3](BACKEND-STATE.md#sprint-13c5). Chưa có quyền chạy G3. Khi đủ điều kiện phải đóng ghi và chạy lại A2 từ dòng 18–27 của commit đã ghim trước khi xin xác nhận cuối. D3 đã duyệt metadata, còn thiếu ảnh hợp lệ và quyền thực thi. Chỉ hai checkpoint sửa sau commit, không stage. Giữ yêu cầu P0 gợi ý sản phẩm và lộ trình bên dưới.

## Sprint 13C.4 · Lịch sử

**Hosted NO-GO.** Lead và nhóm đã duyệt ngoại lệ G2 có điều kiện cho đúng một đợt #6–15 trên smartshop-ai-migration-test. Chỉ áp dụng nếu xác minh toàn bộ dữ liệu là fixture có thể dựng lại. Chấp nhận mất trạng thái ngoài fixture và khả năng ánh xạ lại UUID Auth. Thay yêu cầu snapshot, bản thứ hai, retention, diễn tập snapshot và đo RPO/RTO bằng T010 và quy trình tái tạo đã kiểm chứng. Không áp dụng cho dữ liệu thật, môi trường khác hoặc đợt sau. T011 Hosted vẫn NOT VERIFIED.

Tiếp theo xin duyệt [lệnh A2 chỉ đọc, D2 và đề xuất D3](BACKEND-STATE.md#sprint-13c4). Cần xác nhận đích cách ly, chưa được kết nối Test. Dùng SHA checkpoint sau khi đối chiếu upstream, không dùng migration CRLF. Mỗi bước ghi và triển khai cần duyệt riêng. Giữ P0 mô hình gợi ý, gồm TF-IDF với cosine, các mô hình đối chứng, SVD, mô hình lai, đánh giá độc lập và tích hợp Research Lab trên Web/Mobile. Không dùng bộ một sản phẩm để huấn luyện.

## Sprint 13C.3 · Điều chỉnh phạm vi theo hạn P0

**Hosted NO-GO.** Lead hoãn Google Drive, không cài công cụ mã hóa hoặc bật BitLocker. Tạm dừng các lệnh tạo kho bên dưới. Không tạo dump rõ. Có thể tái tạo demo #1–5 từ Git và fixture giả, nhưng không khôi phục nguyên trạng Test theo thời điểm. Bằng chứng T010 cục bộ được giữ nguyên. T011 Hosted vẫn NOT VERIFIED.

**Tiếp theo** trình Lead và nhóm [một quyết định về G2 cho Test](BACKEND-STATE.md#sprint-13c3-min). Trước khi được duyệt chỉ chuẩn bị cục bộ. Nếu duyệt, xin phép kiểm tra chỉ đọc Test, dừng nếu có dữ liệu ngoài fixture hoặc yêu cầu giữ nguyên UUID chưa giải quyết. Không chạy bootstrap trên Test hiện hữu. D2, D3 và mọi thao tác Hosted hoặc Git vẫn cần duyệt riêng.

Ưu tiên đặc tả P0 gợi ý sản phẩm và chuẩn bị dữ liệu ngay khi được giao trong lúc chờ Hosted. Giữ lộ trình 13C–17 bên dưới. Chưa commit 11 tệp, chưa có SHA checkpoint mới để đối chiếu remote.

## Sprint 13C.3 · Lịch sử kiểm tra kho trước khi điều chỉnh

**G2 dừng tại bước xác minh mã hóa.** Lead xác nhận chỉ tài khoản Windows ADMIN vận hành kho. Chưa tạo Backups, chưa sửa ACL, chưa kết nối Test hoặc sao lưu. Kiểm tra BitLocker bị từ chối quyền. Xem [bằng chứng và lệnh B chờ duyệt](BACKEND-STATE.md#sprint-13c3). Lead tự tải bản mã đã kiểm hash lên Google Drive / My Drive / SmartShopAI-Backups, không cấp quyền truy cập tài khoản ngoài hoặc tải tự động. Chưa có bản thứ hai.

Tiếp theo xác minh mã hóa ổ C và cơ chế mã hóa tệp độc lập trước khi ghi dữ liệu. Chờ duyệt lệnh tạo kho. Duyệt riêng lệnh đọc Test và diễn tập local. T011 Hosted vẫn mở. Giữ 11 tệp sửa chưa stage, B1/C1/D1, quyết định P0 và lộ trình 13C–17 bên dưới. Hosted NO-GO.

## Sprint 13C.2 · Lịch sử

Project Lead và nhóm đã duyệt C1 cục bộ. Public giữ Guest và `verify_jwt=false`, private bật `verify_jwt=true`, tiếp tục xác thực trong handler và phân quyền từ DB. [Bằng chứng 13C.2](BACKEND-STATE.md#sprint-13c2). Chưa xác minh relay Hosted. Giữ cả 11 tệp chưa stage. Tiếp theo chốt A2, D2, D3 riêng và chuẩn bị đặc tả P0 sau khi được giao. Không triển khai từ lệnh private cũ.

**Quyết định P0 đã duyệt, chờ Spec Kit.** B phụ trách dữ liệu, huấn luyện tái lập, đánh giá độc lập, tích hợp backend và frontend cho mô hình gợi ý sản phẩm thực. So sánh độ phổ biến, nội dung TF-IDF và độ tương đồng, lọc cộng tác SVD và mô hình lai. Lưu mô hình và bằng chứng thí nghiệm, tích hợp AI Research Lab, tận dụng FairFeed, IntentPilot và giao diện gợi ý hiện hữu khi phù hợp. A tiếp tục UI/UX. Xếp hạng video cá nhân và gói theo ngân sách có điều kiện. Loại trừ huấn luyện và tinh chỉnh LLM.

Lộ trình đến 21/12/2026 còn mở. 13C chuẩn bị backend và Hosted → 13D triển khai Hosted → 14 tích hợp frontend và backend → 15 huấn luyện và đánh giá → 16 tích hợp gợi ý và kiểm thử E2E cuối → 17 rà soát phát hành và xét hợp nhất PR #22.

## Sprint 13C.1 · Lịch sử

Lead đã duyệt phạm vi cục bộ. B1/D1 đã sửa hai loader và kiểm thử ngoại tuyến, 138 đạt, 0 lỗi, 74 bỏ qua. [Bằng chứng và trạng thái Git](BACKEND-STATE.md#sprint-13c1). Giữ nguyên hai checkpoint cũ và bốn tệp thay đổi bổ sung, chưa stage. Không chạy lại Q3, T019 hay bootstrap.

**Tiếp theo** trình nhóm quyết định C1 và Lead chốt R1/R2 theo [phụ lục 13C.1](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md). D2 và D3 mới có đề xuất. Test vẫn #1–5, chưa chạy #6–15. Hosted NO-GO. Chưa có quyền thao tác Git, backup, restore, triển khai, gọi provider hay ghi dữ liệu.

## Sprint 13B–13C · Lịch sử

Nhánh `feat/fullstack-integration`, HEAD `90afaedb0b5374679f07f0a304f4f21a9f2d8a26`, PR nháp #22. Cây làm việc sạch trước khi ghi checkpoint vào hai tệp bàn giao. Hạn chốt P0 ngày 21/12/2026. Các nhánh, SHA và lệnh khôi phục phiên từ 12D.2 trở về trước bên dưới chỉ dùng để tra cứu lịch sử.

**13B · Lead đã nghiệm thu.** Web và Mobile khởi động thủ công thành công. Web TypeScript và production build exit 0, tạo 56/56 trang, ESLint 0 lỗi và 20 cảnh báo. Mobile TypeScript, ESLint và Expo web export đều exit 0. Lead xác nhận Git toàn vẹn. Tích hợp FE–BE trên Hosted và T023 vẫn mở.

**13C · Đã điều tra, chưa sửa.** Bộ PostgreSQL 17.12 tại `D:\PostgreSQL\bin` có cả `pg_dump` và `pg_restore`. Chưa xác minh mã hóa và ACL kho sao lưu. Loader private chỉ đọc publishable key số ít. Cờ JWT private của 003/config mâu thuẫn với API/001. F1 liên quan đến pool DB thực dùng, F2 liên quan đến CRLF của 14 migration. Hồi quy xác thực ngoại tuyến đạt 20, lỗi 0, bỏ qua 1. Xem [bằng chứng, quyết định A1–D3 và ma trận G1–G11](BACKEND-STATE.md#sprint-13c).

**Tiếp theo · Sprint 13C.1 — Approved Local Blocker Remediation.** Tất cả quyết định A1–D3 đang chờ Lead. Tên sprint không cấp quyền thực hiện. Sau khi có quyết định bằng văn bản, chỉ xử lý hạng mục local được duyệt theo Spec Kit hiện có, cập nhật tài liệu liên quan trước khi sửa mã và kiểm thử hồi quy. Đề xuất giữ public `verify_jwt=false`, bật private `true` và giữ kiểm tra JWT trong handler, chờ nhóm xem xét.

Giữ nguyên 38/38 handler local, Q5, Q3 và Q4/T019 32/32 đã nghiệm thu. Không chạy lại benchmark, không seed lại T010. Bảo toàn fixture identity, seller và audit. Mỗi thao tác Hosted, backup, restore, migration, sử dụng provider hoặc ghi Git cần phê duyệt riêng.

## Lịch sử · Sprint 12D.2 · REVIEW · Hosted NO-GO

Đã soạn [runbook Sprint 12D.2](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md) theo 11 cổng riêng. Giữ nguyên checkpoint 12C.1 bên dưới làm lịch sử. Đọc runbook và BACKEND-STATE trước khi tiếp tục. Không chạy lại 12D.2 hoặc coi lệnh đề xuất là phê duyệt. Duy nhất Test `fflaqgakytndxbmrhlkt`, bảo toàn fixture identity/seller. Không tái kiểm Hosted, không chạy acceptance hay gọi provider trong sprint này.

- Nhánh `feat/backend-video-api`, HEAD `07c86aa216e7f15405fe7415dfae44a53e6b98aa`. Sau khi thêm runbook có 5 tệp M, 33 mục chưa theo dõi, 0 staged. Manifest G1 gồm 48 tệp thực. Độ mới remote chưa xác minh.
- Bước kế tiếp là Lead review RC, JWT relay private và publishable key. Xác nhận binary CLI 3.4.0, bổ sung bộ PG17 có pg_dump sau duyệt, quyết định phương án R1/R2 và người giữ bản sao. Không áp #6–15 khi chưa có backup, chứng minh khôi phục và duyệt Hosted riêng. Không seed lại T010.
- Chưa có quyền triển khai, cấp credentials, tạo bucket, seed, dùng thêm Redis/Gemini hay ghi Git. Storage thật, Member A và T023 còn mở. Giữ P0 trước 007/008.

## Checkpoint lịch sử · Sprint 12C.1

## SESSION RESTORE PROMPT

Resume SmartShop AI as Backend Member B in `C:\Users\ADMIN\Documents\smartshop-ai-video-api` on `feat/backend-video-api`, HEAD `07c86aa216e7f15405fe7415dfae44a53e6b98aa`. The Project Lead accepted Sprint 12C.1 on 19 December 2026. P0 freeze is 21 December. Preserve all uncommitted work, including untracked Feature 006 files. The checkpoint has 0 staged, 5 modified tracked files and 32 untracked entries. Tracked diff +218/−24, diff check exit 0 with LF/CRLF warnings only. HEAD alone does not contain the accepted work.

Read `docs/plans/BACKEND-STATE.md` and `docs/plans/AGENT-HANDOFF.md` first. Follow `.specify/memory/constitution.md`, `docs/SRS-SmartShop-AI-v1.1.md`, `docs/architecture/SYSTEM-ARCHITECTURE-v1.0.md`, `docs/database/DATABASE-DESIGN-v1.0.md`, `docs/api/API-DESIGN-v1.0.md` and `specs/006-video-ai/` including Q5 contracts. Use the existing quickstart and `docs/testing/video-ai-provider.md` §§4–6 for evidence. Older sprint sections are historical.

Keep the shared Web/Mobile API, Deno Supabase Edge Functions `api-v1-public` and `api-v1-private`, verified JWT actor context, PostgreSQL RLS and least-privilege SCRAM `app_runtime`. Keep private signed media, distributed Redis quotas that fail closed, structured shopping intent and public catalogue candidates only, with server-side ID, price, stock and visibility rechecks. Preserve approved contracts and permissions.

The accepted local baseline includes 38/38 handlers (7 public, 31 private), 15 migrations, PostgreSQL 17.12. Q5 passed with RLS on 16 tables, 42 EXECUTE grants, 15 SELECT columns, 0 direct DML and 15/0 runtime/writer barriers. Sprint 11C regression passed. Q1 PA-1 passed locally with mandatory structural checks and start/middle/end H.264 sampling within 8 Range reads, 2,000,000 bytes and 5 seconds. Corruption outside sampled regions can escape detection on larger files. Full decoding and device playback remain unverified.

Real Upstash Test Q3 passed 12/12. Sprint 12C Gemini stopped at Q10 with HTTP 503 after 9 successes, leaving 22 unexecuted. Preserve it separately. The independent 12C.1 Free Tier run of `gemini-3.5-flash-lite` passed T019/SC3 from Q01, 32/32 cases, 15 answered, 17 no_match, 17 generations, 15/15 grounded IDs and 15/15 public links. Zero incorrect price or stock claims, observed privacy violations, provider errors, timeouts or cart/order side effects. Gemini P50/P95 692/1,317 ms, local gateway 596/873 ms, 5,772 tokens. Live approvals are spent.

Antigravity supplied the Project Lead-accepted read-only preflight for Supabase migration Test `fflaqgakytndxbmrhlkt`. PASS on PostgreSQL 17.12, TLS verify-full and hardened passfile ACL. Journal contains exactly foundation migrations 1–5. Migrations 6–15 remain unapplied on Test. Baseline has 16 application tables, historical T010 PASS, zero Storage buckets, objects and policies, empty categories and products. Preserve identity and seller fixtures. Antigravity reported zero Hosted mutations. Codex did not repeat this check. Development is out of scope.

The recommended next task is Sprint 12D.2 Deployment Preparation, pending direction. Prepare a release candidate and Git integration plan, validated backup and recovery plan, Supabase CLI/toolchain readiness and secure runtime credential provisioning plan. Identify explicit approvals for migrations 6–15, private `smartshop-media` bucket creation, Edge Function deployment and catalogue seed. Keep real Supabase Storage acceptance, T023 platform/playback/device/performance checks and Member A Web/Mobile integration open.

Hosted deployment remains NO-GO until the relevant gates are satisfied. This handoff grants no approval for Hosted access, provider calls, repeated tests or audits, changes to code, migrations, permissions or frontend, credential disclosure, Git writes, PRs or deployment. Keep P0 first. Feature 007 AI Video Copilot and Feature 008 Hybrid Video Feed remain proposed P1 work only.

## Git · 19/12/2026 · Chốt phiên trước 12D.2

`git status --short` giữ nguyên danh sách trước và sau cập nhật hai tài liệu. Git gộp `specs/006-video-ai/` thành một mục. `git diff --stat` chỉ tính tệp đã theo dõi, không tính tệp bàn giao này. Trước khi chốt phiên, diff là +198/−24. Sau khi chốt, `git diff --check` exit 0, chỉ cảnh báo LF/CRLF.

```text
 M docs/plans/BACKEND-STATE.md
 M supabase/functions/_shared/checkout.ts
 M supabase/functions/_shared/gateway.ts
 M supabase/functions/_shared/seller_products.ts
 M supabase/tests/edge/identity_gateway_access_test.ts
?? docs/plans/AGENT-HANDOFF.md
?? docs/testing/video-ai-hosted-readiness.md
?? docs/testing/video-ai-platform.md
?? docs/testing/video-ai-provider.md
?? specs/006-video-ai/
?? supabase/functions/_shared/ai_chat.ts
?? supabase/functions/_shared/public_videos.ts
?? supabase/functions/_shared/seller_videos.ts
?? supabase/functions/_shared/video_quota.ts
?? supabase/functions/_shared/video_storage.ts
?? supabase/migrations/20261218120000_video_ai_rls.sql
?? supabase/tests/database/run_local_pg_11c.ps1
?? supabase/tests/database/video_ai_concurrency.ps1
?? supabase/tests/database/video_ai_local.ps1
?? supabase/tests/database/video_ai_logic.sql
?? supabase/tests/database/video_ai_logic_test.sql
?? supabase/tests/database/video_ai_q5_acl_test.sql
?? supabase/tests/database/video_ai_q5_roles_test.sql
?? supabase/tests/database/video_ai_rls_test.sql
?? supabase/tests/edge/_video_test_helpers.ts
?? supabase/tests/edge/ai_chat_test.ts
?? supabase/tests/edge/ai_eval_t019_test.ts
?? supabase/tests/edge/public_videos_test.ts
?? supabase/tests/edge/redis_q3_live_test.ts
?? supabase/tests/edge/seller_videos_test.ts
?? supabase/tests/edge/video_ai_access_test.ts
?? supabase/tests/edge/video_q1_storage_acceptance_test.ts
?? supabase/tests/edge/video_quota_test.ts
?? supabase/tests/edge/video_storage_http_test.ts
?? supabase/tests/fixtures/ai_eval_30_queries_vi.json
?? supabase/tests/fixtures/real_h264_aac_faststart.mp4
?? supabase/tests/fixtures/real_h264_aac_tailmoov.mp4

docs/plans/BACKEND-STATE.md                        |  98 ++++++++++++++---
 supabase/functions/_shared/checkout.ts             |   8 ++
 supabase/functions/_shared/gateway.ts              | 118 +++++++++++++++++++--
 supabase/functions/_shared/seller_products.ts      |   4 +
 .../tests/edge/identity_gateway_access_test.ts     |  14 ++-
 5 files changed, 218 insertions(+), 24 deletions(-)
```

## Nghiệm thu Sprint 12C.1

**Q4/T019 ACCEPT** trên nhánh `feat/backend-video-api`, nền `07c86aa`. [Bằng chứng §6](../testing/video-ai-provider.md) · [Lệnh](../../specs/006-video-ai/quickstart.md). Lượt mới từ Q01 chạy đủ 32/32 trên PostgreSQL 17.12 SCRAM #15 và HTTP local, Gemini Free Tier thật. 17 generation, 15 answered, 17 no_match, 15/15 ID và link hợp lệ, 0/30 sai giá/tồn, 0 lỗi. Cart và đơn đều 0 → 0. Không ghép số liệu của 12C.

Giữ Q1 PA-1 local và Q3 đã đạt. Đã dùng hết phê duyệt một lượt 12C.1, không gọi thêm Gemini. T023 và Storage thật còn mở. Lead báo Hosted read-only preflight PASS, chưa duyệt triển khai. Không truy cập Hosted trong 12C.1.

## Sprint 12C · 19/12/2026 · Lịch sử

**BLOCKED** trên `feat/backend-video-api` tại `07c86aa216e7f15405fe7415dfae44a53e6b98aa`. Giữ 38/38 handler, 15 migration và toàn bộ thay đổi trước sprint. [Bằng chứng](../testing/video-ai-provider.md) · [Lệnh](../../specs/006-video-ai/quickstart.md).

- Q3 PASS trên Upstash Test thật qua hai adapter và HTTP local. 51 EVAL, 16 lệnh quan sát, ba scope trả 429 và Retry-After 60 giây. Đã thấy khóa hết TTL và phục hồi. Tiêm lỗi trả 503. DB, Storage và AI của Q3 là mock.
- Q4/T019 BLOCKED trên PostgreSQL 17.12 local SCRAM, HTTP thật và `gemini-3.5-flash-lite` Free Tier. Một lượt duy nhất, 10 generation, 9/9 ID đúng, 0 timeout. Gemini trả 503 tại Q10. Q11–Q32 chưa chạy. Không suy tổng lỗi giá/tồn từ mock. Bộ đếm một phần đã được thêm sau sự cố, chỉ kiểm tra offline.
- **Không gọi thêm Gemini** khi chưa có quyết định mới. Lead kiểm tra tình trạng dịch vụ và cân nhắc duyệt lại. Không có thay đổi Hosted, billing, mã production, SQL hoặc Frontend trong 12C. Storage thật và T023 còn mở. Hosted NO-GO. Các mốc cũ bên dưới giữ làm lịch sử.

## Sprint 10E · 18/12/2026

**Nền** Baseline chung `07c86aa216e7f15405fe7415dfae44a53e6b98aa`.
- **Codex workspace (`C:\Users\ADMIN\Documents\smartshop-ai-clean`, nhánh `feat/backend-video-ai`):** Giữ nguyên trạng thái 10B, không chỉnh sửa.
- **Antigravity workspace (`C:\Users\ADMIN\Documents\smartshop-ai-video-api`, nhánh `feat/backend-video-api`):** Đã sao chép có kiểm soát 21 tệp từ Codex (`0` lệch SHA-256), hoàn thiện **38/38 handler local** (`V1–V8` + `A1 POST /ai/chat`) và kiểm thử hội tụ trên PostgreSQL 17.12 local cô lập đủ **15 migrations**. Feature Freeze 21/12. [Plan](../../specs/006-video-ai/plan.md) · [Tasks](../../specs/006-video-ai/tasks.md) · [Quickstart](../../specs/006-video-ai/quickstart.md) · [Trạng thái](BACKEND-STATE.md).

**Quyết định & Phạm vi quyền** [Q1–Q6](../../specs/006-video-ai/review.md). Q5 đã duyệt riêng cho PostgreSQL local cô lập (42 chữ ký `EXECUTE`, 15/0 barrier runtime/writer, 15 cột đọc, 0 direct DML). `POST /ai/chat` dùng quyền `C` (`app.cart_has_buyer_access()`) kết hợp truy vấn Guest tham số hóa trên `app.public_catalog_products` + `app.categories`, **không cần thêm DB grant, migration hay thay đổi ranh giới bảo mật**.

| Chủ | Phạm vi sở hữu & Kết quả hiện tại |
| --- | --- |
| Codex | Sở hữu `supabase/migrations/20261218120000_video_ai_rls.sql` và `supabase/tests/database/video_ai*`. Đã hoàn thành `T020–T021` (Q5 local PASS, SCRAM `app_runtime`, 5/5 ca cạnh tranh). |
| Antigravity | Sở hữu `supabase/functions/_shared/` (`video_storage.ts`, `video_quota.ts`, `seller_videos.ts`, `public_videos.ts`, `ai_chat.ts`, `gateway.ts`, `seller_products.ts`), `supabase/tests/edge/` (`video_quota_test.ts`, `seller_videos_test.ts`, `public_videos_test.ts`, `ai_chat_test.ts`, `video_ai_access_test.ts`, `_video_test_helpers.ts`, `identity_gateway_access_test.ts`) và 2 fixture MP4 đa chunk (`supabase/tests/fixtures/real_h264_aac_*.mp4`). Đã hoàn thành `T005–T006`, `T008`, `T012`, `T014`, `T016`, `T017–T018`, `T022` ở mức Local PG `#15` + HTTP + Mock external providers. |

**Gate & Blockers còn mở**
- **Q3 (Redis):** Production `loadPrivateGatewayFromEnv` đóng an toàn `503` khi thiếu `SMARTSHOP_REDIS_REST_URL` / `SMARTSHOP_REDIS_REST_TOKEN` (không dùng memory adapter cho production). Cần phê duyệt hạ tầng Redis để kiểm chứng phân tán thật.
- **Q4 (Gemini Flash & `T019`):** Adapter `createGeminiAiProvider` nhận model/key qua `SMARTSHOP_GEMINI_MODEL` và `SMARTSHOP_GEMINI_API_KEY` (timeout 8s, không hardcode key, không gửi PII). Cần phê duyệt model, ngân sách và quyền gọi thật trước khi chạy bộ 30 câu `T019`.
- **Storage thật, Thiết bị (`T023`) & Hosted:** Chưa kiểm chứng TUS/Range trên Supabase Storage thật, chưa đo P95/thiết bị Web/Android/iOS cùng Member A, và chưa áp dụng bất kỳ thay đổi nào lên Hosted Cloud. Không commit, push, PR hay merge trong phiên này.


## Sprint 11C · Phục hồi sau 11B

Điểm làm việc `C:\Users\ADMIN\Documents\smartshop-ai-video-api`, `feat/backend-video-api`, baseline `07c86aa216e7f15405fe7415dfae44a53e6b98aa`. Giữ 38/38 handler và 15 migration; Q5 local 42 EXECUTE/15 runtime barriers/15 SELECT/0 DML, không thay quyền. Codex nhận phần recovery từ Antigravity, giữ các tệp 11B và bổ sung runner `supabase/tests/database/run_local_pg_11c.ps1`. Runner 11B không tìm thấy; lỗi T019 fixture observer đã sửa, assertion giữ nguyên.

- Codex đã kiểm check/lint, foundation 131 PASS/72 ignored, loopback HTTP 3 PASS, PG #15 + các mốc fixture lịch sử exit 0. 20 ca thiếu evidence đã chạy; xem [quickstart](../../specs/006-video-ai/quickstart.md). Mock Gemini benchmark 32 câu 15/15 ID, 15/15 link, 0/30 claim sai.
- Bàn giao Antigravity/Member A: V1 grant `upload_url` chứa bucketName/objectName để tách sang TUS metadata; x-signature và no overwrite giữ nguyên. Kiểm Storage thật và T023; Q1 budget 8 reads/2 MB/5s, chưa xác nhận mọi tệp thiết bị lớn. H01 reproduction overlap/description index 999/sample 2 hỏng đều bị chặn. Nếu file lớn không xác minh đủ, đề xuất Lead duyệt verifier có tài nguyên phù hợp; giữ riêng tư 503.
- Q3 Redis thật (server TIME/EVAL/TTL/HMAC đã đạt mock), Q4 Gemini thật, Storage thật và Hosted cần duyệt riêng. Hosted NO-GO. Giữ T019/T023 mở; không có Cloud write. Lead tiếp tục điều phối file Edge với Antigravity; Codex chỉ xử lý SQL nếu có regression.

## Sprint 12A & 12A.1 · Media & Storage Acceptance + Q1 PA-1 Closure (19/12/2026)

- **Quyết định Technical Lead:** **`Q1 PA-1 APPROVED`** ([review.md](../../specs/006-video-ai/review.md)).
- **Phạm vi thực hiện (Antigravity):** Cập nhật `supabase/functions/_shared/video_storage.ts` (giữ 100% kiểm tra cấu trúc bắt buộc + lấy mẫu payload đa điểm đầu/giữa/cuối từ bảng mẫu `stbl` trong `8 Range / 2 MB / 5s`), mở rộng `supabase/tests/edge/video_q1_storage_acceptance_test.ts`, và đồng bộ `specs/006-video-ai/review.md`, `tasks.md`, `quickstart.md`, `docs/testing/video-ai-platform.md`, `docs/plans/BACKEND-STATE.md`, `docs/plans/AGENT-HANDOFF.md`. Bảo toàn 100% thay đổi 11C/12A; không chạm AI Chat, Redis, Checkout, Gateway, SQL migrations hay quyền DB.
- **Kết quả Q1 & H01 (`PASS LOCAL` theo chuẩn `PA-1` trên structural fixtures):**
  - Tệp `1.331 B`, `1,92 MB / 59,9s`, `12,5 MB / 30s` và `49,95 MB / 59,9s` (cả `fast-start` & `tail-moov co64`) đều đạt **`200 ready`** trong `2–6` Range reqs và `<= 1,92 MB` đọc (`49,95 MB` chỉ tốn `4–6` Range reqs và `~430,6 KB`).
  - Chặn `422` cả 3 nhóm `H01` (`stsc 999`, overlap xuyên track, và hỏng NAL ở các vùng lấy mẫu đầu/giữa/cuối); đổi `ETag` giữa chừng hoặc cạn ngân sách luôn đóng an toàn `503`.
  - Giới hạn tồn dư đã ghi nhận: lỗi hỏng payload ngoài vùng sample được đọc trên tệp `> 2 MB` không nằm trong phạm vi `2 MB` (không tuyên bố full bitstream decode; hướng cải tiến tương lai: Dedicated Media Worker).
- **Cổng Hosted & Thiết bị còn mở:** Hosted Supabase Storage (`smartshop-media`), tệp video quay từ thiết bị thật & đo P95 (`T023`), Q3 Redis thật và Q4 Gemini thật (`T019`) vẫn `NOT VERIFIED` chờ phê duyệt cổng Hosted.
