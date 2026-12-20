# Tái lập kết quả 007

Dùng [README đã kiểm chứng](../../ml/README.md) cho UCI 352, gồm các lệnh PowerShell một dòng. Các ví dụ cũ bên dưới chỉ là đề xuất cho dữ liệu SmartShop, không dùng để chạy phiên bản uci352-v1.

Ưu tiên [lệnh và cấu hình Sprint 15A](sprint-15a.md) cho UCI. Các bước dưới mô tả quy trình tổng quát khi đã có dữ liệu SmartShop. Đây là giao diện lệnh dự kiến, chưa có mã thực thi. Sau T011, từ thư mục gốc dùng môi trường đã khóa theo manifest. Kiểm nguồn và hash, đặt dữ liệu đã khử định danh ở vùng bảo vệ ngoài Git.

1. Chạy `python ml/prepare.py --config ml/experiment.yaml` để tạo ba tập, kiểm thời gian, trùng và báo cáo mật độ.
2. Chạy `python ml/train.py --config ml/experiment.yaml --seed 42` để lưu từ vựng, IDF, nhân tố, điểm phổ biến, trọng số và bảng láng giềng theo phiên bản. Chốt lựa chọn trước khi mở test.
3. Chạy `python ml/evaluate.py --config ml/experiment.yaml --split test` để tạo metrics.csv, lab.json, biểu đồ và nhật ký. Tái lập trong thư mục sạch với cùng manifest, chỉ so sánh, không chọn lại.
4. B kiểm hash gói trước T016. A đối chiếu Lab và thử hồ sơ thiên về hai ngành hàng khác nhau, người mới và sản phẩm vừa ẩn. Ghi màn hình, phiên bản và ID giả danh.
5. Bàn giao thẻ dữ liệu, giấy phép, mã và khóa môi trường, cấu hình, gói mô hình có kiểm soát, bảng và biểu đồ, nhật ký lỗi và giới hạn. Tập trả lời vì sao chia theo thời gian, vì sao dùng ALS, tác động dữ liệu thưa, khi nào phổ biến thắng và vì sao Gemini không thay thế mô hình.
