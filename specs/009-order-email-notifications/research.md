# Quyết định kỹ thuật

- **Giao dịch.** Trigger ghi cùng transaction DB ở điểm chung của ba luồng đã có. Giữ nguyên thiết kế tài chính, trạng thái và rollback. Provider gọi sau commit. UNIQUE theo đơn/trạng thái áp dụng vì trạng thái chỉ tiến và kết thúc ở delivered hoặc cancelled.
- **Cạnh tranh.** Chọn FOR UPDATE SKIP LOCKED để claim, kết hợp lease và ACK có điều kiện. Không giữ lock khi gọi provider. [SELECT PostgreSQL](https://www.postgresql.org/docs/current/sql-select.html)
- **Nguồn email.** Chọn Supabase Auth do backend đọc theo buyer và lease. Trước bật gửi thật, xác minh môi trường không dùng tự xác nhận email làm bằng chứng và có thể chứng minh dữ liệu Auth hiện hữu theo quy trình xác minh. Kiểm này chưa chạy trên Hosted. [Supabase User Management](https://supabase.com/docs/guides/auth/managing-user-data)
- **Provider.** Fake adapter cho local. Resend là ứng viên thật vì hỗ trợ idempotency 24 giờ; giới hạn retry thấp hơn để tránh retry mất bảo đảm. Dừng với unknown thay vì tự gửi qua provider khác. Việc chọn hoặc bật nhà cung cấp còn chờ duyệt. [Resend Idempotency Keys](https://resend.com/docs/dashboard/emails/idempotency-keys)
