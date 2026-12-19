# Nghiên cứu Multimodal tương lai: kiến trúc & đánh giá chi phí/tài nguyên

> **Phạm vi:** đây là tài liệu **đề xuất**. Chưa có suy luận ASR/OCR/Vision nào được chạy trong ứng dụng. Chức năng "Hỏi video" hiện có chỉ **truy xuất chú thích do con người biên soạn** (xem `src/lib/ask-this-moment.ts`) và gắn nhãn Demo rõ ràng.

## 1. Nguyên tắc
- Không đặt suy luận GPU nặng trong luồng request–response đồng bộ khi chưa đo hiệu năng.
- Xử lý video **bất đồng bộ** phía Backend sau khi Seller tải lên; kết quả sinh ra ở trạng thái `not_evaluated`, chờ Seller/Admin duyệt trước khi hiển thị.
- Không gửi lịch sử xem hoặc khung hình người dùng ra dịch vụ ngoài khi chưa có đồng ý và kiến trúc được duyệt.
- Chỉ dùng media được cấp phép.

## 2. Đánh giá từng năng lực
| Năng lực | Kiến trúc đề xuất | Tài nguyên/chi phí ước lượng (cần đo thực tế) | Rủi ro chính | Điều kiện để triển khai |
|---|---|---|---|---|
| **ASR** (transcript có mốc thời gian) | Job nền sau `POST /seller/videos`; lưu đoạn `[t0,t1,text]` | CPU/GPU theo thời lượng video; chi phí tỉ lệ số phút video | Sai nhận dạng tiếng Việt, tên thương hiệu | Hạ tầng queue + worker, bộ kiểm thử có nhãn |
| **OCR** (chữ trên khung hình) | Trích keyframe thưa (vd. 1 khung/2 giây) rồi OCR | Chi phí theo số khung; lưu trữ ảnh tạm | Chữ nhỏ/che khuất, nhận nhầm | Ngưỡng độ tin cậy + duyệt thủ công |
| **Visual embeddings** | Embedding keyframe lưu vector (index theo `video_id`, `timestamp`) | Lưu trữ vector (~vài trăm–nghìn chiều/khung); GPU khi index | Chi phí index, sai lệch miền | Vector store được duyệt, đo recall |
| **Video→Product retrieval** | So khớp embedding khung với ảnh sản phẩm **trong shop của video** | Truy vấn nhẹ nếu giới hạn theo shop | Nhiều sản phẩm giống nhau | Ảnh sản phẩm chất lượng, đánh giá Precision@K |
| **Frame2Shop** (chọn vật thể trên khung tạm dừng) | Client gửi `(video_id, t, vùng chọn)`; server dùng embedding đã index sẵn | Độ trễ truy vấn cần đo; **không** chạy mô hình nặng trên điện thoại | Quyền truy cập khung hình, kết quả sai | Chỉ làm sau khi có index + đo độ trễ |
| **Ask This Moment** (thật) | RAG trên transcript + OCR + thông số + chú thích TrustLens trong cửa sổ ±10 giây; bắt buộc trích dẫn nguồn, nếu thiếu → "Không đủ bằng chứng" | Token LLM mỗi lượt; cần giới hạn tần suất + cache theo `(video_id, t)` | Ảo giác nếu không ép trích dẫn | LLM qua Edge Function (khóa chỉ ở server), đánh giá tỉ lệ trả lời không có căn cứ |

## 3. Lộ trình khuyến nghị
1. Mở rộng schema chú thích TrustLens (do Seller nhập) — chi phí thấp, giá trị cao.
2. Thêm ASR nền tạo bản nháp chú thích; con người duyệt.
3. Đo chất lượng (độ chính xác mốc thời gian, tỉ lệ trả lời không căn cứ) trên tập dữ liệu có nhãn trước khi mở cho người dùng.
4. Chỉ sau đó mới xét Frame2Shop.
