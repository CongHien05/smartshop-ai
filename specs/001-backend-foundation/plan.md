# Kế hoạch triển khai — Backend Foundation

**Feature** — `001-backend-foundation` · **Nhánh cập nhật** — `chore/be-t001-environment` · **Ngày cập nhật Cloud-first** — 29/11/2026
**Đầu vào** — [BF-01 đã được Backend Lead phê duyệt](spec.md) · [Audit nền tảng](../../docs/plans/PHASE-3-1-BACKEND-FOUNDATION.md)

## Tóm tắt

Dùng Supabase Cloud Dev/Test (Cloud-first) để tái lập Backend Foundation, đúng 16 bảng P0 trong schema `app`, kiểm chứng quyền DB và ngữ cảnh giao dịch, tạo nền Auth/JWT và hai điểm vào Edge. Dùng hợp đồng API Design 1.0, private Storage và bằng chứng dùng chung tại mốc tích hợp. Foundation giao khung và ca đại diện. Các handler nghiệp vụ được triển khai theo feature đã duyệt. Dự án được người dùng tạo là `smartshop-ai-dev`, vùng South Asia (Mumbai), chỉ dùng dữ liệu giả và tách Production. Trạng thái Healthy do người dùng quan sát trên Dashboard. Kết nối CLI, quyền và runtime vẫn **NOT VERIFIED**.

## Bối cảnh kỹ thuật

| Hạng mục | Phương án |
| --- | --- |
| Nền tảng | Cloud Dev/Test chạy PostgreSQL/Auth/Edge/Storage. Pin Supabase CLI **3.4.0** cho Windows với Node 24, dùng `supabase/config.jsonc`. Deno host chạy bộ ca fixture/mock khi khả dụng. Docker, WSL 2 và Supabase Local được hoãn trong giai đoạn này. |
| DB và dữ liệu mẫu | Migration và Edge source nằm trong Git. Seed cơ sở và fixture Auth giả chạy như tác vụ riêng được phép. Rà SQL trước khi xem danh sách migration dự kiến, xác minh DB thật sau khi được phép áp dụng. Auth/Storage do nền tảng quản lý, ngoài 16 bảng nghiệp vụ. |
| Vai trò và ngữ cảnh | TLS tới Supavisor transaction mode với `app_runtime`; giữ mỗi giao dịch trên cùng kết nối, gắn ngữ cảnh cục bộ và từ chối ngữ cảnh thiếu hoặc sai. RLS bảo vệ mỗi bảng theo Database §8. Vai trò `app_writer` NOLOGIN và chủ sở hữu bảng tách biệt. |
| Auth và Edge | Dùng Supabase Auth SDK theo API §3. `api-v1-public` nhận 7 PUB và dùng quyền Guest. `api-v1-private` nhận 31 route U/C/S/A, bật JWT gateway và kiểm lại danh tính, quyền hiện hành ở handler. |
| Contract và Storage | API §2–6 quyết định validation, status, response/error và header. Storage riêng tư, quyền theo khóa đối tượng, giới hạn hành vi và trạng thái. |
| Chất lượng | Kiểm 38/38 cặp method/path, 16/16 bảng, 100% ca quyền đã chọn cho Foundation và 0 ca rò ngữ cảnh, quyền đối tượng hoặc bí mật trong bộ đã kiểm. Hiệu năng nghiệp vụ và mặc định API §12.1 xử lý theo feature. |
| Tích hợp | A phụ trách Next.js Web proxy và Expo adapter. B phụ trách Supabase và bằng chứng trực tiếp. Đối chiếu tại các mốc tích hợp, ghi iOS riêng. |
| Điều kiện vận hành | Dự án Dev/Test được phép, cấu hình Auth/redirect, tài khoản thử, phiên bản SDK/driver, thời hạn JWT thực tế và thiết bị là đầu vào kiểm chứng. B ghi đầu mối bí mật, quyền và thông báo reset/đổi Auth. B kiểm tra đích, quyền và phạm vi tác động trước mọi thao tác thay đổi remote. Các điều kiện chưa có bằng chứng giữ **NOT VERIFIED**. |

[Kiến trúc Approved](../../docs/architecture/SYSTEM-ARCHITECTURE-v1.0.md) · [Database Design Approved](../../docs/database/DATABASE-DESIGN-v1.0.md) · [API Design Approved](../../docs/api/API-DESIGN-v1.0.md) · [Nghiên cứu kỹ thuật](research.md)

## Constitution Check

| Nguyên tắc | Trước nghiên cứu | Sau thiết kế |
| --- | --- | --- |
| I · Spec trước mã | BF-01 chốt 12 yêu cầu, 8 AC và phạm vi phê duyệt B. | Kế hoạch và tasks bám spec. Xác nhận điều kiện phê duyệt của trưởng nhóm theo hiến chương trước khi viết mã ứng dụng. |
| II · Bảo mật và phân quyền | Chốt nhóm quyền, phiên hiện tại và cô lập các bí mật. | Phân ranh giới API/DB/Storage, RLS, quyền tối thiểu và ca từ chối. Kết quả hosted chờ T016/T020/T021. |
| III · Toàn vẹn giao dịch đơn | Kiểm khóa và dữ liệu nền theo Database §6. | Giữ ràng buộc cùng buyer/shop và snapshot. Giao dịch checkout, cạnh tranh tồn, hoàn kho thuộc feature đơn. |
| IV · AI dựa trên dữ liệu | Feature AI giữ phạm vi riêng. | Nền tảng cung cấp dữ liệu catalog. Handler AI, khóa LLM và kiểm thử AI triển khai ở feature AI. |
| V · Đồng nhất nền tảng | A/B dùng chung API Design 1.0 và tiêu chí đối chiếu. | Cùng fixture và ca đại diện đi qua Edge, Web, Android. Báo cáo iOS riêng. |
| VI · Kiểm thử quan trọng | Spec có ca chính, ca âm và phục hồi. | Tách ca fixture/mock, kiểm chứng thật trên Cloud Dev/Test và tích hợp A/B. BF-AC-01 cần một lần thiết lập từ trắng và một lần khôi phục DB/seed riêng trên đích Cloud được duyệt. Thiếu đích phục hồi giữ NOT VERIFIED. |
| VII · Phạm vi MVP | Giữ 16 bảng, 38 route và phạm vi P0. | Không mở rộng sang P1 hoặc thêm route thử. Kiểm tra riêng bảng route và handler đã có. |
| VIII · Truy vết | 12 BF-FR/BF-SR và 8 BF-AC liên kết nguồn. | Tasks ghi yêu cầu, AC, ca thử và đường dẫn. Bằng chứng liên kết môi trường và commit khi thực thi. |

**Kết luận** — Kế hoạch Cloud-first giữ phạm vi và tiêu chí BF-01. Phương thức thu bằng chứng DB và khôi phục đã đổi, cần review lại trước triển khai. [Hiến chương 0.3.0](../../.specify/memory/constitution.md)

## Cấu trúc repository

### Tài liệu tính năng

- [Spec](spec.md), [nghiên cứu](research.md), [mô hình dữ liệu](data-model.md), [hợp đồng tham chiếu](contracts/api-v1.md), [hướng dẫn kiểm chứng](quickstart.md), [tasks](tasks.md) và [checklist](checklists/requirements.md).

### Đường dẫn triển khai dự kiến

```text
supabase/
  config.jsonc                    # Auth và hai cấu hình Edge, được quản lý bằng Git
  migrations/                     # Schema, 16 bảng, grants, RLS, private Storage
  seed.sql                        # Seed giả, nạp có chủ đích vào đích đã duyệt
  functions/
    api-v1-public/index.ts
    api-v1-private/index.ts
    _shared/                      # JWT, truy cập DB, router, response, Storage
  tests/
    database/                     # Ca SQL và diễn tập phục hồi trên Dev/Test cách ly
    edge/                         # Ca nội bộ Deno, fixture contract
    hosted/                       # Ca trên Supabase được phép
    fixtures/                     # Tài khoản và dữ liệu giả do test bootstrap
```

B sửa đường dẫn Backend và phối hợp phần ignore/mẫu env gốc khi thay đổi ảnh hưởng hai bên. A sở hữu `apps/web/` và `apps/mobile/`. Workspace, specs và `packages/contracts/` được đối chiếu tại mốc tích hợp. Tệp contract tính năng dẫn API Design 1.0 làm nguồn chuẩn.

## Thiết kế theo thứ tự phụ thuộc

| Giai đoạn | Nội dung và quyết định |
| --- | --- |
| Môi trường và secrets | Xác nhận project ref, quyền, CLI pin và thông báo A trước thao tác ảnh hưởng tích hợp. Tách cấu hình công khai và kho secrets. Quyền CLI/Dashboard, migration/bootstrap và runtime tách riêng. Đường nghiệp vụ dùng `app_runtime` dưới RLS. `service_role` chỉ có thể dùng trong tác vụ quản trị/fixture đã duyệt, ngoài runtime nghiệp vụ. |
| Schema và dữ liệu mẫu | Chuẩn bị schema, roles và mặc định từ chối theo bốn nhóm migration trong [mô hình dữ liệu](data-model.md). Kiểm tra lịch sử và baseline, review SQL và chạy dry-run trước thay đổi remote. Áp dụng có xác nhận đích/quyền rồi nạp fixture giả riêng. Tái lập từ trắng và khôi phục trên đích Cloud Dev/Test cách ly đã duyệt. Kế hoạch không reset remote tự động. |
| RLS, Auth và giao dịch | Tạo policies và grants theo Database §8, gồm giới hạn quyền hàm. DB chỉ tin ngữ cảnh do server đặt trong giao dịch. Đọc quyền từ dữ liệu hiện hành. Hàm ghi nghiệp vụ chỉ được cấp khi có luồng đã duyệt. Dùng fixture cho logic có thể kiểm ngoại tuyến. Kiểm hosted với JWT thật, cả commit lẫn rollback. Ca có ghi cần phạm vi đã duyệt. |
| Edge, lỗi và bàn giao | Kiểm toàn bộ bảng route theo hợp đồng. Dùng helper chung cho validation, response, mã lỗi và header. Gateway và lỗi mạng được phân biệt với lỗi JSON handler. Bàn giao ca đại diện và trạng thái route theo từng mốc. |
| Storage | Bucket riêng tư, kiểm chủ/shop và khóa đối tượng, không ghi đè. Quyền ký ở server tách đường truy cập DB nghiệp vụ. Kiểm quyền, hết hạn và cache bằng fixture. Tệp chưa xác minh vẫn riêng tư. |
| Tích hợp | B chạy ca hosted trực tiếp. Khi handler Approved và adapter sẵn sàng, A/B chạy cùng ca PUB, bảo vệ và lỗi qua Edge, Web, Android. Chọn ca tương đương từ API §4 nếu mẫu ban đầu chưa có handler đã duyệt. |

## Các lớp nghiệm thu

| Lớp | Người chịu trách nhiệm | Bằng chứng cần có |
| --- | --- | --- |
| Ngoại tuyến trên máy dev | B | Rà SQL, config/route matrix, fixture/mock và bộ ca Deno không cần container. Ghi rõ phạm vi mock. |
| Supabase Dev/Test thật | B | Thiết lập từ trắng và khôi phục riêng, kiểm kê 16 bảng và FK/CHECK/UNIQUE, grants/RLS, JWT thật, Supavisor, gateway và private Storage. Ghi TTL JWT, đích phục hồi đã duyệt và ca đã chạy. |
| Web/Expo | A chủ trì, B đối chiếu Edge | Trình duyệt thật, Android thực, ca đại diện tương đương và trạng thái route. iOS ghi bản dựng, ca, thiết bị và phần chưa kiểm chứng. |

## Điều kiện triển khai còn lại

- Backend Lead review lại BF-02 Cloud-first và phương án kiểm chứng T010/T011, gồm đích Cloud cách ly cho khôi phục. Ghi bản phê duyệt của trưởng nhóm theo Hiến chương I trước khi viết mã ứng dụng. Review này không tự xác nhận quyền thay đổi Dev/Test.
- B đóng T001 khi có bằng chứng CLI pin, project ref/quyền xem project, đầu mối và quyền cấp kho secrets, kế hoạch fixture giả và quy tắc thông báo A. T001 dùng thao tác chỉ đọc, không phụ thuộc việc link hoặc hoàn tất T003. Sau T001, T002 chuẩn bị config và bộ ca ngoại tuyến, T003 bảo vệ file env và metadata liên kết. Chỉ link sau khi T003 kiểm ignore và xác nhận đích/quyền. Trước mỗi migration, seed, thay đổi cấu hình hoặc deploy, xác nhận lại đích, quyền và đồng ý thao tác. A xác nhận redirect, deep link, thiết bị và người giữ bằng chứng.
- Cấu hình JWT/Storage thực tế và khả năng tương thích driver được xác minh tại tasks. Chỉ ghi PASS cho ca có kết quả đã chạy. Checklist tùy chỉnh thuộc người review yêu cầu.

**Đề xuất bắt đầu** — Hoàn tất bằng chứng T001 trước khi mở T002/T003. Phạm vi được phép hiện chỉ là `smartshop-ai-dev`. B đã xác nhận project ref và quyền liệt kê. Quyền ghi Cloud và nghiệm thu runtime còn **NOT VERIFIED**. [Hồ sơ T001](../../docs/testing/backend-foundation-environment.md)
