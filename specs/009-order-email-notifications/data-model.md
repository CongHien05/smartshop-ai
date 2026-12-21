# Mô hình dữ liệu và ACL

| Trường | Ràng buộc |
|---|---|
| OrderEmailOutbox.id | UUID bất biến, PK, sinh DB; định danh idempotency |
| OrderEmailOutbox.order_id | FK tới app.orders(id), RESTRICT; cùng status tạo UNIQUE |
| OrderEmailOutbox.status | Một trong pending/confirmed/shipping/delivered/cancelled |
| OrderEmailOutbox.created_at | Thời điểm sự kiện do DB gán |
| OrderEmailOutbox.template_version | Phiên bản bất biến để retry cùng nội dung |
| OrderEmailOutbox.delivery_state | queued, leased, accepted, skipped, failed, unknown; không đồng nghĩa với trạng thái đơn |
| OrderEmailOutbox.attempt_count | Số lượt giữ lease, từ 0 đến 6, tăng nguyên tử khi claim |
| OrderEmailOutbox.available_at | Thời điểm được claim tiếp, theo đồng hồ DB |
| OrderEmailOutbox.lease_token, OrderEmailOutbox.lease_expires_at | Đặt theo cặp chỉ khi leased; token mới cho mỗi claim |
| OrderEmailOutbox.provider_binding, OrderEmailOutbox.payload_fingerprint | Đặt cùng lúc trước lần gửi đầu, bất biến khi retry; fingerprint HMAC của payload chuẩn hóa, gồm địa chỉ, nội dung của phiên bản template và phạm vi credential của provider |
| OrderEmailOutbox.first_send_at | Ghi cùng binding trước I/O, mốc hạn gửi lại |
| OrderEmailOutbox.delivery_uncertain | Cờ lưu khả năng provider đã nhận qua timeout hoặc lease hết hạn; giữ đến khi nhận ACK chắc chắn |
| OrderEmailOutbox.provider_message_id, OrderEmailOutbox.result_code | ID provider khi accepted; mã kết quả nội bộ hữu hạn cho xử lý vận hành, không lưu phản hồi thô |

Index phân đoạn cho queued theo available_at và leased theo lease_expires_at. Enqueue và xử lý chỉ thêm/đổi trạng thái; giữ hàng terminal làm dấu chống trùng. Không lưu địa chỉ, tên, điện thoại, nội dung email hay HTML trong bảng. Buyer dẫn xuất từ `app.orders.buyer_id`.

## Quyền

- Bảng `app.order_email_outbox` thuộc app_owner, bật FORCE RLS. App runtime, Data API và bên gọi client không có quyền bảng, worker RPC hay schema Auth mới. Trigger do role NOLOGIN/NOBYPASSRLS riêng sở hữu, chỉ INSERT cột sự kiện và đọc khóa của event pending qua RLS để giữ ranh giới đơn lịch sử. Actor Seller/Customer và quyền bảng đơn giữ nguyên.
- Worker dùng login hẹp chỉ EXECUTE các RPC nội bộ; role definer riêng NOLOGIN/NOBYPASSRLS có quyền outbox và hai cột cần đọc của đơn. RPC trả buyer ID qua event và lease hợp lệ; migration không cấp quyền schema/bảng Auth và không tạo policy Auth. Dùng policy hẹp theo thao tác, search_path cố định và tên đầy đủ schema. Thu hồi PUBLIC/default ACL trong migration. RPC chỉ tra buyer theo event và lease hợp lệ. Lookup địa chỉ diễn ra ở resolver, không có tham số email hoặc Auth ID tự chọn.
- Resolver server-only dùng Supabase Auth Admin `getUserById` cho buyer ID lấy từ đơn. Đối chiếu user ID, email, `email_confirmed_at` và `new_email`. Require email đã xác minh và không có thay đổi đang chờ. Kiểm nghĩa xác minh và provenance của môi trường trước khi bật gửi thật. Nếu không chứng minh được thì giữ worker gửi thật OFF. Worker so fingerprint và provider binding ở mọi lần gửi lại để chặn gửi tới địa chỉ đổi hoặc đổi provider với request cũ.
