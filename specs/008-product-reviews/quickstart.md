# Nghiệm thu Sprint 17A

Dùng dữ liệu tổng hợp cục bộ với Guest, hai Customer, Seller có quyền Customer và Admin; một đơn giao thành công, một đơn đang giao và một sản phẩm bị ẩn.

| Ca | Kỳ vọng |
|---|---|
| RV-T01 · REV-01/06 | Guest được đọc trên Web/Android. Trang nhỏ hơn tổng, điểm trung bình tính toàn bộ tập hiện. Kiểm tra rỗng, cursor, sản phẩm ẩn, header cache và trường riêng tư. |
| RV-T02 · REV-02/03 | Kiểm tra 201 cho chính chủ đã giao; 404 cho đơn người khác/không tồn tại; 422 cho sai trạng thái/dòng; 400 cho sao hoặc Unicode sai, kể cả điều khiển và văn bản toàn khoảng trắng. Chèn chuỗi có thẻ và kiểm tra hiển thị dạng văn bản. |
| RV-T03 · REV-04 | Hai request cạnh tranh có một 201 và một 409. Mua lại hoặc đánh giá đã ẩn vẫn trả 409. |
| RV-T04 · REV-05/06 | Guest và các vai trò thiếu Admin bị từ chối. Admin ẩn lặp và đồng thời chỉ có một audit. Giả lập lỗi ghi audit và xác nhận rollback. GET mới loại đánh giá khỏi danh sách và điểm trung bình. |
| RV-T05 · REV-02/05/06 | Kiểm tra ACL/RLS bằng vai trò runtime/Data API, ngữ cảnh actor rỗng và Seller sở hữu shop nhưng không phải buyer của đơn. Khẳng định không có đọc/ghi bảng trực tiếp bằng runtime. Kiểm tra helper catalogue từ phiên Customer với sản phẩm công khai và sản phẩm ẩn. Đối chiếu actor trước/sau và chỉ cho ghi nếu vẫn là chủ đơn. |

## Kết quả tại máy phát triển

| Bề mặt | Kết quả |
|---|---|
| PostgreSQL 17.12, loopback | 16/16 migration áp dụng vào database mới. 3/3 nhóm kiểm tra SQL đạt, gồm quyền bảng, dữ liệu riêng tư, điều kiện đã giao, Unicode, ràng buộc trùng, thống kê, loại đánh giá ẩn và rollback audit. |
| Edge | 86/86 test hợp đồng và 1/1 test gateway với PostgreSQL thật đạt. Test live dùng hai yêu cầu POST song song, cursor khác sản phẩm/bộ lọc, hai PATCH song song và kiểm tra đúng một audit. |
| Web | 9/9 test BFF/Auth đạt, gồm định tuyến, cursor, no-store và CSRF của review. Typecheck đạt. |
| Mobile | 4/4 test client/API đạt, gồm routing, phiên và chuyển nguyên lỗi 409. Typecheck đạt. |
| Giao diện trên trình duyệt/thiết bị và Hosted | Chưa nghiệm thu trực quan hoặc trên Hosted. |

Chạy product_reviews_test.sql bằng psql trên cụm loopback dùng một lần sau khi áp dụng đủ 16 migration và nạp orders_access_fixture.sql. Test Edge product_reviews_test.ts cần hai DSN loopback cho app_runtime và tài khoản quan sát của database scratch smartshop_catalog_test, được nạp qua SMARTSHOP_REVIEW_RUNTIME_URL và SMARTSHOP_REVIEW_OBSERVER_URL trong tiến trình test. Test live ghi vào fixture scratch và yêu cầu cơ sở dữ liệu mới.
