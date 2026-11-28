# SmartShop AI — Kế hoạch Backend Foundation, Giai đoạn 3.1.1

**Ngày audit** — 28/11/2026 · **Phụ trách Backend** — Thành viên B

## 1. Tóm tắt điều hành

**READY WITH CONDITIONS.** Có đủ tài liệu đã duyệt để soạn đặc tả Backend Foundation. Trước khi triển khai, nhóm cần chốt nhánh làm việc, duyệt đặc tả và kế hoạch kiểm thử, thống nhất môi trường Supabase được phép và người thu bằng chứng. Giai đoạn này chỉ tạo báo cáo audit và kế hoạch.

Phạm vi giữ nguyên **35 FR P0, 16 bảng nghiệp vụ `app`, 38 route Edge theo method + path** gồm **7 PUB và 31 có bảo vệ**. Auth SDK, truyền tệp Storage và các hàm PostgreSQL nội bộ nằm ngoài số đếm API. Phạm vi P1 loại trừ `FR-028`, `FR-029`, `FR-035`, `FR-039` và bốn bảng `video_likes`, `video_comments`, `chat_sessions`, `chat_messages`. Thanh toán chỉ mô phỏng, giỏ đa Seller và mỗi checkout xử lý các dòng được chọn của một Seller.

## 2. Kiểm tra repository

| Tài liệu nguồn | Phiên bản và trạng thái ghi trong tệp | Ràng buộc dùng trong kế hoạch |
| --- | --- | --- |
| [SRS](../SRS-SmartShop-AI-v1.1.md) | 1.1 · Approved · 22/11/2026 | Phạm vi FR, NFR, UC, BR, AC và TC. Web có Admin, Android có Customer và Seller, iOS ghi bằng chứng riêng. |
| [Hiến chương](../../.specify/memory/constitution.md) | 0.3.0 · Approved · 22/11/2026 | Duyệt đặc tả trước mã, kiểm tra tám nguyên tắc, truy vết từng FR P0, giữ bí mật phía server. |
| [ADR-001](../decisions/ADR-001-mvp-scope.md) | ADR-001 · Accepted · 22/11/2026 · Tệp dùng mã ADR, không ghi số phiên bản | Ghi rõ ngày nhóm phê duyệt. Bốn nhóm truy cập, ba kết quả đăng xuất, một Seller mỗi checkout. |
| [Kiến trúc](../architecture/SYSTEM-ARCHITECTURE-v1.0.md) | 1.0 · Approved · 24/11/2026 | Modular Monolith TypeScript trên Supabase, Web qua proxy, Expo gọi Edge trực tiếp, ranh giới chia sẻ ở §10. |
| [Thiết kế dữ liệu](../database/DATABASE-DESIGN-v1.0.md) | 1.0 · Approved · 24/11/2026 | 16 bảng P0, RLS, vai trò DB, checkout, media và seed. |
| [Thiết kế API](../api/API-DESIGN-v1.0.md) | 1.0 · Approved · 24/11/2026 | Danh sách route §4, hợp đồng §2–9, mặc định chưa kiểm chứng §12. |
| [Rà soát Phase 2](../reviews/phase-2-design-review.md) | Approved · 24/11/2026 · Tệp không ghi số phiên bản | Phê duyệt hai thành viên và quy tắc xóa đúng dòng đã mua. §5–8 giữ các điều kiện kiểm chứng Phase 3 và các ô rà soát cá nhân, phân công môi trường còn mở. |

Cả bảy tệp đều có. SRS §5 và ADR §6 còn câu ghi chờ chốt xử lý dòng giỏ. Áp dụng quyết định phê duyệt ngày 24/11 trong Review §3, §6, Kiến trúc §7, Database §9 và API §7 cho quy tắc này. Các tài liệu kỹ thuật xác định mức giữ kết quả checkout tối thiểu 24 giờ. Thời gian chờ, hạn báo giá và hành vi biên cần đo.

- **Git** — `main` tại `40f1906`, trùng ref cục bộ `origin/main`, working tree sạch trước audit. Chỉ có nhánh local `main` và remote-tracking `origin/main` cùng `origin/HEAD`. **Lỗi nhánh cho công việc tính năng** — hiện ở `main` và chưa có nhánh Backend Foundation. Báo cáo được tạo tại checkout hiện tại theo yêu cầu. Không chuyển nhánh.
- **Cây tệp** — 41 tệp được Git theo dõi trước audit, gồm `README.md`, `docs/`, `.specify/` và `.agents/skills/`. Kiểm tra cả tệp ẩn và tệp ngoài index. Chưa có `apps/`, `packages/`, `supabase/`, `specs/`, `tests/`, package manifest, workspace config, lockfile, CI hay cấu hình Supabase. Mã kiểm tra và script hiện có thuộc Spec Kit. Auth, DB nghiệp vụ, RLS, Edge, Storage, checkout, AI, Frontend và bộ kiểm thử ứng dụng đều mới ở tài liệu thiết kế trong checkout này.
- **Công cụ** — Git 2.53.0.windows.2, Node.js 24.14.1, `npm.cmd` 11.11.0, Corepack 0.34.6, `specify` 1.4.4. Không tìm thấy lệnh `pnpm`, `supabase`, `docker`, `psql` hoặc `deno` trên PATH. Tìm thấy `uv.exe` nhưng lệnh phiên bản trả `Access is denied`. Không dùng lệnh tự tải công cụ.
- **Môi trường** — Thiếu `.gitignore` gốc và `.env.example`. Kiểm tra `git check-ignore` cho `.env`, env lồng trong app và Supabase, thư mục tạm Supabase và `node_modules` đều chưa được bảo vệ. Kiểm tra tên tệp môi trường/khóa trong cây hiện tại và lịch sử Git cục bộ, cùng quét mẫu thông dụng trong cây hiện tại, chưa thấy ứng viên. Phạm vi kiểm tra có giới hạn, chỉ ghi tên tệp khi khớp và không in giá trị.

## 3. Kiểm tra Spec Kit

- Metadata dự án ghi `1.4.4.dev0`, cấu hình Codex skills, script PowerShell và số thứ tự tuần tự. CLI thực tế là `1.4.4` và xác nhận Codex là integration mặc định đã cài. `.specify/` chứa hiến chương, manifests, registry/workflow, script phân giải template, feature và prerequisites. Có năm template `spec`, `plan`, `tasks`, `checklist`, `constitution`. Có chín skill `$speckit-*` trong `.agents/skills/` gồm `specify`, `clarify`, `plan`, `checklist`, `tasks`, `analyze`, `implement`, `converge`, `constitution`.
- Windows PowerShell 5.1 mặc định chặn script. PowerShell 7.6.9 có sẵn trong runtime chạy được trình phân giải cho cả năm template với policy hiện tại. `check-prerequisites.ps1 -PathsOnly -Json` trả thiếu feature directory. Chưa có `specs/`, biến `SPECIFY_FEATURE_DIRECTORY`, `.specify/feature.json` hoặc `.specify/extensions.yml`. Không có hook Git đã cấu hình để dựa vào khi tạo nhánh. `.specify/feature.json` là con trỏ theo checkout và được ignore.
- Workflow `speckit` có cổng duyệt Spec và Plan, sau đó đi từ Tasks thẳng sang Implement. Vận hành từng skill theo §7 để có bước Clarify và cổng rà soát sau Tasks. `docs/SPEC-KIT-START.md` là hướng dẫn khởi tạo cũ, dẫn SRS 1.0 và `packages/shared`. Bám SRS 1.1 và `packages/contracts` theo thiết kế đã duyệt. Template Tasks ghi kiểm thử tùy chọn, hiến chương VI và `NFR-011` yêu cầu ghi nhiệm vụ kiểm thử cho mọi FR P0.

## 4. Ma trận quyền sửa theo thành viên

Các đường dẫn bên dưới là phân công đề xuất theo Kiến trúc §10 và vai trò A/B. Cả hai xác nhận trong lần review đặc tả đầu tiên.

| Đường dẫn | Người sửa và yêu cầu rà soát |
| --- | --- |
| `supabase/config.toml`, `supabase/migrations/`, `supabase/functions/`, `supabase/seed.sql`, `supabase/tests/` | **B** phụ trách cấu hình, Auth, SQL/RLS, Edge, fixture và kiểm thử backend. `seed.sql` và thư mục tests là vị trí đề xuất. A review nếu đổi cách tích hợp, header, biến công khai hoặc fixture dùng chung. |
| `apps/web/`, `apps/mobile/` | **A** sửa UI, phiên, Next.js proxy và Expo adapter. B cung cấp hợp đồng, fixture và bằng chứng Backend. |
| `packages/contracts/`, `specs/<feature>/` | **A và B cùng review** kiểu công khai, bảng method/path, validation, lỗi và ca đối chiếu. Mỗi tính năng có một người điều phối đặc tả. |
| `package.json`, workspace/config và lockfile gốc, `.gitignore`, `.env.example`, CI gốc, `.specify/`, `.agents/` | **A và B cùng review** phần ảnh hưởng hai bên. Con trỏ feature là trạng thái cục bộ theo checkout. |
| `docs/plans/` và tài liệu backend mới | **B** soạn phạm vi backend. Tài liệu Approved và mọi thay đổi phạm vi, API hay mô hình bảo mật cần nhóm duyệt theo hiến chương. |

## 5. Kế hoạch triển khai kiến trúc Backend

1. **Auth và quyền.** Dùng Supabase Auth cho email/mật khẩu, làm mới, khôi phục qua redirect allowlist và đăng xuất. Hồ sơ tham chiếu `auth.users.id`. Khởi tạo hồ sơ và quyền Customer idempotent từ danh tính đã xác minh. Vai trò hiện hành từ `user_roles` và quan hệ sở hữu. Seller kế thừa quyền mua. Admin được cấp theo từng thao tác. Chốt ba kết quả đăng xuất theo UC-01, gồm phiên cục bộ, refresh token và hiệu lực access token đã cấp. [Supabase Auth sign-out](https://supabase.com/docs/guides/auth/signout)
2. **Schema và migrations.** Tạo theo thứ tự phụ thuộc `profiles`, `user_roles`, `seller_applications`, `shops`, `categories`, `products`, `product_images`, `addresses`, `carts`, `cart_items`, `checkout_requests`, `orders`, `order_items`, `videos`, `video_products`, `audit_logs`. Theo Database §4, §6–8, đặt FK ghép cùng shop, UNIQUE, CHECK và index phục vụ quyền trước. DB lưu VND nguyên `bigint`, dùng số chính xác khi tính, API truyền chuỗi. Migration có thứ tự, chạy kiểm tra từ DB trống trên môi trường được phép ở bước Implement. Seed riêng, có nhiều tài khoản/shop, ~4 danh mục, 50 sản phẩm, 15 video có quyền sử dụng, giỏ đa Seller, hàng tồn một, đơn và snapshot nhất quán. Tài khoản Auth test tạo qua quy trình riêng. [Database §12](../database/DATABASE-DESIGN-v1.0.md#12-dữ-liệu-mẫu-demo)
3. **Truy cập DB.** Giữ `app` ngoài Data API. Thu hồi quyền mặc định của `PUBLIC`, `anon`, `authenticated`, rà default privileges của role tạo đối tượng và giữ `service_role` ngoài đường truy cập nghiệp vụ. `app_runtime` là LOGIN, chỉ có SELECT dưới RLS và EXECUTE allowlist. `app_writer` là NOLOGIN, sở hữu các hàm ghi `SECURITY DEFINER` với grants tối thiểu, `search_path` cố định và tên định danh schema. Cả hai chịu RLS, tách khỏi role sở hữu bảng, không có `BYPASSRLS` và runtime không được chuyển sang writer. Driver Deno dùng TLS, Supavisor transaction mode, pool nhỏ và tắt prepared statements đặt tên. [Supavisor](https://supabase.com/docs/guides/database/connecting-to-postgres)
4. **JWT và danh tính theo giao dịch.** Handler private xác minh chữ ký, issuer, audience, thời hạn và UUID `sub` của JWT người dùng đúng dự án. Mỗi giao dịch đặt `app.actor_id` và `app.actor_kind` cục bộ trên chính kết nối chạy truy vấn. Public dùng ngữ cảnh Guest tường minh, actor ID rỗng. RLS từ chối mặc định khi ngữ cảnh thiếu/sai, kiểm tra quyền đọc, quyền trên bản ghi mới và ranh giới chủ tài nguyên theo Database §8. Dùng truy vấn tham số hóa. Xác nhận qua pool sau commit, rollback và đổi người dùng.
5. **Hai Edge Functions và bộ quy ước dùng chung.** `api-v1-public` tắt `verify_jwt`, chỉ nhận các GET `/shops/{id}`, `/categories`, `/products`, `/products/{id}`, `/videos/feed`, `/videos/{id}/playback`, `/videos/{id}/products`. `api-v1-private` bật `verify_jwt`, kiểm tra lại JWT và quyền U/C/S/A cho 31 cặp ở API §4. Web thay tiền tố `/api/v1` đúng một lần qua proxy theo bảng route. Expo gọi `/functions/v1/<function>/<resource>`. Cả hai gửi `apikey` công khai, route private dùng Bearer người dùng. Dùng chung validation `snake_case`, `{data}`, `204` không body, cursor đục, lỗi `{error: {code, message, request_id}}`, `X-Request-Id`, `Retry-After` và `no-store` theo API §2, §6. A chuẩn hóa lỗi gateway hoặc mất mạng khi thiếu JSON nghiệp vụ. [Định tuyến Edge](https://supabase.com/docs/guides/functions/routing) · [Header và JWT](https://supabase.com/docs/guides/functions/auth-headers)
6. **Storage.** Bucket ảnh/video riêng tư. Backend kiểm tra Seller và shop trước khi cấp quyền ngắn hạn cho đúng khóa mới, không ghi đè. Video yêu cầu shop có ít nhất một sản phẩm đang bán. Client truyền byte thẳng với grant. Backend đối chiếu kích thước, định dạng thực, thời lượng/codec video và liên kết cùng shop trước khi công khai. Feed chỉ trả metadata. Route playback cấp link riêng sau khi kiểm tra trạng thái. Khi ẩn, gỡ khỏi feed và dừng cấp link mới. Đo riêng link cũ, cache và lỗi lệch giữa DB/Storage. [Cache URL ký](https://supabase.com/docs/guides/storage/cdn/smart-cdn)
7. **Checkout ở feature nghiệp vụ.** Báo giá ký, khóa UUID theo Customer, fingerprint có phiên bản và tra replay trước đọc lại giỏ/hạn báo giá. Commit điều phối rồi khóa hàng `FOR UPDATE NOWAIT`. Giữ thứ tự khóa Database §10.1. Ghi đơn, snapshot bất biến, trừ kho, xóa đúng dòng đã mua và ghi kết quả nguyên tử. Hủy đơn `pending` hoàn kho một lần và cạnh tranh với xác nhận trên hàng đơn. Kiểm chứng `200` replay, `202` đang xử lý, `409` khác payload, `410` cùng payload hết hạn và `503 CHECKOUT_OUTCOME_UNKNOWN`. Giữ kết quả ít nhất 24 giờ từ khi kết thúc và giữ nhận diện khóa chống dùng lại. [API §7](../api/API-DESIGN-v1.0.md#7-checkout-api-chi-tiết)
8. **AI ở feature nghiệp vụ sau danh mục.** Giới hạn theo Customer qua bộ đếm dùng chung. Trích điều kiện tiếng Việt, lấy danh mục công khai bằng truy vấn có tham số, gọi LLM phía server và xác minh lại ID, trạng thái, giá, tồn và thuộc tính. Dùng `no_match`, `503 AI_UNAVAILABLE` và `504 AI_TIMEOUT` theo API §9. Fallback chỉ áp dụng khi nhóm duyệt. [API §9](../api/API-DESIGN-v1.0.md#9-ai-api)

## 6. Ma trận phụ thuộc với Frontend

| Mốc | A cần hoàn thành | B thực hiện và thời điểm phụ thuộc |
| --- | --- | --- |
| Bắt đầu đặc tả và Backend cục bộ | Review vai trò, biên contract và quyết định dùng chung. Thống nhất package manager/workspace trước khi tạo manifest chung. | B soạn spec, lập ma trận quyền và thiết kế migration/fixture độc lập với mã A. Sau review, B triển khai DB, RLS, Edge và kiểm thử trực tiếp trên môi trường được phép. |
| Nghiệm thu phiên và API Web/Expo | Auth SDK, redirect Web/deep link Expo, phiên Web và CSRF nếu dùng cookie, lưu phiên mobile, proxy và adapter. Proxy chuyển đúng method/query/body/header, giữ status và các header API, không cache hay tự retry checkout. | B bàn giao URL/khóa công khai, tài khoản fixture và mẫu request/response. Test tích hợp hai nền tảng cần proxy và Expo adapter của A. |
| Nghiệm thu checkout, video và AI | Lưu cùng khóa/payload/quote theo tài khoản để đối soát checkout. Nối transport upload, player và trạng thái lỗi/thử lại tiếng Việt. Chuẩn bị thiết bị và trình duyệt. | B chạy concurrency, RLS, media và AI độc lập trước. A và B chạy ca đối chiếu Web/Expo sau khi A nối client. |

API Design 1.0 là nguồn chuẩn. Đề xuất `packages/contracts/` dẫn chiếu trực tiếp §2–9 cho bảng method/path/phân nhóm quyền, schema và fixture chung. A nhập kiểu công khai và route map cho client, B dùng cùng nguồn để kiểm tra handler và phản hồi. Khi tích hợp, chạy cùng tình huống qua Edge trực tiếp, Web proxy, Expo. So sánh status, body, quyền và header theo hợp đồng. Nếu import dùng chung gặp giới hạn bundling Deno, chốt cách sinh hoặc đóng gói từ cùng nguồn ở bước Plan. Không đưa adapter DB, Storage đặc quyền hay LLM vào đồ thị phụ thuộc của client.

## 7. Quy trình phát triển theo đặc tả

**Feature đề xuất** — `001-backend-foundation` tại `specs/001-backend-foundation/`, B chủ trì. Đặc tả tập trung vào kết quả kiểm chứng được của nền tảng, gồm ranh giới Guest/xác thực, quyền theo hàng, phiên, khả năng tái lập DB và giao tiếp đồng nhất. Dẫn `FR-001`–`FR-005`, `UC-01`, `NFR-004/005/010/011/012/014/015` và truy vết các nhóm bảng tới FR tương ứng trong Database §13. Chi tiết driver, grants và file layout thuộc Plan.

1. **Spec → Clarify** — Sau khi nhóm xác nhận nhánh, B dùng `$speckit-specify` soạn `spec.md` tiếng Việt, rồi `$speckit-clarify` ghi quyết định ảnh hưởng nghiệm thu. Trưởng nhóm duyệt đặc tả trước Plan. Hai thành viên dùng cùng `specs/<feature>/`. Với tính năng có cả backend và frontend, phân task A/B trong cùng bộ artifact.
2. **Plan → Tasks** — Dùng `$speckit-plan` cho `plan.md` và dữ liệu/hợp đồng tham chiếu khi cần. Kiểm tám nguyên tắc trước và sau thiết kế. Dùng `$speckit-checklist` và `$speckit-tasks` ghi rõ owner, phụ thuộc, file, AC và TC. Giữ `.specify/feature.json` theo checkout, hoặc chọn `SPECIFY_FEATURE_DIRECTORY` đúng feature trong phiên làm việc.
3. **Review → Implement** — Dùng `$speckit-analyze`, đối chiếu FR → UC/AC → task → TC/code → bằng chứng và xử lý vi phạm bắt buộc. A/B review phần chung, ghi xác nhận về môi trường và owner. Sau đó mới dùng `$speckit-implement`. Khi cần, `$speckit-converge` rà phần thiếu. PR dẫn các mã FR/UC/TC và NFR/BR liên quan. Commit/push do người phụ trách thực hiện theo hiến chương.

## 8. Phân rã công việc và ưu tiên

Các nhánh dưới đây là đề xuất. Mỗi dòng có tiêu chí nghiệm thu riêng và điều kiện hoàn thành. Các task có thay đổi mã bắt đầu sau cổng review của feature tương ứng. Ký hiệu nguồn **KT** là Kiến trúc, **DB** là Thiết kế dữ liệu, **API** là Thiết kế API, **RV** là Rà soát Phase 2.

### Đặc tả và nền tảng

| ID / Phạm vi | Nguồn | Owner · Phụ thuộc | Git branch | Bàn giao | Tiêu chí nghiệm thu | Kiểm thử | DoD |
| --- | --- | --- | --- | --- | --- | --- | --- |
| BF-01 · Đặc tả và Clarify | Hiến chương I/VIII, SRS FR-001–005 và NFR-004/005/011/014/015, RV §8 | B chủ trì, A review phần chung · Nhánh được nhóm xác nhận | `001-backend-foundation` | Một `spec.md`, checklist yêu cầu và quyết định Clarify | AC đo được, giữ đủ biên P0 và chỉ rõ quyết định chặn bước kế tiếp | Rà FR/UC/AC/TC, đối chiếu 16 bảng và 38 route | Trưởng nhóm duyệt đặc tả, A/B xác nhận biên phối hợp |
| BF-02 · Plan, Tasks và Review | Hiến chương I/VI/VIII, RV §4–8 | B, A review · BF-01 | `001-backend-foundation` | Plan, tasks, ma trận quyền/TC và phân công bằng chứng | Chốt môi trường, điều kiện đạt, owner kiểm chứng, quyết định cản nền tảng được giải quyết | Constitution Check, checklist, analyze | Hai bên review phần dùng chung, ghi nhận cổng triển khai |
| BF-03 · Môi trường và secrets | KT §6/10, SRS NFR-005/010/015 | B Supabase, A đồng review file gốc · BF-02 | `001-backend-foundation` | CLI/stack đã chốt, cấu hình local, mẫu env và quy tắc ignore | Thiết lập lặp lại được, cấu hình công khai tách khỏi bí mật | Kiểm version, ignore, secret scan và cấu hình local | A/B review tệp gốc, môi trường sạch có kết quả kiểm |
| BF-04 · Schema và seed | DB §3–8/12, SRS NFR-006/015 | B · BF-03 | `001-backend-foundation` | Migrations DDL, seed cơ sở và hướng dẫn tạo tài khoản/khôi phục | Đúng 16 bảng P0, ràng buộc và seed cơ sở nhất quán | DB trống, inventory bảng, CHECK/FK/UNIQUE, seed và khôi phục thử | Có bằng chứng tái lập. Bổ sung fixture phụ thuộc theo từng feature và thử khôi phục bộ demo đầy đủ ở P0-VERIFY |
| BF-05 · Grants, RLS và ngữ cảnh pool | DB §8, KT §6, RV §5, SRS NFR-004/014 | B · BF-04. Ghép cấu hình JWT của BF-06 khi thử qua Edge | `001-backend-foundation` | Roles, grants, RLS, lớp kết nối và kiểm thử DB | Từ chối sai quyền, không lẫn actor qua giao dịch | Kiểm Data API, grants/EXECUTE, Guest, hai user/shop, commit/rollback | B ghi kết quả trên Supabase được phép trước khi mở tích hợp nghiệp vụ |
| BF-06 · Auth và khung Edge/contract | API §2–6, KT §3/6/10, NFR-004/005/010 | B backend, A review contract · BF-03. Khung Edge có thể phát triển song song với BF-05 | `001-backend-foundation` | Cấu hình Auth, hai entrypoint, middleware và fixture contract | Ranh giới 7/31 đúng, lỗi và header đúng chuẩn, chỉ gắn handler nghiệp vụ đã có feature duyệt | Bảng route, JWT thiếu/sai/hết hạn/sai dự án, lỗi gateway, header/cache | Contract chung được A/B review. B ghép BF-05 để kiểm chứng JWT thật và ranh giới Edge trên Supabase bằng ca kiểm thử, giữ nguyên danh sách route |
| BF-07 · Quyền Storage nền | DB §11, API §8/12, NFR-005/013/014 | B, A review giao tiếp upload · BF-03/04, BF-05 để kiểm quyền | `001-backend-foundation` | Bucket riêng tư, policy và fixture đối tượng | Quyền theo đúng đối tượng, shop và thời hạn. Tệp chưa xác minh nằm riêng tư | Từ chối đọc trực tiếp, quyền sai đối tượng/shop, hết hạn và ghi đè | Có bằng chứng ranh giới Storage. Luồng upload/phát đầy đủ ở feature nghiệp vụ |

### Tính năng nghiệp vụ P0

| ID / Phạm vi | Nguồn | Owner · Phụ thuộc | Git branch | Bàn giao | Tiêu chí nghiệm thu | Kiểm thử | DoD |
| --- | --- | --- | --- | --- | --- | --- | --- |
| AUTH-001 · Tài khoản và duyệt Seller | SRS FR-001–007, UC-01/02, API §3/4.1/4.5 | B nghiệp vụ, A luồng phiên/UI · BF-05/06 | `002-auth-seller` | Hồ sơ, quyền hiện hành, hồ sơ Seller, quyết định Admin | Hồ sơ idempotent, một shop/Seller, audit cùng quyết định, hành vi đăng xuất đúng chính sách | TC-AUTH-01–08, TC-ADMIN-02 và ca đăng ký/khôi phục còn thiếu | Bằng chứng Auth, quyền và audit. A/B đối chiếu luồng phiên |
| CATALOG-002 · Cửa hàng, sản phẩm và ảnh | SRS FR-008–013, API §4.1–4.2, DB §10.1/11 | B nghiệp vụ, A UI · AUTH-001, BF-07 | `003-catalog` | Catalog công khai, quản lý sản phẩm/ảnh | Lọc đúng trạng thái, chủ shop, giá/kho chính xác dưới khóa | TC-PROD-01, TC-AUTH-06, ca phân trang/ảnh và tồn kỳ vọng cũ với fixture | Ca catalog đạt. ORDER-003 chạy lại kiểm chứng kho qua DB-CONC-02/05 |
| ORDER-003 · Giỏ, địa chỉ, checkout và đơn | SRS FR-014–021, UC-05–08, DB §9–10, API §7 | B giao dịch, A đối soát client · CATALOG-002 | `004-checkout-orders` | Quote/checkout, giỏ, địa chỉ, lịch sử và xử lý đơn | Một đơn/khóa, chỉ xóa dòng đã mua, hoàn kho một lần, replay đúng hợp đồng | TC-ORDER-01–08, DB-CONC-01–08 | Có bằng chứng hai kết nối, timeout trước/sau commit và kiểm tra dữ liệu sau ca |
| VIDEO-004 · Video gắn sản phẩm | SRS FR-022–027, UC-09/10, DB §11, API §8 | B xử lý và quyền, A upload/player · CATALOG-002, BF-07 | `005-video` | Phiên tải, xác minh, gắn, feed, playback và quản lý | Video đủ điều kiện mới công khai, sau ẩn dừng cấp link, liên kết đúng shop | TC-VIDEO-01/02, tệp sai/hết hạn, cache và P95 phát | Bằng chứng tệp, quyền và phát trên thiết bị đã chốt |
| AI-005 · Trợ lý mua sắm | SRS FR-030–034, UC-12, NFR-007, API §9/12 | B tích hợp, A giao diện · CATALOG-002, quyết định LLM/rate limit | `006-ai-shopping` | Handler AI, truy xuất, xác minh và báo cáo đánh giá | 100% ID gợi ý nằm trong tập truy xuất, giá/tồn/thuộc tính có căn cứ | TC-AI-01/02, ≥30 truy vấn, timeout, quota, đầu ra sai và log | Số đo và bằng chứng đạt theo UC-12, xác nhận dữ liệu ra khỏi backend đúng phạm vi |
| ADMIN-006 · Giám sát và kiểm duyệt | SRS FR-036–038, UC-14/15, API §4.5, NFR-012/014 | B nghiệp vụ, A Web Admin · AUTH-001, CATALOG-002, ORDER-003, VIDEO-004 | `007-admin-moderation` | Danh sách, ẩn nội dung và audit | Chỉ Admin, đúng trường đã duyệt, nội dung ẩn khỏi bề mặt công khai | TC-ADMIN-01/02, kiểm quyền và trường trả về | Web Admin và DB đối chiếu quyền, audit và hiệu lực ẩn |
| P0-VERIFY · Nghiệm thu liên nền tảng | NFR-001/002/003/004/009/011/015, RV §5 | A thiết bị/client, B backend/demo · Các feature P0 | `008-p0-verification` | Ma trận bằng chứng và số đo demo | Luồng phân bổ đạt, mỗi FR có AC, TC và kết quả theo nền tảng | TC-PLAT-01/02, so contract, P95 và khôi phục | Ghi Web/Android, bản dựng và từng luồng iOS, nêu rõ mục chưa kiểm chứng |

Thứ tự ưu tiên từ BF-01 đến BF-04, sau đó BF-05/06/07 theo phụ thuộc và hội tụ ở kiểm chứng nền tảng. Luồng nghiệp vụ đi từ Auth đến Catalog. Checkout, Video và AI có thể tiến hành sau Catalog khi điều kiện riêng đã đạt. Admin nối kiểm duyệt và giám sát sau các phân hệ liên quan.

## 9. Checklist môi trường và bí mật

- [ ] A/B chốt package manager, phiên bản công cụ và cách chạy local trên Windows. B chốt Supabase CLI, Docker nếu dùng stack local, môi trường Supabase thật được phép và quyền thao tác. Chốt tài khoản gửi email thử/SMTP, redirect Web và deep link Expo.
- [ ] A/B review quy tắc ignore env thật, thư mục build/cache, `node_modules/` và dữ liệu tạm Supabase. Mẫu env chỉ chứa tên biến và placeholder. Kiểm lại đường dẫn lồng nhau bằng `git check-ignore` và quét bí mật trước review.
- [ ] Web/Expo chỉ cấu hình URL dự án và publishable key cho phần công khai. JWT phiên qua cơ chế Auth, không ghi log. DSN runtime, mật khẩu DB, khóa ký báo giá, khóa đặc quyền Supabase/Storage, SMTP và LLM ở kho bí mật phía server theo môi trường. Tách quyền migration khỏi DSN runtime.
- [ ] B kiểm log, bundle và fixture bằng dữ liệu giả. Dùng mã tương quan, lọc token, URL ký, thông tin nhận hàng và câu hỏi thô. Chốt người quản lý quota và chi phí, backup, thử khôi phục, thời hạn giữ và dọn dữ liệu demo.

## 10. Chiến lược bảo mật và kiểm thử

| Lớp | Điều kiện đạt và bằng chứng |
| --- | --- |
| Quyền, JWT và DB | B kiểm ma trận Guest/Customer/Seller/Admin theo method/path, chủ hàng, trường dữ liệu, RLS và quyền hàm. Dùng JWT thật, lặp hai tài khoản/hai shop trên pool qua commit và rollback, thử truy cập schema `app` qua Data API và kiểm quyền khi thiếu ngữ cảnh. **100% ca quyền P0 đạt** theo NFR-004. |
| Checkout và kho | B dùng ít nhất hai kết nối DB độc lập, đồng bộ tại khóa/commit. Thử cùng khóa giống/khác payload khi đang xử lý và sau commit, rớt trước/sau commit, biên `replay_until`, tồn một, tồn kỳ vọng cũ, lỗi giữa ghi, hủy lặp và hủy cạnh tranh xác nhận. Đối chiếu số đơn, snapshot, tồn và cả dòng giỏ đã chọn/chưa chọn. |
| Media | B kiểm loại, cỡ, codec/thời lượng, metadata sai, hết hạn, tệp mồ côi và liên kết sai shop. A đo tua/phát trên thiết bị và điều kiện mạng đã chốt. Sau ẩn, feed và cấp link mới loại video. Đo hiệu lực link đã cấp và P95 khởi phát **dưới 3 giây** với mẫu chuẩn hóa. |
| AI | B kiểm ≥30 truy vấn tiếng Việt, tỷ lệ ID hợp lệ, thông tin sai và không có kết quả. Thử timeout, quota, đầu ra lỗi và dữ liệu thay đổi sau truy xuất. Kiểm dữ liệu gửi LLM, log và bundle. |
| Nền tảng và demo | A cung cấp trình duyệt, thiết bị và bản dựng. B cung cấp fixture, số đo P95 GET danh sách/chi tiết **dưới 1 giây** loại trừ mạng client và bằng chứng thử khôi phục ít nhất một lần. Cả hai ghi kết quả đạt/không đạt/chưa kiểm chứng, phiên bản, cấu hình và mã TC. |

## 11. Rủi ro và quyết định còn mở

| Cần chốt hoặc kiểm chứng | Khi nào và ai chịu trách nhiệm |
| --- | --- |
| Nhánh `main`, chưa có feature và chưa chốt quyền đối với file chung | A/B xác nhận biên sở hữu và nhánh trước BF-01. Dùng PowerShell 7 đã kiểm được cho Spec Kit. |
| Môi trường chạy, quyền Supabase, trình duyệt/thiết bị iOS và ngân sách demo | A/B chốt kế hoạch ở BF-02. B thu bằng chứng trên Supabase thật, A chủ trì bằng chứng client. |
| Phạm vi thu hồi refresh token, hạn access token, yêu cầu vô hiệu hóa sớm, email và phương thức lưu phiên | A/B làm rõ trong BF-01/02. B kiểm thực tế ở BF-06/AUTH-001. |
| Danh sách trường Admin và trường nhận hàng Seller | A/B duyệt danh sách cho phép trước các feature liên quan. Admin lấy trường tóm tắt theo API và loại dữ liệu nhận hàng. |
| Tương thích TLS, driver/pool, gateway JWT, mức chờ và thất lạc phản hồi checkout | B kiểm BF-05/06 và ORDER-003. A kiểm mapping gateway và đối soát trên client. Giữ thời hạn báo giá, timeout và backoff ở trạng thái đề xuất theo API §12.1 tới khi có số đo. |
| Media, cache và chi phí egress | B chốt cùng A cơ chế xác minh nội dung thực và transport. MP4 H.264/AAC, 60 giây, 50 MB, ảnh 5 MB, phiên upload 30 phút và link phát 5 phút là mốc thử từ API §12.1. Đo trên bucket và thiết bị thực. |
| Bộ đếm dùng chung, nhà cung cấp LLM, quota và fallback | B đề xuất cơ chế dùng chung giữa các instance, kiểm `429` và `Retry-After` trước khi bật cho checkout, media và AI. A/B duyệt ngân sách, dữ liệu gửi nhà cung cấp và quyết định fallback. Kế hoạch giữ nguyên danh sách bảng P0. |

## 12. Đánh giá sẵn sàng

**READY WITH CONDITIONS.** Hai đợt phê duyệt có căn cứ trong Git và tài liệu. Bản audit đã xác nhận phạm vi và công cụ Spec Kit cần để bắt đầu đặc tả. Triển khai còn phụ thuộc nhánh tính năng, phê duyệt artifact, cấu hình local/Supabase, bảo vệ env và kế hoạch kiểm chứng ở Phase 3. Quyền, giao dịch đồng thời, media, AI và tích hợp đa nền tảng hiện ở trạng thái chưa kiểm chứng.

**Nhiệm vụ Backend tiếp theo duy nhất — BF-01.** Sau khi nhóm xác nhận nhánh, B soạn đặc tả dùng chung `001-backend-foundation` bằng `$speckit-specify`, ghi kết quả `$speckit-clarify` và trình duyệt đặc tả theo hiến chương.
