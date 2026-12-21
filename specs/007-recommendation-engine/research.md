# Giao thức thực nghiệm đề xuất

## Nguồn và điều kiện dừng

Với Sprint 15A, dùng [giao thức UCI đề xuất](sprint-15a.md) thay cho phương án thu thập riêng. Các tham số bên dưới là không gian khảo sát ban đầu, chỉ thử tập nhỏ 15A. Dữ liệu SmartShop và quyền khai thác cần duyệt riêng. Không dùng mẫu Hosted G7.

## Chia và học

Chốt trước hai mốc UTC toàn cục gần phân vị 70% và 85% thời gian, không tách sự kiện cùng mốc. Train trước mốc một, validation từ mốc một đến trước mốc hai, test sau đó. Chỉ dùng thông tin sẵn có tại thời điểm dự báo. Học từ vựng, IDF, chuẩn hóa, thống kê và nhân tố trên train. Chọn cấu hình trên validation, khóa rồi học lại trên train + validation trước khi mở test một lần. Không chỉnh theo test. Đổi thiết kế sau khi xem test cần tập độc lập mới. Seed 42, cố định thứ tự ID, số luồng và phiên bản, chạy lại cùng cấu hình để kiểm sai lệch tuyệt đối điểm ≤ 10⁻⁶ trên cùng máy.

1. Phổ biến tính tổng trọng số xem 1, giỏ 3, mua 5 theo cặp, giới hạn 10 mỗi cặp để giảm lặp.
2. Nội dung dùng TF-IDF từ tên, danh mục và mô tả, n-gram từ (1,1) hoặc (1,2), min_df 1 hoặc 2, L2. Cosine giữa mục ứng viên và từng mục lịch sử, lấy trung bình có trọng số.
3. Cộng tác dùng implicit ALS trên ma trận thưa, sở thích bằng 1 nếu có tương tác, độ tin cậy 1 + α × trọng số. Thử 16/32 nhân tố, α 10/40, điều chuẩn 0,01/0,1 và 15 vòng. Ghi hàm mất mát và lỗi hội tụ. Xếp bằng cosine giữa các vector mục đã học, tổng hợp lịch sử như bước 2 để trùng cách phục vụ.
4. Kết hợp chuẩn hóa min–max từng danh sách theo người, dãy hằng cho 0. Quét ba trọng số không âm bước 0,25 tổng 1 với cả nội dung và cộng tác dương. Mục mới dùng nội dung, thiếu thành phần thì chuẩn hóa lại trọng số. Người mới dùng phổ biến. Không đủ hàng thì trả ít hơn. Giữ người thưa, báo riêng nhóm 0, 1–2 và ≥3 mục lịch sử.

Tối ưu NDCG@4 trên validation, hòa thì Recall@4, rồi độ trễ thấp hơn. Xuất top 50 láng giềng mỗi mục mỗi thành phần, dùng cùng phép cắt và tối đa 20 mục lịch sử gần nhất trong đánh giá và phục vụ. Dùng mua hợp lệ làm nguồn lịch sử khi chạy ứng dụng, đánh giá chính cũng chỉ dùng mua làm lịch sử cá nhân, các tín hiệu khác chỉ dùng học thống kê và nhân tố. So thứ hạng xuất với mã tham chiếu. Không đánh đồng nhánh dự phòng với kết quả cá nhân hóa.

## Đánh giá

Tại mỗi mốc, mọi mô hình dùng toàn bộ mục khả dụng cùng thời điểm, bỏ mục đã mua của chính người đó, không lấy mẫu âm. Mục liên quan là sản phẩm khác nhau được mua hợp lệ trong cửa sổ kế tiếp và thuộc tập ứng viên. Ghi số bị loại và số người không có mục liên quan, không đưa họ vào trung bình chất lượng. Không coi chưa mua là bằng chứng không thích. Hòa điểm xếp item_key tăng dần.

K = 4 để so với giao diện, báo thêm K = 10 nếu đủ mục. Với h mục trúng và R tập liên quan, Precision = h/K (vị trí thiếu tính 0), Recall = h/|R|. DCG là tổng rel(i)/log₂(i+1) từ 1 đến K với rel nhị phân, NDCG chia DCG lý tưởng có min(K, |R|) mục trúng. Lấy trung bình đều theo người. Coverage là số mục phân biệt xuất hiện trong top K chia số mục trong hợp các tập ứng viên của cùng đoàn hệ.

Ghi giây huấn luyện kể cả tạo đặc trưng, tách tìm tham số và xuất tệp. Cùng máy đo riêng khởi động lạnh, sau 10 lần làm nóng đo ít nhất 100 yêu cầu cùng chuỗi hồ sơ cho mỗi mô hình, báo ms p50/p95 suy luận và riêng HTTP. Lưu số mẫu, tài nguyên, lỗi và tỷ lệ dự phòng. Bảng mỗi hàng là mô hình, cột là ba chỉ số @K, Coverage, giây học và ms suy luận. Vẽ các nhóm cùng đơn vị riêng. Chưa có kết quả.

## Quyết định phục vụ

Đề nghị đóng gói bảng láng giềng giới hạn cùng Edge, tính thứ tự từ lịch sử đúng chủ lúc gọi. Không cần dịch vụ mới, kích thước tăng theo số mục nhân số láng giềng và cần phát hành lại khi đổi phiên bản. Bảng điểm theo người trong PostgreSQL đọc nhanh nhưng cần schema, RLS, cập nhật và xử lý xóa dữ liệu cá nhân. Dịch vụ Python trực tuyến linh hoạt hơn nhưng thêm xác thực, độ trễ mạng, quota và vận hành. Không chọn hai phương án sau cho MVP. Kiểm bộ nhớ, thời gian lạnh, dung lượng và tải trên gói miễn phí trước khi chấp nhận.
