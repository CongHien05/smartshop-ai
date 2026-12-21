"""Khớp lại sau khi khóa cấu hình và đánh giá một lần."""
import pandas as pd
from src.data import RUN, REPORT, ART, VERSION, read, load, save, digest
from src.models import CFG, NAMES, fit_base, fit_als
from src.evaluation import cohort, measure
from src.export import export


def evaluate():
    lock = load(RUN/"locked.json")
    assert lock["experiment"] == CFG
    assert lock["validation_sha256"] == digest(REPORT/"validation.json")
    assert lock["dataset_sha256"] == digest(REPORT/"dataset.json")
    if (RUN/"test.json").exists():
        raise RuntimeError("Đã đánh giá. Dùng kết quả đã ghi.")
    history = pd.concat([read(0), read(1)], ignore_index=True)
    model = fit_als(fit_base(history),lock["params"])
    evidence = export(model,lock)
    save(ART/"manifest.json",dict(version=VERSION,loss=model["loss"],
         source=load(REPORT/"dataset.json")["files"],**evidence))
    cases, exclusions = cohort(model, read(2))
    groups = {"all":cases, "warm":[c for c in cases if c[0] is not None],
              "cold":[c for c in cases if c[0] is None]}
    times = model["times"]
    times.append(sum(times))
    descriptions = ["Tổng trọng số mua theo hóa đơn","Cosine TF-IDF trên mô tả",
                    "Cosine giữa nhân tố hàng học bằng ALS","Tổng điểm chuẩn hóa có trọng số"]
    rows = []
    for i,name in enumerate(NAMES):
        rows.append(dict(name=name,description=descriptions[i],train_s=times[i],
                         **{g:measure(model,subset,i,lock["weights"]) for g,subset in groups.items()}))
    lab = dict(version=VERSION,dataset=load(REPORT/"dataset.json")["source"],
               license="CC BY 4.0", dataset_files=load(REPORT/"dataset.json")["files"],
               config=lock, exclusions=exclusions, models=rows,
               protocol="Mua hàng chưa thấy trong kỳ cuối, chỉ mục đã biết, trung bình theo người, K=4",
               limitations="Hóa đơn Anh, không có UUID SmartShop. ALS dùng láng giềng. Độ trễ CPU cục bộ.",
               best_ndcg4=max(rows,key=lambda r:r["all"]["ndcg4"])["name"])
    save(RUN/"test.json",lab)
    publish()


def publish():
    lab = load(RUN/"test.json")
    save(REPORT/"lab.json",lab)
    table = pd.DataFrame([dict(model=r["name"],train_s=r["train_s"],**r[g],cohort=g)
                          for g in ("all","warm","cold") for r in lab["models"]])
    table.to_csv(REPORT/"metrics.csv",index=False)
    print(table.head(4).to_string(index=False))


if __name__ == "__main__":
    evaluate()
