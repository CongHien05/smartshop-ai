"""Xuất CSR dưới dạng ba mảng, không kèm lịch sử cá nhân."""
import hashlib
import tracemalloc
from time import perf_counter

import joblib
import numpy as np
from scipy.sparse import csr_matrix, save_npz
from .data import RUN, ART, save, load, digest
from .models import infer


def pack(x):
    return dict(data=x.data.tolist(), indices=x.indices.tolist(), indptr=x.indptr.tolist())


def unpack(d):
    n = len(d["indptr"])-1
    return csr_matrix((np.array(d["data"],dtype="f"), d["indices"],d["indptr"]),shape=(n,n))


def fingerprint(x):
    return hashlib.sha256(x.tobytes()).hexdigest()


def portable():
    pop = load(ART/"popularity.json")
    graphs = load(ART/"neighbors.json")
    return dict(items=np.array(pop["ids"]), pop=np.array(pop["scores"],dtype="f"),
                **{key:unpack(value) for key,value in graphs.items()})


def export(bundle, lock):
    save(ART/"config.json",lock)
    save(ART/"popularity.json",dict(ids=["uci352:"+s for s in bundle["items"]],
                                    scores=bundle["pop"].tolist()))
    save(ART/"neighbors.json",{k:pack(bundle[k]) for k in ("content","als")})
    model = bundle["model"]
    model.save(str(RUN/"als.npz"))
    np.savez_compressed(RUN/"mapping.npz",users=bundle["users"], items=bundle["items"].astype(str))
    save_npz(RUN/"train_valid.npz",bundle["x"])
    save_npz(RUN/"tfidf.npz",bundle["tf"])
    joblib.dump(bundle["vectorizer"],RUN/"tfidf.joblib")
    save(RUN/"vocabulary.json",bundle["vectorizer"].vocabulary_)
    tracemalloc.start()
    t = perf_counter()
    restored = portable()
    seconds = perf_counter()-t
    peak = tracemalloc.get_traced_memory()[1]
    tracemalloc.stop()
    assert np.array_equal(restored["pop"],bundle["pop"])
    assert restored["items"].tolist() == ["uci352:"+s for s in bundle["items"]]
    for key in ("content","als"):
        assert (restored[key]!=bundle[key]).nnz == 0
    profiles = [None]+list(bundle["history"].values())[:100]
    for profile in profiles:
        for mode in range(4):
            assert np.array_equal(infer(bundle,profile,mode,lock["weights"]),
                                  infer(restored,profile,mode,lock["weights"]))
    # Đối chiếu cách xếp trực tiếp theo nhân tố với cách xếp qua láng giềng.
    overlaps = []
    for i, profile in enumerate(profiles[1:]):
        direct = model.user_factors[i] @ model.item_factors.T
        direct[profile[0]] = -np.inf
        top = np.argsort(-direct,kind="stable")[:4]
        overlaps.append(len(set(top)&set(infer(bundle,profile,2)))/4)
    return dict(peak_python_bytes=peak,load_s=seconds,top4_matches=len(profiles)*4,
                factor_overlap4=np.mean(overlaps),factor_sample=len(overlaps),
                pop_hash=fingerprint(bundle["pop"]),tf_hash=fingerprint(bundle["tf"].data),
                artifacts={p.name:{"bytes":p.stat().st_size,"sha256":digest(p)}
                           for p in sorted(ART.glob("*.json")) if p.name!="manifest.json"})
