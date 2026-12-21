import Link from "next/link";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import lab from "@/lib/lab-results.json";

const percent = (n: number) =>
  n.toLocaleString("vi-VN", { style: "percent", maximumFractionDigits: 2 });
export default function AiLabPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg)]">
      <Header />
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-8 lg:px-8 space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              {lab.version}
            </p>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900">
              Phòng thí nghiệm gợi ý
            </h1>
            <p className="text-slate-600">{lab.dataset} · {lab.license}</p>
          </div>
          <Link
            href="/ai"
            className="rounded-xl bg-indigo-600 px-4 py-2 text-white"
          >
            Trợ lý mua sắm
          </Link>
        </header>
        <p>
          {lab.protocol}. Mỗi cột dưới đây ghi kết quả trên cùng{" "}
          {lab.models[0].all.users.toLocaleString("vi-VN")} người đủ điều kiện.
        </p>
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {lab.models.map((m) => (
            <article
              key={m.name}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3"
            >
              <h2 className="text-xl font-bold">{m.name}</h2>
              <p className="text-sm text-slate-600">{m.description}</p>
              <dl className="space-y-2 text-sm">
                {[
                  ["Độ chính xác @4", percent(m.all.precision4)],
                  ["Độ thu hồi @4", percent(m.all.recall4)],
                  ["NDCG@4", m.all.ndcg4.toFixed(4)],
                  ["Độ phủ danh mục", percent(m.all.coverage)],
                  ["Thời gian học", m.train_s.toFixed(6) + " s"],
                  ["Độ trễ p95", m.all.p95_ms.toFixed(3) + " ms"],
                  ["Độ chính xác @4 · người mới", percent(m.cold.precision4)],
                  ["NDCG@4 · người mới", m.cold.ndcg4.toFixed(4)],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2">
                    <dt>{k}</dt>
                    <dd className="font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
              <div aria-hidden="true" className="h-2 rounded bg-indigo-50">
                <div
                  className="h-full rounded bg-indigo-600"
                  style={{ width: (100 * m.all.coverage) + "%" }}
                />
              </div>
            </article>
          ))}
        </section>
        <section>
          <h2 className="font-bold">Phạm vi thực nghiệm</h2>
          <p>
            {lab.limitations}{" "}
            Top 4 của ALS qua láng giềng trùng trung bình 18,25% với cách xếp
            trực tiếp bằng nhân tố trên 100 hồ sơ đã kiểm tra.
          </p>
        </section>
      </main>
      <Footer />
    </div>
  );
}
