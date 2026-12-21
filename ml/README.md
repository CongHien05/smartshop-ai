# Gợi ý sản phẩm · Kết quả thực nghiệm 007

Ngày 20/12/2026 · Phiên bản **uci352-v1** · T012–T015 đã đạt cục bộ. Bốn mô hình dùng chung giao thức. Chưa mở T016, chưa dùng dữ liệu SmartShop. Xem [bảng điểm](reports/metrics.csv), [dữ liệu Lab](reports/lab.json), [lựa chọn cấu hình](reports/validation.json), [thống kê nguồn](reports/dataset.json) và [kiểm chứng](reports/verification.json).

![So sánh bốn mô hình trên kỳ cuối](reports/figures/comparison.png)

## Kết quả độc lập

|Mô hình|Precision@4|Recall@4|NDCG@4|Độ phủ|Học (giây)|p50 / p95 (ms)|
|---|---:|---:|---:|---:|---:|---:|
|Phổ biến|0,035945|0,010384|0,039321|1,05%|0,000473|0,304 / 0,469|
|Nội dung|0,057705|0,021608|0,064834|32,95%|0,278960|0,379 / 0,582|
|ALS theo láng giềng|0,058027|0,020967|0,065237|35,19%|2,196815|0,288 / 0,378|
|Kết hợp|0,064152|0,024744|0,071002|32,92%|2,476249|0,669 / 1,070|

Kết hợp cho điểm thứ hạng cao nhất trong kỳ cuối. Trung bình chỉ khoảng 6,42% vị trí trong bốn đề xuất trùng với mục liên quan. ALS bao phủ nhiều hàng hơn. Chưa có kiểm định ý nghĩa thống kê hay thử nghiệm mua thực tế. Với 270 khách mới, cả bốn trả danh sách phổ biến giống nhau, NDCG@4 là 0,072401. Với 1.281 người có lịch sử, kết hợp đạt 0,070708. Các nhóm khác nhau về cơ cấu mua, không suy ra người mới được cá nhân hóa tốt hơn.

### Dữ liệu và quyền sử dụng

D. Chen (2015), [Online Retail](https://doi.org/10.24432/C5BW33), [UCI Machine Learning Repository, ID 352](https://archive.ics.uci.edu/dataset/352/online+retail), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Đã lọc, chuẩn hóa, tổng hợp, chia thời gian và xây dựng mô hình. Giữ ghi công và nêu thay đổi khi dùng lại. Tải ngày 20/12/2026. Không xuất ID khách hoặc hóa đơn cho Lab.

- ZIP 23.715.478 byte, SHA-256 `f5385cbb54bbebf7196389109c6b0621faab0c304e3702548165e71c84aede8b`.
- XLSX 23.715.344 byte, SHA-256 `43465a06f2ccf7c8b5bd2892bc7defb52f97487934fe93b16ae4c3936424676d`.
- Hash tính cục bộ để so các lần tải. Không có xác nhận đối chiếu hash từ UCI.
- 541.909 dòng, 8 cột InvoiceNo, StockCode, Description, Quantity, InvoiceDate, UnitPrice, CustomerID, Country. Có 4.372 khách có mã, 4.070 mã hàng và 25.900 hóa đơn. 135.080 dòng thiếu mã khách, 1.454 thiếu mô tả, 5.268 trùng hệt, 3.836 hóa đơn hủy, 10.624 dòng lượng âm, 2.517 dòng giá không dương. Các nhóm có thể giao nhau.
- [src/data.py](src/data.py) loại trùng, thiếu khóa, hóa đơn C, lượng hoặc giá không dương, mô tả không có chữ Latin sau chuẩn hóa. Giữ mã gồm năm chữ số và hậu tố chữ cái tùy chọn để loại mã phí, có thể mất hàng thật mã khác. Có 30 hóa đơn nhiều thời điểm, lấy thời điểm cuối của các dòng còn lại. Gom khách–hóa đơn–hàng, giữ mô tả cuối. 205 mã có nhiều mô tả, mỗi lần học chỉ dùng mô tả gần nhất đã thấy tại thời điểm đó. Không coi trả hàng là mua, không khẳng định mọi giao dịch đã giao.
- Sau lọc còn 386.326 lượt, 4.334 người, 3.659 mục, 18.402 hóa đơn. Có 266.221 cặp khác nhau. Tỷ lệ ô trống 98,32% và phân phối đuôi dài giải thích lý do thử ALS. Biểu đồ mô tả toàn kỳ không tham gia học.

|Kỳ theo giờ nguồn|Từ – đến|Hóa đơn|Lượt|Người|Hàng|Người mới / hàng mới|
|---|---|---:|---:|---:|---:|---:|
|Học|01/12/2010 08:26 – 28/09/2011 14:38|12.881|255.827|3.574|3.491|—|
|Xác thực|28/09/2011 14:43 – 09/11/2011 10:14|2.760|67.176|1.802|2.730|490 / 127|
|Kiểm tra|09/11/2011 10:16 – 09/12/2011 12:50|2.761|63.323|1.661|2.671|270 / 41|

### Phương pháp

1. Chia theo thứ tự hóa đơn 70/15/15, giữ cùng mốc một phía. Mã người và sản phẩm được sắp tăng riêng trong từng kỳ học. Tạo CSR float32 người × hàng. Trọng số w là số hóa đơn khác nhau, tối đa 5. Phổ biến cộng w theo hàng.
2. [src/models.py](src/models.py) dùng TF-IDF từ đơn và cặp từ, L2, trần 20.000 đặc trưng. Sau học lại có 8.649 đặc trưng và 3.618 hàng. Implicit ALS CPU dùng độ tin cậy 1 + 10w, ô trống có độ tin cậy 1, regularization 0,1, seed 42, một luồng. Validation so 16 nhân tố/10 vòng và 32/15. Chọn 32/15. Mất mát lần học cuối giảm từ 0,07841 xuống 0,05358.
3. Tính cosine theo khối 128, giữ tối đa 50 láng giềng dương mỗi mục cho nội dung và nhân tố ALS. Trung bình có trọng số của tối đa 20 mục phân biệt gần nhất, thứ tự mã khi cùng mốc. Bỏ mọi mục đã mua. Khi không có lịch sử hoặc toàn bộ điểm bằng 0 dùng phổ biến. Chuẩn hóa min–max từng nguồn sau khi lọc, dãy hằng thành 0. Thử ba bộ trọng số trong [cấu hình](configs/experiment.json). Ưu tiên NDCG@4 rồi Recall@4 rồi p95 trên validation. Chọn 0,1 phổ biến, 0,6 nội dung và 0,3 ALS. Hòa điểm sản phẩm ưu tiên mã tăng dần.
4. [train.py](train.py) khóa lựa chọn và hash trước khi [evaluate.py](evaluate.py) học lại hai kỳ đầu rồi mở kỳ cuối. Không dùng tập kiểm tra để điều chỉnh. Ứng viên gồm toàn bộ mục từng xuất hiện trước mốc trừ hàng đã mua. Không có dữ liệu tồn kho. Mục liên quan là hàng phân biệt được mua trong kỳ kế tiếp thuộc tập ứng viên. Loại 581 cặp có hàng chưa biết, 19.881 cặp mua lại, 110 người không còn đích. Mỗi mô hình cùng 1.551 người, 34.851 mục liên quan tính theo cặp, 6.204 đề xuất. Validation có 1.727 người đủ điều kiện.
5. [src/evaluation.py](src/evaluation.py) tính Precision bằng số trúng chia 4, Recall chia số mục liên quan. DCG cộng điểm nhị phân tại vị trí i chia log₂(i+1), chuẩn hóa bởi thứ hạng lý tưởng đến vị trí 4. Lấy trung bình đều theo người. Độ phủ là số mục được đề xuất chia số mục thuộc hợp ứng viên. Mỗi lượt đo CPU dùng perf_counter_ns sau 10 lượt làm nóng, gồm lọc và xếp hạng với hồ sơ có sẵn, không tính đọc đĩa, mạng hay DB. Giờ học loại trừ chuẩn bị chung và tìm tham số, gồm tạo bảng láng giềng. Giờ kết hợp là tổng ba thành phần dùng chung, không cộng lại khi dự toán.

## Tái lập bằng PowerShell

Đứng ở gốc kho. Máy thực nghiệm dùng Windows 10 Pro, i7-10510U 4 nhân/8 luồng, RAM 19,76 GiB. Python chính xác là `C:\Users\ADMIN\AppData\Local\SmartShopAI\ml-15a\venv\Scripts\python.exe`. Các lệnh dưới dùng riêng từng dòng trong cùng phiên. Kiểm tra môi trường và dữ liệu trước khi tạo. Không ghi đè dữ liệu gốc đã tải.

```powershell
Set-Location 'C:\Users\ADMIN\Documents\smartshop-ai-video-api'
$r = Join-Path $env:LOCALAPPDATA 'SmartShopAI\ml-15a'
$py = "$r\venv\Scripts\python.exe"
$env:PYTHONUTF8 = '1'
$env:OPENBLAS_NUM_THREADS = '1'
$env:OMP_NUM_THREADS = '1'
if (!(Test-Path $py)) { & "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe" -m venv "$r\venv" }
& $py -V
& $py -m pip install --only-binary=:all: --cache-dir "$r\cache" -r ml/requirements.txt
& $py -m pip check
& $py ml/smoke.py
if (!(Test-Path "$r\raw")) { New-Item -ItemType Directory "$r\raw" }
if (!(Test-Path "$r\raw\uci352.zip")) { Invoke-WebRequest 'https://archive.ics.uci.edu/static/public/352/online+retail.zip' -OutFile "$r\raw\uci352.zip" }
Get-FileHash "$r\raw\uci352.zip" -Algorithm SHA256
if (!(Test-Path "$r\raw\uci352")) { Expand-Archive -LiteralPath "$r\raw\uci352.zip" -DestinationPath "$r\raw\uci352" }
Get-FileHash "$r\raw\uci352\Online Retail.xlsx" -Algorithm SHA256
```

Đối chiếu hai hash trên và dừng nếu khác. Với máy đã có kết quả, bỏ qua ba lệnh chuẩn bị, học và đánh giá. Chạy ba lệnh đó một lần trên môi trường sạch khi cần tái lập độc lập. Mã bảo vệ tập kiểm tra từ chối học lại khi có locked.json và từ chối đánh giá khi có test.json. Dùng lại các tệp đó nếu ngắt phiên. Khi chỉ thiếu bảng công bố, gọi publish từ evaluate trong thư mục ml. Thời gian đo và hash tệp chứa thời gian có thể khác giữa các máy.

```powershell
& $py ml/prepare.py
& $py ml/train.py
& $py ml/evaluate.py
& $py ml/figures.py
& $py ml/notebooks.py
& $py ml/verify.py
Set-Location ml
& $py -m unittest discover -s tests -v
Set-Location ..
```

### Mở trong VS Code

1. Mở thư mục gốc ở trên. Dùng tiện ích Python và Jupyter của Microsoft.
2. Mở ml/notebooks/01_data_exploration.ipynb. Chọn **Select Kernel → Python Environments** rồi chọn đường dẫn python.exe ở trên. Nếu chưa có, dùng **Python: Select Interpreter → Enter interpreter path** và dán đường dẫn đầy đủ, sau đó chọn lại kernel.
3. Xem các ô đã lưu hoặc chọn **Run All** cho từng tệp 01–07. Ô đầu phải hiện 3.12.9 và uci352-v1. Không chạy lại tập test khi mở notebook. Cần thư mục ngoài Git để thực thi các ô đọc ma trận và nhân tố.

## Gói mô hình và Lab

- Dữ liệu nguồn giữ tại `C:\Users\ADMIN\AppData\Local\SmartShopAI\ml-15a\raw`. Thư mục riêng `C:\Users\ADMIN\AppData\Local\SmartShopAI\ml-15a\runs\uci352-v1` chứa part0–2.csv, mapping.npz, train_valid.npz, all.npz, tfidf.joblib, vocabulary.json, tfidf.npz, als.npz, locked.json và test.json. Không chia sẻ bảng ánh xạ khách, CSV hay nhân tố người dùng. Chỉ nạp joblib từ nguồn tin cậy.
- [Manifest](artifacts/manifest.json) ghi hash, số byte, mất mát và kiểm tra. [src/export.py](src/export.py) xuất popularity.json chứa mã UCI và điểm, neighbors.json gồm hai ma trận CSR dạng data, indices, indptr cùng thứ tự mục, config.json chứa cấu hình khóa. Không cần chạy Python trong Deno. Nạp JSON bằng Python mất khoảng 1,27 giây và đỉnh cấp phát đo bởi tracemalloc khoảng 32,05 MiB. Đây không phải RSS hay số đo Edge.
- Điểm và bảng tái nạp khớp, top 4 giống 404/404 phép so trên 100 hồ sơ đầu theo mã và một hồ sơ lạnh, bốn cách xếp. Cách ALS được đánh giá dùng cosine nhân tố mục có cắt láng giềng. So với tích vô hướng nhân tố người–mục trực tiếp chỉ trùng trung bình 18,25% vị trí theo giao tập top 4 trên 100 hồ sơ đầu. Đây là hai cách xếp khác nhau, không coi việc nạp thành công là bằng chứng tương đương.
- Lab đọc version, dataset, config, models, best_ndcg4 và limitations từ [lab.json](reports/lab.json). Web ai-lab/page.tsx dùng avgPrecisionAtK và avgNdcgAtK, Android research/ai-lab.tsx dùng avgPrecisionAt4. Ánh xạ từ models[].all.precision4 và ndcg4, tương tự recall4, coverage, train_s ở cấp mô hình, p50_ms và p95_ms ở nhóm. Nhóm warm có lịch sử, cold chưa có. Không suy diễn Diversity, vi phạm ngân sách, độ tin cậy hay khả năng chỉnh trọng số trực tiếp từ bảng tĩnh. Chưa nối giao diện.
- Trước T016 cần nhóm duyệt nguồn và quyền khai thác dữ liệu Việt Nam, SKU/UUID, cách xếp và đo tài nguyên, API, JWT, RLS, kiểm tra quyền chủ, giá, tồn và trạng thái hiển thị. Chỉ thử gói láng giềng trên dữ liệu SmartShop đã được phép. Đo thời gian lạnh và RAM với Deno, cân nhắc mảng nhị phân hoặc phân mảnh nếu vượt trần. Không phục vụ mã UCI như hàng thật.

## Nhật ký chất lượng

- Tạo venv, cài wheel, pip check, import, thử ALS và nhân Jupyter đạt, mã 0. Jupyter cảnh báo vòng lặp Windows và TCP cục bộ không mã hóa. Không mở kernel ra mạng.
- Lần đầu prepare.py trả 1 do giả định sai về thời điểm hóa đơn. Đã sửa quy tắc mốc cuối, thêm ca kiểm và chạy lại prepare.py cùng train.py đạt, mã 0.
- evaluate.py và figures.py đạt mã 0. Không chọn lại trên kỳ cuối. notebooks.py mã 0, 7/7 có đầu ra. verify.py mã 0, 16 PNG 300 DPI, bảng, hash và cấu trúc mô hình hợp lệ. Tạo lại điểm phổ biến và đặc trưng TF-IDF cho cùng hash. Không khẳng định đã huấn luyện lại toàn bộ trên máy độc lập.
- unittest đạt 14/14, mã 0, dữ liệu nhỏ chỉ dùng kiểm thử. Lưu phiên bản thư viện đầy đủ trong [requirements.txt](requirements.txt).
