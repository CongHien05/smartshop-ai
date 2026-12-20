# API v1 — Đánh giá sản phẩm

Dùng envelope và ID request của router hiện có. Giới hạn mặc định 20, tối đa 50. Phân trang keyset giảm dần theo `created_at,id`. Cursor gắn với route, sản phẩm hoặc bộ lọc tương ứng và dùng cơ chế xác thực cursor hiện tại.

| Phương thức và đường dẫn | Quyền | Yêu cầu và kết quả |
|---|---|---|
| GET /products/{id}/reviews | PUB | `limit,cursor`. 200 trả `items[{id,stars,body,created_at}]`, `next_cursor`, `summary{count,average_rating}`. Tính toàn bộ tập hiển thị, làm tròn 1 chữ số thập phân, null khi count=0. Cùng snapshot giữa trang và thống kê. Sản phẩm không công khai hoặc không tồn tại trả 404. `Cache-Control: no-store`. |
| POST /products/{id}/reviews | C | JSON `{order_id,stars,body}`. 201 trả hàng công khai vừa tạo. Đơn không tồn tại hoặc không thuộc caller trả 404 chung. Đơn sở hữu chưa giao hoặc thiếu dòng sản phẩm trả 422 `REVIEW_NOT_ELIGIBLE`. Đánh giá trùng trên yêu cầu hợp lệ trả 409 `REVIEW_ALREADY_EXISTS`. Sản phẩm không công khai trả 404. |
| GET /admin/reviews | A | `limit,cursor,visibility=visible\|hidden\|all`, mặc định `visible`. 200 trả phân trang với cùng trường công khai cộng `product_id,hidden_at`. `Cache-Control: no-store`. |
| PATCH /admin/reviews/{id}/visibility | A | JSON `{visible:false}`. 200 trả `{id,hidden_at}`; lặp lại trả cùng trạng thái. 404 với ID chưa có. |

UUID, JSON shape, tham số và nội dung sai trả 400. Gateway trả 401 khi thiếu/phiên sai và 403 khi thiếu quyền của route. Seller có vai trò Customer có thể tạo theo đúng quyền sở hữu. Request không nhận buyer, thời điểm hay trường kiểm duyệt ngoài `visible:false`. Response không tự đính kèm tên, hồ sơ, mã khách, mã đơn, địa chỉ hay số điện thoại. Nội dung do người dùng nhập hiển thị dưới dạng văn bản thuần.
