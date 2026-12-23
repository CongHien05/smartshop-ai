# SmartShop AI — Backend Member B State & Handoff

## Bổ sung trước bảo vệ · Admin tạo danh mục và dữ liệu cá nhân hóa

Hosted Test fflaqgakytndxbmrhlkt: Lead đã duyệt migration 20261224100000_admin_create_category.sql (SHA-256 070C105555ED8CF91AE337A41EC6289A5D8B23049264E5A53C8F71BCD030A4B3) và private Edge v7 JWT bật, public v2 giữ nguyên. Journal 22. Fingerprint dữ liệu hiện hữu khớp trước/sau migration và deploy. Worker email/scheduler OFF.

POST /admin/categories kiểm quyền Admin tại Edge và RPC, slug duy nhất, trả 409 khi trùng, tạo audit cùng transaction. Buyer/Seller bị chặn; Guest đọc được hai danh mục mới. Web /admin/danh-muc đã render trên localhost, thử trùng bị chặn. Hai danh mục Đồ chơi/Giải trí được tạo bằng API với hai bản ghi audit thật. Gemini parser nhận hai nhóm mới; chưa thêm sản phẩm vào nhóm mới trong lượt duyệt này.

Qua checkout COD thật với ba Buyer đã xác thực và đúng Seller đã tạo 6 đơn (3 giao thành công, 1 chờ, 1 xác nhận, 1 đang giao) và 3 review đủ điều kiện. Replay checkout không tạo đơn trùng, doanh thu tăng đúng khi giao. Recommendation cả ba Buyer trả content/personalized=true; Gemini công nghệ dưới 200k trả 3 sản phẩm. Hosted cuối lượt: 18 tài khoản, 9 Seller/9 shop, 14 danh mục, 63 sản phẩm (62 công khai), 58 video công khai, 43 đơn. Một tài khoản Lead cung cấp đăng nhập không thành công; hai tài khoản khác xác nhận Buyer và Seller. Không thay đổi mật khẩu/quyền, không tạo tài khoản mới, không xóa bản ghi. Checkpoint riêng .s24b.env.ops/category-data-checkpoint.json lưu ID/trạng thái, không chứa token.

Local: replay 22 migration và SQL quyền/audit đạt, 107 Edge tests đạt, Edge typecheck đạt, Web/Mobile typecheck và lint tập trung đạt. Web Admin screenshot .s24b.env.ops/admin-categories.png. APK và thiết bị Android DEFERRED. Code còn local trên worktree sprint24b; chưa push/merge.


## Sprint 24B · Tích hợp V7 và ảnh AI · Hosted PASS

Baseline `origin/main a4d6feda3caf4b37cf79df6906abf3ff1db44e53` có merge PR #29 và #30. Worktree `sprint24b`, nhánh `fix/sprint-24b-final-integration`; các worktree cũ được giữ. Checkpoint phát hành phát triển từ baseline này. Hợp đồng đã duyệt `POST /ai/chat` thêm `products[].thumbnail_url: string | null`. Dùng view public catalogue lấy ảnh vị trí đầu tiên sau khi xác minh lại ID, giá, tồn, thuộc tính; gọi lại signer Guest hiện hữu, TTL 300 giây. Storage lỗi trả null. Provider không nhận đường dẫn, ID ảnh hay signed URL. Web bỏ bulk fetch với limit=100 (vượt giới hạn 50); Mobile ưu tiên field mới, fallback khi API cũ thiếu trường. Sửa khung `ProductThumbnail` dùng chung vì browser tái hiện ảnh cart tràn và che radio chọn shop. Không đổi kiến trúc/migration.

Hosted baseline (chỉ đọc dữ liệu nghiệp vụ) xác nhận 5/5 ảnh công khai tải được, cart 200, 1 đơn trong lượt đọc giới hạn 3, recommendation 4 mục, hồ sơ rejected và endpoint Seller trả 403. Gemini thực cho câu công nghệ dưới 200k trả 200 answered, 3 ID đối chiếu giá/tồn/công khai đạt, chưa có thumbnail. Video Range 206, Web phát MP4 thật 1920×1080, 9,922 giây và currentTime tăng. Private Edge v6 đã triển khai từ `0d8aaecdd8ad6ee134a7ccc2f583cb622b47aa9e` với JWT bật; public v2 và journal 21 giữ nguyên. Sau deploy, Gemini lần đầu trả 503 AI_UNAVAILABLE. Lượt thử lại trả 200 với 3 sản phẩm công khai còn hàng, giá 119.000–189.000 ₫. Cả 3 ảnh HTTPS đã ký tải thành công và khớp đối tượng ảnh catalogue. Hai lượt AI đã dùng hết phạm vi duyệt nên ca no_match Hosted riêng không chạy; ca local đạt. Kiểm tra JWT không phiên trả 401. Snapshot trước/sau của sản phẩm, đơn hàng, hồ sơ Seller, quyền, review, video, metadata Storage và outbox khớp. Email worker và scheduler OFF.

- Backend local Deno lint/fmt 4 file PASS. Nhóm AI/recommendation/video/catalogue 16 PASS, 12 DB/máy chủ riêng bị bỏ qua theo harness; lượt kiểm phát hành Deno 122 PASS, 17 ignored. Matrix mới bao phủ đúng 56 route (8 public, 48 private), kiểm JWT và access group, không đổi router. SQL scratch PostgreSQL replay 21 migration, hồ sơ riêng/role isolation và truy vấn ảnh + resolver Guest thực đạt. Checkout runtime PostgreSQL 7 PASS, 1 test sealed migration không thuộc bản hiện tại bỏ qua; gồm giá, tồn, replay, concurrency và rollback.
- Web 28/28 tests, typecheck, lint 0 lỗi/6 cảnh báo có từ baseline, Turbopack build 37/37 route PASS. Browser: ảnh catalogue thật, video thật, AI fixture có ảnh ký thật, null/expired fallback không gọi bulk catalogue; hồ sơ pending/rejected/reload/approved. Cart/checkout fixture dùng ảnh thật 64px/40px, chọn shop, quote COD và xác nhận đúng một lần sau sửa ảnh.
- Mobile 53/53 tests, typecheck/lint PASS, Expo Doctor 20/20. Expo Web fixture đăng nhập và hồ sơ pending/rejected/approved, AI hiển thị ảnh Storage thật kể cả không có ID trong catalogue trang đầu, null/expired fallback. Expo Web ở localhost:8083 gọi public Edge trực tiếp bị 403 và thiếu Access-Control-Allow-Origin, nên video direct không phát. Qua bridge chỉ đọc BFF cục bộ trong browser test, feed/playback thật trả 200, video thật phát 1920×1080, currentTime tăng. Không đổi CORS. Thiết bị Android chưa kiểm.
- Smart Compare Web vẫn dùng `MOCK_PRODUCTS` (Member A ghi rõ Demo mode); không hiển thị ID Hosted từ nút So sánh AI. Ghi nhận giới hạn phạm vi, không chuyển đổi kiến trúc so sánh trong Sprint 24B. Mobile có tests so sánh và thao tác checkout idempotency; giao dịch mới trên Hosted nằm ngoài phạm vi. Dữ liệu Hosted hiện có không được sửa trong lượt này.

[Gate gộp hợp đồng API, phát hành Edge và Git](SPRINT-24B-APPROVAL.md). Lead đã duyệt deploy và merge nếu hậu kiểm đạt. Không APK.

## Sprint 24 · Gemini và hồ sơ Seller · Hosted Test đã triển khai

Dự án fflaqgakytndxbmrhlkt. Migration `20261223100000_read_own_seller_application.sql`, SHA-256 của tệp đã triển khai `537d324e1bc3f55b4b0992393966538c8c0f6a99119014db0efee490a5c292f1` (Git LF `92d2237832268fa3ee2ff997ea232fced239b6d1f1539d8be13fe9676a8909c8`). Journal 21, private Edge v5 JWT=true, public v2. Snapshot trước/sau của products, orders, applications, roles, videos và outbox khớp. Worker email và scheduler OFF. RPC mới SECURITY DEFINER thuộc app_writer có row_security=on, chỉ app_runtime được EXECUTE, kiểm actor Buyer và account active. Không có trường reason trong schema/hợp đồng hồ sơ. Admin đã ghi đúng trạng thái reject và audit, hai hồ sơ bị từ chối đều không có quyền Seller tại thời điểm đọc. GET trên Hosted xác nhận một Buyer chưa gửi, một Buyer bị từ chối, một Seller đã duyệt; truy cập chéo vai trò và tham số customer_id bị chặn.

Hosted API AI với catalogue thật, đối soát bằng API chi tiết từng sản phẩm:

- Công nghệ dưới 200k: answered, 3 sản phẩm còn hàng, 119.000–189.000 ₫ (gồm Bàn Phím G300, 150.000 ₫).
- Gia dụng dưới 100 nghìn: answered, 10 sản phẩm, 49.000–99.000 ₫. Lần đầu trả 503 AI_UNAVAILABLE, lần thử lại đạt.
- Dưới 50.000 đồng: answered, 10 sản phẩm, 29.000–49.000 ₫.
- Theo tên Bát trà men Karatsu: answered, đúng sản phẩm, 29.000 ₫.
- Dưới 1 đồng: no_match, 0 sản phẩm.

Deno AI 6/6, SQL replay 21 migrations và kiểm hồ sơ theo actor đạt, 12 bài Auth/RBAC Web/Mobile đạt. Typecheck/lint các module liên quan đạt. Gemini provider lỗi vẫn trả mã lỗi riêng, catalogue không có ứng viên trả no_match. AiAnswer hiện chỉ có id/name/price_amount/currency/in_stock/product_path, chưa có URL ảnh đã ký. Hợp đồng cần mở rộng thumbnail_url để Member A nối ảnh Web/Mobile. Không có thay đổi phần giao diện ảnh.

## Sprint 23 · Nghiệm thu đồng bộ đơn và email trên Hosted Test

Ngày 22/12/2026 UTC, dự án `fflaqgakytndxbmrhlkt`. Hai đơn kết thúc bằng `BB0E51C0` và `59B3073E` đều ở trạng thái `shipping` trong PostgreSQL và trong hai API Buyer. Các event xác nhận và giao của hai đơn vẫn queued, attempt 0. Worker và scheduler đang tắt khi ghi nhận sự cố. Web RC chỉ tải khi mount, còn Mobile ưu tiên snapshot AppStore cũ hơn kết quả đọc chi tiết.

Với hai phiên Seller/Buyer tách biệt, đơn `6ab6bdaa-c087-40af-a2b1-501881fd721f` đi qua pending → confirmed → shipping → delivered. Mỗi lần, PATCH của Seller, trạng thái trong PostgreSQL, GET danh sách/chi tiết của Buyer và giao diện Web đều khớp. Replay checkout trả cùng ID. Replay delivered giữ nguyên doanh thu. Seller từ 117.000 lên 236.000 ₫, Admin từ 5.846.000 lên 5.965.000 ₫. Đơn `31589f82-c859-41c2-b2b8-f81cac96556d` bị hủy và không tạo doanh thu. Tổng cộng 35 đơn, thêm đúng một review hợp lệ. Đọc chéo tài khoản và shop trả 404.

Cutoff `2026-12-22T06:09:09.007Z`. Đã chạy worker một lần cho từng UUID confirmed/shipping/delivered của đơn mới, đối chiếu người nhận qua Auth. Cả ba event accepted với một attempt mỗi event. Hộp thư Gmail đã xác minh hiển thị đúng ba thư theo mã đơn, với ba tiêu đề tương ứng. Đối soát toàn bộ 75 event trước cutoff giữ nguyên trạng thái, số attempt và provider ID, gồm 73 event queued. Event pending mới nằm ngoài phạm vi gửi. Resolver và worker đã dừng, scheduler OFF.

Sender cấu hình `onboarding@resend.dev` chỉ phục vụ hộp thư chủ tài khoản Resend đã xác minh. API key hiện tại trả `401 restricted_api_key` khi liệt kê domain. Chưa có bằng chứng domain tùy chỉnh hoặc đường gửi liên tục. Lần demo sau cần cutoff và event mới được duyệt, dùng `ORDER_EMAIL_TEST_ONE_SHOT=true`, `ORDER_EMAIL_TEST_EVENT_COUNT=1`, `ORDER_EMAIL_TEST_EVENT_IDS=<một UUID>`, `ORDER_EMAIL_NOT_BEFORE=<cutoff UTC>` cho mỗi lần gọi worker hiện hữu. Dùng resolver loopback và vault đã duyệt, giữ khóa Auth Admin riêng cho resolver. Đối chiếu order ID, trạng thái, thời điểm, attempt 0 và đúng inbox trước khi claim. Dừng khi kết quả bất thường và xác nhận thư tại inbox. Không chạy chế độ claim chung cho bản demo.

## Sprint 23 · Quản trị và analytics · Đã kiểm cục bộ

Nhánh `codex/sprint-23-management` từ `5b825c6`. Admin có danh sách cursor và bộ lọc phía server cho hồ sơ, cửa hàng, đơn hàng, nội dung, đăng ký Seller và audit. Số người dùng tính trên hồ sơ nghiệp vụ đã khởi tạo. Admin được bảo vệ khỏi đình chỉ. Khi Seller bị đình chỉ, phiên hiện có mất quyền truy cập nghiệp vụ, cửa hàng và media chưa ký bị ẩn, checkout mới bị chặn và Seller tạm dừng xử lý đơn. Buyer giữ quyền xem lịch sử và hủy đơn đang chờ khi đủ điều kiện. URL media đã ký còn hiệu lực đến hạn.

Doanh thu gộp tính toàn bộ đơn đã giao. Ngày/tháng dùng mốc chuyển sang đã giao tại `Asia/Ho_Chi_Minh`. Đơn cũ thiếu mốc vẫn được tính vào doanh thu lũy kế và hiển thị riêng khỏi biểu đồ. Số lượng bán và tồn kho chỉ tính đúng shop. Các route Mobile hiện hữu giữ hợp đồng phản hồi.

Replay PostgreSQL 20 migration, SQL quản trị và backfill đạt. Deno Edge 9 ca đạt, fixture khóa trước migration checkout không thuộc lượt này. Web 11 ca, typecheck, lint và Turbopack build đạt. Lint có 7 cảnh báo cũ. Mobile 8 ca hợp đồng/checkout/review đạt. Hosted Test chưa có thay đổi Sprint 23. [Manifest duyệt gộp](SPRINT-23-HOSTED-RELEASE.md). **Mobile thiết bị, Expo Go và APK: DEFERRED.**

## Sprint 21 · Signup confirmation and demo hotfix

Hosted Test `fflaqgakytndxbmrhlkt`: journal 19, TLS verify-full + CA ghim, migration 18 `ensure_profile` hiện hành chỉ cập nhật tên NULL; private v3 ACTIVE JWT=true, public v2 ACTIVE JWT=false. Lead duyệt deploy static `auth-confirmation` v1 ACTIVE JWT=false và thêm đúng URL HTTPS của function vào Auth allowlist (2 → 3), Site URL localhost và email verification=true giữ nguyên. Token giả signup được redirect HTTP 303 đúng function, page 200 no-store; không có token thật trong log. Buyer verified login và GET /me: tên khớp metadata, role Customer; Recommendation 200 trả recent, false, NO_ELIGIBLE_SIGNAL, 4 items. Ba profile NULL có metadata hợp lệ chưa login sau migration 18, không backfill; lần login sau sẽ điền qua GET /me. Không có migration/deploy API cũ, schema, email scheduler hoặc demo data mutation. Local tests 20/20 Deno, 2/2 frontend Auth, typecheck và lint PASS; Android không kết nối, xác nhận link thật còn chờ manual test.

## Sprint 19B · Hosted acceptance PASS

Cửa sổ UTC 04:41:40–05:01:12.179 ngày 21/12/2026, operator ADMIN. Hai migration đã áp theo một lệnh --yes, journal 19; một private deployment --yes v3 ACTIVE JWT=true, public v2 giữ JWT=false. Postflight ACL/RLS/NOLOGIN đạt, worker vẫn 4 RPC, sáu event cũ nguyên hash. Buyer verified khớp inbox mới; GET /me trả tên và re-login giữ tên. Tạo đúng một order COD `57355788-bb54-49db-9090-ee76dc40ccb0` với replay cùng ID; event `2deaae66-61c3-467e-8e25-554bd83953dc` accepted, attempt 1, provider resend, receipt `01a296f8-1f19-7e22-9619-27edabe60c65`. Lead xác nhận nhận email thật; tổng outbox 1 accepted/1 failed/5 queued, hash 6 event cũ `36fb2ec4faa8bacc637281e0602a7967`. Cart 0, SKU synthetic tồn 0. 0 lease trên event mới, 0 worker/resolver, scheduler OFF. Không thay Auth redirects (hoãn APK). T011 NOT VERIFIED theo waiver Test. Release notes: [SPRINT-19B-RELEASE-NOTES.md](SPRINT-19B-RELEASE-NOTES.md).

## Sprint 19B · Profile và scoped email claim

Migration 18–19 được Lead duyệt cùng waiver backup Test riêng, T011 NOT VERIFIED, cửa sổ 04:41:40–05:41:40 UTC ngày 21/12/2026. Preflight qua Pooler :5432 TLS verify-full + CA ghim: journal 17, executor postgres, ADMIN OPTION trên app_writer và app_order_email_store, owner đúng; 2 snapshot cùng hash, 0 phiên ghi cạnh tranh, outbox hash `36fb2ec4faa8bacc637281e0602a7967`, 1 failed/5 queued. Bản sửa local không thêm DB ACL hoặc sửa role. SQL scoped claim và profile PASS. [Phạm vi duyệt](SPRINT-19B-APPROVAL.md). APK hoãn theo ưu tiên Lead, scheduler OFF.

## Sprint 19A · Provider rejection diagnostics (local)

Event `e4314b82-b9af-448a-b074-469a0c45149b` có attempt 1, failed; 5 event còn lại queued và chưa gửi. Lead xác nhận Dashboard Logs cho POST /emails lúc 2026-12-21 04:19:47 UTC trả HTTP 403, testing domain restriction: inbox khớp Buyer cũ nhưng khác email chủ tài khoản Resend. GET /logs với DPAPI Sending key trả 401 `restricted_api_key`. Giữ nguyên account, key và sender; cập nhật inbox bảo mật cho Buyer đã xác minh khớp chủ tài khoản Resend và xin duyệt một E2E mới với giới hạn event riêng, không xử lý lại sáu event cũ. Bổ sung log cục bộ HTTP status, allowlist error name và nhóm lý do, với event ID; không ghi body, địa chỉ hay credential. Kết quả 2/2 test mock Resend, Deno check/lint PASS. Scheduler OFF, 0 worker/resolver; không resend, reset hay tạo event.

## Sprint 19A · Replacement worker: provider_rejected

Lượt thay thế duy nhất theo phê duyệt từ `c603430` giữ nguyên cutoff `2026-12-21T04:14:36.142Z` và sáu event ID. Hậu kiểm Hosted: journal 17, event `e4314b82-b9af-448a-b074-469a0c45149b` pending → failed, attempt_count 1, first_send_at có giá trị, provider_binding=resend, result_code=provider_rejected, không provider_message_id hoặc lease. Năm event còn lại queued, attempt_count 0, chưa prepare. Tổng 6 event, đúng 1 yêu cầu provider, 0 accepted, 0 message ID. Adapter phân loại phản hồi non-OK thành permanent và hủy response body; HTTP status và chi tiết lỗi chưa xác minh. Worker exit 1; không retry hoặc thao tác outbox. Hai đơn vẫn Delivered/Cancelled, 30 sản phẩm và 30 liên kết video 18C còn nguyên. UTC dừng 04:20:56.296 ngày 21/12/2026, không có tiến trình worker/resolver hoặc task scheduler. T011 recovery NOT VERIFIED.

## Sprint 19A · Scoped email E2E dừng trước claim

Buyer inbox đã xác minh đúng Auth. SKU `0d822e80-6d27-4dab-adf9-d4e8b6b26b3d` active, tồn còn 1. Hai đơn `1dcb7736-8c30-4d09-86c1-f063f2b1181b` (Delivered) và `0e291c5c-237d-4ad4-98f9-5920d7173018` (Cancelled), 1.000 VND mỗi đơn. Review/demo seed trước đây còn nguyên. Checkout replay cùng key trả đúng ID cũ. Ledger `s19a-execution/e2e.jsonl` SHA-256 `fdb4c3f2fe158bad2936dfd901c2ef7ea5074483affec68d023bb7ea110315c6`.

Cutoff UTC `2026-12-21T04:14:36.142Z`. Sáu event giữ nguyên, trạng thái queued, attempt 0, chưa prepare/send:

| Event ID | Trạng thái đơn |
|---|---|
| `e4314b82-b9af-448a-b074-469a0c45149b` | pending |
| `6eff4a36-95fd-4319-9f25-2b01a84672d4` | confirmed |
| `f7a32c50-6d89-4f9c-8b38-7492214917ae` | shipping |
| `73862b11-4732-48e4-adb1-695508ec7343` | delivered |
| `b4992c07-7a20-4ebc-ba6a-8bf65ba016bb` | pending |
| `02809cd0-33c8-4a06-86d0-6bfba0caa19e` | cancelled |

Worker exit 1, 0 accepted; không có provider message ID. Launcher dùng DateTime đã parse từ JSON vào môi trường tiến trình thành chuỗi vùng `12/21/2026 04:14:36`, không đáp ứng regex ISO UTC trong enabledConfig. Đã sửa cục bộ thành format `yyyy-MM-ddTHH:mm:ss.fffZ` theo UTC invariant; chưa chạy lại. Dừng 04:16:28.656 UTC, không có tiến trình worker/resolver, không scheduler. Cần duyệt một lượt worker thay thế và xác minh lại đóng ghi trước khi tiếp tục. Không áp migration lại hoặc tạo đơn mới.

## Sprint 19A · Hosted migration 17 PASS

Test `fflaqgakytndxbmrhlkt`, RC `73101c5`, migration LF SHA-256 `47f2c03445bbef6650977372136addc178580f46d6660cfd8a1f32ed4f3bcd31`. Lead duyệt waiver backup một lần và đóng ghi theo quy trình 04:02:16.872–05:02:16.872 UTC ngày 21/12/2026. Tiền kiểm TLS/CA và snapshot đạt; một lệnh --yes đã dùng, exit 0. Journal 17/17, outbox 0, FORCE RLS, definer NOLOGIN, worker có 4 RPC, 0 membership, 0 quyền direct table/Auth. Password SCRAM riêng cho worker và hai khóa token/fingerprint được lưu DPAPI; worker login TLS xác thực đạt.

Resend test vault đã xác minh ACL và cấu trúc, đúng một Buyer có email khớp inbox và confirmed. Cart, SKU 19A và outbox đều 0. Tạm dừng lúc 04:10:22.714 UTC, chờ credential đăng nhập Buyer qua DPAPI. Worker chưa chạy, 0/6 request gửi, không còn lệnh --yes được phép. Không deploy Edge, không thay đổi chính sách, scheduler OFF. T011 recovery NOT VERIFIED. Giữ toàn bộ demo 18C.

## Sprint 19A · Preflight release Order Email

Hosted Test `fflaqgakytndxbmrhlkt` hiện journal 16, chưa có outbox hoặc login `app_order_email_worker`. CLI đọc journal qua Session Pooler :5432 verify-full thành công. Đối chiếu danh sách version cho thấy chỉ `20261221100000` pending. Executor postgres có CREATEROLE, SET ROLE app_owner và quyền ghi journal. Helper Auth Admin đọc đúng Buyer synthetic đã xác minh, không thấy email đang đổi; không dùng hộp thư fixture đó làm người nhận thật. 4 tài khoản, 30 sản phẩm, 30 liên kết video và đơn/review Android 18C vẫn khớp.

Windows Task Scheduler sẵn có, không có job order email và phải giữ OFF với sender `onboarding@resend.dev`. Script cục bộ chuẩn bị DPAPI cho khóa Sending access và inbox. Worker one-shot chặn email nếu recipient hoặc event ID lệch và dừng ở lỗi provider đầu tiên. Chưa nhập khóa thật hoặc xác minh inbox/Buyer. T011 recovery NOT VERIFIED cho #17; cần backup mã hóa với rehearsal hoặc ngoại lệ mới. Chưa áp migration, cấp credential worker hay gửi email. [Manifest triển khai và E2E](SPRINT-19A-ORDER-EMAIL-APPROVAL.md).

## Sprint 18C · Hậu kiểm đơn Android

Đối soát qua Session Pooler chỉ đọc cho thấy đúng đơn `1bac99a4-b821-44e6-b8da-dc0d056f96b5` ở trạng thái Delivered (Demo COD, 49.000 VND), đúng một review public 5 sao `8e30c699-ffa6-4331-b347-7bb60d169c13`, tồn Oribe 11, giỏ Buyer A trống. Dữ liệu mới được giữ. Outbox email giao dịch chưa tồn tại. Không thay schema, Auth hay policy.

Trong kiểm tra video qua ADB, ba lần chạm khi bảng sản phẩm cũ còn mở đã thêm ngoài dự kiến ba dòng giỏ. Đã gỡ đúng các dòng `535ad2bc-824a-4d60-89ce-2c4e7e16d595`, `b4f84aa9-a71e-4ef0-b741-bcbb16b50adf`, `71e1244d-223a-4e75-986e-e917165ec9c6` của Buyer A. Hậu kiểm cuối xác nhận 7/7 đơn đúng trạng thái, 7/7 review công khai, giỏ Buyer A trống và email OFF.

## Sprint 18C · Dataset giữ cho buổi bảo vệ

Operator ADMIN hoàn tất manifest trên Hosted Test `fflaqgakytndxbmrhlkt` ngày 21/12/2026 UTC. Session Pooler TLS verify-full với CA ghim, executor postgres, journal 16; bucket private giữ 50.000.000 byte và JPEG/PNG/MP4. Email giao dịch OFF, outbox #17 chưa có. Khóa secret mặc định từ CLI bị che khiến thử đầu Auth Admin trả 401 và chưa tạo tài khoản. Kiểm kê xác nhận 0 tài khoản trước khi dùng khóa server `service_role` hiện có qua Auth Admin SDK, sau đó tạo đúng bốn tài khoản và một app-role Admin mới, duyệt ba Seller qua API.

Phạm vi đã giữ gồm 6 danh mục, 30 sản phẩm/ảnh, 6 video và 30 liên kết sản phẩm, 2 địa chỉ synthetic, 6 đơn COD (3 Delivered, 1 Confirmed, 1 Shipping, 1 Cancelled) và 6 review. Sáu video hoàn tất qua signed TUS và đọc HTTP Range 206. Public catalogue 30/30, review 6/6; Buyer/Seller ngoài phạm vi 404, Guest cart 401. Hai đơn bằng chứng 16D vẫn đúng trạng thái; giỏ Buyer A/B trống sau seed.

Ledger cục bộ `s18c-execution.jsonl` ghi ID/path chính xác, SHA-256 `1c087597174381dd5936a569dc82d6c5840ff82bccd2585eb8942b58fc1caac4`. Gemini `a4353271-c51c-4905-a546-58d27fdfc50c` trả A1 demo 29.000 VND còn hàng; Recommendation 5 mục. Đây là bằng chứng Hosted, Android vẫn NOT VERIFIED do thiếu thiết bị ADB. [Manifest đã duyệt](SPRINT-18C-HOSTED-APPROVAL.md).

## Sprint 18B · Hosted Test Auth redirect

Hai URL Expo Go LAN đã được thêm theo duyệt trước. Auth vẫn trả HTTP 303 về `http://localhost:3000` cho cả hai đường dẫn trong kiểm tra với mã giả lập, phù hợp với kiểm tra IP dạng số ngoài loopback của Supabase Auth. Không sửa Hosted trong lượt chẩn đoán. Public catalogue và Reviews A1 trả 200, video feed trống. Xem [sổ Android E2E](SPRINT-18B-ANDROID-E2E.md).

## Sprint 17B · Migration 17 sửa resolver · Checkpoint cục bộ mới

Pin LF mới cho migration #17 là `47f2c03445bbef6650977372136addc178580f46d6660cfd8a1f32ed4f3bcd31`. 17/17 migration local và 2 nhóm SQL đạt. #17 chạy dưới executor không superuser, không quyền Auth. 10/10 unit, 1/1 tích hợp mock và lint đạt. Resolver chỉ dùng Auth Admin server-side qua loopback, không thêm grant hoặc policy Auth. Không thay Hosted, worker và resolver OFF. Journal Hosted gần nhất là 16 đã nghiệm thu Reviews-only. T011 recovery NOT VERIFIED. Các yêu cầu deploy và cấu hình mới nằm trong [manifest email](SPRINT-17B-EMAIL-AUTH-ADMIN-RELEASE.md); phần 17B tiếp theo là checkpoint lịch sử.

## Sprint 17B · Migration 17 và worker email · Local ACCEPT

Migration `20261221100000_order_email_outbox.sql`, SHA-256 LF `ab26c88ebec660dda84afe81aabf78d371532be3b890b25e0d5fd8628cde014c`. PostgreSQL 17.12 local áp dụng 17/17 migration, hai nhóm SQL đạt, Deno 6/6 unit + 1/1 tích hợp PostgreSQL với provider giả đạt, lint đạt. Đã xác minh checkout, chuyển trạng thái, hủy và tồn kho giữ nguyên. Đã kiểm lease cạnh tranh, mất ACK, xoay credential, hết hạn retry và loại đơn lịch sử. Cụm scratch đã dừng và dọn.

| Cấu hình server-only | Giá trị hoặc yêu cầu |
|---|---|
| `ORDER_EMAIL_ENABLED`, `ORDER_EMAIL_PROVIDER` | Mặc định tắt. `fake` chỉ kết nối DB loopback. `resend` chỉ bật sau duyệt riêng. |
| `ORDER_EMAIL_DATABASE_URL`, `ORDER_EMAIL_FINGERPRINT_KEY` | Login `app_order_email_worker` riêng với TLS xác thực khi gửi thật. Khóa HMAC hex 64 ký tự và DSN giữ trong vault. |
| `ORDER_EMAIL_FROM`, `ORDER_EMAIL_RESEND_API_KEY` | Địa chỉ gửi đã xác minh, token có quyền gửi tối thiểu giữ trong vault. Không có giá trị thật trong Git. |
| `ORDER_EMAIL_NOT_BEFORE`, `ORDER_EMAIL_AUTH_VERIFICATION_REVIEWED` | Mốc kích hoạt UTC đã duyệt, loại đơn tạo trước mốc. Chỉ đặt cờ Auth `true` sau khi xác minh nguồn email và dữ liệu Auth. |

Cổng Hosted 17B chưa mở. Hoàn tất điều kiện backup/phục hồi của 17A và xác nhận journal 16, sau đó duyệt riêng #17 cho đúng Test. Xác minh quyền migration trên các cột Auth, FORCE RLS, ACL của login worker và TLS. Duyệt phương án chạy lịch nội bộ, sender/provider và E2E giới hạn trên tài khoản thử qua manifest riêng. Không backfill. Xem [hợp đồng worker](../../specs/009-order-email-notifications/contracts/order-email-worker.md).

## Sprint 17A · Migration 16 · PostgreSQL và Edge cục bộ

Migration 20261220180000 thêm product_reviews, FK dòng đơn, UNIQUE theo người mua/sản phẩm, FORCE RLS và bốn RPC. API v1 có 43 route (8 public, 35 private). RPC kiểm tra quyền mua hợp lệ hiện hành và sở hữu đơn đã giao. Audit hide_content/product_review cùng giao dịch với cập nhật. Helper hiển thị dùng quyền app_catalog_reader và RLS catalogue hiện có, giữ nguyên actor của giao dịch. Runtime chỉ được EXECUTE bốn RPC mới.

PostgreSQL loopback 17.12 áp dụng đủ 16 migration. Ba nhóm test SQL đạt, gồm rollback khi ghi audit lỗi. Edge đạt 87/87 trên hai bộ, xác minh cạnh tranh tạo và ẩn, cursor cách ly và aggregate. Cụm scratch đã dừng và thư mục tạm được dọn. Chưa áp dụng migration hoặc triển khai API trên Hosted. Chờ duyệt [manifest phát hành Sprint 17A](SPRINT-17A-HOSTED-RELEASE-APPROVAL.md). Xem [nghiệm thu Sprint 17A](../../specs/008-product-reviews/quickstart.md).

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


## Sprint 15D.3 · Checkpoint AI và cổng G4.4 (20/12/2026)

Trưởng nhóm đã nghiệm thu 15D.2 cục bộ. RC mới là commit trên `feat/fullstack-integration` với tiêu đề `feat(ai): integrate recommendation API and research lab` và cha `612401ef7325eb531b1d6f93eeb2f6fa3373a9bc`. Dùng `git log -1 --format='%H %s'` và đối chiếu SHA từ xa, PR #22 Draft trước khi thực thi. RC migration `5552e59a4a937aca316a704c9bf7c6a53dd16147` và bằng chứng G1–G4.3 được lưu lịch sử. Không có khác biệt trong 15 migration, config.jsonc, deno.json hoặc deno.lock giữa RC migration và RC AI mới. T016 thêm GET /recommendations và quota 30 lượt/phút/tài khoản qua Redis hiện có, không thêm tên secret. Gateway đã hỗ trợ map SUPABASE_PUBLISHABLE_KEYS theo 13D.2. Không lặp migration hoặc benchmark.

Bằng chứng 15D.2 được chấp nhận: Deno 142 PASS/0 fail/75 skip, ma trận hợp đồng 82 ca, PostgreSQL loopback 4/4, Lab 2/2, TypeScript hai ứng dụng PASS. Hai bản Lab khớp SHA-256 của uci352-v1; dữ liệu và kết quả ML gốc giữ nguyên. T049–050 còn nghiệm thu giao diện thiết bị. T016 đã đạt trên fixture; Hosted và danh mục thật còn chờ.

G4.4 vẫn BLOCKED theo kiểm kê cuối 19/12 (0/12 custom secrets). Kiểm tra tên tệp cục bộ ngày 20/12: có app_runtime.dpapi, cursor_secret.dpapi, quote_secret.dpapi, image_token_secret.dpapi; chưa có redis_rest_url.dpapi, redis_rest_token.dpapi, gemini_api_key.dpapi. Chưa giải mã tệp hoặc truy vấn Hosted. Lead nhập kín ba đầu vào Test theo hướng dẫn DPAPI dưới đây và chốt CSV SMARTSHOP_ALLOWED_ORIGINS (không wildcard). Ví dụ cho Web cục bộ là http://localhost:3000, chỉ dùng khi Lead xác nhận.

**Cổng duyệt tiếp theo · Sprint 13D.3 / G4.4 (T004):** Lead duyệt đúng một lần nạp 12 SMARTSHOP_* vào Test smartshop-ai-migration-test, ref fflaqgakytndxbmrhlkt bằng CLI 3.4.0 đã ghim. Trước ghi, xác minh SHA RC và CLI theo runbook, ACL vault và tệp tạm, đúng ref, kiểm kê chỉ đọc tên/digest. Dùng tệp g4-ephemeral.env bảo vệ ngoài Git theo 13D.2, đúng một lệnh secrets set --remote=fflaqgakytndxbmrhlkt --env-file <tệp tạm> --yes; dọn tệp trong finally theo quy trình đã ghi, hậu kiểm tên/digest 12/12 và giữ nguyên SUPABASE_*. Ngoại lệ --yes của G3 đã hết hạn; cần duyệt riêng lần này. Chỉ đóng G4 khi hậu kiểm đạt. G5/G6 cần cổng riêng. T011 Hosted NOT VERIFIED, Hosted E2E 0/16.


> Sprint 15D.2 · T016 đạt HTTP và PostgreSQL 17.12 cục bộ trên fixture. JWT/quyền C, hai chủ, đơn delivered, thay giá và tồn, quota 30/60 giây, danh mục rỗng và TF-IDF UUID đã kiểm. Lab Web và Android dùng lab.json phiên bản uci352-v1, qua kiểm kiểu và kiểm kết xuất. T049/T050 còn bước nghiệm thu giao diện trên trình duyệt và thiết bị. T017 chờ danh mục Test được phép, RC, quota phân tán, đánh giá tài nguyên và các cổng Hosted. G4.4 BLOCKED, 001/T011 Hosted NOT VERIFIED, Hosted E2E 0/16. [Bằng chứng 15D.2](../../supabase/tests/edge/recommendation_test.ts).

> 15D.1 · Đã đẩy 612401ef7325eb531b1d6f93eeb2f6fa3373a9bc lên origin/feat/fullstack-integration bằng CongHien05, PR #22 mở dạng Draft. [Thử nghiệm cục bộ và đề xuất T016](../../specs/007-recommendation-engine/readiness-15d1.md) sau commit, chưa công bố. Deno 2.9.8 khớp 404/404 top 4 giả lập với Python, Hybrid p95 5,47 ms. ALS láng giềng khác xếp bằng nhân tố trực tiếp (giao 18,25%). T016 vẫn chờ duyệt, chưa triển khai.

> Sprint 15D.1 · Trưởng nhóm đã nghiệm thu T012–015. [Danh mục công bố và hash cục bộ](../../ml/reports/index.md). T016 chờ duyệt riêng. Giữ nguyên G4.4 BLOCKED và 001/T011 Hosted NOT VERIFIED.

> 20/12/2026 · Sprint 15B–15C · HEAD 0e584dd trước thay đổi cục bộ. T012–015 đạt ngoại tuyến. UCI 352 có 541.909 dòng, còn 386.326 lượt của 4.334 người trên 3.659 hàng. Đã học 4/4 mô hình, 14/14 kiểm thử, 7 notebook, 16 biểu đồ. Kết hợp đạt Precision@4 0,064152, Recall@4 0,024744, NDCG@4 0,071002, độ phủ 32,92%, p95 CPU 1,070 ms. [Báo cáo](../../ml/README.md) · [Notebook](../../ml/notebooks/) · [Gói mô hình](../../ml/artifacts/) · [Lab](../../ml/reports/lab.json). Dữ liệu riêng ở %LOCALAPPDATA%/SmartShopAI/ml-15a/runs/uci352-v1. Sprint 15D đề xuất chốt phần T011 còn lại trước T016 gồm nguồn Việt Nam, ánh xạ SKU, kiến trúc, quyền, API, ngân sách và cách kiểm Deno. Không đưa mã UCI vào SmartShop. T070 chưa tái lập trên môi trường độc lập. G4.4 BLOCKED, 001/T011 Hosted NOT VERIFIED và 0/16 E2E giữ nguyên. [Sổ điều phối](MASTER-DELIVERY-PLAN.md).

> Nguồn trạng thái ngắn gọn cho phiên Antigravity mới (không thay thế tài liệu Approved trong `docs/` và `specs/`). Cập nhật sau mỗi sprint.

<a id="restore-13d3"></a>

## SESSION RESTORE PROMPT · Sprint 13D.3 — G4.4 (checkpoint cuối ngày 19/12/2026)

~~~text
Bạn là tác nhân backend duy nhất. Tiếp tục tại C:\Users\ADMIN\Documents\smartshop-ai-video-api, repo CongHien05/smartshop-ai, nhánh feat/fullstack-integration. Kiểm tra HEAD, upstream và cây làm việc trước khi làm gì. PR nháp #22 giữ mở và ở trạng thái draft, không merge, không sửa main. Không ghi Git khi chưa được duyệt. Đọc docs/plans/AGENT-HANDOFF.md và docs/plans/BACKEND-STATE.md (mục 13D.2 và 13D.1), .specify/memory/constitution.md, docs/plans/SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md. Dùng tiếng Việt có dấu, tiết kiệm token.

Trạng thái: RC phát hành 5552e59a4a937aca316a704c9bf7c6a53dd16147. Đích Hosted Test duy nhất smartshop-ai-migration-test, ref fflaqgakytndxbmrhlkt. Không truy cập Development hay Production. Migration Hosted đã áp dụng 15/15. G1, G2, G3 đã nghiệm thu. G4.1, G4.2, G4.3 đạt: pooler aws-0-ap-northeast-2.pooler.supabase.com:6543, app_runtime SCRAM, TLS verify-full, psql và Postgres.js (createRuntimePool, max=1, max_pipeline=1, prepare=false) đạt khi có --cert supabase-root-2021.crt. T011 Hosted NOT VERIFIED. Ngoại lệ --yes một lần của G3 đã hết hạn.

G4.4 BLOCKED. Hosted có 0/12 biến SMARTSHOP_*. Còn thiếu: (1) SMARTSHOP_ALLOWED_ORIGINS do Lead chốt, không dùng wildcard; (2) SMARTSHOP_REDIS_REST_URL và SMARTSHOP_REDIS_REST_TOKEN (Upstash Test); (3) SMARTSHOP_GEMINI_API_KEY còn hiệu lực, không dùng lại khóa đã lộ hay thu hồi; (4) phê duyệt tệp .env tạm và đúng một lần cờ --yes cho secrets set. Cổng duyệt kế tiếp: Lead nhập ba bí mật vào kho DPAPI cục bộ (hoặc tự nạp qua Dashboard), chốt origin, rồi duyệt quy trình tệp tạm. Không yêu cầu bí mật trong chat.

Kho bảo vệ cục bộ (chỉ ADMIN, không có giá trị trong tài liệu): %LOCALAPPDATA%\SmartShopAI\T010\fflaqgakytndxbmrhlkt-auth. Gồm app_runtime.dpapi, cursor_secret.dpapi, quote_secret.dpapi, image_token_secret.dpapi, runtime-pooler.pgpass, seed-test.pgpass, fixture-ids.json, target-manifest.json và CA. Gói migration LF: %LOCALAPPDATA%\SmartShopAI\RC-5552e59a4a93 (17 mục, xóa supabase\.temp sau mỗi lệnh CLI). CLI 3.4.0 SHA-256 8A8C5C9F630881AC2DC943236E3AA905D7336BD0E4ED3A978BAD08D3DEF8C7AA.

Còn mở: kiểm chứng container Edge Hosted tin cậy CA Supabase khi chạy createRuntimePool (G6/G8). G5 bucket private smartshop-media, G6 hai Edge Functions (public verify_jwt=false, private true), G7 catalogue, G8 smoke và T016, G9 Storage thật, G10 Web/Mobile, G11 T023. Sau khi G4 đạt, trình đề xuất G5+G6 tuần tự với điều kiện nghiệm thu riêng. D3: cần ảnh sản phẩm có quyền sử dụng, hash, MIME, kích thước, UUID object và đường dẫn private (Seller A, Shop A, Dụng cụ học tập, Sổ tay thử nghiệm, 25000 VND, tồn 10) trước G7.

P0 bắt buộc, không được bỏ: hệ thống gợi ý sản phẩm. Dữ liệu tái lập, huấn luyện thực popularity baseline, TF-IDF cosine, SVD, hybrid, đánh giá độc lập, lưu mô hình và số đo, tích hợp backend và AI Research Lab Web/Mobile. Tận dụng FairFeed, IntentPilot. Không huấn luyện hay tinh chỉnh LLM. Một sản phẩm smoke không dùng để huấn luyện. Lộ trình: Sprint 13D.3 (G4.4, G5, G6) → 14 tích hợp FE–BE → 15 huấn luyện và đánh giá → 16 tích hợp gợi ý và E2E → 17 rà soát phát hành và PR #22. Hạn 21/12/2026. Hạn mức còn lại ước tính: Antigravity khoảng 5%, Codex khoảng 8%.
~~~

<a id="sprint-13d2-g4"></a>

## Sprint 13D.2 · G4.1–G4.3 PASS (`app_runtime` SCRAM & Supavisor `:6543`) · G4.4 BLOCKED chờ đầu vào bảo mật (`G4` chưa đóng)

**19/12/2026 · Đích duy nhất:** `smartshop-ai-migration-test`, ref `fflaqgakytndxbmrhlkt`, nhánh `feat/fullstack-integration`, RC `5552e59a4a937aca316a704c9bf7c6a53dd16147`. Technical Lead đã nghiệm thu 13D.1 và đóng **G3 (`ACCEPT`)**. Ngoại lệ `--yes` một lần của G3 đã hết hạn. Trong 13D.2, **G4.1, G4.2 và G4.3 đã hoàn tất (`PASS`)**, không phát sinh bất kỳ rò rỉ thông tin xác thực hay thay đổi schema/grant/policy/fixture nào. Do 3 thông tin xác thực nhà cung cấp (`Upstash Redis` URL/Token, `Gemini` API key) không có trong môi trường Antigravity, danh sách origin Web của `SMARTSHOP_ALLOWED_ORIGINS` cần Project Lead chốt rõ, và việc tạo tệp tạm `--env-file` kèm cờ `--yes` cho `secrets set` cần phê duyệt trước theo quy định G4.4, **`G4` giữ trạng thái `IN PROGRESS / BLOCKED TẠI G4.4` (chưa đánh dấu `G4 ACCEPT`, chưa mở đề xuất G5/G6)**. `T011 Hosted NOT VERIFIED`.

### 1. Bằng chứng G4.1 · Cấu hình nền tảng & Endpoint Supavisor (`PASS`)

- **Endpoint Supavisor Transaction Pooler chính xác:** `aws-0-ap-northeast-2.pooler.supabase.com:6543` (`ap-northeast-2`, Seoul). Đã kiểm chứng chỉ đọc qua TLS `verify-full` khớp tuyệt đối cụm đích của Test: `pg_database.oid = 5`, `pg_control_system().system_identifier = 7709921036448056681`, `supabase_migrations.schema_migrations count = 15`.
- **Kiểm kê biến nền tảng (`secrets list --remote=fflaqgakytndxbmrhlkt`, `exit 0`, chỉ đọc tên và SHA-256 digest):** Hiện có đúng `7` biến nền tảng `SUPABASE_*` (`SUPABASE_ANON_KEY`, `SUPABASE_DB_URL`, `SUPABASE_JWKS`, `SUPABASE_PUBLISHABLE_KEYS`, `SUPABASE_SECRET_KEYS`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL`) và **`0/12` biến `SMARTSHOP_*`**. Không sửa bất kỳ biến `SUPABASE_*` nào và không bật lại khóa legacy:
  - `SUPABASE_URL` (digest `ae048fd6fe01c38244bbc9b9136f6b242ab3a3988fa5c83d4650b9675b625a6e`): khớp chính xác SHA-256 của `https://fflaqgakytndxbmrhlkt.supabase.co`.
  - `SUPABASE_PUBLISHABLE_KEYS` (digest `6b29e5ee7d131bc0a96ef7d6a002db8bc9f3594c7e04d8f92248b5f33c14818b`): đối chiếu trong bộ nhớ với metadata `projects api-keys` xác nhận khóa `default` (`type=publishable`, độ dài `46`, khớp regex `^sb_publishable_[A-Za-z0-9_-]+$`) tạo chuỗi JSON `{"default":"sb_publishable_..."}` trùng khớp 100% digest trên — tương thích hoàn toàn với `readPublishableKey` (`gateway.ts:269–292`) và `createAuthVerifier` (`auth.ts:34–45`).
  - `SUPABASE_SERVICE_ROLE_KEY` (digest `97723d0196261a41c49384a16516a15af68fa9581611b3fff3efecb28e8758e0`): trùng khớp 100% với trường `hash` giải mã base64url của khóa `default` (`type=secret`, tiền tố `sb_secret_...`, độ dài `41`). Kiểm thử ngoại tuyến với `@supabase/supabase-js@2.119.2` xác nhận `createSupabaseStorageAdapter` (`storage.ts`) và `createSupabaseVideoStorageAdapter` (`video_storage.ts`) truyền nguyên vẹn `apikey` + `Authorization: Bearer sb_secret_...` qua Kong API Gateway mà không cần bật khóa JWT `service_role` legacy.

### 2. Bằng chứng G4.2 · Cấp mật khẩu SCRAM-SHA-256 cho `app_runtime` & Lưu trữ bảo vệ (`PASS`)

- **Sinh bí mật mật mã:** Đã sinh 4 chuỗi ngẫu nhiên độc lập từ CSPRNG (`RandomNumberGenerator`, mỗi chuỗi `32` byte = `256` bit entropy = `64` ký tự hex chữ thường, kiểm tra đôi một phân biệt): mật khẩu cho `app_runtime` và 3 khóa ký HMAC cho `SMARTSHOP_CURSOR_SECRET`, `SMARTSHOP_QUOTE_SECRET`, `SMARTSHOP_IMAGE_TOKEN_SECRET`.
- **Lưu trữ bảo vệ ngoài Git:** Ghi dưới dạng mã hóa Windows DPAPI `CurrentUser` (`app_runtime.dpapi`, `cursor_secret.dpapi`, `quote_secret.dpapi`, `image_token_secret.dpapi`) và passfile libpq riêng (`runtime-pooler.pgpass`) bên trong `%LOCALAPPDATA%\SmartShopAI\T010\fflaqgakytndxbmrhlkt-auth`. Đã kiểm tra `14/14` tệp trong kho đều có `admin_only_acl = True` (chủ sở hữu duy nhất và ACE duy nhất là SID `ADMIN`, tắt kế thừa thư mục, không có reparse point). `0` ký tự bí mật xuất hiện trên dòng lệnh, stdout/stderr, log, lịch sử lệnh hay Git.
- **Đặt verifier `SCRAM-SHA-256`:** Tính sẵn verifier chuẩn RFC 7677 `SCRAM-SHA-256$4096:<salt>$<StoredKey>:<ServerKey>` trong bộ nhớ và nạp qua biến tiến trình tạm thời + `\getenv` trên stdin `psql` tới kết nối trực tiếp `db.fflaqgakytndxbmrhlkt.supabase.co:5432` (`PGSSLMODE=verify-full`), vì vậy ngay cả câu lệnh SQL gửi qua TLS cũng không mang mật khẩu rõ. Đối chiếu thuộc tính `pg_roles` trước và sau đều giữ nguyên `app_runtime|t|f|f|f|f|f|f|f` (`0` thay đổi thuộc tính, grant, membership, policy hay schema).

### 3. Bằng chứng G4.3 · Xác thực runtime thực tế qua Supavisor `:6543` (`psql` vs `Postgres.js`) (`PASS`)

| Mục kiểm chứng G4.3 | Kết quả thực tế (`exit 0`, giao dịch chỉ đọc) |
| --- | --- |
| Chứng chỉ TLS Supavisor `:6543` | `Subject: CN=*.pooler.supabase.com, O=Supabase Inc` · `Issuer: CN=Supabase Intermediate 2021 CA, O=Supabase Inc` → gốc `Supabase Root 2021 CA` (`supabase-root-2021.crt`, SHA-256 `700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7`) |
| Kết nối `psql` 17.12 (`PGSSLMODE=verify-full`) | Đăng nhập `app_runtime.fflaqgakytndxbmrhlkt` tại `aws-0-ap-northeast-2.pooler.supabase.com:6543` bằng mật khẩu 32 byte trong `runtime-pooler.pgpass` đạt SCRAM-SHA-256 + xác thực CA và hostname `*.pooler.supabase.com`: `current_user=app_runtime`, `session_user=app_runtime`, `row_security=on`, `transaction_read_only=on`, `rolsuper=f`, `rolbypassrls=f`, `rolcreaterole=f`, `rolcreatedb=f`, `rolreplication=f`, `has_membership=f` |
| Cô lập & Fail-closed khi thiếu ngữ cảnh actor (`psql`) | Khi chưa đặt `app.actor_kind`/`app.actor_id`: `app.categories`, `app.public_catalog_products`, `app.public_catalog_shops` đều trả **`0` dòng** (mặc dù DB có 2 shop T010!); `app.list_seller_products` bị từ chối **`P0C02`**; `app.list_seller_videos` bị từ chối **`P0V01`**; `app.admin_has_access()` trả **`false`**; helper nội bộ `app.lock_seller_video_upload` bị chặn **`42501`**; đọc trực tiếp `app.profiles` bị chặn **`42501`**; quyền direct DML trên mọi bảng/view = **`0`** |
| Tương thích thực tế `createRuntimePool` (`Postgres.js` `3.4.10` / Deno `2.9.8` trong `db.ts`) | **Phân biệt rõ với `psql`:** (1) Khi chạy Deno cục bộ mặc định **không** kèm CA riêng, `createRuntimePool` (`ssl: { rejectUnauthorized: true }`) từ chối chuỗi chứng chỉ nội bộ `Supabase Intermediate 2021 CA` với `Error: self-signed certificate in certificate chain` (chứng minh không rơi về TLS bỏ xác thực). (2) Khi cung cấp `--cert=supabase-root-2021.crt` cho Deno (giữ nguyên 100% mã `db.ts`, DSN định dạng chuẩn không chứa `?query` hay `#fragment`), `createRuntimePool` + `withActorTransaction` hoạt động trọn vẹn qua Supavisor `:6543`: `meta={"max":1,"max_pipeline":1,"prepare":false,"sslRejectUnauthorized":true}`, giao dịch 1 (`guestActor`) trả `cu="app_runtime"`, `su="app_runtime"`, `rls="on"`, `kind="guest"`, `aid=""`, `cats=0`, `prods=0`, **`shops=2`** (chỉ thấy 2 shop T010 khi có ngữ cảnh `guest` hợp lệ!); giao dịch 2 thử rollback chủ đích trên kết nối đơn (`rolledBack=true`); gọi `app.list_seller_products` dưới `guestActor` bị chặn đúng `DatabaseTransactionError` (`sqlState="P0C02"`); giao dịch 3 tái sử dụng lại chính kết nối pool đơn ngay sau rollback đạt sạch (`tx3ReusedCleanly=true`, không rò rỉ GUC). *(Lưu ý sang G6/G8: cần kiểm chứng thực tế container Edge Hosted của Supabase tin cậy sẵn `Supabase Root 2021 CA` khi chạy `createRuntimePool`)* |
| Vệ sinh credential & Toàn vẹn fixture T010 | Đã xóa sạch toàn bộ biến môi trường tiến trình tạm (`SMARTSHOP_EPHEMERAL_*`, `PG*`), thư mục `scratch` có `0` tệp `.pgpass`/`.env`. Hậu kiểm chỉ đọc trên `:5432` xác nhận T010 giữ nguyên `t/t/0\|0\|5\|7\|2\|2\|2\|e13a87e2707312117c1e322795806cbaa311a2d46365e6242dce695d50a89e4a` |

### 4. Trạng thái G4.4 · Kiểm kê Custom Edge Secrets & Hướng dẫn tháo gỡ trình Project Lead

- **Kiểm kê hiện tại trên Hosted Test:** `0 / 12` biến `SMARTSHOP_*` đã nạp (`7` biến nền tảng `SUPABASE_*` giữ nguyên).
- **Trạng thái 12 biến mục tiêu của G4.4:**
  - **Đã sẵn sàng cục bộ trong kho DPAPI `ADMIN` (`8/12`):** `SMARTSHOP_DB_URL` (ghép động trong bộ nhớ từ `app_runtime.dpapi` theo mẫu `postgresql://app_runtime.fflaqgakytndxbmrhlkt:<pw>@aws-0-ap-northeast-2.pooler.supabase.com:6543/postgres`, không `?`/`#`), `SMARTSHOP_CURSOR_SECRET` (`cursor_secret.dpapi`), `SMARTSHOP_QUOTE_SECRET` (`quote_secret.dpapi`), `SMARTSHOP_IMAGE_TOKEN_SECRET` (`image_token_secret.dpapi`), `SMARTSHOP_PROJECT_REF` (`fflaqgakytndxbmrhlkt`), `SMARTSHOP_MEDIA_BUCKET` (`smartshop-media`), `SMARTSHOP_REDIS_KEY_PREFIX` (`smartshop:quota:v1`), `SMARTSHOP_GEMINI_MODEL` (`gemini-3.5-flash-lite`).
  - **Còn thiếu đầu vào / phê duyệt (`4/12`):**
    1. `SMARTSHOP_ALLOWED_ORIGINS`: Chưa có danh sách origin Web được Project Lead chốt chính thức cho môi trường Test (tài liệu chỉ nêu ví dụ minh họa; không tự suy diễn URL triển khai và không dùng `*`).
    2. `SMARTSHOP_REDIS_REST_URL` & `SMARTSHOP_REDIS_REST_TOKEN`: Thông tin Upstash Test từ phiên Codex trước không tồn tại trong môi trường Antigravity.
    3. `SMARTSHOP_GEMINI_API_KEY`: Khóa Gemini còn hiệu lực (không dùng lại bất kỳ khóa nào đã lộ hoặc đã thu hồi) không tồn tại trong môi trường Antigravity.

#### Hướng dẫn tiếng Việt ngắn gọn để Project Lead hoàn tất G4.4 (Tuyệt đối không gửi giá trị bí mật vào khung chat)

Project Lead chọn **một trong hai cách** sau:

- **Phương án 1 (Khuyến nghị — Nhập cục bộ vào kho DPAPI `ADMIN` + duyệt quy trình nạp CLI một lần):**
  1. Mở một cửa sổ PowerShell dưới tài khoản Windows `ADMIN` trên máy cục bộ và chạy 4 dòng sau để nhập kín 3 giá trị nhà cung cấp vào kho bảo vệ `T010\fflaqgakytndxbmrhlkt-auth` (ký tự nhập được che kín, mã hóa DPAPI `CurrentUser`, không lưu lịch sử rõ):
     ~~~powershell
     $v = Join-Path $env:LOCALAPPDATA 'SmartShopAI\T010\fflaqgakytndxbmrhlkt-auth'
     ConvertFrom-SecureString (Read-Host 'SMARTSHOP_REDIS_REST_URL (https://...)' -AsSecureString) | Set-Content -LiteralPath (Join-Path $v 'redis_rest_url.dpapi') -Encoding ascii
     ConvertFrom-SecureString (Read-Host 'SMARTSHOP_REDIS_REST_TOKEN' -AsSecureString) | Set-Content -LiteralPath (Join-Path $v 'redis_rest_token.dpapi') -Encoding ascii
     ConvertFrom-SecureString (Read-Host 'SMARTSHOP_GEMINI_API_KEY (khóa hợp lệ, chưa lộ/thu hồi)' -AsSecureString) | Set-Content -LiteralPath (Join-Path $v 'gemini_api_key.dpapi') -Encoding ascii
     ~~~
  2. Phản hồi xác nhận cho tác nhân (không chứa bí mật):
     - Chuỗi CSV công khai được duyệt cho **`SMARTSHOP_ALLOWED_ORIGINS`** (ví dụ `http://localhost:3000` hoặc kèm origin Web đã triển khai nếu có);
     - Phê duyệt **quy trình tệp tạm bảo vệ G4.4**: cho phép tác nhân giải mã trong bộ nhớ 7 tệp `.dpapi` trong `T010\fflaqgakytndxbmrhlkt-auth`, ghi 12 cặp `SMARTSHOP_*` vào tệp tạm `%LOCALAPPDATA%\SmartShopAI\T010\fflaqgakytndxbmrhlkt-auth\g4-ephemeral.env` (thừa kế DACL chỉ `ADMIN`, kiểm tra `Assert-AdminOnlyPath` trước khi gọi CLI), thực thi đúng một lần lệnh `& $cli secrets set "--remote=fflaqgakytndxbmrhlkt" --env-file $ephemeralEnv --yes` (**ngoại lệ `--yes` phạm vi hẹp đúng một lần** cho `secrets set`), ghi đè toàn bộ byte tệp tạm bằng `0` rồi xóa ngay trong khối `finally`, và hậu kiểm chỉ đọc bằng `secrets list --remote=fflaqgakytndxbmrhlkt` (chỉ kiểm đủ 12 tên `SMARTSHOP_*` + SHA-256 digest).
- **Phương án 2 (Project Lead tự nạp qua Supabase Dashboard Test):**
  - Mở **Supabase Dashboard → Project `smartshop-ai-migration-test` (`fflaqgakytndxbmrhlkt`) → Edge Functions → Secrets**, nạp trực tiếp 12 biến `SMARTSHOP_*` (4 bí mật đã sinh có thể đọc trong bộ nhớ PowerShell của `ADMIN` từ `app_runtime.dpapi`, `cursor_secret.dpapi`, `quote_secret.dpapi`, `image_token_secret.dpapi`), sau đó báo tác nhân chạy `secrets list --remote=fflaqgakytndxbmrhlkt` chỉ đọc để xác nhận kiểm kê cuối, đóng **G4 (`ACCEPT`)** và trình đề xuất tuần tự **G5 + G6**.

**Các yêu cầu kiểm chứng chức năng còn chờ sau khi đóng G4:** Kiểm chứng container Edge Hosted tin cậy CA của Supavisor `:6543` khi chạy `createRuntimePool` (`G6/G8`), tạo bucket private `smartshop-media` (`G5`), triển khai 2 Edge Functions với `verify_jwt` `false`/`true` (`G6`), seed danh mục có ảnh hợp lệ (`G7`), smoke & ma trận phân quyền JWT/RLS Hosted (`G8`/`T016`), Storage TUS/Range thật (`G9`), tích hợp FE–BE Web/Mobile (`G10`), đo hiệu năng thiết bị (`G11`/`T023`), và `T011 Hosted NOT VERIFIED`. Bảo toàn nguyên vẹn toàn bộ yêu cầu bắt buộc **P0 Hệ thống gợi ý sản phẩm** (Popularity, TF-IDF cosine, SVD, Hybrid, đánh giá độc lập, lưu mô hình & chỉ số, tích hợp backend + AI Research Lab Web/Mobile, không huấn luyện/tinh chỉnh LLM; lộ trình Sprint 13D–17, hạn mục tiêu 21/12/2026).

<a id="sprint-13d1-g3-pass"></a>

## Sprint 13D.1 · G3 Hosted Test `#6–15` PASS · Trình phê duyệt G4 (Lịch sử trước 13D.2)

**19/12/2026 · Đích duy nhất:** `smartshop-ai-migration-test`, ref `fflaqgakytndxbmrhlkt`, nhánh `feat/fullstack-integration`, RC `5552e59a4a937aca316a704c9bf7c6a53dd16147`. **G3 ACCEPT ở mức catalog và bất biến dữ liệu chỉ đọc.** `T011 Hosted NOT VERIFIED`. Không sửa [runbook 12D.2](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md): phê duyệt Phương án A cho cờ `--yes` là **ngoại lệ đúng một lần** dành riêng cho câu lệnh `& $cli --workdir $root migration up "--remote=$target" --yes` trên `fflaqgakytndxbmrhlkt` (`#6–15`), nay đã sử dụng xong và hết hiệu lực; quy tắc cấm `--yes` / `SUPABASE_YES` mặc định trong runbook vẫn giữ nguyên cho mọi cổng sau.

### 1. Làm rõ hai lượt gọi lệnh G3 ở phiên trước (`0` thay đổi Hosted)

1. **Lượt 1 (13D):** Dừng ngay tại chốt kiểm cục bộ dòng 13 (`throw 'G1'` do `@(Get-ChildItem -LiteralPath $root -Recurse -Force).Count` bằng `20` thay vì `17` vì lệnh chỉ đọc `functions list --workdir $root` trước đó tự sinh 3 mục dưới `$root\supabase\.temp`). Chưa mở kết nối SQL, chưa gọi `migration up`, **`0` thay đổi Hosted**.
2. **Lượt 2 (13D, sau khi xóa `$root\supabase\.temp`):** Gọi đúng một lần `& $cli --workdir $root migration up "--remote=$target"` không kèm `--yes`; CLI `3.4.0` nhận diện `--agent auto` và thoát `exit 1` sau `1,7895304` giây với `HostedMutationConsentRequiredError` (*"Nothing was changed"*). Hậu kiểm chỉ đọc xác nhận journal vẫn `5/5`, `0` hàm/policy và fingerprint T010 không đổi, **`0` thay đổi Hosted**.

### 2. Cổng kiểm tra chỉ đọc tức thời & Thực thi G3 một lần duy nhất

- **Cổng trước ghi (`10/10 PASS`, `exit 0`):**
  - **Cửa sổ đóng ghi có rào chắn cấu trúc + số liệu tích lũy (không suy từ `pg_stat_activity` đơn lẻ):** `functions list` = `[]` (`0` Edge Function triển khai); `config diff` (`exit 0`, `update=0`) xác nhận `api.schemas=["public","graphql_public"]` (`app` ngoài Data API, `public` có `0` bảng/view); `16/16` bảng `app` bật RLS với `0` policy và `0` quyền cho `anon`/`authenticated`/`authenticator`/`service_role`/`app_runtime`/`app_writer`; `storage.buckets=0`; Kong API Gateway chặn mọi gọi `/auth/v1/*` không có khóa dự án (dự án cách ly không gắn `.env`, Web/Mobile hay CI; thông tin xác thực trong `T010\fflaqgakytndxbmrhlkt-auth` khóa DACL chỉ cho SID `ADMIN`; lưu ý cấu hình nền `auth.enable_signup` trên Dashboard vẫn ở mặc định `true`). Đối chiếu tích lũy: `auth.users=5` (`max(updated_at)=2026-11-30 16:17:43.014099+00`), `auth.sessions=0`, `auth.refresh_tokens=0`, `auth.audit_log_entries` `max(created_at)=NULL`, `pg_locks=0`, `0` tiến trình migration song song.
  - **Gói RC, CLI, TLS, Journal & Preview:** `RC-5552e59a4a93` đúng `17` mục, `15/15` tệp LF khớp SHA-256; CLI `3.4.0` khớp SHA-256 `8A8C5C9F630881AC2DC943236E3AA905D7336BD0E4ED3A978BAD08D3DEF8C7AA`; TLS `verify-full` (`ssl=t`, `oid=5`, `system_identifier=7709921036448056681`); `Assert-SmartShopJournal 5` đạt; `migration list` chỉ đọc (`exit 0`) xác nhận đúng 10 bản `#6–15` (`20261201215500..20261218120000`) chờ áp; fingerprint T010 khớp `e13a87e2707312117c1e322795806cbaa311a2d46365e6242dce695d50a89e4a`.
- **Thực thi G3 đúng một lần (`exit 0`):**
  - Lệnh: `& $cli --workdir $root migration up "--remote=$target" --yes` (không dùng `SUPABASE_YES`, `--agent no`, `--include-all`, `repair`, `reset`).
  - Mốc UTC: `2026-12-19T14:53:20.4055171Z` → `2026-12-19T14:53:26.8107565Z` (**`6,373162` giây**, **`exit 0`**).
  - `stdout`: `message="Migrations applied"`, `target={"kind":"db-url","host":"db.fflaqgakytndxbmrhlkt.supabase.co","port":5432}`, danh sách `applied` gồm đúng 10 tệp `#6–15` từ `RC-5552e59a4a93`. `stderr`: xác nhận `--yes` áp 10 migration `#6–15` tuần tự trên `custom Postgres`. Đã dọn `$root\supabase\.temp` ngay trong `finally`, gói RC giữ nguyên `17` mục.

### 3. Bằng chứng hậu kiểm chỉ đọc sau G3 (`13/13 PASS`, `exit 0`)

| Tiêu chí nghiệm thu G3 | Kết quả thực tế trên `fflaqgakytndxbmrhlkt` |
| --- | --- |
| Journal `15/15` | **PASS** · Đúng thứ tự 15 version: `20261128180238, 20261129150817, 20261129152232, 20261129153024, 20261129153925, 20261201215500, 20261204150000, 20261211140000, 20261211150000, 20261211160000, 20261211170000, 20261211180000, 20261211190000, 20261211200000, 20261218120000` |
| Foundation tables / RLS / Ownership | **PASS** · `16 / 16 / 16` (`relowner = app_owner`, `relrowsecurity = true`), T005 `schema_test.sql` trả `PASS\|16\|16\|0\|[]` |
| Đúng `42` chữ ký `EXECUTE` của `app_runtime` | **PASS** · Khớp chính xác 42 chữ ký trong [video_ai_q5_acl_test.sql](../../supabase/tests/database/video_ai_q5_acl_test.sql) (38 hàm thuộc `app_writer`, 4 hàm công khai thuộc `app_catalog_reader`). Cả 42 hàm đều `SECURITY DEFINER`, cố định `search_path=pg_catalog, pg_temp` và `row_security=on`, `proacl` chỉ cấp cho `{proowner, app_runtime}` không kèm `GRANT OPTION`, `0` quyền cho `PUBLIC`/`anon`/`authenticated`/`service_role`/`authenticator` |
| Đúng `15` cột `SELECT` của `app_runtime` | **PASS** · `categories.{id,name,slug}`, `public_catalog_products.{attributes,category_id,created_at,description,id,images,in_stock,name,price_amount,shop_id}`, `public_catalog_shops.{id,name}` |
| Barrier `t013_pending_verified_context` | **PASS** · **`15 / 0`** (`15` RESTRICTIVE ALL `USING (false) WITH CHECK (false)` cho `app_runtime`, `0` cho `app_writer`); tổng `12` policy trên `app.videos` và `app.video_products` khớp Q5 |
| Direct DML & ACL media chi tiết | **PASS** · Direct DML của `app_runtime` trên bảng/view = **`0`**; quyền bảng và từng cột `SELECT`/`INSERT`/`UPDATE`/`DELETE`/`REFERENCES` của `app_writer` và `app_catalog_reader` trên `app.videos`, `app.video_products` khớp 100% ma trận Q5 |
| Role boundary & runtime membership | **PASS** · `app_runtime\|f\|f\|f\|f\|f\|f` (`0` đặc quyền, `0` membership trong `pg_auth_members`). Bốn role nội bộ `app_owner`, `app_writer`, `app_catalog_reader`, `app_role_reader` đều `NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION`, không giữ `CREATE` trên `app` (ngoài owner `app_owner`). `postgres` không còn `SET`/`INHERIT` trên `app_writer`, `app_catalog_reader`, `app_role_reader` |
| Helper nội bộ không lộ | **PASS** · Đúng `8` hàm ngoài allowlist runtime đều khép kín ACL: `cart_writer_buyer_id()`, `seller_writer_shop_id()`, `admin_writer_actor_id()`, `seller_video_json(uuid)`, `lock_seller_video_upload(uuid,text)` (INVOKER, chỉ `app_writer`); `products_protect_moderation_hidden_at()`, `videos_protect_update()` (INVOKER, chỉ `app_owner`); `is_authenticated_admin()` (DEFINER thuộc `app_role_reader`, chỉ cấp cho `{app_role_reader, app_writer}`) |
| Trigger kiểm duyệt & video | **PASS (Catalog)** · `products_protect_moderation_hidden_at_trg` trên `app.products` và `videos_protect_update_trg` trên `app.videos` đều ở trạng thái bật `tgenabled = 'O'`, định nghĩa chuẩn `BEFORE UPDATE ... FOR EACH ROW EXECUTE FUNCTION ...` |
| T010 fixture fingerprint | **PASS** · `t/t/0\|0\|5\|7\|2\|2\|2\|e13a87e2707312117c1e322795806cbaa311a2d46365e6242dce695d50a89e4a` (nguyên vẹn 100%) |
| Data API không lộ schema `app` | **PASS** · `config diff` hậu G3 exit `0` (`update=0`, `api.schemas=["public","graphql_public"]`), `anon`/`authenticated`/`service_role`/`authenticator` đều có `USAGE, CREATE = false` trên schema `app` |

- **Phân biệt kiểm chứng catalog và kiểm thử chức năng runtime thực tế:** Toàn bộ 13 mục trên là bằng chứng **catalog và dữ liệu chỉ đọc** dưới phiên quản trị `READ ONLY`. Phần **kiểm thử chức năng runtime thực tế trên Hosted vẫn `NOT VERIFIED / PENDING`** cho các cổng sau, bao gồm: đăng nhập SCRAM `app_runtime.<ref>` qua Supavisor `:6543` (`G4`), gọi thực tế 42 hàm `SECURITY DEFINER` dưới ngữ cảnh giao dịch `app.actor_kind` / `app.actor_id` qua Edge Gateway (`G6/G8/T016`), và kích hoạt DML thực tế của hai trigger bảo vệ `products_protect_moderation_hidden_at_trg` / `videos_protect_update_trg` (không chạy script fixture có ghi trên Hosted ở G3). `T011 Hosted` giữ **`NOT VERIFIED`**.

### 4. Đề xuất phê duyệt Cổng G4 · Runtime DB (`app_runtime`) & Edge Secrets (CHỜ DUYỆT — KHÔNG THỰC THI)

Căn cứ mã đã chốt tại RC `5552e59a4a937aca316a704c9bf7c6a53dd16147` ([gateway.ts](../../supabase/functions/_shared/gateway.ts) đã có `B1`/`D1`, [db.ts](../../supabase/functions/_shared/db.ts) và [runbook 12D.2 §G4](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md#L311-L343)), trình Project Lead phê duyệt riêng cổng **G4** trên duy nhất `smartshop-ai-migration-test` (`fflaqgakytndxbmrhlkt`) theo đúng 4 bước kiểm soát sau:

1. **Bước G4.1 — Kiểm tra chỉ đọc môi trường nền tảng & hostname Supavisor của Test:**
   - Xác nhận hostname Supavisor transaction pooler cổng `6543` của `fflaqgakytndxbmrhlkt` từ Dashboard Test (`Connect → Transaction pooler`).
   - Kiểm tra chỉ đọc danh sách tên secret hiện có (`& $cli secrets list "--remote=fflaqgakytndxbmrhlkt"`, chỉ đọc tên/digest, không in giá trị) và xác nhận trên Dashboard Test trạng thái khóa công khai `sb_publishable_*` mặc định (cấp tự động cho `SUPABASE_PUBLISHABLE_KEYS` theo `B1` trong `gateway.ts:269–292`) cùng tính sẵn có của `SUPABASE_URL` và `SUPABASE_SERVICE_ROLE_KEY` cho Storage adapter (không dùng làm kết nối DB runtime, không tự bật lại khóa legacy nếu đã tắt).
2. **Bước G4.2 — Cấp mật khẩu SCRAM-SHA-256 cho `app_runtime`:**
   - Người vận hành (`ADMIN`) sinh mật khẩu ngẫu nhiên entropy cao (`>= 32` byte), lưu vào tệp passfile bảo vệ riêng cho pooler Test ngoài Git (DACL khóa chỉ cho SID `ADMIN`, tắt kế thừa), và đặt mật khẩu cho `app_runtime` qua kết nối trực tiếp `db.fflaqgakytndxbmrhlkt.supabase.co:5432` với `PGSSLMODE=verify-full` (`SET password_encryption = 'scram-sha-256';` và `\password app_runtime` tương tác hoặc biến phiên bảo vệ qua stdin `psql`, tuyệt đối không truyền mật khẩu trên dòng lệnh argv, SQL literal lưu file hay log).
3. **Bước G4.3 — Xác minh kết nối TLS & cô lập quyền `app_runtime` qua Supavisor `:6543` (chỉ đọc):**
   - Dùng `psql -X -w` với `PGSSLMODE=verify-full`, CA phù hợp của pooler Test và passfile runtime riêng, đăng nhập `-h <approvedTestPoolerHost> -p 6543 -U app_runtime.fflaqgakytndxbmrhlkt -d postgres`:
     - Kiểm tra trong `BEGIN READ ONLY; ... ROLLBACK;`: `current_user = 'app_runtime'`, `session_user = 'app_runtime'`, `current_setting('row_security') = 'on'`, `rolsuper = false`, `rolbypassrls = false`, `0` membership, `ssl = true`.
     - Kiểm tra fail-closed chỉ đọc: truy vấn `app.categories` khi chưa đặt ngữ cảnh Guest trả `0` dòng (hoặc hàm Seller không ngữ cảnh bị từ chối `P0C02`), sau `ROLLBACK` không rò rỉ GUC và fingerprint T010 giữ nguyên.
4. **Bước G4.4 — Cấp danh sách Custom Edge Secrets (`SMARTSHOP_*`, không đụng tiền tố dành riêng `SUPABASE_*`):**
   - Cấp qua Dashboard Test (`Edge Functions → Secrets`) hoặc tệp tạm mã hóa/khóa ACL chỉ `ADMIN` ngoài Git được Lead duyệt riêng (`& $cli secrets set "--remote=fflaqgakytndxbmrhlkt" --env-file $approvedEphemeralFile`, xóa tệp tạm ngay trong `finally`, không dùng `--yes` nếu chưa duyệt riêng):
     - `SMARTSHOP_DB_URL`: `postgresql://app_runtime.fflaqgakytndxbmrhlkt:<url-encoded-password>@<approvedTestPoolerHost>:6543/postgres` (**không chứa `?search` hay `#hash`** theo quy tắc bắt buộc của `createRuntimePool` tại `db.ts:25–30`; dùng chung cho cả `api-v1-public` và `api-v1-private` theo `D1`).
     - `SMARTSHOP_CURSOR_SECRET`, `SMARTSHOP_QUOTE_SECRET`, `SMARTSHOP_IMAGE_TOKEN_SECRET`: 3 khóa ngẫu nhiên độc lập, mỗi khóa tối thiểu `32` ký tự sau `trim()`.
     - `SMARTSHOP_ALLOWED_ORIGINS`: CSV origin Web chính xác được Lead duyệt (không dùng `*`).
     - `SMARTSHOP_PROJECT_REF`: `fflaqgakytndxbmrhlkt`.
     - `SMARTSHOP_MEDIA_BUCKET`: `smartshop-media` (khớp G5).
     - `SMARTSHOP_REDIS_REST_URL`, `SMARTSHOP_REDIS_REST_TOKEN`, `SMARTSHOP_REDIS_KEY_PREFIX` (`smartshop:quota:v1`): thông tin Upstash Test HTTPS có quyền `EVAL` (mã tự nối `:fflaqgakytndxbmrhlkt`; không chạy lại benchmark Q3).
     - `SMARTSHOP_GEMINI_API_KEY`, `SMARTSHOP_GEMINI_MODEL` (`gemini-3.5-flash-lite`, bỏ `SMARTSHOP_GEMINI_BASE_URL`): đóng an toàn nếu thiếu; không gọi Gemini thật trong G4 hay smoke G8.
   - Sau khi nạp, chỉ đối chiếu **danh sách tên và digest** qua `secrets list`, tuyệt đối không hiển thị giá trị.

**Các cổng còn mở sau G3:** G4 (Runtime DB/secrets), G5 (bucket private `smartshop-media`), G6 (deploy `api-v1-public` `verify_jwt=false` & `api-v1-private` `verify_jwt=true`), G7 (catalogue seed — chờ ảnh hợp lệ có quyền sử dụng và hash theo D3), G8 (Hosted smoke/bảo mật `T016`), G9 (Supabase Storage TUS/Range thật), G10 (tích hợp FE–BE Web/Mobile), G11 (`T023`), và `T011 Hosted NOT VERIFIED`. Bảo toàn nguyên vẹn yêu cầu bắt buộc **P0 Hệ thống gợi ý sản phẩm** (dữ liệu tái lập độc lập với G7, huấn luyện thực Popularity, TF-IDF cosine, SVD, Hybrid, đánh giá độc lập, lưu mô hình & chỉ số, tích hợp backend + AI Research Lab Web/Mobile, không huấn luyện/fine-tune LLM; lộ trình Sprint 13D → 14 → 15 → 16 → 17, hạn mục tiêu 21/12/2026).

<a id="sprint-13d-g3"></a>

## Sprint 13D · Lịch sử thực thi G3 lần đầu · BLOCKED tại cổng xác nhận Agent Mode của CLI 3.4.0 (`0` thay đổi Hosted)

**19/12/2026 · Đích duy nhất:** `smartshop-ai-migration-test`, ref `fflaqgakytndxbmrhlkt`, nhánh `feat/fullstack-integration`, HEAD và upstream cùng SHA `5552e59a4a937aca316a704c9bf7c6a53dd16147`. Giữ nguyên hai tệp chưa stage `docs/plans/AGENT-HANDOFF.md` và `docs/plans/BACKEND-STATE.md` (`0` staged). Giữ nguyên hai thư mục `Recovery13C3` và `Recovery13C3-Retry1` đã dừng. `T011 Hosted NOT VERIFIED`.

### 1. Xử lý tác vụ nền cục bộ bị treo (`task-73`)

- **Chẩn đoán:** Tác vụ kiểm tra phụ cục bộ (`task-73`, `powershell.exe` PID `17876`) tạo cụm PostgreSQL 17.12 tạm tại `scratch\role-proof-adb1ded2\data` (`127.0.0.1:55439`, `postgres.exe` PID `19256`). Câu lệnh `pg_ctl.exe ... start | Out-Null` trong Windows PowerShell 5.1 tạo pipe `stdout` ẩn danh; tiến trình nền `postgres.exe` kế thừa handle ghi của pipe nên PowerShell chờ `EOF` vô hạn dù `pg_ctl.exe` đã thoát. Truy vấn chỉ đọc trước khi dừng xác nhận cụm tạm trống (`app` và `supabase_migrations` đều `NULL`), **chưa từng gọi tới `supabase.exe` và không mở bất kỳ kết nối Hosted nào**.
- **Thu dọn an toàn:** Đã hủy đúng `task-73`, xác minh `postmaster.pid` (`19256`, đúng đường dẫn và cổng `55439`), xóa thư mục tạm `role-proof-adb1ded2` (gồm `test.pgpass`), kiểm tra `0` tiến trình `postgres.exe`/`psql.exe`/`supabase.exe`/`pg_ctl.exe` còn chạy, và `Socket.Bind` độc quyền `127.0.0.1:55439` rồi nhả cổng thành công (`True`). Không tác động bất kỳ cụm hay thư mục nào khác.

### 2. Bằng chứng xác minh 11 điều kiện tiên quyết bắt buộc (Preflight chỉ đọc `exit 0`)

| Điều kiện tiên quyết | Trạng thái | Bằng chứng thực tế đã lọc |
| --- | --- | --- |
| Đích triển khai duy nhất | **PASS** | `target-manifest.json` (`mode=hosted`, `projectRef=fflaqgakytndxbmrhlkt`, `database=postgres`, `databaseOid=5`, `port=5432`). SQL trực tiếp khớp `oid=5`, `system_identifier=7709921036448056681`. Metadata API/CLI khớp `name=smartshop-ai-migration-test`, `ref=fflaqgakytndxbmrhlkt`. Không truy cập Development hay Production |
| Cửa sổ đóng ghi ứng dụng & Auth, một executor, không ghi đồng thời | **PASS** | `functions list --remote=fflaqgakytndxbmrhlkt` exit `0`, `functions=[]` (`0` Edge Function). `config diff --remote=fflaqgakytndxbmrhlkt` exit `0`, `update=0`, `api.schemas=["public","graphql_public"]` (`app` ngoài Data API, `public` có `0` bảng/view). `storage.buckets=0`, `storage.objects=0`. `auth.users=5` (`max(updated_at)=2026-11-30 16:17:43.014099+00`), `auth.sessions=0`, `auth.refresh_tokens=0`, `auth.audit_log_entries` `max(created_at)=NULL`. `pg_stat_activity` có `0` phiên `app_runtime`, `supabase_auth_admin`, `supabase_storage_admin` hoặc `postgres` bên ngoài; `pg_locks` trên `app` và `supabase_migrations` = `0`. Máy cục bộ chỉ có `.env.example`, `0` tiến trình `node`/`deno`/`psql`/`supabase` song song, duy nhất operator `ADMIN` |
| TLS `verify-full` & ACL tệp bảo vệ | **PASS** | CA `supabase-root-2021.crt` khớp SHA-256 `700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7`. ACL `seed-test.pgpass` và `fixture-ids.json` chỉ thuộc SID `ADMIN`, không có reparse point. `PGSSLMODE=verify-full`, `pg_stat_ssl.ssl=t`, `transaction_read_only=on` |
| Journal `#1–5` & preview CLI chỉ đọc | **PASS** | `t010_postdeploy_readonly.sql` và `Assert-SmartShopJournal 5` exit `0`: `PASS\|5\|{20261128180238,20261129150817,20261129152232,20261129153024,20261129153925}`. `migration list --workdir $root --remote=$target` (dưới `default_transaction_read_only=on`) exit `0`, đi qua `custom Postgres (db.fflaqgakytndxbmrhlkt.supabase.co:5432)` không tạo `cli_login_*`, khớp `#1–5` đã áp và đúng 10 bản `#6–15` (`20261201215500..20261218120000`) chờ áp |
| T010 fingerprint & trạng thái chỉ fixture | **PASS** | A2 ghim tại RC exit `0` (`17s` cho toàn đợt preflight mở rộng): `t/t/t/0\|0\|5\|7\|2\|2\|2\|e13a87e2707312117c1e322795806cbaa311a2d46365e6242dce695d50a89e4a`. T005 `PASS\|16\|16\|0\|[]`, `app_owner\|16\|16\|0\|0`, 6/6 cổng ACL `PASS`, default ACL `0/0/0` |
| Gói LF 15/15 & CLI 3.4.0 đã ghim | **PASS** | `C:\Users\ADMIN\AppData\Local\SmartShopAI\RC-5552e59a4a93` đúng `17` mục, `15/15` tệp `.sql` tổng `204018` byte, `0` byte CR (`0x0D`), trùng 15/15 SHA-256 manifest tại RC. Binary `supabase.exe` v3.4.0 khớp SHA-256 `8A8C5C9F630881AC2DC943236E3AA905D7336BD0E4ED3A978BAD08D3DEF8C7AA` (lưu ý: mọi lệnh CLI chỉ định `--workdir $root` tự sinh `supabase\.temp\cli-latest`, cần xóa `supabase\.temp` để giữ nguyên 17 mục của gói) |
| Quyền executor & căn cứ cấp lại membership sau `REVOKE` `#11–14` | **PASS** | PostgreSQL `17.12` (`170012`), `createrole_self_grant=''`. `postgres` có `rolsuper=f, rolcreaterole=t, rolcreatedb=t, rolinherit=t, rolcanlogin=t`, `SET`/`USAGE` `app_owner` = `t/t`, `INSERT` journal = `t` (`app_owner` = `f`), `app_catalog_reader` và `app_role_reader` đều `NULL`, `0` hàm trong `app`. Bảng `pg_auth_members` thực tế trên Hosted ghi nhận hai bộ tách biệt theo khóa `(roleid, member, grantor)`: các dòng quản trị gốc do `CREATE ROLE` tạo có **`grantor=supabase_admin, admin_option=t, inherit_option=f, set_option=f`** cho cả `app_owner`, `app_writer`, `app_runtime`, tách rời dòng tự cấp **`grantor=postgres`** (như `app_owner\|postgres\|postgres\|f\|t\|t`). Theo cơ chế `DelRoleMems` của PostgreSQL 17, `REVOKE app_writer FROM CURRENT_USER` (sau `SET LOCAL ROLE NONE;`) mặc định `GRANTED BY CURRENT_USER` (`postgres`), chỉ xóa dòng `grantor=postgres` và không thể xóa dòng `grantor=supabase_admin` (`admin_option=t`) vì `postgres` không phải superuser và không có quyền `SET ROLE supabase_admin`. Do đó `admin_option=t` trên `app_writer` được bảo toàn xuyên suốt `#11 → #15`, đồng thời `CREATE ROLE app_catalog_reader` (`#7`) và `CREATE ROLE app_role_reader` (`#13`) tự động nhận dòng `grantor=supabase_admin, admin_option=t` tương đương |

### 3. Kết quả thực thi G3 và điểm chặn chính xác

- **Lệnh thực thi:** Đúng dòng 5 chuẩn bị tại mục Sprint 13D của `13C.5`: `& $cli --workdir $root migration up "--remote=$target"` (không truyền `--yes`, `SUPABASE_YES`, `--agent no`, `--include-all`, `repair`, `reset` hay seed).
- **Thời gian & mã thoát:** Bắt đầu `2026-12-19T14:44:08.8688485Z`, kết thúc `2026-12-19T14:44:10.6686376Z`, thời gian chạy **`1,7895304` giây**, **`exit 1`**. Không tự động thử lại.
- **Lỗi trả về từ Supabase CLI 3.4.0:**
  - `code`: `HostedMutationConsentRequiredError`
  - `target`: `custom Postgres (db.fflaqgakytndxbmrhlkt.supabase.co:5432)` (`kind: db-url`)
  - `message`: `Confirmation required: Apply 10 migrations (target: custom Postgres (db.fflaqgakytndxbmrhlkt.supabase.co:5432)). This run can't ask because it is running in agent mode. Nothing was changed.`
  - `suggestion`: `This is an agent run: ask the user before re-running with --yes.`
- **Nguyên nhân chặn:** Supabase CLI `3.4.0` tự động nhận diện môi trường tác nhân (`--agent auto`) và chặn lời nhắc xác nhận tương tác khi thay đổi đích từ xa nếu không có cờ `--yes` (hoặc `SUPABASE_YES`). Runbook `SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md` (dòng 33) quy định *"Không dùng `SUPABASE_YES`, `--yes`, `--debug` hoặc project liên kết ngầm"*, còn quy tắc vận hành cấm giả mạo `--agent no` hoặc tự ý đổi cờ lệnh khi chưa được Project Lead phê duyệt rõ bằng văn bản.

### 4. Hậu kiểm chỉ đọc sau khi dừng (`exit 0`, xác nhận `0` thay đổi Hosted)

- Đã dọn `supabase\.temp` do CLI sinh trong `RC-5552e59a4a93`, kiểm lại gói đúng `17` mục nguyên vẹn.
- **Journal thực tế:** `5/5` (`20261128180238,20261129150817,20261129152232,20261129153024,20261129153925`). Chưa có bản nào trong `#6–15` được áp dụng.
- **Bất biến bảo mật & schema nền:** `16/16/16` bảng / RLS / `app_owner`; `app_catalog_reader IS NULL = t`; `app_role_reader IS NULL = t`; `0` hàm và `0` policy trong schema `app`; Data API chỉ expose `public`, `graphql_public`.
- **Toàn vẹn fixture T010:** Hậu kiểm chỉ đọc trả `t/t/0|0|5|7|2|2|2|e13a87e2707312117c1e322795806cbaa311a2d46365e6242dce695d50a89e4a` (khớp 100% trước khi chạy).
- **Trạng thái nghiệm thu hậu migration `#6–15`:** **PENDING / NOT EXECUTED** (do G3 chưa ghi lên Hosted — gồm kiểm tra catalog journal `15/15`, `42` chữ ký `EXECUTE`, `15` cột `SELECT`, barrier `15/0`, direct DML `0`, `app_runtime` không membership, không lộ helper nội bộ, định nghĩa và trạng thái bật của hai trigger `products_protect_moderation_hidden_at_trg` / `videos_protect_update_trg`, cũng như kiểm thử chức năng thực tế của trigger và runtime qua cổng sau).
- **Cổng tiếp theo & quyết định cần Project Lead:** Duy trì đóng ghi trên `smartshop-ai-migration-test` (`fflaqgakytndxbmrhlkt`). G3 vẫn **BLOCKED**, chưa đủ điều kiện mở đề xuất thực thi G4. Để hoàn tất G3, Project Lead chọn một trong hai phương án:
  1. **Phương án A (tác nhân thực thi trong cửa sổ hiện tại):** Phê duyệt ngoại lệ có phạm vi hẹp cho phép thêm đúng cờ `--yes` vào duy nhất một lần gọi `& $cli --workdir $root migration up "--remote=$target" --yes` sau khi đã khóa cứng kiểm tra `migration list` chỉ còn đúng 10 version `#6–15` (`20261201215500..20261218120000`) và `Assert-SmartShopJournal 5`, đồng thời xóa `$root\supabase\.temp` ngay sau lệnh; **hoặc**
  2. **Phương án B (người vận hành chạy tương tác):** Project Lead chạy trực tiếp dòng 5 trong cửa sổ PowerShell tương tác của `ADMIN` ngoài chế độ agent để tự gõ xác nhận prompt 10 file `#6–15`, sau đó giao lại tác nhân chạy 3 dòng hậu kiểm chỉ đọc và lập đề xuất G4.
- Giữ `T011 Hosted NOT VERIFIED`, giữ nguyên G4–G11 chưa thực thi và bảo toàn toàn bộ yêu cầu bắt buộc P0 Hệ thống gợi ý sản phẩm (lộ trình Sprint 13D–17, hạn mục tiêu 21/12/2026).

<a id="sprint-13c61"></a>

## Sprint 13C.6.1 · Hoàn tất chuẩn bị 13C · G1/G2 ACCEPT

**Kết quả thay thế trạng thái BLOCKED của lần đầu.** Lead cho phép thử lại đúng một lần và nghiệm thu khi đủ tiêu chí. 20 dòng giữ nguyên ngoài hai điều chỉnh, dùng `C:\Users\ADMIN\AppData\Local\SmartShopAI\Recovery13C3-Retry1` và ghim `D:\ADMIN\App\nodejs\node.exe` v24.14.1, SHA-256 `58E74BF02FC5BBACC41DCB8BEF089961CD5BDDD37830B87784E4FC624D145D1F`. Kiểm đường dẫn, phiên bản, hash trước khi chạy. Không sửa hoặc xóa Recovery13C3 cũ.

| Bước | Bằng chứng |
| --- | --- |
| Cách ly và khởi tạo | Kiểm hash T006 35/35, ACL chỉ ADMIN, đích trống và cổng độc quyền. initdb và pg_ctl start exit 0. Kiểm PID, đường dẫn, PostgreSQL 17.12, 127.0.0.1:55433, recovery_admin, SCRAM và DB smartshop_recovery_13c3 đạt |
| Dựng nền | Đúng hash #1–5, 5 lần psql exit 0. local-versions.txt ghi 20261128180238, 20261129150817, 20261129152232, 20261129153024, 20261129153925. Đây là biên bản local, không phải journal Supabase |
| T010 | Bootstrap Node exit 0. Năm bí danh với năm UUID giả mới phân biệt, không dùng ID hay credential Hosted. Profiles/roles/shops/approved/audit 5/7/2/2/2. Đúng hai chủ shop, vai trò, admin duyệt và quan hệ audit. 11 bảng còn lại trống |
| T004/T005 | Kiểm tra quyền và schema exit 0, PASS 16/16, 0 vấn đề. app_owner đúng, RLS 16/16, 0 policy, không có quyền bảng trực tiếp ngoài dự kiến. Probe FK/CHECK/UNIQUE bị từ chối đúng, rollback, exit 0 |
| Thời gian | 50,1527517 giây đến khi kiểm xong, 51,513018 giây kể cả dừng và dọn, 54,2378916 giây cả phần bao lệnh. Toàn lượt exit 0 |
| Shutdown | pg_ctl stop exit 0. Hậu kiểm độc lập exit 0. ACL tắt kế thừa, đúng một ACE cho chủ sở hữu, không còn postmaster.pid hay tiến trình của đích, cổng 55433 bind độc quyền và nhả được. init.pw và loopback.pgpass đã xóa, biến tạm đã xóa và phiên kết thúc |

G1 kế thừa gói LF 13C.5. G2 ACCEPT theo ngoại lệ chỉ một đợt #6–15 trên smartshop-ai-migration-test (fflaqgakytndxbmrhlkt) với điều kiện duy trì dữ liệu giả tái tạo được. Khác UUID và thời điểm, kiểm theo quan hệ. Đây là diễn tập tái tạo local, không chứng minh backup đầy đủ, PITR, RTO Hosted hay khôi phục Supabase Cloud. T011 Hosted NOT VERIFIED. Không kết nối Hosted trong lượt này. Chưa duyệt G3. [Prompt 13D](#restore-13d) và [lệnh chuẩn bị](#sprint-13c5). Giữ D3 thiếu ảnh tại G7 và P0 mô hình gợi ý.

<a id="sprint-13c6"></a>

## Sprint 13C.6 · Lịch sử chuẩn bị và lần chạy đầu

Lead và nhóm chấp nhận PostgreSQL 17.12 local cách ly làm đích dự phòng cho duy nhất một đợt #6–15 trên smartshop-ai-migration-test (`fflaqgakytndxbmrhlkt`), với dữ liệu giả có thể tái tạo. Đây là thay đổi tiêu chí đích của 13C.5. Không yêu cầu thêm ref Cloud để xét G2 của đợt này. **G2 vẫn BLOCKED** đến khi diễn tập, đối chiếu bằng chứng và xác nhận các điều kiện ngoại lệ. T011 Hosted NOT VERIFIED. Không coi kết quả local là khôi phục Supabase Cloud. Không mở rộng sang dữ liệu thật, dự án khác hay đợt sau.

### Kiểm tra trước khi chạy

- Nhánh feat/fullstack-integration và upstream cùng SHA `5552e59a4a937aca316a704c9bf7c6a53dd16147`. Kế thừa A2 và gói LF 15/15 của 13C.5. Không kết nối Hosted, không tạo lại gói.
- T006 tại `%LOCALAPPDATA%\Temp\smartshop-t006-tools\pgsql`. Đã đối chiếu **35/35** tệp bằng byte với nội dung bộ cài EnterpriseDB có sẵn `postgresql-17.12-2-windows-x64.exe` (Authenticode Valid, EnterpriseDB Corporation, SHA-256 `B783E094354DDABACAD02B4DC9EB89CA7EF901A05C53E430EBEF8AC8324A96E9`). Đọc tĩnh và giải nén từng phần trong bộ nhớ, không chạy bộ cài. 7 EXE phiên bản 17.12 và 2 DLL trong lib có chữ ký EnterpriseDB hợp lệ. Cả 20 tệp bin/lib trùng SHA-256 với bản ở ổ D. 15 tệp share gồm BKI, SQL hệ thống, mẫu cấu hình, PL/pgSQL và múi giờ khớp nội dung bộ cài. SHA-256 của postgres.bki là `D5110374E2886869E407253530F35DE84BB386C7032DBDBA1EF87866AA8D2E57`. Hash danh sách share theo Get-T006Digest là `256CE1A837C1583806955C441372CF72F70E32DB21AD0F238E2B359811B1D13D`. Hash toàn bộ 35 tệp được ghim trong lệnh.
- Thư mục tạm có ACL cho phép nhóm sandbox sửa. Không chạy trực tiếp từ đó. Sau duyệt mới sao chép bộ công cụ hiện hữu vào vùng chỉ ADMIN, kiểm lại ACL và hash trước thực thi. Không cài phần mềm. Thư mục cha SmartShopAI do ADMIN sở hữu, tắt kế thừa, một ACE FullControl truyền xuống tệp và thư mục con. Đích Recovery13C3 chưa có. Không thấy listener 55433 khi kiểm tra. Lần thử TcpListener có lỗi giải phóng tài nguyên, lần kiểm độc lập sau đó dùng Socket.Bind độc quyền 127.0.0.1:55433 và Dispose thành công, không Listen. Đây là trạng thái tại lúc kiểm, không giữ cổng.
- Đích duy nhất `C:\Users\ADMIN\AppData\Local\SmartShopAI\Recovery13C3\data`, DB `smartshop_recovery_13c3`, người dùng mới `recovery_admin`, 127.0.0.1:55433. Không dùng dịch vụ Windows, cluster hiện hữu, PGDATA, DNS hay passfile T010. Chỉ dùng mật khẩu ngẫu nhiên một lần của cluster thử, tệp tạm giới hạn ACL, không in hoặc ghi vào Git. Dữ liệu giả trên ổ chưa xác minh mã hóa, không sao chép nội dung Hosted, phiên, khóa hay mật khẩu Auth.

### Lệnh 13C.6 đã chạy một lần · lưu bằng chứng, không chạy lại

Chạy từng dòng trong cùng một phiên PowerShell 7.7 riêng, không profile, không ghi transcript, tài khoản ADMIN không nâng quyền, tại gốc repo. Dừng ở lỗi đầu tiên. Khối đầu kiểm đích, chuẩn bị và định nghĩa hàm. Khối sau định nghĩa các bước và dòng cuối mới gọi chúng với finally. Không chạy lại nếu thư mục đã tồn tại. Không thay đổi quyền thư mục cha. Nếu PID, đường dẫn hay cổng sai, không dùng lệnh dừng trên PID khác. Khi phiên bị ngắt, phải đối chiếu lại PID, đường dẫn và cổng trước khi xin xử lý riêng. Không xóa thư mục dữ liệu sau thử khi chưa duyệt.

~~~powershell
$ErrorActionPreference='Stop'; $rc='5552e59a4a937aca316a704c9bf7c6a53dd16147'; $repo=(Get-Location).Path; if($PSVersionTable.PSVersion.Major -lt 7 -or $repo -ine 'C:\Users\ADMIN\Documents\smartshop-ai-video-api' -or (git branch --show-current) -cne 'feat/fullstack-integration' -or (git rev-parse HEAD) -cne $rc){throw 'Phiên hoặc RC'}; git diff --quiet $rc -- supabase; if($LASTEXITCODE){throw 'Nguồn đã đổi'}
$root='C:\Users\ADMIN\AppData\Local\SmartShopAI'; $dest=Join-Path $root 'Recovery13C3'; $src=Join-Path $env:LOCALAPPDATA 'Temp\smartshop-t006-tools\pgsql'; $tools=Join-Path $dest 'pgsql'; $data=Join-Path $dest 'data'; $bin=Join-Path $tools 'bin'; $ctl=Join-Path $bin 'pg_ctl.exe'; $psql=Join-Path $bin 'psql.exe'; $db='smartshop_recovery_13c3'; $dbuser='recovery_admin'; $port=55433; $pin='85A7F78384733F8367C2BFD132D6D23E9558FB0746462E42C376FB9E2E8E38F7'; $me=[Security.Principal.WindowsIdentity]::GetCurrent().User; if($me -ne [Security.Principal.NTAccount]::new($env:COMPUTERNAME,'ADMIN').Translate([Security.Principal.SecurityIdentifier]) -or (Test-Path -LiteralPath $dest)){throw 'Sai tài khoản hoặc đích đã tồn tại'}
function Assert-RcAccess([string]$path){$a=Get-Acl -LiteralPath $path; $rules=@($a.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])); if(((Get-Item -LiteralPath $path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) -or $a.GetOwner([Security.Principal.SecurityIdentifier]) -ne $me -or $rules.Count -ne 1 -or $rules[0].IdentityReference -ne $me -or $rules[0].AccessControlType -ne 'Allow' -or $rules[0].FileSystemRights -ne 'FullControl'){throw 'ACL hoặc liên kết không hợp lệ'}}
function Get-T006Digest([string]$base){$names=[string[]]@(Get-ChildItem -LiteralPath $base -File -Force -Recurse | ForEach-Object {$_.FullName.Substring($base.Length+1).Replace('\','/')}); [Array]::Sort($names,[StringComparer]::Ordinal); $rows=@($names | ForEach-Object {$_+' '+(Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $base $_)).Hash}); [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes(($rows -join "`n"))))}
function Assert-RcKit([string]$path){$items=@(Get-ChildItem -LiteralPath $path -Force -Recurse); if(((Get-Item -LiteralPath $path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) -or @($items | Where-Object {$_.Attributes -band [IO.FileAttributes]::ReparsePoint}).Count -or @($items | Where-Object {!$_.PSIsContainer}).Count -ne 35 -or (Get-T006Digest $path) -cne $pin){throw 'Bộ T006 khác bản đã xác minh'}}
function Assert-RcPort {$s=[Net.Sockets.Socket]::new([Net.Sockets.AddressFamily]::InterNetwork,[Net.Sockets.SocketType]::Stream,[Net.Sockets.ProtocolType]::Tcp); try{$s.ExclusiveAddressUse=$true; $s.Bind([Net.IPEndPoint]::new([Net.IPAddress]::Loopback,55433)); if(!$s.IsBound){throw 'Cổng'}}finally{$s.Dispose()}}
Assert-RcAccess $root; if(!(Get-Acl -LiteralPath $root).AreAccessRulesProtected){throw 'Thư mục cha'}; Assert-RcKit $src; Assert-RcPort; $md=Join-Path $root 'RC-5552e59a4a93\supabase\migrations'; $expected=@(git show ($rc+':docs/plans/SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md') | Where-Object {$_ -cmatch '^[0-9]{14}_[a-z0-9_]+\.sql [0-9A-F]{64}$'} | Select-Object -First 5); if($LASTEXITCODE -or $expected.Count -ne 5){throw 'Manifest #1–5'}; $sqlDir=Join-Path $repo 'supabase\tests\database'; $node=(Get-Command node.exe -CommandType Application).Source
$clock=[Diagnostics.Stopwatch]::StartNew(); [void](New-Item -ItemType Directory -Path $dest); Assert-RcAccess $dest; $a=Get-Acl -LiteralPath $dest; $a.SetAccessRuleProtection($true,$true); Set-Acl -LiteralPath $dest -AclObject $a; Assert-RcAccess $dest; if(!(Get-Acl -LiteralPath $dest).AreAccessRulesProtected){throw 'DACL'}; Copy-Item -LiteralPath $src -Destination $tools -Recurse -Force; Assert-RcKit $tools; Get-ChildItem -LiteralPath $tools -Recurse -Force | ForEach-Object {Assert-RcAccess $_.FullName}
Get-ChildItem Env: | Where-Object {$_.Name -match '^(PG|NODE_|OPENSSL_|SSL_CERT_|ICU_DATA|SUPABASE_|SMARTSHOP_)'} | ForEach-Object {Remove-Item -LiteralPath ('Env:'+$_.Name)}; $env:PATH=$bin+';'+$env:SystemRoot+'\System32;'+$env:SystemRoot; $env:PGSSLMODE='disable'; $env:PGGSSENCMODE='disable'; $env:PGCONNECT_TIMEOUT='4'; $env:PGCLIENTENCODING='UTF8'; $env:PGPASSFILE=Join-Path $dest 'loopback.pgpass'; $pw=Join-Path $dest 'init.pw'; $login=@('-X','-w','-qAt','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p','55433','-U',$dbuser); $started=$false
function Invoke-RcSql([string]$q,[string]$database=$db){$v=@(& $psql @login -d $database -c $q); if($LASTEXITCODE){throw 'Lỗi SQL local'}; $v}
function Assert-RcTrue([string]$q){$value=@(Invoke-RcSql $q); if($value.Count -ne 1 -or $value[0] -cne 't'){throw 'Sai bất biến local'}}
function Assert-RcProcess {$pidFile=Join-Path $data 'postmaster.pid'; $info=Get-Content -LiteralPath $pidFile; if($info[0] -notmatch '^[1-9][0-9]*$' -or [IO.Path]::GetFullPath($info[1]) -ine $data -or $info[3] -ne '55433' -or (Get-Process -Id ([int]$info[0])).Path -ine (Join-Path $bin 'postgres.exe')){throw 'Sai tiến trình, không tác động PID khác'}}
~~~

**Khởi tạo, khởi động, dựng và kiểm, dừng đúng cluster.** Dùng executable tuyệt đối trong bản sao đã kiểm. Chỉ dùng năm tệp LF theo manifest và baseline kiểm thử hiện hữu. Không chạy script hồi quy 11C hay lệnh 13D.

~~~powershell
$init={ $secret=[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32)); try{[IO.File]::WriteAllText($pw,$secret+[Environment]::NewLine,[Text.Encoding]::ASCII); Assert-RcAccess $pw; & (Join-Path $bin 'initdb.exe') -D $data -L (Join-Path $tools 'share') -U $dbuser -E UTF8 --locale=C -A scram-sha-256 "--pwfile=$pw"; if($LASTEXITCODE){throw 'initdb'}; [IO.File]::WriteAllLines($env:PGPASSFILE,[string[]]@("127.0.0.1:55433:postgres:recovery_admin:$secret","127.0.0.1:55433:smartshop_recovery_13c3:recovery_admin:$secret"),[Text.Encoding]::ASCII); Assert-RcAccess $env:PGPASSFILE}finally{$secret=$null; if(Test-Path -LiteralPath $pw){Remove-Item -LiteralPath $pw -Force}}; $hba=Join-Path $data 'pg_hba.conf'; Set-Content -LiteralPath $hba -Encoding ascii -Value 'host postgres,smartshop_recovery_13c3 recovery_admin 127.0.0.1/32 scram-sha-256'; Assert-RcAccess $hba }
$start={ Assert-RcPort; Assert-RcKit $tools; & $ctl -D $data -l (Join-Path $dest 'local.log') -o '-h 127.0.0.1 -p 55433 -c password_encryption=scram-sha-256 -c log_statement=none -c log_min_error_statement=panic' -t 60 -w start; if($LASTEXITCODE){throw 'Khởi động local'}; $started=$true; Assert-RcProcess; $serverOK=Invoke-RcSql "SELECT current_database()='postgres' AND current_user='recovery_admin' AND inet_server_addr()='127.0.0.1' AND inet_server_port()=55433 AND current_setting('server_version_num')::int=170012 AND current_setting('listen_addresses')='127.0.0.1' AND current_setting('password_encryption')='scram-sha-256' AND (SELECT count(*)=1 AND bool_and(error IS NULL AND auth_method='scram-sha-256' AND address='127.0.0.1') FROM pg_hba_file_rules)" 'postgres'; if($serverOK -cne 't'){throw 'Sai đích hoặc SCRAM'}; Invoke-RcSql 'CREATE DATABASE smartshop_recovery_13c3 TEMPLATE template0' 'postgres'; Assert-RcTrue "SELECT current_database()='smartshop_recovery_13c3' AND inet_server_port()=55433 AND NOT EXISTS (SELECT FROM pg_namespace WHERE nspname IN ('app','auth'))" }
$build={ Assert-RcProcess; Invoke-RcSql 'BEGIN; REVOKE ALL ON DATABASE smartshop_recovery_13c3 FROM PUBLIC; CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE authenticator NOLOGIN; CREATE ROLE service_role NOLOGIN; CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY,email text UNIQUE NOT NULL); COMMIT'; $applied=@(); foreach($row in $expected){$name,$hash=$row.Split(' '); $file=Join-Path $md $name; if((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -cne $hash){throw 'Sai migration'}; & $psql @login -d $db -1 -f $file; if($LASTEXITCODE){throw $name}; $applied+=$name.Split('_')[0]}; if(($applied -join ',') -cne '20261128180238,20261129150817,20261129152232,20261129153024,20261129153925'){throw 'Sai baseline'}; $applied | Set-Content -LiteralPath (Join-Path $dest 'local-versions.txt') -Encoding ascii }
$seed={ Assert-RcProcess; $names=@('admin','buyer_a','buyer_b','seller_a','seller_b'); $ids=[ordered]@{}; $values=foreach($name in $names){$id=[guid]::NewGuid().ToString('D'); $ids[$name]=$id; "('$id'::uuid,'t010-"+$name.Replace('_','-')+"@example.test')"}; Invoke-RcSql ('INSERT INTO auth.users(id,email) VALUES '+($values -join ',')); $info=(Invoke-RcSql 'SELECT oid,system_identifier FROM pg_database CROSS JOIN pg_control_system() WHERE datname=current_database()').Split('|'); $manifest=Join-Path $dest 'local-target.json'; $fixture=Join-Path $dest 'local-fixture.json'; $ids | ConvertTo-Json -Compress | Set-Content -LiteralPath $fixture -Encoding utf8NoBOM; [ordered]@{mode='local';database=$db;databaseOid=[long]$info[0];role=$dbuser;port=55433;systemIdentifier=[string]$info[1]} | ConvertTo-Json -Compress | Set-Content -LiteralPath $manifest -Encoding utf8NoBOM; $mh=(Get-FileHash -LiteralPath $manifest -Algorithm SHA256).Hash.ToLowerInvariant(); & $node (Join-Path $repo 'supabase\tests\fixtures\bootstrap.ts') $psql $manifest $mh $fixture; if($LASTEXITCODE){throw 'T010 local'} }
$verify={ Assert-RcProcess; $inv=@(& $psql @login -d $db -f (Join-Path $sqlDir 'schema_test.sql')); if($LASTEXITCODE -or ($inv -join '|') -cne 'PASS|16|16|0|[]'){throw 'T005'}; & $psql @login -d $db -f (Join-Path $sqlDir 'foundation_roles_test.sql'); if($LASTEXITCODE){throw 'T004'}; Assert-RcTrue "SELECT count(*) FILTER(WHERE relkind IN ('r','p'))=16 AND bool_and(relowner='app_owner'::regrole) AND bool_and(relrowsecurity) FILTER(WHERE relkind IN ('r','p')) AND NOT EXISTS(SELECT FROM pg_policy WHERE polrelid IN (SELECT oid FROM pg_class WHERE relnamespace='app'::regnamespace)) FROM pg_class WHERE relnamespace='app'::regnamespace AND relkind IN ('r','p','i','I')"; Assert-RcTrue "SELECT NOT EXISTS(SELECT FROM pg_class c CROSS JOIN pg_roles r WHERE c.relnamespace='app'::regnamespace AND c.relkind='r' AND r.rolname IN ('anon','authenticated','authenticator','service_role','app_writer','app_runtime') AND (has_table_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))) AND NOT EXISTS(SELECT FROM pg_constraint WHERE connamespace='app'::regnamespace AND NOT convalidated)"; $shop=Invoke-RcSql "SELECT s.id FROM app.shops s JOIN auth.users u ON u.id=s.owner_id WHERE u.email='t010-seller-a@example.test' AND s.name='T010 Shop A'"; $shop=[guid]::ParseExact($shop,'D'); & $psql @login -d $db -c "SET smartshop_test.synthetic_shop_id='$shop'" -f (Join-Path $sqlDir 'schema_constraints_test.sql'); if($LASTEXITCODE){throw 'FK/CHECK/UNIQUE'} }
$relations={ Assert-RcTrue "SELECT (SELECT count(*) FROM auth.users)=5 AND (SELECT count(*) FROM app.profiles)=5 AND (SELECT count(*) FROM app.user_roles)=7 AND (SELECT count(*) FROM app.shops)=2 AND (SELECT count(*) FROM app.seller_applications)=2 AND (SELECT count(*) FROM app.audit_logs)=2 AND (SELECT count(*) FROM auth.users u JOIN app.profiles p ON p.id=u.id JOIN app.user_roles r ON r.user_id=p.id WHERE (u.email='t010-admin@example.test' AND r.role='admin') OR (u.email IN ('t010-buyer-a@example.test','t010-buyer-b@example.test') AND r.role='customer') OR (u.email IN ('t010-seller-a@example.test','t010-seller-b@example.test') AND r.role IN ('customer','seller')))=7"; Assert-RcTrue "SELECT count(DISTINCT s.owner_id)=2 FROM app.shops s JOIN auth.users u ON u.id=s.owner_id JOIN app.seller_applications x ON x.customer_id=u.id JOIN app.audit_logs a ON a.target_id=x.id AND a.actor_id=x.reviewed_by JOIN auth.users ad ON ad.id=a.actor_id WHERE (u.email,s.name) IN (('t010-seller-a@example.test','T010 Shop A'),('t010-seller-b@example.test','T010 Shop B')) AND ad.email='t010-admin@example.test' AND x.status='approved' AND a.action='approve_seller' AND a.target_type='seller_application'"; foreach($table in 'addresses','carts','cart_items','categories','checkout_requests','orders','order_items','products','product_images','videos','video_products'){Assert-RcTrue "SELECT NOT EXISTS(SELECT FROM app.$table)"}; 'PASS local #1–5, T004/T005, 16/16, 5/7/2/2/2'; $clock.Elapsed.TotalSeconds }
$stop={ if(Test-Path -LiteralPath (Join-Path $data 'postmaster.pid')){Assert-RcProcess; & $ctl -D $data -m fast -w -t 60 stop; if($LASTEXITCODE){throw 'Không dừng được cluster local'}}elseif($started){throw 'Thiếu PID, cần xác minh thủ công'}; Assert-RcPort; if(Test-Path -LiteralPath $env:PGPASSFILE){Remove-Item -LiteralPath $env:PGPASSFILE -Force}; $clock.Stop(); $clock.Elapsed.TotalSeconds }
try { . $init; . $start; . $build; . $seed; . $verify; . $relations } finally { . $stop }
~~~

<a id="sprint-13c6-execution"></a>

### Kết quả chạy 13C.6 · FIX tại bước gọi Node, G2 BLOCKED

Lead duyệt đúng 20 dòng trước khi chạy. Giữ nguyên các lệnh đã dùng ở trên. Kiểm SHA-256 toàn tệp BACKEND-STATE.md trước lượt chạy là `E1449A634EB73CB8385258F77DBC344B4B53D8F338BC26E9E1F583484ED26181`. Đã kiểm lại RC, mã nguồn supabase, đích chưa có, cổng độc quyền, ACL và hash bộ 35 tệp trước khi chạy. Đích Recovery13C3 chỉ ADMIN, tắt kế thừa, một ACE. Không kết nối Hosted.

| Bước | Kết quả thực tế |
| --- | --- |
| T006, initdb, pg_ctl start | Hash khớp. initdb và start exit 0, kiểm PID, đường dẫn, PostgreSQL 17.12, 127.0.0.1:55433, SCRAM đạt |
| DB và migration | Tạo smartshop_recovery_13c3, role API giả và auth.users tối thiểu. psql exit 0 cho cả 5 giao dịch. local-versions.txt ghi 20261128180238, 20261129150817, 20261129152232, 20261129153024, 20261129153925. Đây là biên bản local, không phải journal Supabase |
| Auth giả | INSERT bằng psql exit 0. Kiểm file ánh xạ sau dừng có 5 bí danh và 5 UUID mới phân biệt. Chưa kiểm lại số dòng bằng truy vấn nghiệm thu |
| T010 seed | Không khởi chạy được Node, không có exit code của Node. Dòng 16 trong 20 lệnh lỗi khi gọi bootstrap.ts. Get-Command ở dòng 7 trả cả Node máy 24.14.1 và runtime Codex 24.24.0, toán tử gọi coi hai đường dẫn là một tên lệnh |
| Kiểm tra | T004, T005, 16 bảng, ownership, RLS, policy, FK/CHECK/UNIQUE, 5/7/2/2/2, quan hệ và 11 bảng trống chưa được xác minh. Không suy PASS từ migration |
| Dừng và dọn | finally dừng đúng cluster, pg_ctl stop exit 0. Hậu kiểm riêng exit 0, 0 tiến trình tại đích, không còn postmaster.pid, bind độc quyền và nhả lại 55433 thành công. Không còn init.pw hoặc loopback.pgpass. Đã xóa biến mật khẩu và biến đường dẫn passfile trong phiên riêng, phiên đã thoát |

**Exit toàn lượt 1.** Đồng hồ từ lúc chuẩn bị thư mục đến dừng và dọn là 47,8167388 giây, cả phần kiểm tra đầu vào và bao lệnh 50,076877 giây. Không phải thời gian khôi phục thành công hay RTO. Không xóa Recovery13C3, không sửa cluster, không thử lại. G1 giữ nguyên, G2 chưa đạt, G3–G11 chưa nghiệm thu. T011 Hosted NOT VERIFIED.

**Đề nghị 13C.6.1, chưa được duyệt.** Giữ nguyên đích cũ. Lượt chạy lại toàn bộ 20 dòng phải được Lead duyệt riêng, chỉ đổi tên thư mục con thành `Recovery13C3-Retry1` chưa tồn tại và thay phép gán Node ở dòng 7 bằng lệnh dưới đây. Không dùng lại credential cũ. Giữ nguyên các kiểm tra đích, ACL, hash, SCRAM, loopback, 5 migration, seed, T004/T005, quan hệ, shutdown và dọn credential. Không nới quyền.

~~~powershell
$node='D:\ADMIN\App\nodejs\node.exe'; if((Get-FileHash -LiteralPath $node -Algorithm SHA256).Hash -cne '58E74BF02FC5BBACC41DCB8BEF089961CD5BDDD37830B87784E4FC624D145D1F' -or (& $node --version) -cne 'v24.14.1'){throw 'Sai Node đã ghim'}
~~~

### Tiêu chí ký nhận sau khi chạy

Lưu mã thoát và thời gian thực từ đầu chuẩn bị đến kiểm xong và dừng xong. Kiểm đúng PID và loopback, SCRAM, thu hồi tệp mật khẩu tạm, cổng đã nhả. Đòi hỏi 5 version đúng thứ tự đã commit riêng từng file, T004 qua, T005 PASS 16/16 với 0 lỗi, chủ schema/bảng/index app_owner, 16 bảng RLS, 0 policy nền, không quyền bảng trực tiếp ngoài dự kiến, FK/CHECK/UNIQUE bị từ chối đúng và rollback. Kiểm 5 Auth giả, profiles/roles/shops/approved/audit 5/7/2/2/2, đúng hai chủ shop, admin, quan hệ duyệt và 11 bảng khác trống. Chỉ ghi kết quả đã lọc. Nếu bất kỳ bước nào lỗi, chưa nghiệm thu G2.

Năm UUID được tạo mới tại chỗ theo bí danh admin, buyer_a, buyer_b, seller_a, seller_b. Không đọc hoặc tái sử dụng UUID Auth Hosted. Shop, audit, thời gian có thể khác. So quan hệ theo bí danh, không đòi fingerprint Hosted trùng local. Bản giả auth.users chỉ có id và email thử nghiệm. Không thử đăng nhập Supabase, phiên, JWT, Storage, secrets, dịch vụ quản lý hoặc PITR. Danh sách local-versions.txt là biên bản lệnh thành công, không phải journal Supabase. Đăng nhập quản trị local chỉ dùng để dựng nền, không chứng minh quyền executor Hosted.

### Cổng 13D vẫn cần phê duyệt riêng

Giữ nguyên [tám dòng 13D của 13C.5](#sprint-13c5). Trước G3 cần kiểm lại G1 và A2 trong cửa sổ đóng ghi được duyệt, xác nhận đích, Data API, Q5 Hosted #15 và executor. Phải có SET và khả năng kế thừa app_owner, CREATEROLE, INSERT journal, quản trị membership app_writer, quyền quản trị role mới app_catalog_reader và app_role_reader chưa tồn tại. Đặc biệt phải có căn cứ về khả năng cấp lại app_writer sau REVOKE #11–14, không suy từ ADMIN OPTION trước #6. Chưa đủ căn cứ thì chặn, không tự cấp quyền. Các dòng trong 13C.5 theo thứ tự kiểm SHA/CLI, manifest, journal, quyền, migration up rồi ba dòng hậu kiểm. Không tự gộp quyền kiểm với quyền chạy migration. Chạy A2 đã ghim trong phiên Hosted riêng, không tái sử dụng biến local. So 42 chữ ký, 15 cột và các helper với danh sách Q5, không chạy nguyên tệp fixture. Giữ mở các cổng G4–G11.

<a id="restore-13d"></a>

### SESSION RESTORE PROMPT · Sprint 13D · G2 đã nghiệm thu

~~~text
# SESSION RESTORE — SMARTSHOP AI — SPRINT 13D

Bạn là tác nhân backend duy nhất. Tiếp tục tại C:\Users\ADMIN\Documents\smartshop-ai-video-api, repo CongHien05/smartshop-ai, nhánh feat/fullstack-integration, RC 5552e59a4a937aca316a704c9bf7c6a53dd16147. Kiểm tra HEAD, upstream và trạng thái. Giữ hai tệp chưa stage docs/plans/AGENT-HANDOFF.md và docs/plans/BACKEND-STATE.md. Dừng khi có sai lệch ngoài dự kiến. Không tạo workspace, clone, branch hay worktree. Không ghi Git, không sửa hoặc hợp nhất PR nháp #22.

Đọc AGENTS.md nếu áp dụng, .specify/memory/constitution.md, hai checkpoint 13C.6.1 và 13C.5, docs/plans/SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md, docs/testing/backend-foundation-t010-hosted-readiness.md, docs/testing/backend-foundation-recovery.md, supabase/tests/database/restore.md, SRS v1.1, kiến trúc, DB và API v1.0. Theo Spec Kit hiện hữu, đối chiếu specs/001-backend-foundation (T010/T011/T016), 003-identity-gateway và specs/006-video-ai/contracts/q5-review.md. Dùng tiếng Việt, lệnh PowerShell từng dòng, chỉ báo bằng chứng đã lọc. Không lộ credential, dữ liệu cá nhân hay UUID thật.

13C hoàn tất chuẩn bị. G1 ACCEPT, gói LF 15/15, 204018 byte tại %LOCALAPPDATA%\SmartShopAI\RC-5552e59a4a93\supabase\migrations. CLI 3.4.0 SHA-256 8A8C5C9F630881AC2DC943236E3AA905D7336BD0E4ED3A978BAD08D3DEF8C7AA. Không đóng gói lại hoặc dùng SQL CRLF. Giữ B1/C1/D1, 38 handler, Q3 Redis và Q4/T019 Gemini 32/32. Không chạy lại các lượt đã đạt.

G2 ACCEPT theo ngoại lệ Test-only, đúng một đợt #6–15 trên smartshop-ai-migration-test, ref fflaqgakytndxbmrhlkt, chỉ fixture giả tái tạo được. 13C.6.1 Retry1 PostgreSQL 17.12 local đạt 5/5, T004/T005, 16/16 bảng và RLS, ACL, quan hệ 5/7/2/2/2, 11 bảng trống, exit 0, 51,513018 giây gồm dừng và dọn. UUID local mới, local-versions.txt không phải journal Supabase. Giữ nguyên hai thư mục recovery đã dừng. T011 Hosted NOT VERIFIED. Không có bằng chứng backup đầy đủ, PITR hay phục hồi Cloud. Ngoại lệ không áp dụng cho dữ liệu thật, Development, Production hoặc đợt sau. Không dùng dữ liệu hay credential local trên Hosted.

Cổng kế tiếp là G3. Prompt này không cấp quyền. Xin Lead duyệt rõ preflight cuối, kiểm quyền executor, Q5 Hosted #15, migration #6–15 và hậu kiểm chỉ đọc. Xác nhận cửa sổ đóng ghi ứng dụng và Auth, chỉ một executor, không migration đồng thời. Chưa đủ quyền thì dừng trước kết nối. Chỉ dùng Test trên, trong phiên ADMIN mới, không dùng lại biến local.

Sau duyệt, dùng git show đọc dòng 18–27 của docs/plans/BACKEND-STATE.md tại RC đã ghim, không lấy theo số dòng bản làm việc. Chạy A2 chỉ đọc với thư mục T010 bảo vệ đúng ref, TLS verify-full, giữ các biến trong phiên. Kiểm journal đúng #1–5, app_owner, T005 16/16, RLS 16/16, 0 policy, 6 ACL, Auth 5, profiles/roles/shops/approved/audit 5/7/2/2/2, các bảng khác và Storage trống, app ngoài Data API. Fingerprint e13a87e2707312117c1e322795806cbaa311a2d46365e6242dce695d50a89e4a. Nếu lệch dữ liệu, TLS, đích hay quyền, dừng và báo Lead.

Dùng tám dòng trong mục Sprint 13D của checkpoint 13C.5 ở bản làm việc. Bốn dòng đầu kiểm RC, CLI, 15 hash, journal và quyền. Xác nhận SET/USAGE app_owner, CREATEROLE, INSERT journal, ADMIN OPTION app_writer, hai role app_catalog_reader và app_role_reader chưa tồn tại, quyền quản trị sau khi tạo và khả năng cấp lại app_writer sau REVOKE #11–14. Nếu chưa có căn cứ thì dừng. Không tự cấp quyền.

Chỉ khi mọi điều kiện và phê duyệt đạt mới chạy dòng 5, dùng & $cli --workdir $root migration up "--remote=$target" với $root là thư mục RC chứa supabase. Chỉ xác nhận đúng #6–15, không Vault, seed, --include-all, repair hoặc reset. Không giả định nguyên tử trên cả đợt. Khi lỗi giữ đóng ghi, kiểm journal và catalog trong quyền đã duyệt, ghi SQLSTATE và version cuối, dừng. Không tự retry, down hay restore đè. Nếu cần tái tạo, xin duyệt riêng đích trống và quy trình T010.

Chạy ba dòng hậu kiểm cuối và đối chiếu Q5 theo catalog chỉ đọc. Yêu cầu journal 15/15, bảng/RLS/owner 16/16/16, đúng 42 chữ ký EXECUTE, 15 cột SELECT, barrier 15/0, direct DML 0, runtime không đặc quyền hay membership, helper nội bộ không lộ, trigger moderation và video bật, fixture nguyên vẹn. Không chạy nguyên supabase/tests/database/video_ai_q5_acl_test.sql trên Hosted. Ghi bằng chứng, cập nhật checkpoint và dừng trước G4.

G4 runtime/TLS/secrets, G5 bucket, G6 Edge và relay, G7 catalogue, G8 smoke, G9 Storage thật, G10 Web/Mobile, G11 T023 đều chưa nghiệm thu. D3 đã duyệt Seller A, Shop A, Dụng cụ học tập, Sổ tay thử nghiệm, 25000 VND, tồn 10 và ba UUID đã ghim. G7 còn thiếu ảnh có quyền sử dụng, hash, đường dẫn private và phê duyệt ghi riêng. Không triển khai Edge, ghi Storage, seed, gọi Redis/Gemini, cài đặt, sửa frontend hoặc triển khai ML trong G3.

Giữ P0 gợi ý sản phẩm. B phụ trách dữ liệu tái lập, huấn luyện thực, popularity baseline, TF-IDF cosine, SVD, hybrid, đánh giá độc lập, so sánh, lưu mô hình và kết quả đo, tích hợp backend và Research Lab Web/Mobile. Tận dụng FairFeed, IntentPilot và giao diện hiện hữu. A tiếp tục UI/UX. Không dùng một sản phẩm smoke để huấn luyện. Xếp hạng video cá nhân và gói theo ngân sách có điều kiện. Không huấn luyện hay tinh chỉnh LLM. Sprint 14 tích hợp, 15 huấn luyện và đánh giá, 16 tích hợp gợi ý và E2E, 17 xét phát hành và PR #22. Hạn mục tiêu 21/12/2026.
~~~


<a id="sprint-13c5"></a>

## Sprint 13C.5 · A2 chỉ đọc và D2 đạt, G2 chưa đóng, Hosted NO-GO

**19/12/2026 · Test duy nhất** smartshop-ai-migration-test, ref `fflaqgakytndxbmrhlkt`. Trước kiểm tra, nhánh feat/fullstack-integration sạch, HEAD, upstream và GitHub cùng SHA `5552e59a4a937aca316a704c9bf7c6a53dd16147`. Chỉ cập nhật hai checkpoint sau khi đóng gói. Không stage hoặc commit. Lệnh dòng 18–27 và 37–38 phải tra theo [bản 13C.4 cố định](https://github.com/CongHien05/smartshop-ai/blob/5552e59a4a937aca316a704c9bf7c6a53dd16147/docs/plans/BACKEND-STATE.md#L18-L38).

**A2 · PASS trong phạm vi được đọc.** Lần đầu chọn thư mục cha T010 thiếu CA nên dừng trước kết nối. Chọn đúng thư mục con của Test chứa đủ ba tệp bảo vệ. Giữ nguyên lệnh và điều kiện kiểm. Lần kết nối đầu đối chiếu hash đạt nhưng trình phân trang cat không hiển thị báo cáo cuối. Chạy lại cùng khối chỉ đọc với đầu ra thu trong bộ nhớ, exit 0. Không lưu bản ghi Auth.

- CA đúng hash, passfile và ánh xạ qua kiểm ACL, direct endpoint đúng ref, TLS verify-full, DB/login/role postgres, read-only on, SSL true. Journal PASS đúng #1–5. T005 PASS 16/16, 0 lỗi. app_owner, 16 bảng, RLS 16, 0 sai owner bảng/index, 0 policy. Executor SET/USAGE owner và INSERT journal đạt, app_owner không INSERT journal.
- Sáu ACL anon, authenticated, authenticator, service_role, app_runtime, app_writer đều PASS. Không grant PUBLIC trên schema, 0 grant mặc định ngoài owner cho hàm, sequence và bảng.
- Auth xác nhận 5/5 đúng ánh xạ, profiles 5, user_roles 7, shops 2, hồ sơ seller 2/2 approved và quan hệ chủ shop đúng, audit 2. Categories, products, chín bảng nghiệp vụ còn lại và storage.objects đều 0, không thấy bảng bất thường trong public theo bộ lọc A2. Hash T010 khớp `e13a87e2707312117c1e322795806cbaa311a2d46365e6242dce695d50a89e4a`. Không phát hiện dữ liệu ngoài fixture trong phạm vi truy vấn. Chưa xác nhận cấu hình Dashboard, mọi schema ngoài phạm vi hoặc cửa sổ đóng ghi cuối.

**G2 · BLOCKED.** Ngoại lệ một đợt vẫn có hiệu lực có điều kiện. T006 còn bộ công cụ và mẫu khởi tạo, cổng 55433 không có listener, Recovery13C3 chưa tồn tại. Chưa có đích hoạt động được xác nhận độc lập. Bằng chứng cũ ghi đủ hai slot, không có quyền kiểm kê project khác. Đề nghị Lead xác nhận một ref Dev/Test cách ly có sẵn khác nguồn và dự án tích hợp, thuộc quyền quản lý, không dữ liệu cần giữ, PG tương thích, có quyền dựng #1–5 và Auth giả, rồi duyệt kiểm tra chỉ đọc riêng trước khi nghiệm thu phương án dựng lại. Không tự tạo, pause hoặc reset. T011 Hosted NOT VERIFIED.

**D2/G1 · PASS cho gói migration.** Đã xuất trực tiếp blob Git vào `%LOCALAPPDATA%\SmartShopAI\RC-5552e59a4a93\supabase\migrations`. Kiểm lại trên đĩa 15/15 đúng tên, thứ tự, UTF-8, LF không CR, SHA-256 trùng manifest, 204018 byte. Không kèm cấu hình, seed, liên kết hoặc tệp khác. CLI Windows x64 3.4.0 đúng SHA-256 `8A8C5C9F630881AC2DC943236E3AA905D7336BD0E4ED3A978BAD08D3DEF8C7AA`. Theo trợ giúp và mã [migration up](https://github.com/supabase/cli/blob/v3.4.0/apps/cli/src/commands/migration/up/up.handler.ts), [đọc config](https://github.com/supabase/cli/blob/v3.4.0/apps/cli/src/command-internal/db-config.read.ts) và [đọc SQL](https://github.com/supabase/cli/blob/v3.4.0/apps/cli/src/command-internal/migration-apply.ts), chỉ định --workdir ở thư mục RC ngay trên supabase. CLI dùng mặc định nếu thiếu config, đọc trực tiếp tệp và tách câu lệnh, không qua checkout chuyển CRLF. Đây là kiểm tra tĩnh, chưa chạy executor trên Test. Không dùng gói này để triển khai Edge.

### Sprint 13D · Dự thảo lệnh chưa được phép chạy

Điều kiện trước khi chạy bất kỳ lệnh nào dưới đây: Lead nghiệm thu G2, duyệt đúng executor, Q5 Hosted và #6–15. Xác nhận đúng ref, app ngoài Data API, chỉ một executor, dừng ghi kể cả Auth và không có migration khác. Trong phiên ADMIN sạch chạy lại A2 theo bản ghim, không đóng phiên, phải đạt mọi kiểm tra. Giữ biến của A2. Chạy từng dòng, dừng khi lỗi. Bốn dòng đầu chỉ kiểm tra. Quyền ADMIN OPTION hiện tại không chứng minh khả năng cấp lại membership sau REVOKE ở #11, cần xác nhận trước khi ghi. Không tự cấp quyền.

~~~powershell
$ErrorActionPreference='Stop'; $rc='5552e59a4a937aca316a704c9bf7c6a53dd16147'; $root=Join-Path $env:LOCALAPPDATA 'SmartShopAI\RC-5552e59a4a93'; $md=Join-Path $root 'supabase\migrations'; $cli=Join-Path $env:LOCALAPPDATA 'npm-cache\_npx\451c0091d66c5e16\node_modules\@supabase\cli-windows-x64\bin\supabase.exe'; $env:DO_NOT_TRACK='1'; $env:SUPABASE_TELEMETRY_DISABLED='1'; $env:SUPABASE_DISABLE_TELEMETRY='1'; if((git rev-parse HEAD) -cne $rc -or $server -cne 'db.fflaqgakytndxbmrhlkt.supabase.co' -or $env:PGSSLMODE -cne 'verify-full' -or !$env:PGPASSFILE -or $env:PGPASSFILE -cne $pass -or (Get-FileHash -LiteralPath $ca).Hash -ne '700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7' -or (Get-FileHash -LiteralPath $cli).Hash -cne '8A8C5C9F630881AC2DC943236E3AA905D7336BD0E4ED3A978BAD08D3DEF8C7AA' -or (& $cli --version) -cne '3.4.0'){throw 'RC/CLI/TLS'}
$rows=@(git show ($rc+':docs/plans/SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md') | Where-Object {$_ -cmatch '^[0-9]{14}_[a-z0-9_]+\.sql [0-9A-F]{64}$'}); $files=@(Get-ChildItem -LiteralPath $md -Force -File | Sort-Object Name); $actual=@($files | ForEach-Object {$_.Name+' '+(Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash}); if($rows.Count -ne 15 -or ($rows -join '|') -cne ($actual -join '|') -or @(Get-ChildItem -LiteralPath $root -Recurse -Force).Count -ne 17){throw 'G1'}
function Read-SmartShop13D([string]$query){$result=@(& $psql @db -c "BEGIN READ ONLY; SET LOCAL statement_timeout='15s'; $query; ROLLBACK;"); if($LASTEXITCODE){throw 'Lỗi đọc SQL'}; $result}; function Assert-SmartShopJournal([int]$n){ $seen=@(Read-SmartShop13D 'SELECT version FROM supabase_migrations.schema_migrations ORDER BY version'); if(($seen -join ',') -cne (($files[0..($n-1)] | ForEach-Object {$_.Name.Split('_')[0]}) -join ',')){throw 'Journal'} }; Assert-SmartShopJournal 5
$rights=Read-SmartShop13D "SELECT pg_has_role(current_user,'app_owner','SET') AND rolcreaterole AND EXISTS (SELECT FROM pg_auth_members WHERE member=r.oid AND roleid='app_writer'::regrole AND admin_option) AND has_table_privilege(current_user,'supabase_migrations.schema_migrations','INSERT') AND to_regrole('app_catalog_reader') IS NULL AND to_regrole('app_role_reader') IS NULL AND NOT EXISTS (SELECT FROM pg_proc WHERE pronamespace='app'::regnamespace) FROM pg_roles r WHERE rolname=current_user"; if(@($rights).Count -ne 1 -or $rights -cne 't'){throw 'Quyền executor hoặc baseline #6'}
if((Read-Host 'Sau khi có duyệt riêng G2, G3, Q5 và đã đóng ghi, nhập mã duyệt') -cne 'TEST-6-15'){throw 'Chưa xác nhận'}; Assert-SmartShopJournal 5; $target='postgresql://postgres@db.fflaqgakytndxbmrhlkt.supabase.co:5432/postgres?sslmode=verify-full&sslrootcert='+[uri]::EscapeDataString($ca.Replace('\','/')); $ro=$env:PGOPTIONS; try {Remove-Item Env:PGOPTIONS -ErrorAction Stop; & $cli --workdir $root migration up "--remote=$target"; if($LASTEXITCODE){throw 'Dừng G3'}} finally {$env:PGOPTIONS=$ro}
Assert-SmartShopJournal 15; Read-SmartShop13D "SELECT count(*),count(*) FILTER (WHERE relrowsecurity),count(*) FILTER (WHERE relowner='app_owner'::regrole) FROM pg_class WHERE relnamespace='app'::regnamespace AND relkind='r'"; Read-SmartShop13D "SELECT oid::regprocedure FROM pg_proc WHERE pronamespace='app'::regnamespace AND has_function_privilege('app_runtime',oid,'EXECUTE') ORDER BY 1"; Read-SmartShop13D "SELECT count(*) FILTER (WHERE 'app_runtime'::regrole=ANY(polroles)),count(*) FILTER (WHERE 'app_writer'::regrole=ANY(polroles)) FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid WHERE c.relnamespace='app'::regnamespace AND polname='t013_pending_verified_context'"
Read-SmartShop13D "SELECT c.relname,a.attname FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid WHERE c.relnamespace='app'::regnamespace AND a.attnum>0 AND NOT a.attisdropped AND has_column_privilege('app_runtime',c.oid,a.attnum,'SELECT') ORDER BY 1,2"; Read-SmartShop13D "SELECT count(*) FROM pg_class WHERE relnamespace='app'::regnamespace AND relkind='r' AND (has_table_privilege('app_runtime',oid,'INSERT,UPDATE,DELETE,TRUNCATE') OR has_any_column_privilege('app_runtime',oid,'INSERT,UPDATE'))"; Read-SmartShop13D "SELECT rolname,rolsuper,rolbypassrls,rolcreaterole,rolcreatedb,rolreplication,EXISTS (SELECT FROM pg_auth_members WHERE member=r.oid) FROM pg_roles r WHERE rolname='app_runtime'"; Read-SmartShop13D "SELECT tgname,tgenabled FROM pg_trigger WHERE tgrelid IN ('app.products'::regclass,'app.videos'::regclass) AND NOT tgisinternal ORDER BY 1"
$after=($doc[392..395]+@($auth,$empty)+$doc[396..411]) -join ' '; $summary=@($after | & $psql @db -f - 2>$null); if($LASTEXITCODE -or ($summary -join '/') -cne 't/t/0|0|5|7|2|2|2|e13a87e2707312117c1e322795806cbaa311a2d46365e6242dce695d50a89e4a'){throw 'Sai fixture sau G3'}
~~~

Chỉ xác nhận prompt CLI liệt kê đúng #6–15 trên Test, không seed, Vault, sửa journal hay --include-all. G3 không nguyên tử trên cả 10 file. Dừng khi lệch đích, TLS, quyền, version, hash, prompt, timeout hoặc lỗi SQL. Giữ đóng ghi, kiểm journal và catalog chỉ đọc, ghi SQLSTATE đã lọc. Không retry, down, repair hoặc restore đè. Nếu cần dựng lại, xin duyệt đích trống, tái lập #1–5 và fixture theo T010, kiểm ánh xạ UUID, FK, ACL, RLS và quan hệ trước khi quyết định chuyển đích.

Sau G3 yêu cầu journal 15/15, bảng/RLS/owner 16/16/16, đối chiếu đúng danh sách 42 chữ ký EXECUTE, 15 cột SELECT, barrier 15/0, DML 0, app_runtime không đặc quyền hoặc membership, trigger moderation và video bật, helper nội bộ không lộ, dữ liệu T010 nguyên vẹn. Đối chiếu [Q5](../../supabase/tests/database/video_ai_q5_acl_test.sql) theo chữ ký và cột, không chạy nguyên script fixture. Không mở traffic chỉ vì CLI exit 0.

### D3/G7 · Metadata đã duyệt, thiếu ảnh

Seller A và T010 Shop A hiện hữu. Dụng cụ học tập, slug `t010-dung-cu-hoc-tap`, Sổ tay thử nghiệm, 25000 VND, tồn 10. ID danh mục, sản phẩm, ảnh lần lượt `13c10000-0000-4000-8000-000000000001`, `13c10000-0000-4000-8000-000000000002`, `13c10000-0000-4000-8000-000000000003`. Chờ duyệt nguồn ảnh, bằng chứng quyền, hash, MIME, kích thước, UUID object và đường dẫn private. Không dùng bộ này huấn luyện.

1. Sau G6 và duyệt riêng, đối chiếu lại ánh xạ seller_a, quyền seller, trạng thái approved, đúng một shop và chủ sở hữu, journal 15, fingerprint ban đầu. Kiểm ID, slug, path, vị trí 0 và object. Chỉ tái sử dụng nếu khớp toàn bộ manifest, không ghi lại. Lệch một phần thì dừng.
2. Duyệt riêng ghi object qua luồng Storage được phép, không ghi đè. Phải xác minh byte ảnh và quyền trước khi công khai. Duyệt hash SQL G7 và executor hiện hữu, không nâng quyền hoặc tắt trigger/RLS. Trong một giao dịch kiểm lại điều kiện và xung đột, thêm danh mục active, sản phẩm draft, ảnh rồi chuyển active theo hợp đồng. Dừng nếu luồng được phép không hỗ trợ ID cố định. Rollback nếu số dòng không tăng 1/1/1 hoặc thay đổi identity, shop, seller, audit.
3. Sau commit, Guest phải thấy đúng sản phẩm, giá, còn hàng và ảnh hợp lệ. Khi gỡ, xin duyệt riêng, so manifest và tham chiếu, chỉ gỡ dữ liệu do lần chạy tạo theo thứ tự ảnh, sản phẩm, danh mục trong giao dịch rồi đúng object không còn tham chiếu. Nếu rollback kiểm object mồ côi và xin phép dọn riêng.

**G1–G11.** G1 đạt cho gói đã ghim. G2 chờ đích và nghiệm thu. G3 chờ G2, executor, đóng ghi và Q5. G4 chờ role/TLS/secrets, G5 bucket, G6 Edge và relay, G7 ảnh và seed, G8 smoke, G9 Storage thật, G10 Web/Mobile, G11 T023 đều chưa nghiệm thu. Giữ P0 gợi ý và lộ trình 13C–17.


<a id="sprint-13c4"></a>

## Sprint 13C.4 · Ngoại lệ có điều kiện đã duyệt, Hosted NO-GO

Project Lead và nhóm duyệt thay điều kiện snapshot bảo vệ, bản thứ hai, retention, diễn tập snapshot và đo RPO/RTO tại G2 bằng bằng chứng T010 cùng quy trình tái tạo đã kiểm chứng. Chỉ một đợt #6–15 của smartshop-ai-migration-test (`fflaqgakytndxbmrhlkt`), chỉ khi xác nhận toàn bộ dữ liệu là fixture tái lập được. Chấp nhận rủi ro mất trạng thái ngoài fixture và ánh xạ lại UUID Auth. Nếu phát hiện dữ liệu khác, dừng, không vận dụng ngoại lệ. Không áp dụng cho người dùng thật, Development, Production hay đợt sau. Không miễn các cổng khác, không cho phép kết nối hoặc ghi. T011 Hosted vẫn NOT VERIFIED.

**A2 chưa đạt.** Ghim nguồn tại `90afaedb0b5374679f07f0a304f4f21a9f2d8a26`, gồm năm migration đầu trong manifest G1, `supabase/seed.sql`, `supabase/tests/fixtures/bootstrap.ts`, T005 và [bằng chứng T010](../testing/backend-foundation-t010-hosted-readiness.md#L390). Nguồn tạo năm tài khoản giả theo vai trò, hai chủ shop và hai quyết định duyệt có audit. Giữ ánh xạ Auth ở kho riêng. Trên đích trống đã duyệt, dựng #1–5, xác minh schema, tạo Auth giả, lập manifest đích cùng ánh xạ mới rồi mới nạp fixture theo T010 sau duyệt riêng. Kiểm 16 bảng, FK, ACL/RLS, quan hệ và số đếm. Nếu UUID hoặc thời điểm thay đổi, đối chiếu theo tên fixture và khóa nghiệp vụ, lập fingerprint đích mới, không ép hash trùng nguồn. Không chạy bootstrap trên nguồn. T010 ghi hai slot đã dùng, chưa xác nhận slot hoặc ref cách ly mới. Bộ local T006 chỉ là ứng viên, chưa chứng minh đích sẵn sàng. Dừng G2 đến khi có đích, kết quả kiểm và nghiệm thu quy trình.

### Lệnh A2 chỉ đọc chờ Lead duyệt

Chạy từng dòng trong cùng phiên PowerShell riêng tại gốc repo sạch bằng ADMIN. Đóng ghi cả Auth và ứng dụng khi kiểm cuối, xác nhận đúng ref trong Dashboard và tệp T010 đã bảo vệ. Không bật trace, không nhập bí mật. Dừng ngay khi lỗi. Dòng cuối chỉ chạy báo cáo chỉ đọc T010 có chứa T005, tuyệt đối không chạy schema_constraints_test.sql. Không có lệnh sao lưu hay ghi DB.

~~~powershell
$ErrorActionPreference='Stop'; $d=Read-Host 'Thư mục bảo vệ T010 (đường dẫn tuyệt đối)'; if ($d -notmatch '^[A-Za-z]:[\\/]') {throw 'Đường dẫn'}; $ca=Join-Path $d 'supabase-root-2021.crt'; $pass=Join-Path $d 'seed-test.pgpass'; $ids=Join-Path $d 'fixture-ids.json'; $psql='D:\PostgreSQL\bin\psql.exe'; $server='db.fflaqgakytndxbmrhlkt.supabase.co'; if ((Get-FileHash -LiteralPath $ca -Algorithm SHA256).Hash -ne '700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7') {throw 'CA'}
$me=[Security.Principal.WindowsIdentity]::GetCurrent().User; if ($me -ne [Security.Principal.NTAccount]::new($env:COMPUTERNAME,'ADMIN').Translate([Security.Principal.SecurityIdentifier])) {throw 'Operator'}; foreach($f in @($pass,$ids)) { $a=Get-Acl -LiteralPath $f; $r=@($a.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])); if (($a.GetOwner([Security.Principal.SecurityIdentifier]) -ne $me) -or !$r.Count -or @($r | Where-Object {$_.IdentityReference -ne $me}).Count -or ((Get-Item -LiteralPath $f -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {throw 'ACL'} }; $lines=@([IO.File]::ReadAllLines($pass)); if($lines.Count -ne 1 -or !$lines[0].StartsWith($server+':5432:postgres:postgres:',[StringComparison]::Ordinal)){throw 'Passfile'}; $lines=$null
$pin='90afaedb0b5374679f07f0a304f4f21a9f2d8a26'; $doc=@(git show ($pin+':docs/testing/backend-foundation-t010-hosted-readiness.md')); if($LASTEXITCODE -or $doc[392] -notmatch '^BEGIN ISOLATION' -or $doc[410] -notmatch 'AS snapshot_sha256;' -or $doc[411] -ne 'ROLLBACK;'){throw 'T010'}; git diff --exit-code --quiet $pin -- supabase/tests/database/t010_postdeploy_readonly.sql supabase/tests/database/schema_test.sql; if($LASTEXITCODE){throw 'T005'}
$m=Get-Content -LiteralPath $ids -Raw | ConvertFrom-Json; $names=@('admin','buyer_a','buyer_b','seller_a','seller_b'); $u=@($names | ForEach-Object {[guid]::ParseExact($m.$_,'D').ToString('D')}); if(@($u | Sort-Object -Unique).Count -ne 5 -or $u -contains [guid]::Empty.ToString()){throw 'UUID'}; $pairs=(0..4 | ForEach-Object {"('"+$u[$_]+"'::uuid,'t010-"+$names[$_].Replace('_','-')+"')"}) -join ','
Get-ChildItem Env:PG* | ForEach-Object {Remove-Item -LiteralPath ('Env:'+$_.Name)}; $env:PGPASSFILE=$pass; $env:PGSSLROOTCERT=$ca; $env:PGSSLMODE='verify-full'; $env:PGGSSENCMODE='disable'; $env:PGCONNECT_TIMEOUT='5'; $env:PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=15000 -c lock_timeout=3000'; $db=@('-X','-w','-qAt','-v','ON_ERROR_STOP=1','-h',$server,'-p','5432','-U','postgres','-d','postgres')
$gate="SELECT current_setting('transaction_read_only')='on' AND session_user='postgres' AND current_user=session_user AND current_database()='postgres' AND inet_server_port()=5432 AND (SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AND (SELECT string_agg(version,',' ORDER BY version) FROM supabase_migrations.schema_migrations)='20261128180238,20261129150817,20261129152232,20261129153024,20261129153925' AND (SELECT count(*)=16 AND bool_and(relrowsecurity AND relowner='app_owner'::regrole) FROM pg_class WHERE relnamespace='app'::regnamespace AND relkind IN ('r','p'));"
$auth="WITH f(id,n) AS (VALUES $pairs) SELECT (SELECT count(*) FROM auth.users)=5 AND (SELECT count(*) FROM auth.users a JOIN f USING(id) JOIN app.profiles p USING(id) WHERE a.email=f.n||'@example.test' AND a.email_confirmed_at IS NOT NULL AND a.deleted_at IS NULL)=5 AND (SELECT count(*) FROM app.shops s JOIN f ON f.id=s.owner_id JOIN app.seller_applications x ON x.customer_id=s.owner_id JOIN app.user_roles r ON r.user_id=s.owner_id AND r.role='seller' WHERE f.n IN ('t010-seller-a','t010-seller-b') AND x.status='approved' AND x.reviewed_by=(SELECT id FROM f WHERE n='t010-admin'))=2 AND (SELECT count(*) FROM app.seller_applications)=2;"
$empty="SELECT NOT EXISTS (SELECT FROM app.addresses UNION ALL SELECT FROM app.carts UNION ALL SELECT FROM app.cart_items UNION ALL SELECT FROM app.checkout_requests UNION ALL SELECT FROM app.orders UNION ALL SELECT FROM app.order_items UNION ALL SELECT FROM app.product_images UNION ALL SELECT FROM app.videos UNION ALL SELECT FROM app.video_products UNION ALL SELECT FROM storage.objects) AND NOT EXISTS (SELECT FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind IN ('r','p','m','f'));"
$sql=($doc[392..395]+@($gate,$auth,$empty)+$doc[396..411]) -join ' '; $out=@($sql | & $psql @db -f - 2>$null); if($LASTEXITCODE -or ($out -join '/') -cne 't/t/t/0|0|5|7|2|2|2|e13a87e2707312117c1e322795806cbaa311a2d46365e6242dce695d50a89e4a'){throw 'Dừng A2, không in dữ liệu'}; 'A2: TLS, journal, UUID, quan hệ, số đếm và hash khớp'
& $psql @db -f supabase/tests/database/t010_postdeploy_readonly.sql; if($LASTEXITCODE){throw 'T005/T010'}
~~~

Đọc cả báo cáo cuối. Yêu cầu journal PASS 5/5, T005 16/16, 0 lỗi, app_owner, RLS 16/16, đúng quyền baseline, không policy ngoài dự kiến, không grant mặc định ngoài owner. Kiểm Data API, không có schema nghiệp vụ bổ sung, Auth ngoài fixture hay object cần giữ. SQL kiểm 16 bảng app, Auth, storage.objects và chặn bảng public bất thường, không chứng minh nguồn gốc mọi dữ liệu nền tảng. Nếu không đủ quyền hoặc chưa rõ nguồn gốc, giữ BLOCKED. Đóng phiên sau kiểm tra.

### D2 · Chỉ đóng gói sau phê duyệt

Dùng SHA của commit chứa mục này khi đã xác nhận trùng upstream. CLI Windows x64 3.4.0 có SHA-256 `8A8C5C9F630881AC2DC943236E3AA905D7336BD0E4ED3A978BAD08D3DEF8C7AA`. SHA-512 của gói cache trùng lock và [metadata npm](https://registry.npmjs.org/@supabase%2fcli-windows-x64/3.4.0), byte binary khớp thành viên package/bin/supabase.exe. Chưa có chữ ký độc lập của nhà phát hành. Không dùng byte CRLF hiện tại để triển khai. Xin duyệt xuất riêng 15 blob Git vào thư mục đóng gói trống, không tạo checkout. Chỉ sử dụng sau khi kiểm lại hash, ghim CLI và duyệt đúng đường dẫn đầu vào G3.

~~~powershell
$ErrorActionPreference='Stop'; $rc=Read-Host 'SHA checkpoint đã đối chiếu remote'; if($rc -cnotmatch '^[0-9a-f]{40}$' -or (git rev-parse HEAD) -cne $rc -or (git status --porcelain --untracked-files=all)){throw 'RC'}; $rows=@(git show ($rc+':docs/plans/SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md') | Where-Object {$_ -cmatch '^[0-9]{14}_[a-z0-9_]+\.sql [0-9A-F]{64}$'}); $files=@(git ls-tree -r --name-only $rc -- supabase/migrations | Where-Object {$_ -match '\.sql$'}); if($rows.Count -ne 15 -or $files.Count -ne 15){throw 'Manifest'}
$dest=Read-Host 'Thư mục đóng gói trống đã duyệt ngoài repo'; if($dest -notmatch '^[a-zA-Z]:[\\/]' -or !(Test-Path -LiteralPath $dest -PathType Container) -or (Get-ChildItem -LiteralPath $dest -Force) -or (Get-Item -LiteralPath $dest).FullName.StartsWith((Get-Location).Path,[StringComparison]::OrdinalIgnoreCase)){throw 'Đích'}; for($i=0;$i -lt 15;$i++){ $name,$hash=$rows[$i].Split(' '); if($files[$i] -cne ('supabase/migrations/'+$name)){throw 'Tên hoặc thứ tự'}; $file=Join-Path $dest $name; $pi=[Diagnostics.ProcessStartInfo]::new('git',('cat-file blob '+$rc+':'+$files[$i])); $pi.UseShellExecute=$false; $pi.RedirectStandardOutput=$true; $stream=[IO.File]::Open($file,'CreateNew','Write','None'); try{$proc=[Diagnostics.Process]::Start($pi); $proc.StandardOutput.BaseStream.CopyTo($stream); $proc.WaitForExit()}finally{$stream.Dispose()}; if($proc.ExitCode -ne 0 -or (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -cne $hash){throw 'Sai byte RC'} }; if(@(Get-ChildItem -LiteralPath $dest -Force).Count -ne 15){throw 'Sai số tệp'}
~~~

### D3 · Đề xuất G7 chưa thực thi

Đề nghị dùng cặp seller_a và T010 Shop A từ seed đã nghiệm thu. Sau G3 kiểm lại chủ sở hữu, quyền Seller, approved và đúng một shop. Dùng ba UUID cố định trong [phụ lục 13C.1](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md#L536). Đề xuất dữ liệu giả do nhóm duyệt gồm danh mục “Dụng cụ học tập”, slug `t010-dung-cu-hoc-tap`, sản phẩm “Sổ tay thử nghiệm”, 25000 VND, tồn 10, thuộc tính JSON rỗng, không bị ẩn, một ảnh JPEG vị trí 0 do nhóm tự chụp và xác nhận quyền. Chưa có ảnh được duyệt. Chốt UUID object, MIME, SHA-256 và đường dẫn private theo phụ lục trước upload. Kiểm ID, slug, đường dẫn, vị trí và hash trước khi ghi. Chỉ thêm khi cả bộ vắng, khớp hoàn toàn thì không ghi, lệch một phần phải dừng. Theo G7 tạo draft, gắn ảnh rồi active trong một giao dịch được duyệt. Đối chiếu tăng 1/1/1, Guest thấy sản phẩm còn hàng và ảnh, fingerprint identity/seller/shop/audit không đổi. Dọn sau duyệt theo đúng ID ảnh, sản phẩm, danh mục và object do lần chạy tạo, dừng nếu có tham chiếu hoặc thay đổi.

**P0** giữ toàn bộ lộ trình 13C–17. B chuẩn bị dữ liệu tái lập độc lập với G7, so sánh độ phổ biến, TF-IDF với độ tương đồng cosine, SVD và mô hình lai, lưu mô hình và số liệu đo độc lập, tích hợp backend cùng Research Lab trên Web/Mobile. Chưa triển khai ML. Ước tính 19–37 giờ theo giả định 13C.3, chưa gồm chờ duyệt, tìm đích, dữ liệu thiếu, sửa lỗi và xét phát hành.


<a id="sprint-13c3-min"></a>

## Sprint 13C.3 · Phương án tối thiểu cho Test, chờ duyệt

Lead hoãn Google Drive và loại việc cài công cụ mã hóa, bật BitLocker hoặc sửa bảo mật hệ thống khỏi phiên này. Các lệnh tạo kho bên dưới chỉ là lịch sử. Chưa miễn G2, chưa cho phép tạo dump rõ, kết nối hoặc ghi Hosted. Không có commit checkpoint mới hay quyền ghi Git. Giữ 11 tệp sửa trên feat/fullstack-integration tại 90afaedb0b5374679f07f0a304f4f21a9f2d8a26.

### Phân biệt tái tạo demo và phục hồi dữ liệu

- [Hiến chương](../../.specify/memory/constitution.md#L111), [NFR-015](../SRS-SmartShop-AI-v1.1.md#L139), [thiết kế DB](../database/DATABASE-DESIGN-v1.0.md#L947) và [BF-AC-01](../../specs/001-backend-foundation/spec.md#L123) yêu cầu hướng dẫn và thử phục hồi DB/seed, kiểm bảng, ràng buộc và fixture. Không bắt buộc lưu dump rõ. [T010](../testing/backend-foundation-recovery.md) đã ghi dựng từ trắng trên Test, journal 5/5, 16/16 bảng và phục hồi fixture sang DB khác cùng cụm local. Chỉ dùng bằng chứng trong phạm vi đó.
- [T011](../../specs/001-backend-foundation/tasks.md#L26) vẫn NOT VERIFIED. [Runbook phục hồi](../../supabase/tests/database/restore.md) phân biệt dựng mới và khôi phục snapshot trên Cloud cách ly. [G2–G3](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md#L169) hiện yêu cầu bản sao bảo vệ, bản thứ hai kiểm được, diễn tập và G1–2 đạt trước #6–15. Nếu giữ nguyên, dùng snapshot nhất quán được mã hóa ngay khi lưu, kiểm hash, bản độc lập và diễn tập theo G2, rồi nghiệm thu T011 riêng. Chưa đủ điều kiện. Không có bằng chứng hiện tại về backup quản lý hoặc PITR.

**Một quyết định đề nghị Lead và nhóm duyệt, chưa có hiệu lực.** Chỉ cho một đợt #6–15 trên smartshop-ai-migration-test có toàn dữ liệu giả tái tạo được, cho phép thay điều kiện snapshot, bản thứ hai, retention, diễn tập snapshot và đo RPO/RTO của A2/G2 bằng bằng chứng T010 và kiểm chứng khả năng dựng lại dưới đây. Cho phép xét G3 sau khi G1 và điều kiện thay thế đạt, giữ T011 mở. Chấp nhận mất trạng thái ngoài bộ fixture nếu có sự cố và khả năng đổi UUID Auth theo ánh xạ đã duyệt. Không cam kết phục hồi theo thời điểm, RPO 24 giờ hay RTO 4 giờ. Không áp dụng cho dữ liệu thật, môi trường khác hoặc đợt sau. Không miễn bảo mật, đóng ghi hay quyền thực thi từng bước. Nếu không duyệt, G3 tiếp tục bị chặn.

### Trình tự thực hiện sau từng phê duyệt

1. A2 (30–60 phút kiểm tra, chưa gồm diễn tập Cloud). Ghim SHA của #1–5, supabase/seed.sql, supabase/tests/fixtures/bootstrap.ts và truy vấn kiểm T010. Chỉ lưu hash, số đếm, quan hệ và hướng dẫn đã lọc. Xác nhận đích dựng lại khả dụng, quyền và quota. Xin duyệt riêng preflight chỉ đọc đúng Test, TLS verify-full, khóa ghi cả Auth và ứng dụng trước lần kiểm cuối. So journal, T005, 16 bảng, 5 Auth, owner/shop, hai hồ sơ seller approved, hai audit và fingerprint T010. Kiểm toàn bộ bảng còn lại, object và phụ thuộc UUID. Dừng nếu có dữ liệu không tái tạo được, lệch baseline, thiếu đích hoặc chưa duyệt ánh xạ. Nếu sự cố, cô lập nguồn, xin duyệt đích trống riêng, dựng #1–5, tạo Auth giả, nạp fixture đã duyệt đúng đích mới, kiểm FK, ràng buộc, owner, ACL, RLS 16/16 và fingerprint đã đối chiếu ánh xạ. Không replay trên nguồn. Ghi kết quả và thời gian thực, không tự đóng T011.
2. D2/G1 (30–60 phút). Sau duyệt Git, ghim SHA phát hành sạch, checkout LF biệt lập theo phụ lục 13C.1, kiểm tên, thứ tự và SHA-256 byte thực 15/15 cùng pin CLI 3.4.0. D3 chuẩn bị đồng thời trong thời gian chờ (30–60 phút), chốt shop approved hiện hữu, một danh mục, một sản phẩm còn hàng, một ảnh có quyền, ID, hash và cách gỡ. Chưa ghi dữ liệu.
3. 13D (3–6 giờ). Chỉ khi G1 và G2 được chấp nhận, duyệt Q5 và executor, chạy #6–15 tuần tự, kiểm journal, ACL/RLS, role và TLS. Duyệt bucket riêng, secrets và hai Edge Function theo C1. G7 duyệt object và seed riêng. G8 kiểm Guest, JWT, Buyer/Seller, chéo shop, CORS và lỗi relay, không gọi AI hay tuyến ghi Redis. G9 kiểm Storage thật khi được phép.
4. Sprint 14 (2–4 giờ cho tích hợp và kiểm tra ban đầu). Web và Android cùng Test, kiểm phiên, proxy, catalogue, quyền, playback và T023. Chưa tính sửa lỗi phát sinh.
5. Sprint 15–16 (ước tính 12–24 giờ nếu có dữ liệu tương tác hợp lệ và môi trường sẵn). Xin giao đặc tả Spec Kit ngay trong thời gian chờ Hosted. B chốt nguồn và quyền dữ liệu, ánh xạ ID, chia tập huấn luyện/đánh giá độc lập, so độ phổ biến, TF-IDF, SVD và mô hình lai, lưu cấu hình, mô hình, chỉ số và bằng chứng tái lập. Một sản phẩm G7 không đủ huấn luyện hoặc đánh giá. Tích hợp backend, frontend, AI Research Lab và E2E. A tiếp tục UI/UX. Sprint 17 rà soát và xét PR #22 riêng.

Ước lượng công sức tuần tự khoảng 19–37 giờ trước rà soát phát hành, chưa tính chờ duyệt, chuẩn bị dữ liệu nếu chưa có, khắc phục lỗi hoặc phục hồi Cloud. Hạn 21/12/2026 có rủi ro. Chưa thực thi các bước trên.

<a id="sprint-13c3"></a>

## Sprint 13C.3 · G2 bị chặn trước khi tạo kho

Lead là operator duy nhất, đã xác nhận tài khoản Windows ADMIN. RPO 24 giờ, mục tiêu không mất giao dịch trong thời gian đóng ghi đã duyệt. RTO 4 giờ khi có đích phù hợp. Giữ 7 bản ngày và bản trước phát hành ít nhất 14 ngày. Mục tiêu không tăng chi phí.

- **A · BLOCKED.** Bảy công cụ pg_dump, pg_restore, psql, initdb, pg_ctl, createdb, postgres trên ổ D trả 17.12. Ổ C và D là NTFS, còn khoảng 61,8 và 104,4 GiB tại thời điểm kiểm tra, chưa đối chiếu kích thước snapshot. Get-BitLockerVolume và manage-bde -status đều bị từ chối, kể cả phiên ADMIN ngoài sandbox. Có cipher và Protect-CmsMessage. DisableEncryption bằng 0 nhưng không tìm thấy chứng chỉ còn hạn kèm khóa riêng theo bộ lọc EFS/CMS của ADMIN. Chưa xác minh được phương thức mã hóa archive độc lập có thể phục hồi. Không tự bật mã hóa.
- **B · REVIEW.** Thư mục cha SmartShopAI là thư mục thường, owner ADMIN, tắt kế thừa và chỉ có một ACE Allow FullControl cho ADMIN. Backups chưa tồn tại. Đã dựng thử một quy tắc ACL trong bộ nhớ, chưa áp dụng. Không suy ACL kho từ thư mục cha.
- **C · BLOCKED.** Chưa kết nối smartshop-ai-migration-test, chưa xác nhận lại cửa sổ đóng ghi, TLS verify-full, session chỉ đọc, journal #1–5 và fixture. Chờ duyệt lệnh cụ thể sau B. Phạm vi dự kiến chỉ schema app và journal. Chưa có archive, dung lượng, SHA-256, TOC hoặc manifest. Không bao gồm phục hồi Auth đầy đủ, byte Storage, mật khẩu role, bí mật Edge hoặc cấu hình nền tảng.
- **D · BLOCKED.** Lead xác nhận đích riêng tư Google Drive / My Drive / SmartShopAI-Backups. Chỉ Lead tải thủ công archive đã mã hóa và kiểm SHA-256. Không truy cập tài khoản hay tải tự động. Sau khi tải, Lead tải lại bản mã vào kho được bảo vệ với tên khác để so SHA-256 với bản mã gốc. Chưa kiểm chứng bản thứ hai. BitLocker không bảo vệ tệp sau khi chép ra ngoài volume.
- **E · BLOCKED.** Đường dẫn share do pg_config trên ổ D trả về thiếu postgres.bki và tệp mẫu. Bộ T006 trong %LOCALAPPDATA%\Temp\smartshop-t006-tools\pgsql có postgres.bki, postgresql.conf.sample, pg_hba.conf.sample và SHA-256 của initdb.exe, postgres.exe, pg_ctl.exe khớp từng tệp trên ổ D. Cần xác minh nguồn bộ dữ liệu khởi tạo trước khi dùng. Recovery13C3 chưa tồn tại, cổng 55433 không có listener tại lúc kiểm tra. Chưa tạo cluster, chưa phục hồi hoặc đo RTO. Phải duyệt riêng đường dẫn, cổng, DB và lệnh chạy loopback SCRAM. T011 Hosted vẫn mở.

### Lệnh B chờ Lead duyệt

Chỉ kiểm tra trạng thái BitLocker bằng dòng thứ hai trước. Sau khi có bằng chứng và duyệt riêng, dùng Windows PowerShell 5.1 nâng quyền đúng ADMIN trên máy đã xác nhận. Chạy từng dòng cùng phiên, dừng ngay khi lỗi. Chỉ tạo thư mục con mới cùng DACL tắt kế thừa. Không sửa quyền thư mục cha. Nếu C chưa được bảo vệ, dừng để chọn kho mã hóa khác hoặc xin phê duyệt phương án riêng.

~~~powershell
$ErrorActionPreference='Stop'; $v='C:\Users\ADMIN\AppData\Local\SmartShopAI\Backups'; $sid=[Security.Principal.NTAccount]::new($env:COMPUTERNAME,'ADMIN').Translate([Security.Principal.SecurityIdentifier]); if ([Security.Principal.WindowsIdentity]::GetCurrent().User -ne $sid -or (Test-Path -LiteralPath $v)) { throw 'Sai tài khoản hoặc kho đã tồn tại' }; $p=Get-Item -LiteralPath (Split-Path $v) -Force; if (!$p.PSIsContainer -or ($p.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Thư mục cha không hợp lệ' }
$bl=Get-BitLockerVolume -MountPoint 'C:' -ErrorAction Stop; if ($bl.VolumeStatus -ne 'FullyEncrypted' -or $bl.ProtectionStatus -ne 'On' -or $bl.EncryptionPercentage -ne 100) { throw 'Chưa xác minh mã hóa' }; $bl | Select-Object MountPoint,VolumeStatus,ProtectionStatus,EncryptionPercentage,EncryptionMethod
$acl=[System.Security.AccessControl.DirectorySecurity]::new(); $acl.SetOwner($sid); $acl.SetAccessRuleProtection($true,$false); $acl.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow')); if (Test-Path -LiteralPath $v) { throw 'Kho đã tồn tại' }; [void][IO.Directory]::CreateDirectory($v,$acl)
$a=Get-Acl -LiteralPath $v; $r=@($a.GetAccessRules($true,$true,[System.Security.Principal.SecurityIdentifier])); if (!$a.AreAccessRulesProtected -or $a.GetOwner([System.Security.Principal.SecurityIdentifier]) -ne $sid -or $r.Count -ne 1 -or $r[0].IdentityReference -ne $sid -or $r[0].IsInherited -or $r[0].AccessControlType -ne 'Allow' -or $r[0].FileSystemRights -ne 'FullControl' -or $r[0].InheritanceFlags -ne 'ContainerInherit,ObjectInherit' -or $r[0].PropagationFlags -ne 'None') { throw 'ACL không đạt' }; icacls.exe $v
$bl=Get-BitLockerVolume -MountPoint 'C:' -ErrorAction Stop; if ($bl.VolumeStatus -ne 'FullyEncrypted' -or $bl.ProtectionStatus -ne 'On' -or $bl.EncryptionPercentage -ne 100) { throw 'Chưa xác minh mã hóa' }; $bl | Select-Object MountPoint,VolumeStatus,ProtectionStatus,EncryptionPercentage,EncryptionMethod
~~~

Chưa có quyền ghi dữ liệu nhạy cảm. Giữ HEAD và 11 tệp chưa stage như cuối 13C.2. Chỉ hai checkpoint thay đổi thêm. A2 chưa đóng, D2/D3 vẫn chờ duyệt riêng.

<a id="sprint-13c2"></a>

## Sprint 13C.2 · C1 đạt cục bộ · Hosted NO-GO

Project Lead và nhóm xác nhận duyệt C1. Giữ nhánh và SHA của 13C.1, bảo toàn sáu tệp đã sửa, bổ sung năm tệp vào diff. [003](../../specs/003-identity-gateway/tasks.md) đồng bộ hợp đồng, kế hoạch, nghiên cứu và nhiệm vụ theo API §2.1, §6 và 001 BF-SR-02. [Nguồn Supabase](../../specs/003-identity-gateway/research.md#L34). Cờ trong supabase/config.jsonc là public false và private true. G6 bỏ cờ tắt kiểm tra JWT private. Đã sửa hướng dẫn video-ai. Không thay đổi handler, B1/D1, role, RLS hay migration.

**Bằng chứng ngoại tuyến.** Từ supabase/functions chạy các lệnh dưới đây. Bộ tập trung 108 đạt, 0 lỗi, 10 bỏ qua, 0 lọc, 3 giây. Bộ Edge có giao nhau, 138 đạt, 0 lỗi, 74 bỏ qua, 0 lọc, 14 giây. Kiểm tra kiểu 0,64 giây. Cả ba exit 0.

~~~powershell
deno test --cached-only --frozen --no-prompt --allow-read=../config.jsonc,../tests/fixtures ../tests/edge/auth_test.ts ../tests/edge/contract_test.ts ../tests/edge/identity_gateway_access_test.ts ../tests/edge/orders_access_test.ts ../tests/edge/storage_test.ts
deno task test:foundation
deno check --cached-only --frozen api-v1-public/index.ts api-v1-private/index.ts ../tests/edge/identity_gateway_access_test.ts
~~~

Kiểm tra bổ sung qua stdin bằng Deno, gateway thật, JWT fixture và DB mô phỏng, exit 0 trong 2,57 giây. Thiếu JWT, chỉ apikey, sai cú pháp, giả chữ ký, hết hạn và sai ref đều trả 401 UNAUTHENTICATED với 0 lượt truy cập DB. Guest /categories 200, Buyer /seller/videos 403, Seller 200. T017 kiểm 31 tuyến, T018 kiểm CORS/OPTIONS, T020 từ chối token ảnh chéo shop. Ca phân quyền đơn hàng chéo shop cần DB thật đã bị bỏ qua. Không suy kết quả relay hay RLS thật từ mô phỏng.

Kiểm định dạng năm tệp ban đầu exit 1 (1,22 giây) do CRLF. Đã định dạng config. Kiểm lại config, gateway và tệp kiểm thử đạt, hai index.ts khớp kết quả Deno sau khi so từng dòng trong bộ nhớ (exit 0, tổng 0,97 giây). Hai index.ts trên đĩa giữ CRLF. Cần xác minh trên RC LF.

**Chờ duyệt riêng** A2, D2, D3 và từng cổng G1–G11. Test vẫn #1–5. Sau G6 kiểm cờ và khóa ký thật, relay, 401 trước DB, chuẩn hóa lỗi, OPTIONS và origin, Guest, Buyer, Seller và chéo shop theo G8/T016. Chưa có bằng chứng Hosted mới.

### Quyết định sản phẩm P0 · Hệ thống gợi ý sản phẩm

Lead đã duyệt yêu cầu học thuật bắt buộc, chờ đặc tả Spec Kit và triển khai. B chuẩn bị dữ liệu và quy trình huấn luyện tái lập, so sánh độc lập mô hình cơ sở theo độ phổ biến, lọc nội dung bằng TF-IDF và độ tương đồng, lọc cộng tác bằng phân rã ma trận SVD và mô hình lai. Lưu mô hình, kết quả so sánh và bằng chứng thí nghiệm. B tích hợp backend và frontend để hiển thị gợi ý sản phẩm thực và kết nối AI Research Lab. Tận dụng FairFeed, IntentPilot và giao diện gợi ý hiện hữu nếu phù hợp. A tiếp tục UI/UX. Xếp hạng video cá nhân hóa và gói sản phẩm giới hạn ngân sách là mở rộng có điều kiện. Không huấn luyện hoặc tinh chỉnh LLM.

| Sprint | Phạm vi còn lại đến hạn mục tiêu 21/12/2026 |
| --- | --- |
| 13C | Hoàn tất điều kiện backend và Hosted |
| 13D | Triển khai Hosted sau phê duyệt |
| 14 | Tích hợp frontend và backend |
| 15 | Huấn luyện và đánh giá mô hình gợi ý |
| 16 | Tích hợp gợi ý và kiểm tra E2E cuối |
| 17 | Rà soát phát hành và xét hợp nhất PR #22 |

<a id="sprint-13c1"></a>

## Sprint 13C.1 · Hoàn tất B1/D1 cục bộ · Hosted NO-GO

Nhánh `feat/fullstack-integration`, HEAD `90afaedb0b5374679f07f0a304f4f21a9f2d8a26`. Sáu tệp sửa chưa stage gồm hai checkpoint AGENT-HANDOFF.md, BACKEND-STATE.md đã có thay đổi từ trước, [runbook 12D.2](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md), [tasks 003](../../specs/003-identity-gateway/tasks.md), [gateway.ts](../../supabase/functions/_shared/gateway.ts) và [identity_gateway_access_test.ts](../../supabase/tests/edge/identity_gateway_access_test.ts). Không thay đổi PR nháp #22.

- B1 chọn default từ SUPABASE_PUBLISHABLE_KEYS, kiểm mọi giá trị công khai, chỉ dùng biến đơn khi thiếu biến số nhiều, từ chối xung đột hoặc lỗi cấu hình. Giữ xác thực và 503.
- D1 cả hai loader chỉ dùng SMARTSHOP_DB_URL và createRuntimePool. Không sửa db.ts, quyền, giao dịch, RLS, TLS hay cấu hình kiểm thử DB riêng.
- A1 dùng lại công cụ 17.12. A2 kiểm tra đường dẫn kho đề xuất trả False. D2 kiểm cú pháp lệnh và xác nhận bộ lọc đọc đủ 15 dòng manifest, chưa tạo RC. D3 mới đề xuất ba UUID. Xem phụ lục 13C.1 trong runbook.

**Kiểm thử từ supabase/functions.** Sandbox chặn khởi chạy Deno lần đầu. Lượt Deno đầu chạy được có 1 đạt, 4 lỗi, 7 lọc (48 ms, exit 1) do Postgres.js đọc PGSSLNEGOTIATION. Cô lập process.env trong các ca tạo pool và khôi phục ở finally, không cấp thêm quyền. Sửa định dạng tệp kiểm thử sau fmt --check exit 1. Kết quả cuối, các tập có giao nhau:

| Bộ | Đạt | Lỗi | Bỏ qua | Lọc | Thời gian Deno | Exit |
| --- | ---: | ---: | ---: | ---: | --- | ---: |
| B1/D1 | 5 | 0 | 0 | 7 | 38 ms | 0 |
| auth, db_context, identity_gateway_access | 25 | 0 | 12 | 0 | 620 ms | 0 |
| Edge test:foundation | 138 | 0 | 74 | 0 | 7 s | 0 |

~~~powershell
deno test --cached-only --frozen --no-prompt --allow-read=../config.jsonc,../tests/fixtures --filter="/^(B1|D1)/" ../tests/edge/identity_gateway_access_test.ts
deno test --cached-only --frozen --no-prompt --allow-read=../config.jsonc,../tests/fixtures ../tests/edge/auth_test.ts ../tests/edge/db_context_test.ts ../tests/edge/identity_gateway_access_test.ts
deno task test:foundation
deno check --cached-only --frozen api-v1-public/index.ts api-v1-private/index.ts ../tests/edge/identity_gateway_access_test.ts
deno fmt --check _shared/gateway.ts ../tests/edge/identity_gateway_access_test.ts
~~~

Kiểm tra kiểu và định dạng exit 0. Chỉ có bằng chứng ngoại tuyến, gồm request trong bộ nhớ, fixture ký và mô phỏng. Không có lượt HTTP loopback, PostgreSQL thật, Redis, Gemini hay Hosted mới. Không suy từ pool.options ra phiên TLS thật.

**Cổng còn mở.** Nhóm xem xét C1 trước khi sửa 003/config và hướng dẫn triển khai. Lead chốt R1/R2, SHA và pin CLI, shop và quyền ảnh. Xin duyệt từng thao tác G1–G11, kiểm RC, sao lưu và diễn tập cách ly trước #6–15, sau đó kiểm runtime, Storage, Edge, catalogue, smoke, tích hợp và T023. Không dùng lệnh private cũ khi C1 còn mở. Hạn P0 21/12/2026.

<a id="sprint-13c"></a>

## Cuối phiên chiều 19/12/2026 · Sprint 13B–13C · Hosted NO-GO

**Git đã xác minh.** `feat/fullstack-integration` tại `90afaedb0b5374679f07f0a304f4f21a9f2d8a26`, cây làm việc sạch trước checkpoint. PR nháp #22 giữ nguyên. Các mốc Git và tình trạng công cụ bên dưới từ 12D.2 trở về trước là lịch sử.

**13B đã được Lead nghiệm thu.** Web và Mobile khởi động thủ công thành công. Web TypeScript exit 0, ESLint 0 lỗi/20 cảnh báo, production build exit 0 và 56/56 trang. Mobile TypeScript, ESLint và Expo web export đều exit 0. Lead xác nhận Git toàn vẹn. Chưa có nghiệm thu tích hợp Hosted.

### 13C · Kết quả xác minh

- **A · Công cụ đạt, recovery còn mở.** `D:\PostgreSQL\bin` có `pg_dump`, `pg_restore`, `psql`, `initdb`, `createdb` và `pg_ctl` 17.12, khớp phiên bản Test theo preflight. Chữ ký EnterpriseDB của hai công cụ dump/restore hợp lệ. Bộ tạm thiếu `pg_dump`. Không cần cài thêm. Chưa xác nhận thư mục đề xuất `%LOCALAPPDATA%\SmartShopAI\Backups` tồn tại hoặc có ACL riêng cho operator. Kiểm tra BitLocker bị từ chối quyền. ACL passfile đã đạt ở preflight trước chỉ áp dụng cho passfile. Chưa backup hoặc diễn tập. Bản sao logic app và journal không bao gồm Auth đầy đủ, role cluster, object Storage hay cấu hình nền tảng. Diễn tập local chưa đủ đóng [T011 Hosted](../../supabase/tests/database/restore.md#L19).
- **B · Publishable key.** [gateway.ts:383–384](../../supabase/functions/_shared/gateway.ts#L383) chỉ đọc `SUPABASE_PUBLISHABLE_KEY`. [auth.ts:34–49](../../supabase/functions/_shared/auth.ts#L34) bắt buộc khóa hợp lệ. Thiếu khóa khiến [entrypoint private](../../supabase/functions/api-v1-private/index.ts#L10) lưu handler trả 503. [Supabase](https://supabase.com/docs/guides/functions/secrets) tài liệu hóa dictionary JSON `SUPABASE_PUBLISHABLE_KEYS` và dành riêng prefix `SUPABASE_`. Chưa kiểm tra biến thực tế trên Test.
- **C · JWT.** [API §2.1](../api/API-DESIGN-v1.0.md#L35) và [001 BF-SR-02](../../specs/001-backend-foundation/spec.md#L105) yêu cầu private `true`. [003 contract](../../specs/003-identity-gateway/contracts/identity-gateway-v1.md#L26) và [config.jsonc](../../supabase/config.jsonc#L9) đặt cả hai `false`. [Router](../../supabase/functions/_shared/router.ts#L470) vẫn buộc xác thực private qua [getClaims và kiểm tra claims](../../supabase/functions/_shared/auth.ts#L60), rồi kiểm quyền nghiệp vụ. [Relay Supabase](https://supabase.com/docs/guides/functions/auth-headers) hỗ trợ khóa bất đối xứng nhưng cũng có thể cho API key đi qua. Chưa xác minh signing key, CORS hoặc lỗi 401 trước handler trên Test.
- **F1 · Pool DB.** [Gateway:266–273,352–362,377–403](../../supabase/functions/_shared/gateway.ts#L266) dùng `openRuntimePool` ở cả hai điểm vào, `max: 5`, cho phép fallback `SUPABASE_DB_URL`, không đặt rõ kiểm tra chứng chỉ TLS. [createRuntimePool](../../supabase/functions/_shared/db.ts#L16) đã kiểm role, ép TLS và giới hạn pool/pipeline ở 1 theo [DB §8](../database/DATABASE-DESIGN-v1.0.md#L658). Kiểm tra role trong giao dịch vẫn tồn tại.
- **F2 · Checksum Windows.** 15/15 blob tại HEAD khớp [manifest LF](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md#L141). Với `core.autocrlf=true`, #1–14 trên đĩa dùng CRLF, chỉ #15 khớp LF. Cả 10 tệp #6–15 khớp cột Windows. Kiểm tra RC trên checkout này sẽ dừng.
- **Hồi quy ngoại tuyến.** Deno chạy các ca chọn lọc trong `auth_test.ts`, `identity_gateway_access_test.ts` và `db_context_test.ts` với dependency đã cache, không cấp quyền mạng. 20 passed, 0 failed, 1 ignored, 11 filtered out, exit 0. Không kết nối Hosted, chạy lại Q3/Q4 hay thay đổi implementation.

### Đề xuất và quyết định chờ duyệt

| ID | Đề xuất trình Lead | Trạng thái |
|---|---|---|
| A1 | Dùng bộ PostgreSQL 17.12 đã xác minh trên ổ D | Chờ Lead |
| A2 | Chốt R1/R2, kho mã hóa, ACL, người giữ, bản thứ hai, thời hạn lưu, RPO/RTO, UUID Auth và đích cách ly | Chờ Lead |
| B1 | Đọc khóa `default` trong dictionary, chỉ dùng biến số ít local khi thiếu dictionary. Từ chối cấu hình sai, mâu thuẫn hoặc khóa đặc quyền | Chờ Lead |
| C1 | Giữ public `false`, chuyển private sang `true`, giữ xác thực handler. Đồng bộ 003, config và hướng dẫn deploy, kiểm tra relay, CORS, 401 và quyền | Chờ Lead và nhóm xem xét |
| D1 | Dùng `createRuntimePool` cho cả hai loader, bắt buộc `SMARTSHOP_DB_URL`, bỏ fallback và kiểm thử role/TLS | Chờ Lead |
| D2 | Chuẩn bị checkout RC riêng với `core.autocrlf=false`, ghim SHA, kiểm 15/15 hash trước khi dùng. Giữ nguyên SQL và manifest | Chờ Lead |
| D3 | Chuẩn bị seed catalogue riêng để review, gồm shop, ảnh, số hàng, hash và cách gỡ theo ID | Chờ Lead |

### Ma trận triển khai sau 13C

Các dòng tham chiếu thuộc [runbook 12D.2](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md). Mỗi cổng cần duyệt riêng. Preflight Test được Lead chấp nhận là bằng chứng Hosted gần nhất.

| Cổng | Kết luận | Điều kiện còn thiếu | Dòng |
|---|---|---|---|
| G1 · Git/RC | FIX | Checkout LF, 15/15 hash và xác minh checksum binary CLI 3.4.0 | 13–15, 124–166 |
| G2 · Backup/recovery | BLOCKED | A1/A2, snapshot, manifest và bằng chứng khôi phục cách ly | 169–286 |
| G3 · Migration #6–15 | BLOCKED | G2, journal đúng #1–5, quyền executor, duyệt Q5 Hosted và đối chiếu ACL sau chạy | 288–309 |
| G4 · DB runtime/secrets | FIX | B1/D1, kiểm TLS và role qua pooler, xác nhận secrets và khóa Storage | 311–343 |
| G5 · Bucket private | BLOCKED | Duyệt tạo `smartshop-media`, 50.000.000 byte, JPEG/PNG/MP4, không cấp policy trực tiếp cho client | 345–363 |
| G6 · Edge Functions | REVIEW | C1, hồi quy và kiểm bundle. Tạm giữ lệnh deploy private cũ có `--no-verify-jwt` | 365–378 |
| G7 · Catalogue | BLOCKED | D3 và duyệt thực thi riêng. Không replay T010/T019 | 380–392 |
| G8 · Smoke/bảo mật | BLOCKED | G7, tài khoản Test, ma trận Guest/JWT/vai trò/chéo shop, không gọi AI hay tuyến ghi Redis | 394–419 |
| G9 · Storage thật | BLOCKED | Duyệt object, metadata, Redis và dọn theo ID. Kiểm TUS/resume, Range 206, TTL, MIME và chống ghi đè | 421–465 |
| G10 · FE–BE | BLOCKED | Kiểm Web/Android trên cùng Test và seed, phiên, proxy, quyền và playback | 467–469 |
| G11 · T023 | BLOCKED | Đo P95, frame đầu, ca lỗi và thử lại, bằng chứng từng nền tảng, quyết định phát hành | 471–490 |

**Tiếp theo · Sprint 13C.1 — Approved Local Blocker Remediation.** Chỉ bắt đầu phần local sau khi Lead xác nhận phạm vi. Tuân thủ Spec Kit, cập nhật tài liệu được duyệt trước implementation. Chưa cấp quyền backup, restore, thay đổi Hosted, gọi provider, commit hay push. Hạn chốt P0 ngày 21/12/2026.

## Sprint 12D.2 · 19/12/2026 · REVIEW · Hosted NO-GO

[Runbook và manifest phát hành](SPRINT-12D-2-HOSTED-DEPLOYMENT-PREPARATION.md) là kế hoạch chờ duyệt. Không có thay đổi mã, quyền, migration, Git index, dịch vụ hay Hosted. Giữ nguyên kết quả đã nghiệm thu và preflight do Antigravity cung cấp. Chưa chạy cổng nào.

- Git tại `07c86aa` trùng `origin/main` cục bộ, remote chưa kiểm độ mới. 37 mục ban đầu tương ứng 47 tệp, thêm runbook thành 48 tệp. Kiểm riêng 5 tệp chưa theo dõi có dòng trống cuối trước khi commit. Không stage tự động.
- Đã lập danh sách #6–15 và SHA-256 bản Windows/bản LF. Chỉ journal #1–5 của Test đã được xác nhận. Công cụ có Supabase CLI 3.4.0 trong cache npm và PostgreSQL 17.12 thiếu `pg_dump`. Chưa có bản sao và diễn tập đạt G2.
- Lead cần chốt `verify_jwt` private giữa API §2.1 và 003/config, cùng cách cấp `SUPABASE_PUBLISHABLE_KEY` số ít mà auth yêu cầu. Không đặt custom secret với prefix dành riêng. Còn thiếu seed danh mục đã duyệt, Storage thật, Web/Mobile và T023. Tiếp theo chỉ review G1 và điều kiện G2, chưa cấp quyền thực thi.

## Chốt phiên 19/12/2026 · Trước Sprint 12D.2

**Project Lead đã nghiệm thu Sprint 12C.1. Hosted Deployment vẫn NO-GO.** Dùng mục này và [SESSION RESTORE PROMPT](AGENT-HANDOFF.md) để tiếp tục. Các trạng thái theo sprint bên dưới được giữ làm lịch sử. Phiên chốt chỉ tổng hợp bằng chứng có sẵn và ghi nhận Git.

| Phạm vi | Kết quả đã nghiệm thu |
| --- | --- |
| Local và Q5 | 38/38 handler (7 public, 31 private), 15 migration PostgreSQL 17.12, SCRAM `app_runtime`, RLS 16 bảng. 42 quyền EXECUTE, 15 cột SELECT, 0 DML trực tiếp, 15/0 barrier runtime/writer. [Hồi quy 11C](../../specs/006-video-ai/quickstart.md) đạt, foundation 131 PASS, 72 ignored, 3 HTTP loopback PASS, runner PG exit 0. |
| Q1 PA-1 local | Kiểm toàn bộ cấu trúc bắt buộc và lấy mẫu H.264 đầu/giữa/cuối trong 8 Range, 2.000.000 byte, 5 giây. Tệp trên 2 MB có thể hỏng ngoài vùng đọc. Chưa chứng minh giải mã trọn luồng hoặc phát trên thiết bị. |
| [Q3 và Q4](../testing/video-ai-provider.md) | Upstash Test thật đạt 12/12 qua HTTP local. Gemini 12C dừng do 503 ở Q10, 9 thành công và 22 chưa chạy. Giữ riêng kết quả đó. |
| 12C.1 · T019/SC3 PASS | Lượt mới từ Q01, `gemini-3.5-flash-lite` Free Tier, 32/32 ca, 15 answered, 17 no_match, 17 generation. 15/15 ID đúng, sai giá 0/15, sai tồn 0/15, 15/15 link đúng. 0 vi phạm riêng tư quan sát được, 0 lỗi nhà cung cấp, 0 timeout, giỏ và đơn đều 0 → 0. |
| Đo lường 12C.1 | 5.772 token. P50/P95 Gemini 692/1.317 ms trên 17 lượt và gateway local 596/873 ms trên 32 POST. T023 vẫn mở. |

### Hosted Test · Bằng chứng do Antigravity cung cấp, Project Lead đã duyệt

Preflight chỉ đọc **PASS** cho Supabase migration Test `fflaqgakytndxbmrhlkt`. PostgreSQL 17.12, TLS `verify-full` đạt, ACL passfile đã siết và được duyệt. Journal có đúng 5 migration foundation đầu tiên, #6–15 mới áp dụng local. Có 16 bảng ứng dụng, T010 lịch sử đạt. Storage có 0 bucket, 0 object, 0 policy. Categories và products rỗng. **Giữ nguyên fixture identity và seller.** Antigravity báo không có thay đổi Hosted. Codex không kết nối xác minh lại. Development ngoài phạm vi.

### Đề xuất tiếp theo · Sprint 12D.2 Deployment Preparation

Chưa bắt đầu. Chuẩn bị tích hợp Git và release candidate, kế hoạch sao lưu và khôi phục đã kiểm chứng, Supabase CLI/toolchain, thông tin xác thực và secrets runtime. Cần phê duyệt rõ cho migration #6–15, bucket private `smartshop-media`, deploy Edge Functions và seed danh mục. Còn nghiệm thu Storage thật, T023 về nền tảng, phát video, thiết bị và hiệu năng, cùng tích hợp Web/Mobile của Member A. Ưu tiên P0. Feature 007 AI Video Copilot và 008 Hybrid Video Feed chỉ là đề xuất P1, chưa duyệt triển khai.

- **Cập nhật lần cuối:** 2026-12-19 · Sprint 12C.1 · **Q3 PASS, Q4/T019 ACCEPT** · [Ma trận và số liệu §6](../testing/video-ai-provider.md). Giữ Q1 PA-1 local, 38/38 handler và 15 migration.
- **Branch chính:** `main` (`07c86aa`: đã merge `002-checkout-orders` + `003-identity-gateway` + `004-admin-governance` + `005-seller-catalog-storage`; `29/38` route). Nhánh hội tụ local `feat/backend-video-api` đạt **38/38** route P0 trên PostgreSQL 17.12 local cô lập (15 migrations).
- **Spec Kit đang hoạt động:** [006-video-ai](../../specs/006-video-ai/plan.md). Migration #15 (Q5) và toàn bộ 9 handler 006 (`V1–V8` + `A1 POST /ai/chat`) đã hội tụ và PASS trên PostgreSQL local cô lập (`app_runtime` SCRAM). [Bàn giao agent](AGENT-HANDOFF.md).
- **Phạm vi sở hữu:** Backend Member B ONLY (`supabase/`, `docs/`, `specs/`). Không chạm `apps/` (Frontend Member A).
- **Toolchain local đã xác minh:** PostgreSQL `17.12` (`%TEMP%\smartshop-t006-tools\pgsql\bin`), Deno `2.9.8` (WinGet `DenoLand.Deno`), Node `24.14.1`.

## 1. Tiến độ tổng quan (38/38 route P0 đã có handler + RLS thật ở mức LOCAL PostgreSQL #15)

| Khối | Trạng thái | Ghi chú thực tế (phân biệt LOCAL / MOCK / HOSTED) |
|---|---|---|
| `T001–T010` (Env, 16 bảng P0, Seed) | **DONE** | Hosted PASS 5/5 migration đầu trên ref `fflaqgakytndxbmrhlkt` (PR #19). |
| `T011` (Recovery / Restore) | **PARTIAL / BLOCKED** | Runbook sẵn sàng; hosted restore bị chặn bởi gói Free (0 backup/PITR, đủ 2/2 slot active). |
| `T012–T013` (Access Matrix & RLS) | **PARTIAL** | Nhánh 006 local có 15 migration, **0** barrier chặn toàn bộ cho `app_writer` và **15** barrier `app_runtime`. RLS vẫn bật trên 16 bảng. **Hosted NOT VERIFIED.** |
| `T014–T015` (`db.ts`, `auth.ts`) | **LOCAL PASS** | `db_context_test.ts` (9/9) + `auth_test.ts` (16/16) PASS local. **Hosted (`T016`) PENDING.** |
| `T017–T018` (`router.ts`, `http.ts`) | **DONE (OFFLINE)** | `contract_test.ts` (81/81) phủ đủ 38/38 route API v1.0. |
| `T019` (Edge entrypoints `api-v1-public` & `api-v1-private`) | **DONE (LOCAL 38/38)** | Nối đủ **7/7 PUB** + **31/31 Private** (`38/38` handler). Production `loadPrivateGatewayFromEnv` đóng an toàn (`503`) cho hạn mức khi thiếu `SMARTSHOP_REDIS_REST_URL`/`TOKEN` (không dùng memory limiter ở production) và chỉ bật Gemini khi có `SMARTSHOP_GEMINI_API_KEY` + `SMARTSHOP_GEMINI_MODEL`. **Hosted deploy NOT VERIFIED.** |
| `T020–T021` (Private Storage) | **DONE (OFFLINE `T020`) / LOCAL PASS (`T021`)** | `_shared/storage.ts` (HMAC `image_token`, magic bytes JPEG/PNG, 5 MB, no-overwrite, TTL 30m/5m) + `storage_test.ts` PASS. **Hosted bucket `smartshop-media` NOT VERIFIED.** |
| **Public Catalog & Shop (4/7 PUB)** | **DONE (LOCAL, merged `main`)** | `GET /categories`, `/products`, `/products/{id}`, `/shops/{id}` (`7e3ae53`). |
| **Identity (`GET/PATCH /me`, `POST /seller-applications`)** | **DONE (LOCAL, merged `main`)** | Migration `20261211180000` + `identity.ts` (`7e3ae53`). |
| **Checkout & Orders (`002-checkout-orders`: 13/13 route)** | **DONE (LOCAL, merged `main`)** | Cart (`c8ce591`), Addresses (`28a01af`), Checkout (`e24909c`), Orders (`b1c48f9`). |
| **Admin Governance (`004-admin-governance`: 5/5 route)** | **DONE (LOCAL, merged `main`)** | Migration `20261211190000` + `admin.ts` + `app_role_reader` + `audit_logs` nguyên tử (`08be422`). |
| **Seller Products & Storage (`005-seller-catalog-storage`: 4/4 route)** | **DONE (LOCAL, merged `main`)** | Sprint 9: `20261211200000` + `storage.ts` + `seller_products.ts` + trigger bảo vệ `moderation_hidden_at` & cột danh mục + `DB-CONC-02/05`. **Hosted NOT VERIFIED.** |
| **Video Commerce (`006-video-ai` `V1–V8`: 8/8 route)** | **LOCAL PG #15 + HTTP PASS (Storage/Quota mock)** | Migration #15 + `seller_videos.ts`, `public_videos.ts`, `video_storage.ts`, `video_quota.ts`. Đạt HTTP + PG `app_runtime` thật (`upload → verify MP4 → link → publish`, Guest `feed/playback/products`, Admin hide, Q6, 2-conn concurrency). **Redis thật PASS riêng ở 12C. Supabase Storage TUS/Range thật và Hosted NOT VERIFIED.** |
| **AI Shopping Assistant (`006-video-ai` `A1`: 1/1 route)** | **LOCAL PG #15 + LIVE GEMINI PASS** | `ai_chat.ts` (`POST /ai/chat`), quyền `C` và truy vấn Guest tham số hóa trên `app.public_catalog_products` và `app.categories` (0 thêm DB grant), lọc PII, chống prompt injection, hậu kiểm ID thuộc tập ứng viên, đọc lại giá/tồn/trạng thái từ PG trước khi trả, timeout 8s (`504 AI_TIMEOUT`). **Redis thật PASS riêng ở 12C. Gemini thật đạt 32/32 ca tại 12C.1. Hosted chưa triển khai.** |

## 2. Quyết định kỹ thuật & Allowlist đã chốt (Local)

- **Internal non-recursive role lookup:** `app_role_reader` (`NOLOGIN NOBYPASSRLS`, 0 bảng sở hữu) + `app.is_authenticated_admin()` (`SECURITY DEFINER`, `row_security=on`, chỉ cấp cho `app_writer`).
- **Defense-in-depth Triggers (`app_owner`):** `products_protect_moderation_hidden_at_trg` trên `app.products` và `videos_protect_update_trg` trên `app.videos` bảo vệ cột bất biến, chuyển trạng thái `upload_status`, thời hạn và tách biệt cột kiểm duyệt Admin với Seller.
- **Public Views (`app_catalog_reader`):** `app.public_catalog_products` và `app.public_catalog_shops (id, name)` (đúng **15 cột `SELECT`** cho `app_runtime`, được tái sử dụng nguyên trạng cho truy xuất ứng viên của `POST /ai/chat`).
- **Allowlist `EXECUTE` cho `app_runtime` (đúng 42 hàm `SECURITY DEFINER`, `search_path=pg_catalog, pg_temp`, `row_security=on`):**
  - Cart (3), Addresses (3), Checkout (4), Orders (7, `R07 Option A`), Identity (3), Admin (6, `R08`), và **Seller Catalog & Storage (6)**: `list_seller_products(...)`, `create_seller_product(...)`, `assert_seller_product_owner(uuid)`, `update_seller_product(uuid, jsonb, jsonb)`, `resolve_seller_product_image_path(uuid, uuid)` (thuộc `app_writer`) + `resolve_public_product_image_path(uuid, uuid)` (Guest-only, thuộc `app_catalog_reader`).
  - Q5 thêm 7 hàm Seller thuộc `app_writer` và 3 hàm Guest thuộc `app_catalog_reader` theo [10 chữ ký được duyệt](../../specs/006-video-ai/contracts/q5-review.md). Hai helper video và trigger INVOKER không cấp `EXECUTE` cho runtime.
  - 3 helper nền `SECURITY INVOKER` + `is_authenticated_admin()` bị từ chối với `app_runtime`/`PUBLIC`.

## 3. Bằng chứng kiểm thử

### Sprint 10E · 18/12/2026 · Hội tụ Edge + PostgreSQL #15 local cô lập (`feat/backend-video-api`)

- **Kiểm tra tĩnh & Offline (`exit 0`):** `deno check` 2 entrypoint, `deno lint` (45 tệp, 0 lỗi), và `deno task test:foundation` (`127 passed, 0 failed, 69 ignored`).
- **Media & Quota Hardening (Phase B):** Bộ xác minh `verifyMp4Video` kiểm tra tệp MP4 H.264+AAC đa chunk thật (`real_h264_aac_faststart.mp4`, `real_h264_aac_tailmoov.mp4`), `co64`, đối chiếu thời lượng `mvhd`/`tkhd`/`mdhd`/`stts`, toàn bộ bảng mẫu `stsc`/`stsz`/`stco` nằm trọn trong `mdat`, framing NAL H.264 mẫu đầu, ngân sách đọc Range `<= 8,5 MB` và timeout `5s` (lỗi Range/timeout trả `503 MEDIA_UNAVAILABLE`). `video_quota.ts` bổ sung `createFailClosedQuotaStore` cho production khi thiếu Redis và `createRedisRestQuotaStore` (atomic Lua `EVAL` qua HTTPS).
- **Tích hợp HTTP Gateway + PostgreSQL 17.12 `#15` (`app_runtime` SCRAM, `exit 0`):** `video_ai_access_test.ts` đạt `1/1` ca JWT offline, `1/1` ca sealed `#14` (`8/8` tuyến Video đóng `503`), và `2/2` ca HTTP `Deno.serve` + PG `#15` thật cho cả `V1–V8` (upload → finalize đồng thời 2 kết nối → rollback liên kết sai → publish → Guest feed/playback/products với ảnh `005` → Q6 ẩn sản phẩm → Admin hide `004` ghi đúng 1 audit và chặn `V6/V7/V8` + chặn Seller mở lại → hết hạn `410` / từ chối codec `422` bền vững / xóa mềm `204` lặp) lẫn `POST /ai/chat` (cận giá nghiêm ngặt `< 300.000`, mở đúng `/products/{id}`, cập nhật/loại ứng viên khi Seller đổi giá hoặc tồn trên kết nối thứ hai trong lúc chờ LLM).
- **Hồi quy trên cluster 15 migrations (`exit 0`, không cộng trùng với ca offline):** Chạy lại trọn bộ SQL Q5 (`schema_test` `PASS|16|16|0|[]`, `video_ai_q5_acl_test.sql` `42` hàm / `15` barrier runtime / `0` DML, `video_ai_q5_roles_test.sql`, `video_ai_rls_test.sql`, `video_ai_logic_test.sql`), ca HTTP E2E của `public_videos_test.ts`, và các ca DB/sealed của 8 bộ `*_access_test.ts` trước đó (`Cart` 9 DB + 1 sealed, `Addresses` 6 DB + 1 sealed, `Checkout` 5 DB + 1 sealed, `Orders` 4 DB + 1 sealed, `Identity/Gateway` 4 DB + 1 sealed, `Admin` 3 DB + 1 sealed, `Seller Products` 2 DB + 1 sealed, `Public Catalog` 4 runtime `GET/DENY`) đều `0 failed`. [Chi tiết lệnh chạy](../../specs/006-video-ai/quickstart.md).
- **Chưa kiểm chứng tại mốc 10E (xem cập nhật 12C ở §4):** Redis thật (Q3), Gemini Flash thật & bộ 30 câu `T019` (Q4), Supabase Storage TUS/Range thật, đo P95 & thiết bị Web/Android/iOS (`T023`), và toàn bộ Hosted Supabase Cloud.

### Sprint 10B · 18/12/2026 · local cô lập

- Project Lead duyệt [Q5](../../specs/006-video-ai/contracts/q5-review.md) chỉ cho PostgreSQL local cô lập. [Migration #15](../../supabase/migrations/20261218120000_video_ai_rls.sql) thêm 8 policy, chỉ bỏ writer khỏi barrier video_products, thêm trigger bảo vệ cập nhật video và giữ kiểm duyệt 004. Không thêm quyền runtime trên bảng hoặc cột.
- [Runner](../../supabase/tests/database/video_ai_local.ps1) PostgreSQL 17.12 loopback, đăng nhập SCRAM app_runtime trực tiếp có đối chiếu pg_stat_activity, exit 0, tự dừng và dọn cluster. T009, S01–S02 nền 005, S02 sau #15 và schema trước/sau đạt. [ACL](../../supabase/tests/database/video_ai_q5_acl_test.sql) khớp 42 chữ ký, owner, cấu hình definer, 15 cột đọc, 0 direct DML, 15/0 barrier runtime/writer.
- [Kiểm quyền](../../supabase/tests/database/video_ai_rls_test.sql) đạt 40/40 từ chối trực tiếp, 3/3 non-Admin, kiểm context rollback và commit. [Kiểm riêng writer/reader](../../supabase/tests/database/video_ai_q5_roles_test.sql) chặn vượt cột, quyền chéo của Admin kiêm Seller, gỡ kiểm duyệt và lộ đường dẫn. Audit đúng một lần.
- [Luồng runtime](../../supabase/tests/database/video_ai_logic_test.sql) đạt cô lập Seller, terminal và expiry, thay tập nguyên tử, rollback, Guest, Q6, phân trang, moderation và xóa mềm. [Cạnh tranh](../../supabase/tests/database/video_ai_concurrency.ps1) đạt 5/5, đã quan sát chờ khóa thực. [Chi tiết và lệnh chạy](../../specs/006-video-ai/quickstart.md).
- Chưa kiểm chứng Storage, MP4 thực, Redis, Gemini, 9 handler, P95, thiết bị hoặc Hosted của 006. Số liệu Sprint 9 bên dưới giữ làm mốc lịch sử.

### Sprint 9 · 11/12/2026

- **Offline Deno 2.9.8:** `deno fmt --check`, `deno lint`, `deno check` 2 Edge entrypoints, và `deno task test:foundation` (`115 passed, 0 failed`, bao gồm `storage_test.ts` `T020` + Seller JWT offline) PASS.
- **Local PostgreSQL 17.12 (`app_runtime` thật, 0 role fixture):**
  - `seller_products_access_test.ts` sealed baseline (13 migration): `1 passed, 0 failed` (cả 4 route Seller trả `503 SERVICE_UNAVAILABLE`).
  - `schema_test.sql` (14 migration): `PASS|16|16|0|[]`.
  - `seller_catalog_rls_test.sql` (14 migration): `S01–S02` PASS + live probe `S03` PASS (đã phát hiện & vá kẽ hở permissive-OR Buyer/Seller trên `app.products` ngay lúc test).
  - `seller_products_access_test.ts` (14 migration): `3 passed, 0 failed` (JWT offline + `TC-AUTH-06`/`TC-PROD-01` trọn vòng Storage/Public signing/revocation + 2-kết-nối `DB-CONC-02` & `DB-CONC-05`).
  - Hồi quy đủ **7 bộ test trước** trên DB 14 migration (`46/46` ca thực chạy): Admin (`4/4`), Identity/Gateway (`6/6`), Public Catalog (`7/7`), Orders (`5/5`), Checkout (`7/7`), Addresses (`7/7`), Cart (`10/10`) đều PASS.
- **Hosted Supabase Cloud:** **NOT VERIFIED**.

## 4. Blockers & Quyết định còn mở

- **Q3** Upstash Test thật + HTTP local PASS ở 12C, không chạy lại. **Q4** PostgreSQL 17.12 SCRAM #15 + HTTP local + Gemini Free Tier thật đạt 32/32 ở 12C.1, 17 generation, 15/15 ID và link đúng, sai giá/tồn 0/30, 0 lỗi. Lần 12C dừng vì 503 tại Q10 được giữ riêng ở §5 của bằng chứng.
- **Hosted Gate:** Phê duyệt riêng trước khi áp dụng migration `#6–#15`, tạo bucket private `smartshop-media`, deploy `T019`, chạy `T016` hoặc diễn tập `T011`.

## 5. Nhiệm vụ tiếp theo

1. Giữ kết quả T019 đã đạt. Quyền một lượt 12C.1 đã dùng hết. Lead báo Hosted read-only preflight PASS, triển khai chưa duyệt. Không truy cập Hosted trong 12C.1.
2. Phối hợp Frontend Member A đo P95, kiểm thử phát video/tua trên Web, Android và ghi riêng iOS (`T023` → `docs/testing/video-ai-platform.md`).
3. Chỉ hợp nhất nhánh và áp dụng lên Hosted sau khi có phê duyệt cổng Hosted riêng.


## Sprint 11C · Recovery, release review

- Baseline 38/38 handler local, 15 migration giữ nguyên; Q5 local kiểm lại đúng 42 EXECUTE, 15/0 barriers runtime/writer, 15 cột SELECT, 0 direct DML trên login SCRAM app_runtime.
- Foundation 131 PASS/72 ignored, check 2 entrypoint và lint 47 file PASS; 3 ca HTTP loopback PASS. PostgreSQL 17.12 runner exit 0: 20 ca còn thiếu evidence (7 Context, 10 Catalog, 3 Catalog access), sealed #14 1, HTTP #15 Video/AI 2, T019 1 và 7 nhóm hồi quy #15 (33). [Lệnh và báo cáo](../../specs/006-video-ai/quickstart.md).
- H01/M01/M02: index stsd, overlap xuyên track, NAL framing mọi video sample trong giới hạn Q1 8 Range/2 MB/5s. Strong ETag, If-Match, strict Content-Range, bounded streaming. Ba reproduction được chặn ở local. H01/M02 còn chặn nghiệm thu media lớn thực tế khi vượt ngân sách, trả 503; chưa chứng minh full bitstream decode.
- H02/M04: structured intent có kiểm soát, generic catalog labels, không gửi raw question/free text catalog. Lọc trước cap ứng viên, đọc lại ID/giá/tồn. T019 PG #15 + mock provider 32 câu, 15/15 ID và link, 0/30 claim sai, 0 lỗi. Gemini thật chưa chạy.
- H03: `upload_url` chứa bucketName/objectName có URL-encode để tạo TUS metadata, không thêm trường API; mock HTTP scope/overwrite/resume/expiry PASS. M03: Redis TIME, atomic EVAL, TTL, pseudonymous HMAC keys, đủ 3 scope, fail closed; mock local PASS. M05 evidence đã bổ sung, L01 Q5 artifact đồng bộ.
- Local regression PASS. Hosted **NO-GO**: Q1 acceptance tệp thiết bị lớn và T023, Storage thật, Q3 Redis, Q4 Gemini, Hosted preflight/cổng triển khai riêng. Không có Cloud write hay thay đổi quyền/migration trong 11C.

## Sprint 12A & 12A.1 · Media & Storage Acceptance + Q1 PA-1 Closure (19/12/2026)

- **Quyết định Q1 (`PA-1 APPROVED` — Đã đóng blocker `503` cho video hợp lệ dung lượng lớn ở mức Local):**
  - Technical Lead phê duyệt `PA-1` ([review.md](../../specs/006-video-ai/review.md)): giữ nguyên 100% kiểm tra bắt buộc cấu trúc container/bảng mẫu + lấy mẫu payload H.264 đa điểm (đầu · giữa · cuối) tính từ bảng mẫu `stbl` trong đúng ngân sách `8 Range / 2.000.000 B / 5s` tại `supabase/functions/_shared/video_storage.ts`.
  - Kết quả đo thực tế (`video_q1_storage_acceptance_test.ts`):
    - **Small (`1.331 B` & `1,92 MB / 59,9s`, fast-start & tail-moov `co64`):** `PASS (200 ready)` — `2` Range reqs, `<= 1,92 MB` đọc, kiểm 100% `1.797` video samples.
    - **Medium (`12,5 MB / 30,0s`, fast-start & tail-moov):** `PASS (200 ready)` — `4` / `6` Range reqs, `~217,7 KB` đọc (`< 1 ms`, heap Δ `<= +242 KiB`).
    - **Near-limit (`49,95 MB / 59,9s`, fast-start & tail-moov `co64`):** `PASS (200 ready)` — `4` / `6` Range reqs, `~430,6 KB` đọc (`21,5%` trần `2 MB`, `< 1 ms`, heap Δ `<= +451 KiB`), đạt trọn luồng `V1 -> HTTP TUS (chunk 6 MB) -> V2 (200 ready)` trên HTTP Loopback.
    - **Invariants & H01 (`CLOSED LOCAL` cho cấu trúc + vùng lấy mẫu; giới hạn tồn dư đã công bố):** Từ chối `422 MEDIA_INVALID` mọi sai phạm `> 50 MB`, `> 60s`, `hvc1`, giả mạo `stts`, sai `stco`, `H01-R1` (`stsc 999`), `H01-R2` (overlap xuyên track), và `H01-R3` tại vùng lấy mẫu đầu (`#2`), giữa (`#898/#900`) và cuối (`#1796`) trên tệp `49,95 MB`. Đổi `ETag` giữa các Range, Range ngắn/sai `Content-Range` hoặc cạn ngân sách đều đóng an toàn `503 MEDIA_UNAVAILABLE` (không bao giờ trả `ready` khi hết ngân sách).
    - **Residual limitation:** Lỗi hỏng byte payload nằm ngoài vùng sample đầu/giữa/cuối trên tệp `> 2 MB` không nằm trong phạm vi đọc `<= 2 MB` (không tuyên bố full bitstream decode; hướng cải tiến sau MVP: Dedicated Media Processing Worker).
- **Storage & Phân tách Mức Bằng chứng:**
  - `Mock Storage`: `PASS MOCK`.
  - `HTTP Loopback Storage` (`Deno.serve` + `createSupabaseVideoStorageAdapter` thật): `PASS LOCAL` (9/9 mục TUS/resume/scope/overwrite/30m-vs-2h expiry/private bucket/signed playback/HTTP `206` + tệp `49,95 MB`).
  - `Real Local Supabase Storage`: `BLOCKED` (máy host thiếu `docker`, `supabase` CLI, `ffmpeg`/`ffprobe`).
  - `Actual Device Playable Media` (`T023`) & `Hosted Supabase Storage`: `NOT VERIFIED` (chờ cổng Hosted & phối hợp Member A).
- **Targeted Verification (`exit 0`):** `deno check` (9 tệp), `deno lint` (9 tệp), targeted offline (`11 passed, 0 failed, 3 ignored`), targeted HTTP loopback (`8 passed, 0 failed`), và `git diff --check` (`0` lỗi). Không sửa Redis, Gemini, AI Chat, Checkout, Gateway, SQL hay quyền DB.
