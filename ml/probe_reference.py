"""Sinh kỳ vọng từ bảng công bố với hồ sơ giả lập, không truy cập giao dịch."""
import json
import numpy as np
from src.export import portable
from src.models import infer
from src.data import ART, load

b = portable()
w = load(ART / "config.json")["weights"]
rng = np.random.default_rng(42)
cases = []
for i in range(101):
    n = 0 if i == 0 else 1 + (i-1) % 20
    idx = rng.choice(len(b["items"]), n, replace=False)
    weights = rng.integers(1, 6, n).astype("f")
    profile = (idx, idx, weights) if n else None
    cases.append(dict(ids=b["items"][idx].tolist(), weights=weights.tolist(),
                      expected=[infer(b, profile, mode, w).tolist() for mode in range(4)]))
print(json.dumps(cases))
