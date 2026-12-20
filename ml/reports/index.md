# Danh mục bằng chứng · uci352-v1

Trưởng nhóm nghiệm thu T012–015 ngày 20/12/2026. [Phương pháp, lệnh và kết quả](../README.md). Mốc Git gồm mã, cấu hình, thư viện đã ghim, kết quả tổng hợp, notebook đã chạy và bảng láng giềng sản phẩm phục vụ kiểm tra tương đương. Không chứa dữ liệu giao dịch, bảng ánh xạ khách hay nhân tố người dùng.

## Bản công bố

|Tệp|Byte|
|---|---:|
|[ml/notebooks/01_data_exploration.ipynb](../notebooks/01_data_exploration.ipynb)|378833|
|[ml/notebooks/02_preprocessing.ipynb](../notebooks/02_preprocessing.ipynb)|315194|
|[ml/notebooks/03_popularity.ipynb](../notebooks/03_popularity.ipynb)|77777|
|[ml/notebooks/04_content_based.ipynb](../notebooks/04_content_based.ipynb)|73984|
|[ml/notebooks/05_collaborative_filtering.ipynb](../notebooks/05_collaborative_filtering.ipynb)|142362|
|[ml/notebooks/06_hybrid.ipynb](../notebooks/06_hybrid.ipynb)|76200|
|[ml/notebooks/07_model_evaluation.ipynb](../notebooks/07_model_evaluation.ipynb)|214145|
|[ml/artifacts/config.json](../artifacts/config.json)|463|
|[ml/artifacts/manifest.json](../artifacts/manifest.json)|1246|
|[ml/artifacts/neighbors.json](../artifacts/neighbors.json)|9244189|
|[ml/artifacts/popularity.json](../artifacts/popularity.json)|80603|
|[ml/reports/dataset.json](../reports/dataset.json)|3587|
|[ml/reports/lab.json](../reports/lab.json)|4762|
|[ml/reports/metrics.csv](../reports/metrics.csv)|1988|
|[ml/reports/validation.json](../reports/validation.json)|2618|
|[ml/reports/verification.json](../reports/verification.json)|3060|
|[ml/reports/figures/activity.png](../reports/figures/activity.png)|68973|
|[ml/reports/figures/als_loss.png](../reports/figures/als_loss.png)|110172|
|[ml/reports/figures/cleaning.png](../reports/figures/cleaning.png)|187331|
|[ml/reports/figures/comparison.png](../reports/figures/comparison.png)|361497|
|[ml/reports/figures/coverage.png](../reports/figures/coverage.png)|78961|
|[ml/reports/figures/frequency.png](../reports/figures/frequency.png)|84525|
|[ml/reports/figures/long_tail.png](../reports/figures/long_tail.png)|95326|
|[ml/reports/figures/missing.png](../reports/figures/missing.png)|146329|
|[ml/reports/figures/ndcg4.png](../reports/figures/ndcg4.png)|86430|
|[ml/reports/figures/p95_ms.png](../reports/figures/p95_ms.png)|77634|
|[ml/reports/figures/popularity.png](../reports/figures/popularity.png)|69530|
|[ml/reports/figures/precision4.png](../reports/figures/precision4.png)|85555|
|[ml/reports/figures/recall4.png](../reports/figures/recall4.png)|81076|
|[ml/reports/figures/sparsity.png](../reports/figures/sparsity.png)|86631|
|[ml/reports/figures/split.png](../reports/figures/split.png)|96496|
|[ml/reports/figures/train_s.png](../reports/figures/train_s.png)|76248|

Sprint 15D.1 rút bảng xem trước xuống tên hàng, thay hình từng ô người–hàng bằng tỷ lệ theo 24 × 24 nhóm và chạy lại notebook 01–02. Không thay điểm, cấu hình hay tập kiểm tra. Hash dataset_sha256 trong cấu hình khóa trỏ tới báo cáo gốc lưu tại before-15d1/reports/dataset.json trên máy cục bộ. Hash báo cáo công bố là public_dataset_sha256 trong verification.json.

## Chỉ có trên máy thực nghiệm

Thư mục %LOCALAPPDATA%/SmartShopAI/ml-15a/runs/uci352-v1. Các hash dưới đây phục vụ đối chiếu, không phải bản sao từ xa. Giữ riêng cả part0–2.csv, all.npz và bản gốc trước khi lọc. Tái tạo bằng prepare.py → train.py → evaluate.py sau khi tải đúng UCI 352 và cài requirements.txt. Hash có thể thay đổi theo môi trường và thông tin đóng gói. T070 chưa chạy lại độc lập.

|Tệp|Byte|SHA-256|
|---|---:|---|
|als.npz|986667|3af9f07143a66fcc6c14897d4c47b999d92a3beba255b2e8a6b9d504807fc234|
|tfidf.joblib|282845|719b8c3a2ec2e6523110a0359f7fc71c817d9a303c11aa457df20b0b3e6a796b|
|tfidf.npz|125907|cd9f7b9cd0b2954722fa941c3f2511284545037ce5eec4f77b18a3d3cda69797|
|mapping.npz|16764|f6df7f3795867e347a8a48eb3a52dbfb2f0b56a45537e7f13a9be252c5905656|
|train_valid.npz|402103|90a1fcdac5475c6e5bcbfa22eb4f4b86b9740b53ad4a4615cadfee1e5853c8ea|
|vocabulary.json|177008|bfd7919869a83bb9e9a6949658ca60b1bfac29c3e95a9b3754c5eb56a4fa88c1|
