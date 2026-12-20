"""Chỉ đọc tập học và xác thực. Khóa cấu hình trước khi mở tập kiểm tra."""
from src.data import RUN, REPORT, save, read, digest
from src.models import CFG, fit_base, fit_als
from src.evaluation import cohort, measure


def best(rows):
    return max(rows, key=lambda r:(r["ndcg4"],r["recall4"],-r["p95_ms"]))


def train():
    lock = RUN/"locked.json"
    if lock.exists():
        raise RuntimeError("Cấu hình đã khóa")
    base = fit_base(read(0))
    cases, excluded = cohort(base, read(1))
    candidates = [fit_als(base,p) for p in CFG["factors_iterations"]]
    scores = [dict(params=p,loss=b["loss"],seconds=b["times"][2],**measure(b,cases,2))
              for p,b in zip(CFG["factors_iterations"], candidates)]
    chosen = best(scores)
    model = candidates[scores.index(chosen)]
    weights = [dict(weights=w,**measure(model,cases,3,w)) for w in CFG["weights"]]
    winner = best(weights)
    validation = dict(excluded=excluded, als=scores, hybrid=weights,
                      baseline=[measure(model,cases,i) for i in (0,1)])
    save(REPORT/"validation.json", validation)
    save(lock,dict(experiment=CFG,params=chosen["params"],weights=winner["weights"],
                   validation_sha256=digest(REPORT/"validation.json"),
                   dataset_sha256=digest(REPORT/"dataset.json")))
    print(lock.read_text())


if __name__ == "__main__":
    train()
