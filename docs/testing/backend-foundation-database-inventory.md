# T005 — Kiểm kê và kiểm thử ràng buộc database

Phạm vi nghiệm thu cục bộ của T005 theo BF-AC-01 và BF-FR-02. Nguồn danh sách bảng, cột và ràng buộc là [Database Design v1.0 §4.1–4.16](../database/DATABASE-DESIGN-v1.0.md). Quy trình Dev/Test theo [Quickstart BF-02](../../specs/001-backend-foundation/quickstart.md).

## Kiểm catalog chỉ đọc

[schema_test.sql](../../supabase/tests/database/schema_test.sql) so đúng 16 bảng P0 trong `app`, tên và kiểu của 110 cột, `NOT NULL`, 16 PK, 13 UNIQUE, 22 FK và chỉ mục UNIQUE từng phần cho hồ sơ Seller `pending`. Các FK ghép giữ thứ tự cột và xác minh cả bảng đích, cột đích, trạng thái validated và `ON DELETE RESTRICT`. Ca CHECK đối chiếu các cột mà ràng buộc đã validated tham chiếu. Chỉ mục từng phần dùng biểu thức `status = 'pending'` do PostgreSQL chuẩn hóa. Các cách viết tương đương có biểu thức catalog khác cần được review khi soạn migration.

Chạy từ gốc repository. Chỉ dùng lệnh Cloud sau khi B xác nhận đích `smartshop-ai-dev` và quyền đọc catalog. Lệnh không cần Docker/WSL. [Tham chiếu Supabase CLI](https://supabase.com/docs/reference/cli/supabase-db-query#supabase-db-query)

```powershell
npx supabase@3.4.0 db query --remote=htzmsvkzbixhszmiuhuu --read-only --file supabase/tests/database/schema_test.sql
```

Đọc các trường `status`, `expected_tables`, `actual_tables`, `issue_count` và `issues` trong kết quả. Mã thoát CLI cho biết truy vấn có chạy được. Chỉ ghi kiểm kê **PASS** khi kết quả trả `PASS`, `16/16` và `issue_count = 0`. Sau riêng T004, kết quả dự kiến là `FAIL`, `0/16` và 16 mục `MISSING_TABLE`.

## Kiểm bị từ chối bằng dữ liệu giả

[schema_constraints_test.sql](../../supabase/tests/database/schema_constraints_test.sql) thêm bản ghi đối chứng hợp lệ, sau đó kiểm FK sai danh mục (`23503`), CHECK sai tên/JSON/giá/tồn/trạng thái (`23514`) và slug trùng (`23505`). Các bản ghi thử nằm trong transaction được rollback. Dùng phiên PostgreSQL độc lập, kết nối trực tiếp hoặc session mode. Vai trò kiểm thử cần đọc được shop giả và có quyền thêm các bản ghi thử. UUID shop đến từ fixture tổng hợp đã duyệt. Chạy trên DB cô lập hoặc sau T010 khi B đã phê duyệt riêng thao tác ghi thử trên Dev/Test.

Ví dụ với kết nối `psql` được cấp qua một dịch vụ libpq cục bộ. `SMARTSHOP_TEST_PG_SERVICE` là tên dịch vụ và `SMARTSHOP_TEST_SHOP_ID` là UUID fixture. Cấu hình kết nối nhạy cảm lưu ngoài Git.

```powershell
$ShopId = [guid]::Parse($env:SMARTSHOP_TEST_SHOP_ID)
psql -X -v ON_ERROR_STOP=1 --dbname="service=$env:SMARTSHOP_TEST_PG_SERVICE" `
  -c "SET smartshop_test.synthetic_shop_id = '$ShopId';" `
  -f supabase/tests/database/schema_constraints_test.sql
```

Chỉ ghi **PASS** khi nhận `T005 PASS`, lệnh thoát 0 và transaction rollback. Giữ nhật ký đã lọc. Hậu kiểm sau ca DML xác nhận không còn hàng thử. Ca ghi rollback dùng kết nối trực tiếp để giữ biến phiên giữa lệnh `SET` và file SQL.

## Bằng chứng ngoại tuyến, hosted và giới hạn

| Ca | Kết quả |
| --- | --- |
| PostgreSQL 17.12 cô lập, chỉ áp dụng T004 | **EXPECTED FAIL** ở mức kiểm kê. Truy vấn chạy trong transaction chỉ đọc, báo thiếu 16 bảng. |
| Năm bảng giả đạt cấu trúc, sau đó cố ý tạo sai lệch trên bản DB cô lập | **PASS** cho khả năng phát hiện. Bộ kiểm báo FK sai, thiếu CHECK/UNIQUE, cột sai kiểu hoặc NULL, cột thiếu/thừa, predicate UNIQUE sai và bảng P1 thừa. |
| DML giả trên cấu trúc có ràng buộc | **PASS**. Ca FK/CHECK/UNIQUE bị từ chối đúng SQLSTATE, CHECK tồn kho bị nới lỏng làm bộ kiểm thất bại, và không còn hàng thử. |
| Schema hoàn chỉnh và Supabase Test `fflaqgakytndxbmrhlkt` | **PASS** theo hồ sơ T010 ngày 01/12/2026. Catalog 16/16, `issue_count=0`. T005 DML PASS, rollback và 0 dòng probe. [Nghiệm thu T005 Hosted DML](backend-foundation-t010-hosted-readiness.md#t005-hosted-dml-acceptance--pass--01122026) |

Catalog xác minh cấu trúc CHECK. Ca DML xác minh điều kiện thực thi cho các ràng buộc đại diện. Tập giá trị audit và các điều kiện Checkout, video, quan hệ chéo được đối chiếu trên migration tương ứng và kiểm với dữ liệu giả tại các mốc sau. Kết quả T005 không thay cho kiểm tra dữ liệu nghiệp vụ, RLS hoặc diễn tập khôi phục.
