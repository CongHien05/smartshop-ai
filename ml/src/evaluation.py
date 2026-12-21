"""So sánh trên cùng tập người dùng và cùng tập ứng viên."""
from time import perf_counter_ns
import numpy as np
from .models import CFG, infer


def cohort(model, held):
    index = {s:i for i,s in enumerate(model["items"])}
    cases = []
    excluded = dict(new_items=0, repeats=0, no_target=0, held_users=held.CustomerID.nunique())
    for user, group in held.groupby("CustomerID"):
        profile = model["history"].get(user)
        purchases = set(group.StockCode)
        available = {index[s] for s in purchases if s in index}
        excluded["new_items"] += len(purchases)-len(available)
        relevant = available.difference(profile[0]) if profile is not None else available
        excluded["repeats"] += len(available)-len(relevant)
        if relevant:
            cases.append((profile, relevant))
        else:
            excluded["no_target"] += 1
    return cases, excluded


def quality(ids, relevant):
    k = CFG["k"]
    hits = np.array([i in relevant for i in ids],dtype=float)
    discounts = 1/np.log2(np.arange(2,k+2))
    return hits.sum()/k, hits.sum()/len(relevant), (hits @ discounts[:len(ids)])/discounts[:len(relevant)].sum()


def measure(bundle, cases, mode, weights=None):
    if not cases:
        return {}
    results, times, predicted = [], [], set()
    total = 0
    common_seen = None
    for profile,_ in cases[:10]:
        infer(bundle,profile,mode,weights)
    for profile,relevant in cases:
        seen = set(profile[0]) if profile is not None else set()
        common_seen = seen if common_seen is None else common_seen & seen
        t = perf_counter_ns()
        ids = infer(bundle, profile, mode, weights)
        times.append((perf_counter_ns()-t)/1e6)
        assert len(set(ids)) == len(ids) and not seen.intersection(ids)
        results.append(quality(ids,relevant))
        predicted.update(ids)
        total += len(ids)
    n = len(bundle["pop"])-len(common_seen)
    p,r,d = np.mean(results,axis=0)
    return dict(users=len(cases), relevant=sum(len(s) for _,s in cases), eligible_items=n,
                generated=total, precision4=p, recall4=r, ndcg4=d, coverage=len(predicted)/n,
                p50_ms=np.median(times), p95_ms=np.percentile(times,95))
