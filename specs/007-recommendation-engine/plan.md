# Kế hoạch kỹ thuật 007 · Nháp phụ thuộc phê duyệt

Tái dùng Next.js, Expo, TypeScript, Supabase Edge Functions, PostgreSQL và RLS. Đã duyệt Python CPU ngoại tuyến trên máy nhóm, khóa phiên bản môi trường và thư viện sau duyệt. Không thêm máy chủ thường trực. Chưa biết RAM, kích thước gói, quota và thời gian khởi động trên Test. T011 phải ghi trần theo môi trường thực trước T016.

## Kiểm tra hiến chương trước và sau thiết kế

|Nguyên tắc|Trước|Sau thiết kế và điểm dừng|
|---|---|---|
|I|Thiếu FR học thuật|Đặc tả đã duyệt, T011 còn chờ đồng bộ nguồn|
|II|Bốn nhóm quyền|T016/T019 kiểm JWT, quyền chủ và RLS, cấm bí mật client|
|III|Giao dịch 002|Chỉ đọc, T057 kiểm báo giá và tồn độc lập|
|IV|006 dựa trên dữ liệu thật|T065/T066 kiểm ID, giá và thiếu dữ liệu|
|V|Chung API|T047–050 cùng phiên bản, T066–067 đối chiếu|
|VI|Phải có kiểm thử|T012–016 kiểm riêng và T052–068 kiểm tích hợp|
|VII|P0 trước|T074 trở đi chờ T073|
|VIII|Truy vết|ML01 → T012–014, ML02 → T015/T049–050/T067/T070, ML03 → T016–017/T047–048/T066|

Đã thực hiện T012–015 ngoại tuyến theo phê duyệt 15B–15C. T016 đã đạt kiểm thử cục bộ trên fixture theo phê duyệt 15D.2. T017 còn chờ Hosted. Xem [Sprint 15A](sprint-15a.md) về môi trường, dữ liệu và các quyết định còn mở. Không có ngoại lệ bảo mật.

## Cấu trúc và trình tự

1. T011–012 khóa [dữ liệu](data-model.md) và tiêu chí [nghiên cứu](research.md). Kiểm đầu vào trước khi học.
2. T013–015 trong ml/ tạo mô hình, kiểm mẫu tính tay và xuất số liệu. T070 làm lại trên môi trường sạch. Không đưa dữ liệu thô vào Git.
3. T016 ở supabase/functions/api-v1-private áp [hợp đồng cục bộ đã duyệt](contracts/recommendations.md), đo tải cục bộ trước T017. Nếu vượt trần, giảm số láng giềng và đánh giá lại trên phiên bản mới hoặc xin duyệt thiết kế khác.
4. A nối màn hình hiện có, B chịu trách nhiệm tính đúng của thuật toán, gói dữ liệu và duyệt tích hợp. [Hướng dẫn](quickstart.md) và [nhiệm vụ](tasks.md).
