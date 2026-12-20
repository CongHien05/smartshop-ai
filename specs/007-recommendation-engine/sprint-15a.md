# Sprint 15A · Chuẩn bị thực nghiệm 007 ngày 20/12/2026

> Mốc lịch sử. Sprint 15B–15C đã duyệt môi trường, dữ liệu và thực nghiệm T012–015. Dùng [quy trình đã chạy](../../ml/README.md) thay lệnh dự kiến trong tài liệu này.

**BLOCKED**. Trưởng nhóm duyệt đặc tả 007 P0, bốn thuật toán dưới đây và Python CPU ngoại tuyến. Ưu tiên Edge hiện có, chưa duyệt phương án phục vụ, API, bảo mật, dữ liệu hay lệnh thực thi. A phụ trách frontend, B phụ trách ML, Hosted và tích hợp AI. Giữ mục tiêu khóa tính năng 21/12, ưu tiên công việc có thể làm ngày 20/12.

## Kiểm tra cục bộ

Windows 10 Pro x64, Intel Core i7-10510U 1,80 GHz, 4 nhân và 8 luồng. RAM Windows nhận 19,76 GiB, còn 7,22 GiB tại lúc đo, ổ C còn 64,12 GiB. Không thấy pyvenv.cfg hoặc tập CSV, XLS/XLSX, Parquet, JSONL, NPZ, TSV trong kho khi bỏ qua .git và node_modules. Không có môi trường ảo đang kích hoạt trong Python mặc định.

|Thành phần|python qua PATH|py mặc định ngoài sandbox|
|---|---|---|
|Đường dẫn|C:\Users\ADMIN\AppData\Local\Programs\Python\Python312\python.exe|C:\Users\ADMIN\AppData\Local\Python\pythoncore-3.14-64\python.exe|
|CPython / pip|3.12.9 / 24.3.1|3.14.3 / 26.0.1|
|numpy / pandas|1.26.2 / 2.1.3|2.4.3 / 3.0.2|
|scipy / scikit-learn|1.16.3 / 1.8.0|1.17.1 / 1.8.0|
|implicit|Thiếu|Thiếu|
|joblib / matplotlib|1.3.2 / 3.10.8|1.5.3 / 3.10.8|

Kiểm qua metadata, chưa thử nạp thư viện nhị phân. [PyPI implicit 0.7.3](https://pypi.org/project/implicit/0.7.3/#files) có wheel win_amd64 cp312 và cp314. Chọn 3.12 theo đường dẫn đầy đủ vì py trong sandbox không liệt kê được bản cài và py bên ngoài chọn 3.14. Không biên dịch tại chỗ. Dừng nếu thiếu wheel, lỗi ABI, OpenMP hoặc DLL. Cô lập môi trường và kiểm import trước tải dữ liệu.

## Hai nguồn chờ duyệt

|Nguồn gốc và giấy phép|Phạm vi và chi phí dự kiến|Giá trị và giới hạn|
|---|---|---|
|Chính · D. Chen (2015), [UCI Online Retail](https://archive.ics.uci.edu/dataset/352/online+retail), [DOI](https://doi.org/10.24432/C5BW33), CC BY 4.0|541.909 dòng, XLSX 22,6 MB, 01/12/2010–09/12/2011. Đọc tuần tự toàn bộ, giữ các mua hợp lệ. Dự trù 1–3 GiB, 2–8 phút chuẩn bị|Nhà bán lẻ Anh, mô tả hàng tiếng Anh cho TF-IDF và hóa đơn theo khách cho ALS. Một tệp nhỏ, không cần lấy mẫu thiên lệch|
|Dự phòng · D. Chen (2012), [UCI Online Retail II](https://archive.ics.uci.edu/dataset/502/online+retail+ii), [DOI](https://doi.org/10.24432/C5CG6D), CC BY 4.0|1.067.371 dòng, XLSX 43,5 MB. Chỉ lấy 01/12/2009 đến trước 01/12/2010, chuẩn hóa tên cột theo bảng thực tế. Dự trù 1–3 GiB, 3–12 phút|Cùng loại giao dịch và mô tả, nhiều kỳ có thể trùng nguồn chính. Dùng thay thế, không ghép và không tuyên bố kiểm chứng độc lập trên nhà bán lẻ khác|

Hai trang UCI công bố [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), cho phép sao chép và chuyển thể để nghiên cứu với ghi công, dẫn giấy phép, nêu rõ lọc, biến đổi và giới hạn. Ghi tác giả, tên, năm, DOI, giấy phép và thay đổi trong manifest, báo cáo và biểu đồ công bố. Không suy ra quyền dùng dữ liệu cá nhân từ giấy phép. Không phát hành mã khách hay lịch sử. Chưa tải, chưa có checksum hoặc số dòng sạch. Nếu nguồn chính có vấn đề về quyền, dừng để rà lại cả nguồn phụ.

Không có tồn kho Việt Nam, phân loại chuẩn hay UUID SmartShop. Dùng khóa uci352:StockCode hoặc uci502:StockCode. Không đổi GBP thành VND để giả lập catalog thật, không ghép gần đúng, không gửi ID ngoài lên Hosted. Chỉ tái sử dụng quy trình trên nguồn tiếng Việt được phép sau này, học lại từ điển, nhân tố và ánh xạ SKU đã kiểm tra. Thiếu dữ liệu bản địa thì chỉ có kết quả đối chứng, chưa đạt ML03.

## Cấu hình tối thiểu áp dụng thay lưới rộng trong research.md

- Dự kiến ml/{prepare,train,evaluate,export}.py, ml/experiment.yaml, ml/requirements.lock, ml/tests/test_pipeline.py. Đặt môi trường, dữ liệu và kết quả ngoài kho dưới %LOCALAPPDATA%\SmartShopAI\ml-15a\{venv,raw,clean,runs}. Mỗi lần chạy dùng thư mục riêng theo mã nguồn, hash dữ liệu và cấu hình.
- Dùng openpyxl read_only để đọc theo dòng. Từ InvoiceNo, StockCode dạng chuỗi, Description, Quantity, InvoiceDate, UnitPrice, CustomerID, Country chỉ giữ invoice_key, item_key, description, qty, event_time, price_gbp và user_key giả danh trong vùng riêng. Không xuất bảng nối. Giữ thời gian nguồn theo thứ tự gốc, không tự gán UTC khi chưa rõ múi giờ. Loại dòng thiếu ID, thời điểm hoặc mô tả, hóa đơn hủy, giá hoặc lượng không dương và mã phí theo danh sách được kiểm tra. Ghi số loại từng lý do. Loại trùng hệt, gom một lần mua cho mỗi bộ khách, hóa đơn, hàng. Đo giao dịch mua dương, không suy ra đã giao hay trừ hoàn trả tương lai.
- Chốt mốc thời gian toàn cục gần 70% và 85% số hóa đơn xếp theo thời gian. Cùng thời điểm và cùng hóa đơn không vượt ranh giới. Lưu mốc và hash, kiểm không giao hóa đơn. Train trước mốc một, validation tới trước mốc hai, test phần còn lại. Lấy mô tả gần nhất có trước mốc, không dùng từ vựng hoặc thống kê tương lai. Chọn theo validation rồi khóa cấu hình, học lại train + validation, chỉ đánh giá test một lần. Dừng nếu không có tương tác lặp giữa người và hàng, không có người đánh giá được hoặc không có tập ứng viên đủ K.
- w = min(5, số hóa đơn khác nhau của cặp người–hàng). Popularity cộng w theo hàng. TF-IDF mô tả NFC viết thường, từ đơn và cặp từ, min_df=1, max_features=20000, L2, float32, cosine. [Implicit ALS CPU](https://benfred.github.io/implicit/api/models/cpu/als.html) dùng CSR người × hàng, giá trị dương 1 + 10w, alpha=1 để tránh nhân hai lần. Thử đúng hai cặp (16 nhân tố, 10 vòng) và (32, 15), regularization=0.1, random_state=42, num_threads=1, BLAS một luồng. Cố định seed 42 toàn quy trình.
- Xếp theo cosine giữa vector mục ALS để xuất bảng gọn. Cả hai nhánh lấy 50 láng giềng dương mỗi mục, bỏ chính nó, tính theo khối 128 hàng, không tạo ma trận đặc toàn cục. Cộng điểm láng giềng có trọng số w từ tối đa 20 mục gần nhất, chia tổng trọng số. Mục ngoài bảng nhận 0. So trên cùng toàn bộ hàng từng xuất hiện trước mốc trừ mọi hàng người đó đã mua. Hòa thì item_key tăng dần.
- Chuẩn hóa min–max mỗi người từng nhánh, dãy hằng thành 0. Thử ba bộ trọng số theo thứ tự phổ biến, nội dung, ALS gồm (0.2,0.4,0.4), (0.1,0.3,0.6), (0.1,0.6,0.3). Chọn theo NDCG@4 rồi Recall@4 rồi thời gian suy luận validation. Người mới dùng phổ biến, thiếu nhân tố dùng nội dung và chuẩn hóa lại trọng số, không bịa mục chưa biết.
- Mục liên quan là hàng mua lần đầu trong cửa sổ sau mốc thuộc tập ứng viên. Báo số bỏ do chưa có trong catalog, số người không có mục liên quan, tách nhóm lạnh. Theo [giao thức](research.md) tính trung bình theo người Precision, Recall, NDCG tại K=4, Coverage, giây huấn luyện, p50/p95 suy luận CPU sau 10 lượt làm nóng và ≥100 lượt đo. Tách thời gian đọc tệp, chọn tham số và xuất. Không báo độ trễ Edge khi chưa chạy. Lưu bảng bốn hàng, biểu đồ và kiểm tính tay. Chưa có điểm đo.
- Lưu CSR và nhân tố cục bộ dạng NPZ, từ vựng và IDF theo phiên bản, manifest.json, metrics.csv, lab.json, comparison.png. Đề xuất xuất riêng neighbors.json dạng danh sách item_key và cặp chỉ số, điểm theo nhánh, popularity.json và config.json có thứ tự ID, trọng số, phiên bản, SHA-256. Deno đọc JSON, kiểm hash, tái hiện top 4 trên hồ sơ thử giả danh, so ID và sai số ≤10⁻⁶ với Python. Không dùng pickle/joblib trên Edge. Không xuất vector người, không đóng gói hàng UCI cho sản phẩm thật. Đo kích thước, bộ nhớ và khởi động lạnh trước khi xin duyệt T016.

## Cổng triển khai và thời lượng dự kiến

Kiểm tra Spec Kit chỉ đọc đã tìm đúng thư mục 007 và đủ tài liệu. Checklist đạt 5/8, CHK006–008 còn mở. T001 đã chốt phạm vi ML, còn quyền thực thi. T011 của sổ tổng còn chặn. Đề nghị trưởng nhóm duyệt riêng phần ngoại tuyến T011 trước T012, chốt ngưỡng học thuật và ghi rõ phạm vi checklist được phép tiếp tục theo speckit-implement. Nếu chưa đồng ý tách, giữ nguyên phụ thuộc T011 đầy đủ. Không tự mở T016 hoặc quyền cloud.

|Bước và mã hiện có|Điều kiện kết thúc|Công B và tác nhân phối hợp|Thời gian máy chạy riêng|
|---|---|---|---|
|A · T011 → T012|Chốt quyền, dựng venv, pip check và import đạt, lưu tệp có hash và nguồn|20–40 phút|5–20 phút tùy mạng|
|B · T012|Bảng loại bỏ, CSR và kiểm phân tách đạt|45–80 phút|2–8 phút|
|C · T013|Đối chiếu phổ biến và cosine với ví dụ tính tay|30–50 phút|1–3 phút|
|D · T014|Hai cấu hình ALS hữu hạn, đúng chiều và tái lập|30–60 phút|1–5 phút|
|E · T014|Ba bộ trọng số, khóa lựa chọn trước test|25–45 phút|1–5 phút|
|F · T015|Tái huấn luyện và bảng test độc lập đủ chỉ số|45–80 phút|2–10 phút|
|G · T015, T070|Xuất và tái đọc tệp, thử lại cùng manifest|30–60 phút|1–5 phút|

Tổng 3 giờ 45–6 giờ 55 công phối hợp, 13–56 phút chạy riêng. Dự trù khoảng 4–8 giờ nếu không bị chặn. Đây là dự báo theo máy 4 nhân và quy mô nguồn chính, chưa đo, không gồm thời gian chờ phê duyệt hoặc tích hợp Hosted.

## Lệnh PowerShell xin duyệt, chưa chạy

Chỉ dùng thư mục mới. Dừng nếu đường dẫn đích đã có dữ liệu hoặc một lệnh thất bại. Khóa trực tiếp các thư viện dùng trong thử nghiệm, lưu thêm phụ thuộc bắc cầu sau cài.

```powershell
$root = Join-Path $env:LOCALAPPDATA 'SmartShopAI\ml-15a'
if (Test-Path -LiteralPath $root) { throw 'Thư mục đã tồn tại' }
New-Item -ItemType Directory -Path "$root\raw" -Force
& "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe" -m venv "$root\venv"
$py = "$root\venv\Scripts\python.exe"
& $py -m pip install --only-binary=:all: numpy==1.26.4 pandas==2.2.3 scipy==1.16.3 scikit-learn==1.8.0 implicit==0.7.3 joblib==1.5.3 matplotlib==3.10.8 openpyxl==3.1.5 threadpoolctl==3.6.0 tqdm==4.67.1 PyYAML==6.0.2
& $py -m pip check
& $py -c "import numpy,pandas,scipy,sklearn,implicit,joblib,matplotlib,openpyxl,yaml; from implicit.cpu.als import AlternatingLeastSquares"
& $py -m pip freeze | Set-Content -Encoding utf8 "$root\requirements.lock"
Invoke-WebRequest -Uri 'https://archive.ics.uci.edu/static/public/352/online+retail.zip' -OutFile "$root\raw\uci352.zip"
Get-FileHash -Algorithm SHA256 "$root\raw\uci352.zip"
Expand-Archive -LiteralPath "$root\raw\uci352.zip" -DestinationPath "$root\raw\uci352"
```

Sau khi duyệt lập trình ngoại tuyến và có các script dự kiến, từ gốc kho dùng cùng phiên PowerShell. Cấu hình đọc SMARTSHOP_ML_ROOT và đường dẫn raw/uci352/Online Retail.xlsx. Không chuyển sang nguồn dự phòng khi chưa duyệt.

```powershell
$env:SMARTSHOP_ML_ROOT = $root
$env:OPENBLAS_NUM_THREADS = '1'
$env:MKL_NUM_THREADS = '1'
$env:OMP_NUM_THREADS = '1'
& $py ml/prepare.py --config ml/experiment.yaml
& $py ml/train.py --config ml/experiment.yaml --seed 42
& $py ml/evaluate.py --config ml/experiment.yaml --split test
& $py ml/export.py --config ml/experiment.yaml
```
