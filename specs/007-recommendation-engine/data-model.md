# Dữ liệu ngoại tuyến dự kiến · Không thay schema

[Sprint 15A](sprint-15a.md) quy định riêng dữ liệu đối chứng UCI. Các trường danh mục Việt Nam dưới đây chỉ áp dụng khi có nguồn SmartShop được duyệt.

- Danh mục theo thời điểm gồm item_key, tên tiếng Việt, mô tả, danh mục, thuộc tính, shop_key, giá VND, trạng thái và available_at. Lưu tập được phép hiển thị từng mốc. Không lấy giá tương lai.
- Bảng ánh xạ có source, external_id, item_key, product_uuid, phiên bản và người xác nhận. Khóa duy nhất theo nguồn và ID. Chỉ nối SKU được kiểm tay, loại mơ hồ, không ghép theo tên gần giống. Tập ngoài chưa ánh xạ chỉ dùng đối chứng riêng. Không trộn người của hai nguồn.
- Sự kiện gồm event_id, user_key giả danh, item_key, loại và thời gian UTC. Loại bản sao event_id và bản ghi lỗi, tách bot, kiểm khóa ngoại, giữ lần mua khác nhau. Không có email, địa chỉ, văn bản chat hoặc JWT. Bảng nối danh tính giữ riêng có kiểm soát, chỉ người phụ trách được cấp quyền, đặt ngày hủy và cơ chế rút đồng thuận trước thu thập.
- Chuẩn hóa Unicode NFC, chữ thường, khoảng trắng, đơn vị đo, giữ dấu và mã mẫu. Điền chuỗi trống cho mô tả thiếu, loại tên rỗng và giá âm. Báo số người, mục, mật độ cặp khác nhau trên tích số người và mục, phân bố tương tác, tỷ lệ không ánh xạ, nhóm lạnh và số loại theo lý do.
- Mỗi bản có manifest nguồn, tác giả, ngày, điều khoản lưu/huấn luyện/công bố, đồng thuận, SHA-256, mốc chia, cấu hình, SHA mã, môi trường, phần cứng và seed. Trạng thái thô → sạch → chia khóa → huấn luyện → kiểm định → công bố hoặc cách ly. Mỗi bước lưu hash đầu vào và đầu ra.
- Không đẩy vector người dùng ra client. Tệp phục vụ chỉ gồm phiên bản, danh sách phổ biến và láng giềng sản phẩm kèm điểm theo thành phần. Tệp Lab chỉ có số liệu tổng hợp.
