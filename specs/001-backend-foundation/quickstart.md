# Hướng dẫn kiểm chứng — Backend Foundation

**Trạng thái hiện tại** — Chưa kiểm chứng trên hệ thống chạy. Các lệnh và bước dưới đây dành cho giai đoạn triển khai đã được phê duyệt, sau khi có tệp tương ứng.

## 1. Local DB và Edge nội bộ

1. B ghi phiên bản Supabase CLI, Docker, Deno, SDK/driver và quyền môi trường trong T001. Dùng stack local cô lập với dữ liệu giả. Chuẩn bị môi trường secrets local được phép và lọc đầu ra có thông tin nhạy cảm.
2. Khi đã có cấu hình và migration (T002–T010), xác nhận đang thao tác với DB local dùng riêng cho thử nghiệm rồi chạy các lệnh dưới đây từ gốc repository. Lệnh reset tạo lại DB local và xóa dữ liệu thử trong DB đó.

   ```powershell
   supabase --version
   docker version
   supabase start
   supabase db reset --local
   ```

3. Chạy bước bootstrap fixture của T010 để tạo tài khoản Auth giả và bản ghi phụ thuộc, rồi chạy `supabase test db`. Kiểm đúng 16 bảng và các FK, CHECK, UNIQUE. Chạy ca grants/RLS khi T012–T013 đã có. T011 tạo bản phục hồi thử, phục hồi vào môi trường local cô lập và đối chiếu lại dữ liệu cùng ràng buộc. Ghi riêng tái lập và phục hồi theo BF-AC-01.
4. Sau khi bộ ca và thành phần cần kiểm đã có, chạy `deno task --config supabase/functions/deno.json test:foundation`. Kiểm đủ 38 cặp route, dạng phản hồi/lỗi, header và Storage với fixture. Ghi rõ ca dùng mock. [Migrations](https://supabase.com/docs/guides/local-development/database-migrations) · [Kiểm thử Supabase local](https://supabase.com/docs/guides/local-development/testing/overview)

## 2. Supabase Dev/Test thật

1. B xác nhận dự án, quyền thao tác, TLS và tài khoản thử theo vai trò. Ghi phiên bản driver, chế độ pool, cấu hình ký, thời hạn JWT thực tế, redirect Web và deep link Expo. Thông báo A trước khi reset dữ liệu hoặc đổi Auth.
2. T016 chạy ca quyền và ngữ cảnh với JWT thật, role PostgreSQL hạn quyền qua Supavisor, hai tài khoản, hai shop và Guest. Kiểm cả commit, rollback, trạng thái thiếu/sai ngữ cảnh và từ chối truy cập schema `app` qua Data API. Mọi ca quyền Foundation cần đạt và số ca lẫn ngữ cảnh phải bằng 0. T019 ghi riêng ca từ chối ở gateway và ở handler.
3. T021 kiểm private Storage bằng fixture với quyền đúng/sai đối tượng, khác shop, thiếu quyền, hết hạn và ghi đè. Ghi riêng hạn phiên nghiệp vụ, hạn quyền Storage và cache. Nếu route nghiệp vụ liên quan chưa hoạt động, dùng bộ kiểm thử nội bộ theo phạm vi được phép và ghi rõ bề mặt kiểm.
4. Ca logout đầy đủ thuộc feature tài khoản. Foundation ghi bằng chứng JWT trước/sau hạn và cấu hình Dev/Test. Phiên bản SDK và `scope: 'local'` phải được xác nhận trước khi triển khai luồng đăng xuất.

## 3. Web và Expo

1. B cung cấp cấu hình công khai, vai trò thử, ma trận, fixture và kết quả trực tiếp theo T022. A xác nhận browser, Android thực và môi trường iOS. Chỉ chạy ca tích hợp khi handler Approved và adapter tương ứng sẵn sàng.
2. T023 dùng cùng dữ liệu, vai trò và ca qua Edge, Web, Android (ít nhất một PUB, một bảo vệ, một lỗi). So status, body nghiệp vụ, mã lỗi và ý nghĩa header. iOS ghi riêng bản dựng, thiết bị và ca thực chạy.
3. Lưu bằng chứng theo T024 với mã ca, môi trường, commit, phiên bản, vai trò, điều kiện đầu vào đã lọc, kỳ vọng và kết quả. Đánh dấu đạt, không đạt hoặc chưa kiểm chứng. Loại DSN, khóa, token, URL ký và dữ liệu riêng tư khỏi báo cáo.

[Tiêu chí BF-AC-01–08](spec.md#tiêu-chí-thành-công-đo-được) · [Hợp đồng và mẫu](contracts/api-v1.md) · [Phân công tasks](tasks.md)
