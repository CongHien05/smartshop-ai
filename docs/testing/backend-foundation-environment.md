# Backend Foundation — Kiểm tra sẵn sàng môi trường T001

**Ngày kiểm tra** — 28/11/2026 (Asia/Bangkok) · **Phụ trách** — Thành viên B
**T001 — BLOCKED.** Audit và mẫu bằng chứng đã hoàn thành. Chưa có bản ghi phê duyệt triển khai của trưởng nhóm trong tài liệu đã kiểm, toolchain local còn thiếu và phạm vi truy cập Supabase Dev/Test chưa được xác nhận. Trạng thái này chưa cho phép mở T002/T003 theo quan hệ phụ thuộc trong kế hoạch.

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
