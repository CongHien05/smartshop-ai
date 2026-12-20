# Đề xuất chưa phê duyệt · Không thuộc 38 tuyến hiện hành

GET /api/v1/recommendations?limit=4 qua proxy Web hoặc api-v1-private/recommendations trên Mobile. Chỉ Customer và Seller kế thừa quyền mua. Không truyền user_id. JWT và quyền kiểm tại Edge, lấy lịch sử theo chủ qua quyền runtime và RLS. Từ chối tham số lạ, limit nguyên 1–10. Không cache dùng chung, không ghi lịch sử hay URL ký.

200 theo vỏ API v1, phần data dự kiến có items dạng ProductCard[], model_version, strategy (hybrid, content hoặc popularity), fallback_reason có thể null. Gắn request_id theo hợp đồng. Kiểm lại shop, công khai, tồn dương, giá và ảnh từ nguồn hiện hành trước khi trả, loại ID cũ, trùng hoặc đã mua, bù bằng phổ biến đã lọc. Không có hàng trả [] và thông báo rỗng. Báo giá checkout độc lập.

400 sai đầu vào, 401 sai phiên, 403 sai quyền, 429 vượt hạn mức, 503 khi không đọc được danh mục hoặc không có gói hợp lệ. Không chuyển lỗi quyền thành dự phòng. Gói lỗi chỉ lùi về bản đã kiểm hash và tương thích ID. Lab dùng tệp tổng hợp đóng cùng bản dựng, không thêm route. Kiểm phiên bản và ngừng hiển thị nếu lệch.
