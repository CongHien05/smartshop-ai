# Mô hình dữ liệu và quyền

| Trường | Đề xuất |
|---|---|
| ProductReview.id | UUID, PK, sinh tại DB |
| ProductReview.product_id, ProductReview.order_id | UUID bắt buộc, FK kép tới `app.order_items(order_id, product_id)` với thứ tự FK là order trước product; RESTRICT khi sửa/xóa dòng đơn |
| ProductReview.buyer_id | UUID bắt buộc, FK `app.profiles(id)`, lấy từ Customer đã xác thực |
| ProductReview.stars | `smallint NOT NULL CHECK (stars BETWEEN 1 AND 5)` |
| ProductReview.body | `text NOT NULL`, cắt Unicode White_Space ở hai đầu, dài 1–1.000 code point sau cắt. Chấp nhận xuống dòng, chuẩn hóa CRLF sang LF và từ chối ký tự điều khiển C0/C1 trừ LF. DB dùng cùng quy tắc cho ghi và CHECK |
| ProductReview.created_at | `timestamptz NOT NULL DEFAULT now()` |
| ProductReview.hidden_at | `timestamptz` nullable, mặc định NULL, chỉ chuyển một lần từ NULL sang thời gian DB |

`app.product_reviews` có UNIQUE toàn bảng `(buyer_id, product_id)` và index từng phần `(product_id, created_at DESC, id DESC) WHERE hidden_at IS NULL`. `AuditLog.action` và `AuditLog.target_type` nhận thêm cặp `hide_content/product_review`. `AuditLog.target_id` là ID đánh giá, `AuditLog.actor_id` là Admin, `AuditLog.request_id` lấy từ gateway. Dùng CHECK audit và schema hiện tại, không thêm cột.

## RLS và ACL

- `app_owner` sở hữu bảng, `ENABLE` và `FORCE ROW LEVEL SECURITY`. `app_writer` NOLOGIN/NOBYPASSRLS sở hữu bốn RPC SECURITY DEFINER, cố định `search_path = pg_catalog, pg_temp`, `row_security = on`, định danh đầy đủ schema. Runtime được EXECUTE đúng bốn RPC, không có quyền bảng; thu hồi mặc định PUBLIC, anon, authenticated, authenticator và service_role trên đối tượng mới theo ACL hiện hành. Thực hiện ACL cùng migration. Chỉ backend thiết lập actor theo từng giao dịch.
- RLS SELECT cho writer chỉ thấy hàng hiện và sản phẩm công khai, hoặc Admin hợp lệ. RPC công khai lọc lại hai điều kiện và chiếu đúng trường công khai, kể cả nếu actor có quyền Admin. Helper boolean nội bộ do app_catalog_reader sở hữu, SECURITY DEFINER, STABLE, với search_path cố định và row_security=on. Helper dùng cùng quan hệ và RLS với catalogue công khai, gồm danh mục hoạt động, sản phẩm hoạt động chưa bị ẩn, Seller hợp lệ và ảnh. Chỉ app_writer và app_owner được EXECUTE. Ngữ cảnh Customer/Admin giữ nguyên trong cả giao dịch.
- RLS INSERT giới hạn Customer và hàng mới hiện, kiểm tra bằng `WITH CHECK` danh tính, trạng thái chủ đơn và dòng đơn, và quyền hiển thị sản phẩm. RPC tự dẫn xuất buyer, kiểm tra trước khi insert, ghi đúng dòng qua RLS và bắt xung đột UNIQUE theo constraint. Các truy vấn sở hữu dùng quyền SELECT hiện có, không cấp quyền ghi lên đơn hoặc dòng đơn.
- RLS UPDATE giới hạn Admin hiện hành qua helper `app.is_authenticated_admin()`. Chỉ cấp UPDATE cột `hidden_at` cho writer; RPC dùng `WHERE hidden_at IS NULL`, thêm audit đúng một lần khi có hàng cập nhật. RPC Admin dùng lại `app.admin_writer_actor_id()`, và policy audit hiện hữu kiểm tra actor. UPDATE đầu và audit cùng giao dịch; không có quyền DELETE mới.
