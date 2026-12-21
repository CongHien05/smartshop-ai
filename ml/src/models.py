"""Học và xếp hạng theo láng giềng từ lịch sử mua."""
from time import perf_counter
import numpy as np
from scipy.sparse import csr_matrix, vstack
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize
from implicit.cpu.als import AlternatingLeastSquares
from .data import ML, load, matrix

CFG = load(ML / "configs/experiment.json")
NAMES = ["Phổ biến", "Nội dung", "ALS", "Kết hợp"]


def neighbors(features, limit):
    unit = normalize(features)
    blocks = []
    for start in range(0, unit.shape[0], 128):
        sim = unit[start:start+128] @ unit.T
        if hasattr(sim, "toarray"):
            sim = sim.toarray()
        if not np.isfinite(sim).all():
            raise ValueError("Điểm không hữu hạn")
        sim[np.arange(len(sim)), start+np.arange(len(sim))] = 0
        top = np.argsort(-sim, kind="stable")[:, :limit]
        rows = np.arange(len(sim))[:, None]
        values = np.maximum(0, sim[rows, top])
        block = csr_matrix((values.ravel(), (np.repeat(rows.ravel(), top.shape[1]), top.ravel())),
                           shape=sim.shape)
        block.eliminate_zeros()
        blocks.append(block)
    return vstack(blocks, format="csr")


def scale(x):
    if not np.isfinite(x).all():
        raise ValueError("Điểm không hữu hạn")
    span = np.ptp(x)
    return (x-x.min())/span if span else np.zeros_like(x)


def rank(ids, score):
    if not np.isfinite(score).all():
        raise ValueError("Điểm không hữu hạn")
    return ids[np.argsort(-score, kind="stable")[:CFG["k"]]]


def fit_base(df):
    users, items, x = matrix(df)
    assert x.shape == (len(users), len(items))
    t = perf_counter()
    pop = np.asarray(x.sum(axis=0)).ravel()
    times = [perf_counter()-t]
    t = perf_counter()
    texts = df.drop_duplicates("StockCode",keep="last").set_index("StockCode").loc[items].Description
    vectorizer = TfidfVectorizer(ngram_range=(1,2), max_features=CFG["max_features"], dtype=np.float32)
    features = vectorizer.fit_transform(texts)
    graph = neighbors(features, CFG["neighbors"])
    times.append(perf_counter()-t)
    # Lưu cả danh sách loại trừ và 20 mục gần nhất theo thời gian.
    history = {}
    for i,(user, group) in enumerate(df.groupby("CustomerID",sort=True)):
        assert user == users[i]
        recent = group.StockCode.drop_duplicates(keep="last").tail(CFG["history"])
        idx = items.searchsorted(recent)
        history[user] = (x[i].indices, idx, x[i, idx].toarray().ravel())
    return dict(users=users, items=items, x=x, pop=pop, times=times,
                tf=features, vectorizer=vectorizer, content=graph, history=history)


def fit_als(base, params):
    t = perf_counter()
    conf = base["x"].copy()
    conf.data = 1 + CFG["confidence"]*conf.data
    model = AlternatingLeastSquares(factors=params[0], iterations=params[1], alpha=1,
        regularization=CFG["regularization"], random_state=CFG["seed"], num_threads=1,
        calculate_training_loss=True)
    loss = []
    model.fit(conf, show_progress=False, callback=lambda i,dt,v: loss.append(float(v)))
    assert len(loss) == params[1] and np.isfinite(loss).all()
    assert (model.user_factors.shape[0],model.item_factors.shape[0]) == conf.shape
    graph = neighbors(model.item_factors, CFG["neighbors"])
    return dict(base, als=graph, model=model, loss=loss, times=base["times"][:2]+[perf_counter()-t])


def infer(bundle, profile, mode, weights=None):
    mask = np.ones(len(bundle["pop"]), dtype=bool)
    if profile is not None:
        seen, recent, w = profile
        mask[seen] = False
    ids = np.flatnonzero(mask)
    if not len(ids):
        return ids
    pop = bundle["pop"][ids]
    if mode == 0 or profile is None:
        return rank(ids, pop)

    def affinity(key):
        return np.asarray(bundle[key][recent].T @ w).ravel()[ids]/w.sum()

    if mode in (1,2):
        score = affinity("content" if mode == 1 else "als")
    else:
        parts = [scale(pop), scale(affinity("content")), scale(affinity("als"))]
        score = sum(weight*part for weight,part in zip(weights,parts))
    return rank(ids, score if score.any() else pop)
