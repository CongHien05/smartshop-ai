"""Chuẩn bị giao dịch UCI 352 và các mốc thời gian."""
import hashlib
import json
import os
from datetime import datetime
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix, save_npz

ML = Path(__file__).resolve().parents[1]
ROOT = Path(os.environ["LOCALAPPDATA"]) / "SmartShopAI/ml-15a"
RUN = ROOT / "runs/uci352-v1"
REPORT = ML / "reports"
ART = ML / "artifacts"
VERSION = "uci352-v1"


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def save(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, allow_nan=False,
                              default=lambda x: x.item()), encoding="utf8")
    tmp.replace(path)


def load(path):
    return json.loads(path.read_text(encoding="utf8"))


def stats(df):
    return dict(rows=len(df), users=df.CustomerID.nunique(), items=df.StockCode.nunique(),
                invoices=df.InvoiceNo.nunique(), start=str(df.InvoiceDate.min()),
                end=str(df.InvoiceDate.max()))


def clean(df):
    stages = {"Ban đầu": stats(df)}
    def keep(label, mask):
        nonlocal df
        df = df.loc[mask].copy()
        stages[label] = stats(df)

    keep("Bỏ trùng", ~df.duplicated())
    keep("Đủ mã", df[["CustomerID", "StockCode", "InvoiceNo", "InvoiceDate"]].notna().all(axis=1))
    keep("Không hủy", ~df.InvoiceNo.astype(str).str.upper().str.startswith("C"))
    keep("Lượng dương", df.Quantity > 0)
    keep("Giá dương", df.UnitPrice > 0)
    df["Description"] = (df.Description.fillna("").str.normalize("NFC").str.lower()
                         .str.split().str.join(" "))
    keep("Đủ mô tả", df.Description.str.contains("[a-z]", na=False))
    df["StockCode"] = df.StockCode.astype(str).str.strip().str.upper()
    keep("Mã hàng", df.StockCode.str.match(r"^\d{5}[A-Z]*$"))
    df["InvoiceNo"] = df.InvoiceNo.astype(str)
    df["CustomerID"] = df.CustomerID.astype(int)
    # Chỉ coi hóa đơn đã có đủ thông tin ở thời điểm dòng cuối.
    stages["Mốc cuối hóa đơn"] = dict(stats(df), multiple_times=int(
        (df.groupby("InvoiceNo").InvoiceDate.nunique() > 1).sum()))
    df["InvoiceDate"] = df.groupby("InvoiceNo").InvoiceDate.transform("max")
    df = df.sort_values(["InvoiceDate", "InvoiceNo", "StockCode"], kind="stable")
    keep("Gom hóa đơn", ~df.duplicated(["InvoiceNo", "StockCode", "CustomerID"], keep="last"))
    return df.reset_index(drop=True), stages


def split(df):
    assert df.groupby("InvoiceNo").InvoiceDate.nunique().max() == 1
    times = df.drop_duplicates("InvoiceNo").InvoiceDate.sort_values().reset_index(drop=True)
    a, b = (times.iloc[int(len(times)*q)] for q in (.7, .85))
    parts = [df[df.InvoiceDate < a], df[(df.InvoiceDate >= a) & (df.InvoiceDate < b)],
             df[df.InvoiceDate >= b]]
    for x, y in zip(parts, parts[1:]):
        assert x.InvoiceDate.max() < y.InvoiceDate.min()
        assert not set(x.InvoiceNo) & set(y.InvoiceNo)
    return parts


def matrix(df):
    users = np.sort(df.CustomerID.unique())
    items = np.sort(df.StockCode.unique())
    x = csr_matrix((np.ones(len(df), dtype="f"),
                    (users.searchsorted(df.CustomerID), items.searchsorted(df.StockCode))),
                   shape=(len(users), len(items)))
    np.minimum(x.data, 5, out=x.data)
    return users, items, x


def prepare():
    if (RUN / "locked.json").exists():
        raise RuntimeError("Đã khóa phiên bản")
    archive = ROOT / "raw/uci352.zip"
    file = ROOT / "raw/uci352/Online Retail.xlsx"
    raw = pd.read_excel(file, engine="openpyxl")
    assert len(raw) == 541909
    meta = dict(source="D. Chen (2015), Online Retail, UCI, DOI 10.24432/C5BW33",
                license="CC BY 4.0", url="https://archive.ics.uci.edu/static/public/352/online+retail.zip",
                date=str(datetime.fromtimestamp(archive.stat().st_mtime).date()),
                files={p.name: dict(bytes=p.stat().st_size, sha256=digest(p)) for p in (archive, file)},
                columns=raw.dtypes.astype(str).to_dict(), missing=raw.isna().sum().to_dict(),
                preview=raw[["Description"]].head().sort_values("Description").to_dict("records"),
                duplicates=raw.duplicated().sum(), cancelled=raw.InvoiceNo.astype(str).str.startswith("C").sum(),
                cancelled_invoices=raw.loc[raw.InvoiceNo.astype(str).str.startswith("C"),"InvoiceNo"].nunique(),
                negative=(raw.Quantity < 0).sum(), invalid_price=(~(raw.UnitPrice > 0)).sum())
    df, meta["stages"] = clean(raw)
    meta["multiple_descriptions"] = (df.groupby("StockCode").Description.nunique() > 1).sum()
    parts = split(df)
    meta["splits"] = {}
    RUN.mkdir(parents=True, exist_ok=True)
    for i, (name, part) in enumerate(zip(["Học", "Xác thực", "Kiểm tra"], parts)):
        info = stats(part)
        if i:
            prior = pd.concat(parts[:i])
            for col in ["CustomerID", "StockCode"]:
                seen = set(prior[col]) & set(part[col])
                info[col+"_seen"] = len(seen)
                info[col+"_new"] = part[col].nunique() - len(seen)
        part.to_csv(RUN / f"part{i}.csv", index=False)
        info["hash"] = digest(RUN / f"part{i}.csv")
        meta["splits"][name] = info
    users, items, x = matrix(df)
    meta.update(nnz=x.nnz, sparsity=1-x.nnz/(len(users)*len(items)))
    save_npz(RUN / "all.npz", x)
    save(REPORT / "dataset.json", meta)
    print(meta["stages"], meta["splits"])


def read(i):
    path = RUN / f"part{i}.csv"
    assert digest(path) == list(load(REPORT/"dataset.json")["splits"].values())[i]["hash"]
    return pd.read_csv(path, dtype={"InvoiceNo":str,"StockCode":str}, parse_dates=["InvoiceDate"])
