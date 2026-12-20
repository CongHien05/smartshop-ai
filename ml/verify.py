"""Rà bằng chứng đã lưu, không chạy lại đánh giá trên tập kiểm tra."""
import nbformat
import numpy as np
import pandas as pd
from PIL import Image
from scipy.sparse import load_npz
from implicit.cpu.als import AlternatingLeastSquares
from src.data import ML, REPORT, ART, RUN, read, digest, load, save
from src.models import fit_base, infer, neighbors
from src.export import fingerprint, portable

manifest = load(ART/"manifest.json")
for name, info in manifest["artifacts"].items():
    assert digest(ART/name) == info["sha256"]
b = portable()
history = pd.concat([read(0),read(1)],ignore_index=True)
base = fit_base(history)
assert fingerprint(base["pop"]) == manifest["pop_hash"]
assert fingerprint(base["tf"].data) == manifest["tf_hash"]
assert (base["content"] != b["content"]).nnz == 0
assert (load_npz(RUN/"train_valid.npz") != base["x"]).nnz == 0
a = AlternatingLeastSquares.load(str(RUN/"als.npz"))
assert (neighbors(a.item_factors,50) != b["als"]).nnz == 0
assert a.user_factors.shape == (len(base["users"]),32)
assert np.all(np.isfinite(a.user_factors))
assert (load_npz(RUN/"tfidf.npz") != base["tf"]).nnz == 0
with np.load(RUN/"mapping.npz") as m:
    np.testing.assert_array_equal(m["items"],base["items"])
    np.testing.assert_array_equal(m["users"],base["users"])
assert len(load(RUN/"vocabulary.json")) == base["tf"].shape[1]
# Kiểm tay một hàng bằng tổng trọng số hóa đơn và cosine trực tiếp.
s = history.loc[history.StockCode==base["items"][0]]
assert s.groupby("CustomerID").InvoiceNo.nunique().clip(upper=5).sum() == b["pop"][0]
j = b["content"][0].indices[0]
assert abs(float((base["tf"][0] @ base["tf"][j].T)[0,0])-b["content"][0,j]) < 1e-6
lab = load(REPORT/"lab.json")
assert lab == load(RUN/"test.json")
table = pd.read_csv(REPORT/"metrics.csv")
for row in lab["models"]:
    for group in ("all","warm","cold"):
        result = table[(table.model==row["name"]) & (table.cohort==group)].iloc[0]
        for key, val in row[group].items():
            assert np.isclose(val,result[key])
figs = sorted((REPORT/"figures").glob("*.png"))
assert len(figs)==16
for f in figs:
    with Image.open(f) as image:
        assert min(image.info["dpi"])>299
        image.verify()
notes = sorted((ML/"notebooks").glob("*.ipynb"))
assert len(notes)==7
for path in notes:
    nb = nbformat.read(path,4)
    nbformat.validate(nb)
    for cell in nb.cells:
        if cell.cell_type=="code":
            assert cell.execution_count and cell.outputs
            assert all(out.output_type!="error" for out in cell.outputs)
    assert any("image/png" in out.get("data",{}) for cell in nb.cells for out in cell.get("outputs",[]))
files = {p.name:p.stat().st_size for p in RUN.iterdir() if p.is_file()}
print(files)
save(REPORT/"verification.json",dict(local_bytes=files,figures=len(figs),notebooks=len(notes),
    features=base["tf"].shape,profiles=len(base["history"]),repeated_hashes=["pop_hash","tf_hash"],
    checksums={str(p.relative_to(ML)):digest(p) for p in figs+notes+[REPORT/"lab.json",REPORT/"metrics.csv"]}))
print("Đạt kiểm tra tái lập đặc trưng, mô hình, bảng, biểu đồ và notebook.")
