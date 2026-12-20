"""Biểu đồ học thuật từ dữ liệu đã lưu, không đánh giá lại."""
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from scipy.sparse import load_npz
from src.data import REPORT, RUN, load, read

FIG = REPORT/"figures"
FIG.mkdir(exist_ok=True)
plt.rcParams.update({"font.family":"DejaVu Sans","font.size":11,
                     "axes.spines.top":False,"axes.spines.right":False})
colors = ["#24577e","#129083","#c4642f","#624b98"]
meta = load(REPORT/"dataset.json")
table = pd.read_csv(REPORT/"metrics.csv").query("cohort=='all'")
df = pd.concat([read(i) for i in range(3)])


def finish(name,title,x,y):
    plt.title(title,pad=14,weight="bold")
    plt.xlabel(x)
    plt.ylabel(y)
    plt.tight_layout()
    plt.savefig(FIG/(name+".png"),dpi=300)
    plt.close()


def bar(name,title,labels,values,y):
    _,ax = plt.subplots(figsize=(9,4.6))
    bars = ax.bar(labels,values,color=colors)
    ax.bar_label(bars,padding=3,fmt="%.4g")
    ax.set_ylim(0,max(values)*1.18)
    if len(labels)>5:
        plt.xticks(rotation=24,ha="right")
    finish(name,title,"",y)


bar("missing","Giá trị thiếu theo trường",list(meta["missing"]),list(meta["missing"].values()),"Số dòng")
bar("cleaning","Số dòng còn lại sau mỗi bước",list(meta["stages"]),
    [r["rows"] for r in meta["stages"].values()],"Số dòng")
bar("split","Tương tác theo cửa sổ thời gian",list(meta["splits"]),
    [r["rows"] for r in meta["splits"].values()],"Số lượt mua")
freq = df.groupby(["CustomerID","StockCode"]).size().clip(upper=5).value_counts().sort_index()
bar("frequency","Số hóa đơn theo cặp người và hàng",["1","2","3","4","≥5"],freq.to_numpy(),"Số cặp")
activity = df.groupby("CustomerID").InvoiceNo.nunique()
pop = df.groupby("StockCode").size().sort_values(ascending=False)
for series,name,title,y in [(activity,"activity","Hoạt động của người mua","Số người"),
                            (pop,"popularity","Tần suất xuất hiện của sản phẩm","Số sản phẩm")]:
    plt.figure(figsize=(8,4))
    plt.hist(series,bins=np.geomspace(1,series.max()+1,26),color=colors[0])
    plt.xscale("log")
    finish(name,title,"Số hóa đơn (thang log)",y)
plt.figure(figsize=(8,4))
plt.plot(np.arange(1,len(pop)+1),pop.values,color=colors[1])
plt.ylim(bottom=0)
finish("long_tail","Đuôi dài của danh mục","Hạng sản phẩm theo số hóa đơn","Số hóa đơn")
x = load_npz(RUN/"all.npz")
plt.figure(figsize=(7,5))
rows, cols = x.nonzero()
hits, u, v = np.histogram2d(rows, cols, bins=(24, 24), range=((0,x.shape[0]),(0,x.shape[1])))
size = np.outer(np.diff(np.ceil(u)), np.diff(np.ceil(v)))
plt.imshow(100*hits/size, aspect="auto", vmin=0, cmap="Blues")
plt.colorbar(label="Tỷ lệ ô có giao dịch (%)")
finish("sparsity",f"Ma trận mua hàng trống {meta['sparsity']:.2%}","Nhóm sản phẩm","Nhóm người mua")
metrics = [("precision4","Độ chính xác @4","Tỷ lệ"),("recall4","Độ thu hồi @4","Tỷ lệ"),
           ("ndcg4","NDCG@4","Điểm"),("coverage","Độ phủ danh mục","Tỷ lệ"),
           ("train_s","Thời gian học và tạo bảng điểm","Giây"),
           ("p95_ms","Độ trễ suy luận CPU p95","Mili giây")]
for key,title,unit in metrics:
    bar(key,title,table.model.tolist(),table[key].to_numpy(),unit)
fig,axes = plt.subplots(3,2,figsize=(12,10))
for ax,(key,title,unit) in zip(axes.flat,metrics):
    bars = ax.bar(table.model,table[key],color=colors)
    ax.set_title(title,weight="bold")
    ax.set_ylabel(unit)
    ax.set_ylim(0,table[key].max()*1.25)
    ax.bar_label(bars,fmt="%.4g",padding=2)
fig.suptitle("UCI Online Retail · So sánh trên kỳ kiểm tra độc lập",fontsize=16,weight="bold")
fig.tight_layout()
fig.savefig(FIG/"comparison.png",dpi=300)
plt.close()
v = load(REPORT/"validation.json")
for row in v["als"]:
    plt.plot(np.arange(1,len(row["loss"])+1),row["loss"],label=f'{row["params"][0]} nhân tố')
plt.legend()
finish("als_loss","Hàm mất mát ALS khi học","Vòng lặp","Mất mát")
