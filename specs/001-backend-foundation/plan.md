# Kế hoạch triển khai — Backend Foundation

**Feature** — `001-backend-foundation` · **Nhánh Git** — `docs/be-foundation-plan` · **Ngày** — 28/11/2026
**Đầu vào** — [BF-01 đã được Backend Lead phê duyệt](spec.md) · [Audit nền tảng](../../docs/plans/PHASE-3-1-BACKEND-FOUNDATION.md)

## Tóm tắt

Thiết lập Supabase Dev/Test tái lập được, đúng 16 bảng P0 trong schema `app`, kiểm chứng quyền DB và ngữ cảnh giao dịch, tạo nền Auth/JWT và hai điểm vào Edge. Dùng hợp đồng API Design 1.0, private Storage và bằng chứng dùng chung tại mốc tích hợp. Foundation giao khung và ca đại diện. Các handler nghiệp vụ được triển khai theo feature đã duyệt của chúng.

## Bối cảnh kỹ thuật

| Hạng mục | Phương án |
| --- | --- |
| Nền tảng | Supabase CLI và Docker cho local trên Windows, Supabase Dev/Test cho JWT/gateway/pool/Storage thực, TypeScript trên Deno Edge, PostgreSQL và Storage. B ghi phiên bản CLI, Docker, Deno, SDK/driver tương thích trước khi cấu hình. |
| DB và dữ liệu mẫu | Migration có thứ tự, seed cơ sở và fixture giả tách riêng. Dùng pgTAP và kiểm thử tích hợp. Auth/Storage do nền tảng quản lý, ngoài 16 bảng nghiệp vụ. |
| Vai trò và ngữ cảnh | TLS tới Supavisor transaction mode với `app_runtime`; giữ mỗi giao dịch trên cùng kết nối, gắn ngữ cảnh cục bộ và từ chối ngữ cảnh thiếu hoặc sai. RLS bảo vệ mỗi bảng theo Database §8. Vai trò `app_writer` NOLOGIN và chủ sở hữu bảng tách biệt. |
| Auth và Edge | Dùng Supabase Auth SDK theo API §3. `api-v1-public` nhận 7 PUB và dùng quyền Guest. `api-v1-private` nhận 31 route U/C/S/A, bật JWT gateway và kiểm lại danh tính, quyền hiện hành ở handler. |
| Contract và Storage | API §2–6 quyết định validation, status, response/error và header. Storage riêng tư, quyền theo khóa đối tượng, giới hạn hành vi và trạng thái. |
| Chất lượng | Kiểm 38/38 cặp method/path, 16/16 bảng, 100% ca quyền đã chọn cho Foundation và 0 ca rò ngữ cảnh, quyền đối tượng hoặc bí mật trong bộ đã kiểm. Hiệu năng nghiệp vụ và mặc định API §12.1 xử lý theo feature. |
| Tích hợp | A phụ trách Next.js Web proxy và Expo adapter. B phụ trách Supabase và bằng chứng trực tiếp. Đối chiếu tại các mốc tích hợp, ghi iOS riêng. |
| Điều kiện vận hành | Dự án Dev/Test được phép, cấu hình Auth/redirect, tài khoản thử, phiên bản SDK/driver, thời hạn JWT thực tế và thiết bị là đầu vào kiểm chứng. B ghi đầu mối bí mật, quyền và thông báo reset/đổi Auth. Các điều kiện còn thiếu giữ trạng thái chưa kiểm chứng. |

[Kiến trúc Approved](../../docs/architecture/SYSTEM-ARCHITECTURE-v1.0.md) · [Database Design Approved](../../docs/database/DATABASE-DESIGN-v1.0.md) · [API Design Approved](../../docs/api/API-DESIGN-v1.0.md) · [Nghiên cứu kỹ thuật](research.md)

## Constitution Check

| Nguyên tắc | Trước nghiên cứu | Sau thiết kế |
| --- | --- | --- |
| I · Spec trước mã | BF-01 chốt 12 yêu cầu, 8 AC và phạm vi phê duyệt B. | Kế hoạch và tasks bám spec. Xác nhận điều kiện phê duyệt của trưởng nhóm theo hiến chương trước khi viết mã ứng dụng. |
| II · Bảo mật và phân quyền | Chốt nhóm quyền, phiên hiện tại và cô lập các bí mật. | Phân ranh giới API/DB/Storage, RLS, quyền tối thiểu và ca từ chối. Kết quả hosted chờ T016/T020/T021. |
| III · Toàn vẹn giao dịch đơn | Kiểm khóa và dữ liệu nền theo Database §6. | Giữ ràng buộc cùng buyer/shop và snapshot. Giao dịch checkout, cạnh tranh tồn, hoàn kho thuộc feature đơn. |
| IV · AI dựa trên dữ liệu | Feature AI giữ phạm vi riêng. | Nền tảng cung cấp dữ liệu catalog. Handler AI, khóa LLM và kiểm thử AI triển khai ở feature AI. |
| V · Đồng nhất nền tảng | A/B dùng chung API Design 1.0 và tiêu chí đối chiếu. | Cùng fixture và ca đại diện đi qua Edge, Web, Android. Báo cáo iOS riêng. |
| VI · Kiểm thử quan trọng | Spec có ca chính, ca âm và phục hồi. | Có tasks riêng cho local DB và diễn tập phục hồi, Supabase thật và tích hợp A/B. Đánh dấu bằng chứng theo nơi chạy. |
| VII · Phạm vi MVP | Giữ 16 bảng, 38 route và phạm vi P0. | Không mở rộng sang P1 hoặc thêm route thử. Kiểm tra riêng bảng route và handler đã có. |
| VIII · Truy vết | 12 BF-FR/BF-SR và 8 BF-AC liên kết nguồn. | Tasks ghi yêu cầu, AC, ca thử và đường dẫn. Bằng chứng liên kết môi trường và commit khi thực thi. |

**Kết luận** — Đạt kiểm tra tính phù hợp của tài liệu trước và sau thiết kế. Các cổng phê duyệt triển khai và bằng chứng chạy vẫn áp dụng tại mốc tương ứng. [Hiến chương 0.3.0](../../.specify/memory/constitution.md)

## Cấu trúc repository

### Tài liệu tính năng

- [Spec](spec.md), [nghiên cứu](research.md), [mô hình dữ liệu](data-model.md), [hợp đồng tham chiếu](contracts/api-v1.md), [hướng dẫn kiểm chứng](quickstart.md), [tasks](tasks.md) và [checklist](checklists/requirements.md).

### Đường dẫn triển khai dự kiến

```text
supabase/
  config.toml                     # Auth, Edge và local stack
  migrations/                     # Schema, 16 bảng, grants, RLS, private Storage
  seed.sql                        # Seed cơ sở
  functions/
    api-v1-public/index.ts
    api-v1-private/index.ts
    _shared/                      # JWT, truy cập DB, router, response, Storage
  tests/
    database/                     # pgTAP, fixture DB và diễn tập phục hồi local
    edge/                         # Ca nội bộ Deno, fixture contract
    hosted/                       # Ca trên Supabase được phép
    fixtures/                     # Tài khoản và dữ liệu giả do test bootstrap
```

B sửa đường dẫn Backend và phối hợp phần ignore/mẫu env gốc khi thay đổi ảnh hưởng hai bên. A sở hữu `apps/web/` và `apps/mobile/`. Workspace, specs và `packages/contracts/` được đối chiếu tại mốc tích hợp. Tệp contract tính năng dẫn API Design 1.0 làm nguồn chuẩn.

## Thiết kế theo thứ tự phụ thuộc

| Giai đoạn | Nội dung và quyết định |
| --- | --- |
| Môi trường và secrets | Xác nhận local/hosted, quyền, toolchain và thông báo reset. Chốt biến công khai, tách bí mật khỏi Git/log/fixtures/bundle. Dùng quyền quản trị riêng cho migration và bootstrap, cấp thông tin đăng nhập runtime ngoài migration. |
| Schema và dữ liệu mẫu | Tạo schema, roles và mặc định từ chối. Áp dụng bốn nhóm migration theo FK trong [mô hình dữ liệu](data-model.md) rồi seed. Bộ fixture theo vai trò và hai shop. Tái lập từ trắng và diễn tập phục hồi riêng. |
| RLS, Auth và giao dịch | Tạo policies và grants theo Database §8, gồm giới hạn quyền hàm. DB chỉ tin ngữ cảnh do server đặt trong giao dịch. Đọc quyền từ dữ liệu hiện hành. Hàm ghi nghiệp vụ chỉ được cấp khi có luồng đã duyệt. Kiểm local và chạy đối chứng hosted với JWT thật, cả commit lẫn rollback. |
| Edge, lỗi và bàn giao | Kiểm toàn bộ bảng route theo hợp đồng. Dùng helper chung cho validation, response, mã lỗi và header. Gateway và lỗi mạng được phân biệt với lỗi JSON handler. Bàn giao ca đại diện và trạng thái route theo từng mốc. |
| Storage | Bucket riêng tư, kiểm chủ/shop và khóa đối tượng, không ghi đè. Quyền ký ở server tách đường truy cập DB nghiệp vụ. Kiểm quyền, hết hạn và cache bằng fixture. Tệp chưa xác minh vẫn riêng tư. |
| Tích hợp | B chạy ca hosted trực tiếp. Khi handler Approved và adapter sẵn sàng, A/B chạy cùng ca PUB, bảo vệ và lỗi qua Edge, Web, Android. Chọn ca tương đương từ API §4 nếu mẫu ban đầu chưa có handler đã duyệt. |

## Các lớp nghiệm thu

| Lớp | Người chịu trách nhiệm | Bằng chứng cần có |
| --- | --- | --- |
| Local DB và Edge nội bộ | B | Lần tạo từ trắng, lần khôi phục DB/seed, kiểm kê 16 bảng, FK/CHECK/UNIQUE, grants và RLS, fixture contract và bộ ca định tuyến 38 cặp. |
| Supabase Dev/Test thật | B | JWT thật, TLS/runtime qua Supavisor, từ chối Data API, ngữ cảnh qua commit/rollback, gateway và Storage private. Ghi TTL JWT Dev/Test và giới hạn ca đã chạy. |
| Web/Expo | A chủ trì, B đối chiếu Edge | Trình duyệt thật, Android thực, ca đại diện tương đương và trạng thái route. iOS ghi bản dựng, ca, thiết bị và phần chưa kiểm chứng. |

## Điều kiện triển khai còn lại

- Backend Lead review bộ BF-02. Ghi bản phê duyệt của trưởng nhóm theo Hiến chương I trước phần viết mã ứng dụng.
- B xác nhận toolchain, quyền môi trường, cấu hình Auth, nơi cấp secrets và dữ liệu giả trước các thao tác tương ứng. A xác nhận redirect, deep link, điều kiện thiết bị và người giữ bằng chứng.
- Cấu hình JWT/Storage thực tế và khả năng tương thích driver được xác minh tại tasks. Chỉ ghi PASS cho ca có kết quả đã chạy. Checklist tùy chỉnh thuộc người review yêu cầu.

**Đề xuất bắt đầu** — T001 kiểm kê và xác nhận môi trường được phép, công cụ và dữ liệu bàn giao trước khi khởi tạo Supabase local.
