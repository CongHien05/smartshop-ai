# Backend Foundation — Kiểm tra sẵn sàng môi trường T001

**Ngày kiểm tra** — 28/11/2026 (Asia/Bangkok) · **Phụ trách** — Thành viên B
**T001 — DONE.** Xem [nghiệm thu cuối tại §16](#16-kết-luận-sẵn-sàng-t001--29112026). Kết quả audit ban đầu và các lần gỡ chặn được lưu bên dưới.

## 1. Kiểm kê môi trường

| Hạng mục | Trạng thái | Bằng chứng |
| --- | --- | --- |
| Nhánh và commit gốc | READY | `chore/be-t001-environment` ở `4daa4bb`, trùng `main` cục bộ. Working tree sạch lúc bắt đầu. Commit BF-02 `baebc85` là tổ tiên của HEAD, đã merge qua PR #2. |
| Theo dõi remote | NOT VERIFIED | Git báo `refs/remotes/origin/main` không hợp lệ và xác minh commit trả lỗi. Kiểm kê căn cứ vào HEAD và `main` cục bộ. |
| Tài liệu | READY | Có spec, plan, tasks, quickstart, mô hình dữ liệu, hợp đồng tham chiếu và hai checklist BF-02. Kiểm tra prerequisites của Spec Kit thành công. Tài liệu Approved Giai đoạn 1–2 khớp mốc `40f1906`. |
| Cổng Hiến chương I | NEEDS APPROVAL | BF-01 ghi **Approved by Backend Lead** trong phạm vi quy định. Chưa thấy bản ghi trưởng nhóm phê duyệt đặc tả để viết hoặc sửa mã ứng dụng theo Hiến chương I và plan. |
| Checklist Spec Kit | NOT VERIFIED | `requirements.md` đã đánh dấu 16/16 về chất lượng đặc tả. `foundation-review.md` còn 12/12 mục chưa đánh dấu. Mốc review BF-02 được nêu trong yêu cầu, còn checklist chưa có xác nhận của người review. |
| Manifest và cấu hình dự án | MISSING | Chưa có manifest/lockfile theo dõi cho Node hoặc Deno, thư mục cấu hình Supabase, migration, seed, bộ test, `.gitignore` gốc hoặc `.env.example`. Package manager cấp dự án chưa được chốt trong repository. |

[Hiến chương](../../.specify/memory/constitution.md) · [Spec BF-01](../../specs/001-backend-foundation/spec.md) · [Plan BF-02](../../specs/001-backend-foundation/plan.md) · [Tasks](../../specs/001-backend-foundation/tasks.md) · [Audit Phase 3.1](../plans/PHASE-3-1-BACKEND-FOUNDATION.md)

## 2. Phiên bản công cụ

| Công cụ | Kết quả kiểm thực tế | Trạng thái |
| --- | --- | --- |
| Windows | Windows 10 Pro 22H2 x64, build 19045.6466 | READY cho audit. Hỗ trợ Docker Desktop và khả năng chạy container trên máy này còn NOT VERIFIED. |
| PowerShell | Phiên audit dùng PowerShell 7.6.9 (Core). Windows PowerShell 5.1.19041.6456 cũng có sẵn. | READY. Spec Kit prerequisites đã chạy được trong PowerShell 7. |
| Git, Node.js, npm | Git 2.53.0.windows.2, Node.js 24.14.1, npm 11.11.0 | READY ở mức lệnh phiên bản. |
| Corepack và package manager | Corepack 0.34.6, pnpm 11.25.0. Công cụ có sẵn trong máy. Repository chưa có manifest hoặc lockfile để xác nhận lựa chọn của dự án. | READY ở mức phiên bản, NOT VERIFIED ở cấp workspace. |
| Supabase CLI | Không tìm thấy trên PATH và các vị trí shim người dùng đã kiểm. | MISSING trong phiên audit. |
| Docker CLI / Docker Desktop | Không tìm thấy lệnh Docker hoặc executable tại đường dẫn mặc định đã kiểm. | MISSING trong phiên audit. |
| Docker Engine / WSL | Không thấy dịch vụ hay named pipe Docker đã kiểm. `wsl.exe` có sẵn, truy vấn `wsl --status` trả mã 50. | NOT VERIFIED. Chưa có kết quả phiên bản Engine hay khả năng chạy Linux containers. |
| Deno CLI | Không tìm thấy trên PATH và các vị trí người dùng đã kiểm. Dự kiến dùng cho tác vụ `test:foundation` trong T002. | MISSING trong phiên audit. |
| Spec Kit | CLI 1.4.4. Metadata Codex trong repo ghi 1.4.4.dev0. Có 9 skill gồm specify, clarify, plan, tasks, checklist, analyze, implement, converge và constitution. | READY cho kiểm tra đầu vào. Dùng script prerequisites chỉ đọc với feature hiện tại. |
| Auth SDK / driver PostgreSQL | Chưa có phiên bản được pin. B cần ghi phiên bản tương thích với Deno, cấu hình ký JWT và Supavisor trước các ca tương ứng. | NOT VERIFIED. Phương án dự kiến theo [research.md](../../specs/001-backend-foundation/research.md). |

## 3. Điều kiện phát triển local

1. B xác nhận máy được phép và có container runtime hỗ trợ Linux containers. Nếu dùng Docker Desktop, đối chiếu tình trạng hỗ trợ Windows, WSL 2 hoặc backend được chọn, ảo hóa, RAM và dung lượng đĩa. Sau đó ghi phiên bản Docker CLI và Engine từ kết nối local. Hiện **NOT VERIFIED** khả năng chạy stack. [Yêu cầu Docker trên Windows](https://docs.docker.com/desktop/setup/install/windows-install/)
2. B chuẩn bị và ghi phiên bản Supabase CLI, Deno và cách gọi CLI trong môi trường được phép. Khi chọn bản CLI, đối chiếu cách tạo `supabase/config.toml` theo T002. Hướng dẫn CLI hiện có cả cấu hình JSONC và TOML. Chưa chạy khởi tạo hoặc tải image trong audit. [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) · [Điều kiện chạy Edge local](https://supabase.com/docs/guides/functions/quickstart)
3. Sau T001, T002 khởi động stack local cô lập và T003 chuẩn bị ignore/mẫu env. Hai task có thể chạy song song. Hoàn tất quy tắc ignore trước khi lưu cấu hình thật trong workspace. Migration, seed và bootstrap fixture theo T004 trở đi cần hai task nền này. Kiểm kê schema và diễn tập khôi phục là hai bằng chứng riêng. Chưa có stack hoặc artifact triển khai để thực hiện các bước này. [Quickstart](../../specs/001-backend-foundation/quickstart.md)

## 4. Điều kiện Supabase Dev/Test hosted

| Điều kiện | Trạng thái | Bằng chứng cần bổ sung |
| --- | --- | --- |
| Môi trường được phép và phạm vi quyền | NEEDS APPROVAL | B ghi tham chiếu phê duyệt cho dự án Dev/Test, quyền được cấp và phạm vi thao tác thử. Repository chưa có cấu hình hoặc dấu vết liên kết dự án đã kiểm. |
| Truy cập thực tế | NOT VERIFIED | Chưa có dự án cụ thể được xác nhận để thử. Audit kiểm dấu hiệu local và biến hiện diện, không đăng nhập hoặc gửi yêu cầu hosted. |
| Auth và JWT | NOT VERIFIED | B ghi cấu hình ký, issuer/audience dự kiến, hạn token thực tế và phiên bản SDK. Xác nhận redirect Web, Expo deep link và tài khoản thử trước kiểm JWT thật. Kiểm cơ chế `scope: 'local'` theo mốc Auth. |
| Schema, migration và RLS | MISSING | T002/T003 tạo tiền đề cho T004. Sau đó cần môi trường local cô lập, quyền migration riêng, mặc định từ chối và kiểm kê đủ 16 bảng P0. Kết quả RLS và chặn schema `app` qua Data API vẫn NOT VERIFIED. |
| Supavisor transaction mode | NOT VERIFIED | B xác nhận pool transaction mode, TLS, driver tương thích, role hạn quyền và cách gắn ngữ cảnh trong cùng giao dịch. Sau khi triển khai, thu bằng chứng trên Dev/Test cho hai danh tính và Guest qua commit/rollback, cùng kết quả ngữ cảnh thiếu/sai. |
| Storage và Edge hosted | NOT VERIFIED | Cần môi trường và bộ ca được phép. B ghi riêng kết quả quyền đối tượng, gateway và handler theo bề mặt thực tế đã kiểm. |

[Database Design §8/§11](../database/DATABASE-DESIGN-v1.0.md) · [API Design §2–3](../api/API-DESIGN-v1.0.md) · [Điều kiện kiểm chứng Giai đoạn 3](../reviews/phase-2-design-review.md)

## 5. Quyền sở hữu secrets

- **READY về phân công.** B quản lý secrets phía server theo BF-01 OPEN-02. Quyền migration, quyền runtime và quyền phục vụ ca thử được tách. Kho bí mật và quyền cấp thực tế cho từng môi trường còn **NOT VERIFIED**.
- B cung cấp secrets trực tiếp cho tiến trình được phép từ kho theo môi trường. Git, log, fixture, bằng chứng và gói dựng client loại JWT, refresh token, khóa đặc quyền, DSN, mật khẩu và URL ký. Các mẫu cấu hình trong repository chỉ chứa tên biến và placeholder.
- Kiểm namespace Supabase, DB, Postgres, Web/Expo công khai và biến công cụ chỉ trong tiến trình audit. Kết quả **0 biến khớp**. Trạng thái này không xác nhận cấu hình của tiến trình hoặc môi trường khác.

| Nhóm biến đã kiểm tên | Trạng thái trong tiến trình audit |
| --- | --- |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | NOT SET |
| `SUPABASE_ACCESS_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_PASSWORD` | NOT SET |
| `DATABASE_URL`, `APP_RUNTIME_DATABASE_URL` | NOT SET |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | NOT SET |
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | NOT SET |

Tên trong bảng là phạm vi dò kiểm, chưa phải danh sách biến được pin. Không có tệp env/khóa theo dõi trong phạm vi mẫu đã kiểm. Các đường dẫn env điển hình và metadata liên kết Supabase chưa được ignore ở gốc. T003 cần bổ sung và kiểm chứng quy tắc ignore. [Spec BF-01, OPEN-02](../../specs/001-backend-foundation/spec.md)

## 6. Chính sách reset an toàn

**READY về nguyên tắc thông báo. NOT VERIFIED về diễn tập.**

- **Local.** B xác nhận đích là DB thử nghiệm cục bộ cô lập và dữ liệu có thể tái tạo. Khi đến mốc đã được phép, dùng chế độ local tường minh của Quickstart. Ghi commit migration, seed, danh tính giả và kết quả kiểm sau reset. Thử phục hồi riêng trong môi trường cô lập và lưu kết quả độc lập với lần reset.
- **Hosted Dev/Test.** Trước reset hoặc thay cấu hình Auth ảnh hưởng tích hợp, B thông báo A trong kênh phối hợp dự án về đích, cửa sổ dự kiến, ảnh hưởng và cách khôi phục. B xác nhận đích, phạm vi được phép và nhu cầu sao lưu trước thao tác. Khi hoàn tất, B báo trạng thái fixture và Auth để A chọn thời điểm chạy lại. Lịch và thông báo cụ thể chưa được ghi vì chưa có đợt reset.
- Bằng chứng chỉ ghi môi trường theo bí danh, commit, phạm vi, thời gian và kết quả đã lọc. Giai đoạn audit chỉ ghi chính sách và cách kiểm.

## 7. Yêu cầu dữ liệu thử

**MISSING bộ fixture chạy được.** B chuẩn bị dữ liệu tổng hợp cho môi trường riêng. Guest tiếp cận dữ liệu công khai mà không cần tài khoản. Cần ít nhất hai Customer, hai Seller thuộc hai shop và một Admin thử cho ca quyền Foundation. Dữ liệu có tài nguyên riêng của từng chủ, tài nguyên khác shop, trạng thái công khai/hạn chế và đối tượng Storage giả với phạm vi rõ. Fixture có mã trung tính để A dùng đối chiếu mà không cần chia sẻ secrets.

Seed độc lập với đăng nhập. B tạo tài khoản Auth giả theo quy trình backend đã duyệt, sau đó ánh xạ UUID do Auth cấp cho dữ liệu nghiệp vụ phụ thuộc. Tách tối thiểu Foundation khỏi bộ demo mở rộng ở Database §12. Hồ sơ reset ghi bộ fixture dùng và cách tạo lại tài khoản, sử dụng kênh được phép cho thông tin đăng nhập thử. [Mô hình dữ liệu BF-02](../../specs/001-backend-foundation/data-model.md) · [Database Design §12](../database/DATABASE-DESIGN-v1.0.md)

## 8. Bàn giao cấu hình công khai

**READY về ranh giới. NOT VERIFIED về cấu hình đã cấp và tích hợp.**

- B bàn giao cho A Supabase URL và publishable key của Dev/Test đã xác nhận, kèm thông tin redirect/deep link, phiên bản fixture, vai trò thử và trạng thái route. Quyền đăng nhập thử cấp qua kênh riêng. JWT của người dùng được cấp trong luồng Auth và dùng khi gọi route bảo vệ theo contract.
- A giữ cài đặt công khai đúng môi trường Web/Expo và kiểm lỗi gọi nhầm môi trường. B và A đối chiếu ở mốc tích hợp bằng ít nhất một ca PUB, một ca bảo vệ và một ca lỗi, với dữ liệu giả. Ghi riêng trình duyệt, Android và trạng thái iOS. [Hợp đồng tham chiếu BF-02](../../specs/001-backend-foundation/contracts/api-v1.md) · [Spec BF-01, OPEN-01/04/05](../../specs/001-backend-foundation/spec.md)

## 9. Phụ thuộc còn thiếu

| Trạng thái | Việc cần có | Mốc |
| --- | --- | --- |
| NEEDS APPROVAL | Bổ sung bản ghi phê duyệt triển khai theo Hiến chương I. Reviewer xử lý trạng thái checklist dùng cho cổng `$speckit-implement`. | Trước phần triển khai cần phê duyệt. |
| MISSING / NOT VERIFIED | Supabase CLI, Docker CLI, Deno CLI; Docker Engine local, điều kiện WSL/ảo hóa và phiên bản tương thích chưa được xác nhận. | Trước khởi tạo stack và cấu hình tác vụ local theo T002. |
| MISSING | Quy tắc ignore gốc, mẫu env, local config, migration, seed và fixture. | T002/T003, sau đó các task DB và test tương ứng. |
| NEEDS APPROVAL / NOT VERIFIED | Phạm vi dự án Dev/Test, quyền B, kho secrets, thông báo A, cấu hình Auth và thiết bị dùng khi tích hợp. | Trước ca hosted và trước mốc bàn giao tương ứng. |

## 10. Checklist sẵn sàng và đối chiếu nghiệm thu

| Mục | Trạng thái | Bằng chứng/việc còn lại |
| --- | --- | --- |
| T001 · Nhánh, commit, tài liệu và phiên bản hiện có | READY | Báo cáo đã ghi kết quả Git, rà tài liệu và danh sách phiên bản có thể chạy. |
| T001 · Cổng triển khai cần phê duyệt | NEEDS APPROVAL | Chưa thấy bản ghi trưởng nhóm. Checklist reviewer của BF-02 còn mục chưa đánh dấu. |
| BF-AC-01 · Tái lập và khôi phục | NOT VERIFIED | Đã xác định quy trình và thiếu phụ thuộc. Chưa có lần khởi động stack, đếm bảng trên DB chạy thật hoặc khôi phục DB/seed. |
| BF-AC-02 · Không lộ bí mật | NOT VERIFIED | Audit chỉ dò tên biến, tệp theo dõi và ignore mẫu. Báo cáo được rà riêng. Mẫu env, log runtime, fixture và bundle chưa có bằng chứng kiểm. |
| BF-AC-08 · Truy vết và bằng chứng | READY cho mẫu, NOT VERIFIED cho ca chạy | T001 liên kết BF-FR-01/07, BF-SR-01 và AC tương ứng. Bằng chứng hosted, JWT, RLS, Storage và tích hợp cần ghi theo ca thực tế. |
| T001 · Hoàn tất task | BLOCKED | Thiếu phê duyệt, toolchain và xác nhận phạm vi Dev/Test. Ô T001 trong `tasks.md` vẫn để mở. |

## 11. Mẫu thu bằng chứng

| Trường | Nội dung cần ghi |
| --- | --- |
| Mã và truy vết | ID task, BF-AC, mã ca thử và nguồn yêu cầu. |
| Đích và quyền | Bí danh local/Dev/Test, commit, phạm vi được phép, tham chiếu phê duyệt trong kênh giới hạn, người kiểm và thời điểm Asia/Bangkok. |
| Công cụ và dữ liệu | Phiên bản CLI, Engine, Deno và SDK/driver liên quan. Ghi bản fixture hoặc bí danh vai trò và bề mặt kiểm local, hosted hoặc client. |
| Kỳ vọng, kết quả và trạng thái | Ghi câu lệnh đã lọc, điều kiện đầu vào, kỳ vọng, kết quả thực tế và đạt/không đạt/chưa kiểm chứng. Ghi lý do và người phụ trách nếu chưa chạy. |
| Bằng chứng đã lọc | Liên kết báo cáo/log đã lọc. Đối chiếu không chứa PII, giá trị env, JWT, refresh token, khóa, DSN, mật khẩu hoặc URL ký. |

## 12. Việc tiếp theo

1. B lấy và ghi bản phê duyệt triển khai theo Hiến chương I, xử lý cổng review áp dụng và xác nhận phạm vi môi trường local/Dev-Test cùng đầu mối quyền, secrets và thông báo A. Chỉ đóng T001 khi các điều kiện T001 có bằng chứng.
2. **T002** bắt đầu sau T001, khi Supabase CLI và Docker Engine local khả dụng, phiên bản đã ghi và điều kiện dùng Deno cho `test:foundation` đã chốt. Chạy thử stack ở mốc này theo quyền được phép.
3. **T003** cũng phụ thuộc T001. Thêm ignore và mẫu env chỉ dùng placeholder, đối chiếu tên cấu hình công khai tại mốc phối hợp A/B. Kiểm `git check-ignore` và rà mẫu trước khi lưu cấu hình thật trong workspace.

## 13. Theo dõi gỡ chặn T001 — 28/11/2026

Kết quả dưới đây bổ sung cho audit ban đầu. Trạng thái T001 vẫn **BLOCKED**.

### 13.1. Git preflight và nguyên nhân `origin/main`

- Nhánh `chore/be-t001-environment` vẫn ở `4daa4bb`, trùng `main` cục bộ. Chỉ báo cáo T001 xuất hiện ngoài index. `git remote -v` cho thấy `origin` dùng cùng URL GitHub qua HTTPS cho fetch và push. Refspec fetch hiện theo dõi các nhánh từ xa dưới `refs/remotes/origin/`.
- `git show-ref --verify refs/remotes/origin/main` trả mã 128. Tệp loose `refs/remotes/origin/main` dài 41 byte và toàn byte NUL, nên Git không đọc được object ID. Bản ghi packed cùng tên trỏ tới `b67fb4f`, được `git cat-file -t` xác nhận là commit có trong kho cục bộ. Bản ghi packed này cũ hơn lịch sử của `main` cục bộ. `origin/HEAD` cũng chưa phân giải được.
- Lần đầu `git fetch --dry-run --no-write-fetch-head --no-auto-maintenance origin` trong sandbox không kết nối được GitHub. Khi thử lại ngoài sandbox với quyền đã cấp, Git kết nối được nhưng dừng với `fatal: bad object refs/remotes/origin/main`, mã thoát 1. HEAD, working tree và tệp ref hỏng của lần kiểm này giữ nguyên. Lỗi đọc ref cục bộ đã có bằng chứng. Đầu nhánh `main` hiện tại trên remote vẫn **NOT VERIFIED**. [Cấu trúc ref Git](https://git-scm.com/docs/gitrepository-layout) · [Git fetch và dry-run](https://git-scm.com/docs/git-fetch)

**Phương án chờ người dùng chọn**

1. **Tạo clone sạch ở thư mục khác.** Giữ repository hiện tại và báo cáo chưa commit. Xác nhận nhánh từ xa và commit gốc trong clone mới trước khi chuyển đúng báo cáo hoặc các thay đổi local cần giữ.
2. **Khôi phục tại chỗ.** Sao lưu nguyên trạng tệp loose bị lỗi ra ngoài vùng refs. Sau khi người dùng duyệt và kiểm lại OID packed, thay nội dung loose lỗi bằng OID commit cục bộ đã xác minh. Sau đó chạy `git show-ref --verify` và fetch dry-run lại. Chỉ xem kết quả là đã đồng bộ với remote sau một lần fetch cập nhật được phép và kiểm tra ref mới.

Chưa thực hiện phương án nào. Lỗi này chặn việc xác minh đồng bộ qua `origin/main`. Audit và đối chiếu tài liệu theo `main` cục bộ đã hoàn tất.

### 13.2. Người phê duyệt và mẫu ghi nhận

**NEEDS APPROVAL.** Hiến chương I giao quyền phê duyệt đặc tả trước khi viết hoặc sửa mã ứng dụng cho **trưởng nhóm dự án**. Tài liệu đã kiểm chưa định danh người giữ vai trò này. BF-01 ghi duyệt của Backend Lead để bàn giao sang BF-02. Review BF-02 và trạng thái merge PR xác nhận mốc tài liệu, còn bản ghi triển khai của trưởng nhóm chưa có bằng chứng. Kiểm lại `requirements.md` là 16/16 và `foundation-review.md` là 0/12 mục đã đánh dấu. Việc xác nhận từng mục thuộc người review. [Hiến chương I](../../.specify/memory/constitution.md) · [Spec BF-01](../../specs/001-backend-foundation/spec.md) · [Checklist BF-02](../../specs/001-backend-foundation/checklists/foundation-review.md)

**Mẫu trống để trưởng nhóm điền trong PR hoặc hồ sơ dự án**

| Trường | Nội dung cần điền |
| --- | --- |
| Người phê duyệt và vai trò | Tên người duyệt thực tế và căn cứ người đó là trưởng nhóm |
| Ngày và căn cứ | Ngày, commit đặc tả/plan được duyệt, liên kết PR hoặc bản ghi có thể kiểm chứng |
| Phạm vi | Backend Foundation và các task được phép bắt đầu, nêu rõ phạm vi local và hosted nếu có |
| Kết luận | Phê duyệt, phê duyệt có điều kiện hoặc chờ bổ sung |
| Điều kiện và bằng chứng | Người chịu trách nhiệm, điều kiện còn lại, tham chiếu checklist và mốc kiểm lại |
| Xác nhận | Tài khoản hoặc chữ ký thực của người có thẩm quyền, để trống cho tới khi họ xác nhận |

### 13.3. Toolchain kiểm lại và cách chuẩn bị

| Hạng mục | Kết quả thực tế | Phiên bản và cách chuẩn bị đề xuất |
| --- | --- | --- |
| Windows và WSL 2 | Windows 10 Pro 22H2 x64, build 19045.6466. `wsl --status` trả 50 và `wsl --version` trả 1. Truy vấn trạng thái WSL/Virtual Machine Platform/Hyper-V, CIM và `systeminfo` không đọc được trong phiên này. LanmanServer đang chạy và khởi động tự động. Ổ workspace còn khoảng 92,8 GiB. WSL 2, ảo hóa firmware, SLAT, RAM và hỗ trợ hệ điều hành cho Docker Desktop đều **NOT VERIFIED**. | Ưu tiên máy Windows 11 x64 còn trong vòng hỗ trợ, ví dụ 25H2, hoặc máy phát triển được phép khác có runtime tương thích. Trước khi cài Docker Desktop qua WSL 2, quản trị viên xác nhận WSL 2.1.5 trở lên, ảo hóa/SLAT, ít nhất 8 GB RAM và điều kiện Windows theo tài liệu Docker. Windows 10 22H2 đã hết hỗ trợ thông thường. Chưa xác nhận chính sách hỗ trợ riêng cho máy đang audit. [Windows lifecycle](https://learn.microsoft.com/en-us/windows/release-health/supported-versions-windows-client) · [Docker trên Windows](https://docs.docker.com/desktop/setup/install/windows-install/) · [Cài đặt WSL](https://learn.microsoft.com/en-us/windows/wsl/install) |
| Docker Desktop / Engine | **MISSING** Docker CLI và Desktop ở các điểm dò. Chưa thấy dịch vụ hoặc named pipe đã kiểm. **NOT VERIFIED** phiên bản Engine và Linux containers. | Ứng viên Docker Desktop Windows x64 **4.100.1** trên máy đáp ứng điều kiện. Dùng bộ cài từ trang phát hành chính thức và đối chiếu checksum phát hành. Sau khi được phép cài/chạy, kiểm `docker version` có cả Client và Server, cùng chế độ Linux tại endpoint local. [Release notes và bộ cài Docker](https://docs.docker.com/desktop/release-notes/#41001) |
| Supabase CLI | **MISSING** trên PATH. | Ứng viên nhánh **v2.stable**, lấy **2.122.1** làm mốc đối chiếu và chọn bản vá v2 được duy trì tại thời điểm duyệt. Kênh Windows chính thức là bucket `supabase` của Scoop và gói `supabase-v2-stable`. Sau khi được phép chuẩn bị, ghi phiên bản chính xác từ `supabase --version`, xác nhận `config.toml` và cờ `--local` theo Quickstart. CLI v3 là mặc định mới và có thay đổi cú pháp/mặc định, nên việc chọn v3 cần rà lại Quickstart trước khi dùng. [Supabase CLI trên Windows](https://supabase.com/docs/guides/local-development/cli/getting-started) · [Release v2.122.1](https://github.com/supabase/cli/releases/tag/v2.122.1) · [Thông báo CLI v3 và kênh v2](https://github.com/orgs/supabase/discussions/52779) |
| Deno | **MISSING** trên PATH. | Ứng viên Deno **2.9.8** cho tác vụ test local. Dùng gói WinGet chính thức `DenoLand.Deno` nếu có đúng phiên bản hoặc binary Windows x64 từ release kèm SHA-256. Sau khi được phép cài, kiểm `deno --version` và ghi riêng khả năng tương thích với Edge Dev/Test. [Cài Deno](https://docs.deno.com/runtime/getting_started/installation/) · [Release Deno](https://github.com/denoland/deno/releases/tag/v2.9.8) |
| Node.js, npm, pnpm | **READY** ở mức lệnh phiên bản. Node 24.14.1, npm 11.11.0, pnpm 11.25.0. | Dùng Node **24.x LTS**, chọn bản vá phù hợp khi pin workspace. Giữ npm 11.x hiện có cho công cụ chạy npm. pnpm 11.x là ứng viên tương thích Node 24 nếu workspace sau này chọn pnpm. Chưa chọn package manager thay cho A/B và chưa cần cài lại ba công cụ này để hoàn tất audit. [Lịch phát hành Node.js](https://nodejs.org/en/about/previous-releases) · [Yêu cầu Node cho pnpm 11](https://pnpm.io/blog/releases/11.0) |

Khi đã được phép chuẩn bị môi trường, dùng các bước sau cho các công cụ còn thiếu.

1. Trên máy đã xác nhận đủ điều kiện, lấy bộ cài Docker Desktop Windows x64 từ trang phát hành và so SHA-256 theo nguồn Docker. Sau khi cài và khởi động Engine local được phép, dùng `docker version` để xác nhận cả Client và Server.
2. Nếu đã có Scoop, dùng `scoop bucket add supabase https://github.com/supabase/scoop-bucket.git` khi chưa có bucket, rồi `scoop install supabase-v2-stable`. Ghi bản thực tế bằng `supabase --version` và đối chiếu `supabase db reset --help` theo Quickstart.
3. Nếu có WinGet, tra `winget show --id DenoLand.Deno --exact --versions`. Khi catalog có ứng viên đã duyệt, dùng `winget install --id DenoLand.Deno --exact --version 2.9.8`. Nếu catalog thiếu bản đó, dùng archive Windows x64 và đối chiếu checksum chính thức trước khi thêm binary vào PATH.

Các phiên bản đề xuất chưa được cài hoặc xác minh chạy cùng nhau. Chưa tải package, bật tính năng Windows hoặc khởi động container.

### 13.4. Phương án local và hosted

| Phần | Xử lý bằng kế hoạch ngay | Điều kiện cần tài khoản, thiết bị hoặc quyền thực |
| --- | --- | --- |
| Local Supabase | B dùng stack Linux containers trên máy được phép, dữ liệu giả, cấu hình tách hosted. Cố định phiên bản CLI, Engine và Deno. Kiểm lần khởi động sạch và diễn tập phục hồi ở các task tương ứng. | **MISSING / NOT VERIFIED.** Máy chạy container, quyền chuẩn bị công cụ và Engine local hoạt động. Chỉ thử stack sau khi các điều kiện mở T002 đạt. |
| Dev/Test hosted | B chỉ định dự án Supabase phi sản xuất riêng với Production và dùng dữ liệu giả, secrets và quyền truy cập riêng. A dùng cấu hình công khai và tài khoản Auth thử cho tích hợp. | **NEEDS APPROVAL.** Người quản lý Supabase xác nhận dự án, phạm vi truy cập và quyền cấp cho B. B cần quyền thao tác DB/Edge/Storage theo công việc được giao. Các thay đổi project settings cần người có quyền tương ứng phê duyệt hoặc thực hiện. Nếu gói hỗ trợ quyền theo dự án, giới hạn B vào Dev/Test. Nếu quyền cấp tổ chức sẽ lộ Production, dùng tổ chức Dev/Test tách biệt hoặc để người quản lý thực hiện thao tác đặc quyền. A không cần quyền Dashboard để gọi ứng dụng. [RBAC Supabase](https://supabase.com/docs/guides/platform/access-control) |
| Secrets và reset | B giữ bí mật trong kho theo môi trường, ghi chủ quản và các đầu ra phải lọc. Tách quyền bootstrap/migration khỏi quyền runtime. Trước reset Dev/Test hoặc đổi Auth ảnh hưởng tích hợp, thông báo A phạm vi, thời gian, tác động, khả năng phục hồi và tình trạng sau thao tác. | **NOT VERIFIED.** Cần kho bí mật và người có quyền thật, dữ liệu giả có thể tái tạo, cùng phê duyệt đích/phạm vi cho lần reset cụ thể. Chỉ cấp quyền runtime theo thiết kế Approved sau khi đã có cấu hình. |
| Bằng chứng và bàn giao | B dùng mẫu ở §11, ghi riêng local, Dev/Test và Web/Expo. A nhận URL và publishable key đúng môi trường, vai trò giả, redirect và deep link theo BF-01. | **NOT VERIFIED.** Cần cấu hình Auth đã chốt, quyền thử và ca chạy thật trước khi ghi đạt cho JWT, RLS, Edge, Storage hoặc Supavisor. |

### 13.5. Kết luận và điều kiện mở task

- **Đã làm rõ** nguyên nhân Git, commit gốc, phạm vi phê duyệt và phương án chuẩn bị công cụ. Mẫu phê duyệt và phương án phân quyền đã sẵn sàng để người có thẩm quyền xác nhận.
- **Còn chặn T001** là bản ghi phê duyệt triển khai, kết quả review cần thiết, phạm vi Dev/Test được phép và xác nhận toolchain local. Khôi phục `origin/main` chờ người dùng chọn phương án và cần được xác minh riêng trước khi dựa vào ref đó để đồng bộ.
- **T002** chờ T001 đủ bằng chứng, Supabase CLI và Docker Engine local khả dụng, phiên bản Deno được chốt và máy đáp ứng điều kiện Windows/container.
- **T003** chờ T001 đủ bằng chứng. Chuẩn bị ignore và mẫu env dùng placeholder theo tên cấu hình đã thống nhất. Kiểm ignore trước khi lưu cấu hình thật.
- **T001 — BLOCKED.** Ô T001 vẫn mở. Các nghiệm thu môi trường local chạy thật, hosted, JWT, RLS và Supavisor vẫn **NOT VERIFIED**.

## 14. Cập nhật Cloud-first — 29/11/2026

Mục này cập nhật điều kiện đang áp dụng. Các mục audit local, lỗi ref và đề xuất toolchain cũ ở trên là bằng chứng lịch sử.

### 14.1. Kiểm kê repository và bằng chứng dự án

| Hạng mục | Trạng thái | Căn cứ |
| --- | --- | --- |
| Git trên clone mới | READY | `smartshop-ai-clean`, nhánh `chore/be-t001-environment`, HEAD `84f4b26`, working tree sạch trước cập nhật. Ref `origin/main` cục bộ phân giải được tới `4daa4bb`. BF-02 và hồ sơ T001 đã có. Bảy tài liệu Approved khớp mốc `40f1906`. |
| Cloud Dev/Test | Do người dùng quan sát | Người dùng đã tạo `smartshop-ai-dev`, vùng **South Asia (Mumbai)**, mục đích Development/Testing, chỉ dữ liệu giả. Người dùng quan sát Healthy trên Dashboard và cho biết đã có URL cùng publishable key. |
| Local và công cụ | Điều kiện local đã hoãn | Giai đoạn này dùng Cloud Dev/Test. Docker/WSL 2 không còn là điều kiện mở T002/T003. Node `24.14.1`, npm `11.11.0`, pnpm `11.25.0` và Specify `1.4.4` đã kiểm. Supabase CLI và Deno hiện không tìm thấy trên PATH. |
| CLI và runtime Cloud | NOT VERIFIED | Chưa đăng nhập, link, đối chiếu ref/quyền, kiểm lịch sử migration/dry-run hoặc chạy DB/JWT/RLS/Edge/Storage/Supavisor. Dashboard Healthy là bằng chứng người dùng báo về dự án. |
| Phê duyệt | NEEDS APPROVAL | Trưởng nhóm phê duyệt đặc tả trước khi viết mã theo Hiến chương I. Duyệt BF-01 của Backend Lead và quyết định đổi sang Cloud chưa thay bản ghi đó. Backend Lead review lại BF-02, đặc biệt bằng chứng T010/T011 và đích phục hồi. |

### 14.2. Công cụ, quyền và điều kiện trước migration

- Phương án mới pin Supabase CLI **3.4.0**, dùng `npx supabase@3.4.0` từ Node 24 và một tệp `supabase/config.jsonc`. Cần quyền tải gói trước khi kiểm phiên bản. Deno dùng cho ca ngoại tuyến ở mốc liên quan. B xác minh phiên bản trước khi áp dụng kế hoạch mới. [Cài CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) · [Release 3.4.0](https://github.com/supabase/cli/releases/tag/v3.4.0)
- B quản lý Dev/Test, secrets và thực hiện triển khai trong phạm vi được cấp. Người quản lý dự án xác nhận quyền đọc CLI và quyền riêng cho migration, Auth/Storage hoặc Edge. Tách quyền quản trị/migration/bootstrap khỏi runtime hạn quyền `app_runtime`. `service_role` không dùng cho runtime nghiệp vụ. A nhận cấu hình công khai của Dev/Test và tài khoản thử qua kênh được phép.
- Trước thao tác remote, B đối chiếu project ref với Dashboard, xác nhận quyền và đích Cloud Dev/Test, kiểm ignore cho metadata liên kết, xem lịch sử migration, review nguồn SQL trong Git, chạy dry-run và có phương án sao lưu/khôi phục phù hợp. Xác nhận riêng bước ghi remote và seed giả. Dừng khi đích/quyền không rõ hoặc lịch sử lệch. Remote reset tự động nằm ngoài quy trình này. [Quickstart Cloud-first](../../specs/001-backend-foundation/quickstart.md)
- BF-AC-01 giữ hai lần kiểm riêng. T010 cần đích đã xác minh trống. T011 cần đích Cloud Dev/Test cách ly được phê duyệt riêng để khôi phục DB/seed. Chưa xác nhận đích phục hồi. Thiếu đích hoặc chưa thực hiện thì kết quả vẫn NOT VERIFIED. BF-AC-02 và BF-AC-08 tiếp tục áp dụng cho cấu hình, log, fixture và bằng chứng đã lọc. [Plan BF-02](../../specs/001-backend-foundation/plan.md) · [Tasks](../../specs/001-backend-foundation/tasks.md)

**T001 — BLOCKED.** Đã có dự án Cloud theo thông tin người dùng và clone mới giải quyết lỗi ref của workspace cũ. Cần bản ghi phê duyệt triển khai, review Cloud-first và xác minh CLI/pin, project ref, quyền, đầu mối secrets và dữ liệu thử để đóng T001. T002/T003 chờ T001. Các thao tác ghi remote còn có cổng xác nhận riêng. Checklist T001 vẫn để mở.

## 15. Review sẵn sàng Cloud-first — 29/11/2026

### 15.1. Bằng chứng CLI và config

| Hạng mục | Kết quả |
| --- | --- |
| Pin CLI và Node | **READY.** Node 24.14.1, npm 11.11.0, pnpm 11.25.0. Kiểm cache mặc định offline trả `ENOTCACHED`. Sau khi được phép tải bản pin vào cache tạm, chạy `npx --yes --package=supabase@3.4.0 -- supabase --version`, nhận `3.4.0`, exit 0. Đây là xác minh binary qua npx. |
| Chuẩn CLI v3 và JSONC | **READY về cú pháp.** Trợ giúp CLI 3.4.0 chạy thành công bằng cache offline và tắt telemetry cho phiên kiểm bằng `SUPABASE_TELEMETRY_DISABLED=1` sau khi sandbox chặn ghi tệp telemetry. Xác nhận `init` dùng `supabase/config.jsonc`, `link` nhận `--project-ref` và `migration list`/ `db push` nhận `--remote=<ref>`. `db push --help` xác nhận `--dry-run` và `--skip-vault`. Quickstart giữ JSONC duy nhất, kiểm biến đích và tách schema khỏi Vault/seed. Config dự án thật thuộc T002 và **NOT VERIFIED**. |
| Cloud Dev/Test | **NOT VERIFIED.** Healthy của `smartshop-ai-dev` ở Mumbai là quan sát người dùng trên Dashboard. Vòng review này kiểm phiên bản và trợ giúp. Chưa dùng tài khoản Supabase, link, thử quyền DB/CLI, xem lịch sử migration từ xa hay chạy dry-run/deploy. |
| Git và Spec Kit | `smartshop-ai-clean` ở nhánh `chore/be-t001-environment`, HEAD `84f4b26`. Giữ thay đổi Cloud-first có sẵn. Đối chiếu tài liệu, checklist và truy vết yêu cầu. |

[Release CLI 3.4.0](https://github.com/supabase/cli/releases/tag/v3.4.0) · [Cú pháp và đích CLI v3](https://supabase.com/docs/guides/local-development/cli/migrating-to-v3) · [Tham chiếu db push](https://supabase.com/docs/reference/cli/supabase-config#supabase-db-push)

### 15.2. T010/T011 và tiêu chí nghiệm thu

| Tiêu chí | Kết luận review và điều kiện còn lại |
| --- | --- |
| BF-AC-01 · T010 | Tách lần thiết lập từ trắng khỏi diễn tập khôi phục. Dashboard Healthy chưa xác nhận baseline. Cần kiểm đích được phép, xác minh schema/lịch sử, rà chuỗi SQL và dry-run trên đúng ref. Lần áp dụng và nạp seed giả cần được xác nhận riêng. Chỉ ghi đạt sau kiểm 16 bảng, các ràng buộc và fixture. |
| BF-AC-01 · T011 | **NOT VERIFIED.** Cần đích Cloud cách ly đã được duyệt và một phương thức khôi phục dữ liệu không phụ thuộc Docker. `supabase db dump` dùng container và loại các schema do Supabase quản lý như Auth/Storage trong chế độ được mô tả. B kiểm quyền và khả năng backup của gói trước khi chọn. Phương án Dashboard khôi phục sang project mới chỉ áp dụng với physical backups trên gói trả phí và cần quyết định riêng. Phương án khác là backup/restore bằng PostgreSQL native trên đích cách ly đã duyệt, với phiên bản, phạm vi dữ liệu và cách xử lý UUID Auth/quyền DB được B đối chiếu. Ghi bằng chứng khôi phục theo Quickstart. Một lần dựng lại migration và seed riêng chưa đủ bằng chứng cho lần khôi phục. |
| BF-AC-02/08 | Giữ lọc secrets khỏi mẫu env, fixture, log, bundle và bằng chứng. Truy vết giữ đủ 12 yêu cầu, 8 AC và 24 task. Bằng chứng quyền, dữ liệu và runtime còn NOT VERIFIED. |
| BF-AC-03–07 | Tiêu chí giữ nguyên. JWT/RLS/Supavisor, gateway, Storage và Web/Android/iOS cần các ca thực tế trên đích được phép. Fixture/mock chỉ xác nhận bề mặt đã mô phỏng. |

[Quickstart](../../specs/001-backend-foundation/quickstart.md) · [Tasks](../../specs/001-backend-foundation/tasks.md) · [CLI db dump](https://supabase.com/docs/reference/cli/supabase-config#supabase-db-dump) · [Đích khôi phục Supabase](https://supabase.com/docs/guides/platform/clone-project)

### 15.3. Bản ghi phê duyệt BF-02 Cloud-first

| Trường | Nội dung |
| --- | --- |
| Quyết định | **APPROVED WITH CONDITIONS** |
| Người phê duyệt | **Project Lead / Backend Lead** — người dùng xác nhận trực tiếp với tư cách trưởng nhóm SmartShop AI, đồng thời là Backend Lead. |
| Ngày xác nhận | **29/11/2026** (Asia/Bangkok) |
| Phạm vi | **Backend Foundation Cloud-first (BF-02)** trên nhánh `chore/be-t001-environment`. Quyết định cho phép tiếp tục T001 theo các điều kiện bên dưới. |
| Bằng chứng | Xác nhận trực tiếp của người dùng trong cuộc trò chuyện ngày 29/11/2026. Nguồn bằng chứng là cuộc trò chuyện này. |
| Điều kiện | Xác minh môi trường Supabase Dev/Test, project ref, phạm vi quyền truy cập và quản lý secrets. Xác nhận riêng đích được phép, quyền và phạm vi tác động trước mọi thao tác ghi Cloud. T002/T003 chỉ mở khi T001 đủ bằng chứng. |

> Tôi xác nhận với tư cách trưởng nhóm SmartShop AI: APPROVED WITH CONDITIONS cho BF-02 Backend Foundation Cloud-first. Ghi nhận phê duyệt vào hồ sơ dự án và tiếp tục T001.

[Hiến chương I](../../.specify/memory/constitution.md) · [Checklist reviewer](../../specs/001-backend-foundation/checklists/foundation-review.md)

### 15.4. Đối chiếu T001 sau phê duyệt — 29/11/2026

| Hạng mục | Trạng thái và bằng chứng |
| --- | --- |
| Phê duyệt theo Hiến chương I | **Đã ghi nhận.** BF-02 vẫn **APPROVED WITH CONDITIONS** theo §15.3. Phạm vi và quyền thao tác Cloud được xác minh riêng. |
| CLI 3.4.0 và chuẩn config | **READY ở mức CLI.** Kiểm trước đó qua npx từ cache ngoại tuyến trả `3.4.0`, exit 0. Trợ giúp của bản pin xác nhận JSONC, `--project-ref`, `--remote`, `--dry-run` và `--skip-vault`. Repo chưa có `supabase/config.jsonc`. Tệp cấu hình thuộc T002. |
| Xác thực CLI và project ref | **Có bằng chứng từ Backend Lead.** B trực tiếp chạy `npx --yes supabase@3.4.0 login` và `npx --yes supabase@3.4.0 projects list` thành công. Dự án **smartshop-ai-dev**, ref `htzmsvkzbixhszmiuhuu`, vùng **South Asia (Mumbai)** xuất hiện trong danh sách tài khoản. Nguồn bằng chứng là báo cáo trực tiếp của B trong cuộc trò chuyện, còn lần audit này chỉ kiểm checkout cục bộ. |
| Phạm vi quyền | **Đã ghi nhận khả năng xem/liệt kê project** từ `projects list`. Kết nối hay đọc dữ liệu DB, quyền ghi DB/migration và quyền deploy Edge đều **NOT VERIFIED**. B cần xác nhận từng quyền với người quản lý môi trường trước thao tác tương ứng. |
| Metadata liên kết | **Chưa link.** B xác nhận repository chưa liên kết project. Kiểm cục bộ không thấy `supabase/.temp/project-ref` hoặc `supabase/.temp/linked-project.json`. T003 cần hoàn tất kiểm ignore trước khi link. |
| Secrets và dữ liệu thử | **READY về phân công và quy tắc.** B quản lý secrets phía server theo OPEN-02. Dev/Test chỉ dùng dữ liệu giả. Kho secrets theo môi trường, quyền cấp thực tế, tài khoản/fixture giả và mốc thông báo A trước thay đổi cụ thể vẫn cần bằng chứng. |
| Checklist và runtime | Checklist chất lượng tài liệu 12/12. Runtime JWT, RLS, migration, Supavisor, khôi phục và kiểm thử tích hợp vẫn **NOT VERIFIED**. |

### 15.5. Ignore trước khi link

Checkout hiện thiếu `.gitignore` gốc và `.env.example`. `git check-ignore --no-index` cho thấy tệp env và đường dẫn metadata Supabase đã dò đều chưa được ignore. Git chưa theo dõi tệp khớp các mẫu env hoặc metadata đã kiểm.

**Quy tắc đề xuất cho T003**

```gitignore
.env
.env.*
!.env.example
/supabase/.temp/
/supabase/.branches/
```

Bộ quy tắc đã qua 14 ca kiểm đường dẫn bằng file exclude tạm, gồm env và metadata cần ignore, cùng mẫu env, config, migration và source Edge cần theo dõi. Checkout chưa áp dụng các quy tắc này. T003 kiểm lại trên `.gitignore` thực. Mẫu `.env.example` chỉ chứa tên biến và placeholder, cấu hình công khai của client chỉ gồm URL và publishable key theo BF-01.

### 15.6. Đối chiếu nghiệm thu trước xác nhận kho secrets

| Tiêu chí | Kết quả hiện tại |
| --- | --- |
| BF-AC-01 · Tái lập | Đã định danh đích Dev/Test và có bằng chứng quyền xem project. Baseline DB, lần thiết lập từ trắng và lần khôi phục DB/seed vẫn NOT VERIFIED. Ca khôi phục có đích và quyền riêng tại T011. |
| BF-AC-02 · Bảo vệ bí mật | Đã kiểm tra tình trạng ignore và bộ mẫu đề xuất. T003 cần triển khai rule và mẫu placeholder rồi kiểm lại trên checkout trước khi link hoặc lưu cấu hình thật. Kho secrets và quyền cấp theo môi trường vẫn cần xác nhận. |
| BF-AC-08 · Bằng chứng | Đã tách phê duyệt, kết quả CLI do B thực hiện, kiểm Git cục bộ và các ca chưa chạy. |

**T001 — BLOCKED.** Đã gỡ điều kiện xác thực CLI, project ref và quyền xem dự án. Trước khi đóng T001, B cần ghi bằng chứng kho secrets/quyền cấp theo môi trường, phạm vi tài khoản/fixture giả và đầu mối hoặc mốc thông báo A. Quyền ghi DB và deploy Edge là các cổng riêng trước thao tác Cloud. T002/T003 tiếp tục theo phụ thuộc trong [Tasks](../../specs/001-backend-foundation/tasks.md). T001 vẫn để mở.

## 16. Kết luận sẵn sàng T001 — 29/11/2026

Mục này ghi nhận kết quả nghiệm thu cuối và thay thế kết luận tại §15.6. Phê duyệt BF-02 tại §15.3 giữ nguyên **APPROVED WITH CONDITIONS**.

### 16.1. Tiêu chí đóng T001

| Điều kiện chuẩn bị | Kết quả | Bằng chứng và mốc kiểm |
| --- | --- | --- |
| Phê duyệt và giới hạn môi trường | **PASS** | Project Lead xác nhận chỉ dùng Supabase Cloud Dev/Test `smartshop-ai-dev`, ref `htzmsvkzbixhszmiuhuu`, vùng South Asia (Mumbai), trong phạm vi Backend Foundation Cloud-first. Mỗi thao tác ghi Cloud cần xác nhận lại đích, quyền và phạm vi. |
| CLI và quyền xem project | **PASS** | Đã kiểm pin CLI 3.4.0 và chuẩn JSONC. B báo đã xác thực và liệt kê được đúng project/ref qua CLI, như §15.4. Quyền này xác nhận khả năng xem project qua CLI. Quyền đọc hoặc ghi dữ liệu DB và deploy Edge được kiểm riêng ở mốc được phép. |
| Đầu mối secrets | **PASS** | Project Lead xác nhận thành viên B là đầu mối quyền Cloud và secrets phía server. Xác nhận phân công tách biệt với việc xác minh kho và quyền cấp thực tế. |
| Kho secrets và phạm vi cấp quyền | **PASS ở mức chuẩn bị** | Project Lead xác nhận kho Bitwarden Dev/Test và chủ kho B. §16.2 ghi phạm vi truy cập, cơ chế cấp thủ công và giới hạn của bằng chứng. |
| Phạm vi fixture tổng hợp | **PASS cho kế hoạch** | Quy tắc chỉ dùng dữ liệu tổng hợp và ma trận vai trò được ghi tại §16.3. Việc tạo fixture thật vẫn NOT VERIFIED và được kiểm tại task triển khai tương ứng. |
| Quy tắc thông báo A | **PASS cho quy tắc** | B chịu trách nhiệm theo §16.4. Mỗi thông báo thật được ghi khi có đợt thay đổi cụ thể. |

### 16.2. Bảng xác nhận kho secrets theo môi trường

Project Lead / Backend Lead xác nhận trong cuộc trò chuyện ngày 29/11/2026 (Asia/Bangkok) rằng Thành viên B quản lý mục Dev/Test trong **Bitwarden Personal Vault**, thư mục `SmartShop AI / Dev-Test`, cho `smartshop-ai-dev` (`htzmsvkzbixhszmiuhuu`).

| Môi trường | Người quản lý và phạm vi | Cơ chế cấp |
| --- | --- | --- |
| Cloud Dev/Test · `smartshop-ai-dev` | Thành viên B sở hữu kho cá nhân, quản lý và cấp cấu hình cho tác vụ backend được phép trên đúng project ref. A chỉ nhận URL và publishable key qua kênh bàn giao cấu hình công khai. | B lấy từng mục thủ công khi có tác vụ được phép và cấp vào phiên CLI, phiên quản trị DB hoặc cấu hình server tương ứng. Tách các phiên và quyền theo mục đích. Giữ giá trị bí mật ngoài Git, log và gói client. |
| Production hoặc ref khác | Ngoài phạm vi T001. | Đích khác cần quyết định riêng của Project Lead. |

| Trạng thái bằng chứng | Ghi nhận |
| --- | --- |
| **Project Lead xác nhận đã lưu** | Các mục `Supabase Dev Database Password`, `Supabase Backend Secret Key` và mục `Supabase CLI Access Token` nếu mục này chứa token thực tế. Sự hiện diện của token thực tế trong mục CLI chưa được xác nhận riêng. |
| **Codex đối chiếu dữ kiện không nhạy cảm** | Tên môi trường và project ref khớp với hồ sơ CLI tại §15.4. Hồ sơ chỉ ghi nhận tên mục, chủ kho và phạm vi cấp thủ công từ xác nhận của Project Lead. Codex kiểm tài liệu cục bộ và ghi nhận kho theo nguồn này. |
| **Quyền và thao tác Cloud chưa được kiểm thử** | Kết nối DB, quyền ghi DB, migration, seed, thay đổi Auth/Storage và deploy Edge vẫn **NOT VERIFIED**. B xác nhận riêng đích, quyền và phạm vi trước mỗi thao tác ghi Cloud. |

B dùng phiên Supabase CLI đã xác thực cho tác vụ CLI được phép. Database password dành cho tác vụ quản trị DB được duyệt. Backend secret key chỉ dùng ở phía server cho tác vụ đặc quyền đã duyệt, ngoài đường chạy nghiệp vụ dùng `app_runtime`.

### 16.3. Kế hoạch fixture Dev/Test

| Vai trò | Số lượng | Phạm vi thử |
| --- | --- | --- |
| Guest | 1 ngữ cảnh | Dùng phiên chưa đăng nhập để kiểm bề mặt công khai. |
| Customer | 2 tài khoản | Hai chủ sở hữu độc lập, dùng để kiểm cặp ca cùng chủ và khác chủ. |
| Seller | 2 tài khoản, 2 shop | Mỗi tài khoản thuộc một shop riêng, dùng để đối chiếu truy cập chéo shop. |
| Admin | 1 tài khoản | Vai trò Admin nghiệp vụ, giới hạn theo spec. |

Tất cả danh tính và dữ liệu nghiệp vụ dùng fixture tổng hợp. B ghi bí danh ca kiểm và vai trò, giữ thông tin đăng nhập thử trong kênh đã được cấp quyền. **Tạo fixture thực tế — NOT VERIFIED.** T010 thực hiện bootstrap dữ liệu giả sau khi đích và quyền được xác nhận. Các ca JWT/RLS chạy tại mốc tương ứng.

### 16.4. Quy tắc thông báo A và thứ tự trước link

- B thông báo A qua GitHub trước khi xác nhận thao tác reset DB, thay đổi Auth hoặc thay đổi gây ảnh hưởng tích hợp. Thông báo ghi bí danh đích, cửa sổ dự kiến theo Asia/Bangkok, phạm vi ảnh hưởng, cách phục hồi và thời điểm A có thể kiểm lại. Sau thao tác, B ghi kết quả và trạng thái sẵn sàng. Thông báo không thay thế quyền hoặc xác nhận thao tác Cloud.
- Chuỗi phụ thuộc giữ nguyên **T001 → T003 → link**, với T002 và T003 chạy song song sau T001. T001 dùng bằng chứng `projects list` chỉ đọc từ phiên được phép và bằng chứng đã lọc về secrets. T003 tạo và kiểm `.gitignore`/`.env.example`; bộ mẫu ở §15.5 đã thử trên file exclude tạm. Link chỉ sau khi quy tắc thực tế của T003 đạt và đích/quyền được xác nhận. [Tasks T001/T003](../../specs/001-backend-foundation/tasks.md) · [Plan BF-02](../../specs/001-backend-foundation/plan.md) · [Quickstart](../../specs/001-backend-foundation/quickstart.md)
- BF-AC-01 theo dõi lần thiết lập và khôi phục thật ở T010/T011. BF-AC-02 theo dõi ignore/mẫu ở T003 và đầu ra runtime tại mốc kiểm. BF-AC-08 dùng bằng chứng có nguồn theo từng mốc. Baseline DB, migration, JWT, RLS, Supavisor, Edge, khôi phục và tích hợp vẫn **NOT VERIFIED**. T011 chưa có đích khôi phục cách ly được duyệt trong phạm vi hiện tại. Các ca này không thay thế bằng chứng chuẩn bị của T001.

**T001 — DONE.** Bằng chứng chuẩn bị đáp ứng BF-AC-01/02/08 trong phạm vi T001. T002 và T003 có thể bắt đầu song song theo Plan. Link chờ T003 kiểm ignore và xác nhận đích/quyền. Mỗi thao tác ghi Cloud tiếp tục qua cổng xác nhận riêng.
