'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import {
  EVALUATION_CONFIG,
  runEvaluationBenchmark,
  computeTrustLensEvidenceQuality,
} from '@/lib/ai-evaluation';
import {
  DEFAULT_RANKING_WEIGHTS,
  type RankingWeights,
} from '@/lib/recommendation-demo-engine';
import { MOCK_PRODUCTS } from '@/lib/mocks';
import { formatVND } from '@/lib/utils';

export default function AiLabPage() {
  const [weights, setWeights] = useState<RankingWeights>(DEFAULT_RANKING_WEIGHTS);
  const benchmark = useMemo(
    () => runEvaluationBenchmark(EVALUATION_CONFIG.topK, weights),
    [weights]
  );
  const evidenceQuality = useMemo(() => computeTrustLensEvidenceQuality(), []);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(
    benchmark.scenarioDetails[0]?.scenario.id ?? ''
  );

  const activeDetail =
    benchmark.scenarioDetails.find((d) => d.scenario.id === selectedScenarioId) ??
    benchmark.scenarioDetails[0];

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg)]">
      <Header />

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-8 lg:px-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              AI Evaluation Lab (Offline Synthetic Harness)
            </p>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
              Phòng Thí Nghiệm Đánh Giá Gợi Ý AI
            </h1>
            <p className="text-sm text-slate-500 mt-1 max-w-2xl">
              So sánh trực tiếp 3 phương pháp xếp hạng trên cùng bộ dữ liệu Demo xác định. Mọi chỉ số được tính toán trực tiếp từ thuật toán, không hardcode.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/ai"
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Trợ lý AI
            </Link>
            <Link
              href="/video"
              className="px-3.5 py-2 rounded-xl bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700 transition"
            >
              Mở Video Feed
            </Link>
          </div>
        </div>

        {/* Dataset Configuration Cards */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <p className="text-xs text-slate-500">Tổng sản phẩm / Còn hàng</p>
            <p className="text-xl font-black text-slate-900 mt-1">
              {EVALUATION_CONFIG.catalogSize} / {EVALUATION_CONFIG.inStockSize}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <p className="text-xs text-slate-500">Số kịch bản người dùng</p>
            <p className="text-xl font-black text-slate-900 mt-1">
              {benchmark.scenarioDetails.length}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <p className="text-xs text-slate-500">Top-K đánh giá</p>
            <p className="text-xl font-black text-indigo-600 mt-1">
              K = {EVALUATION_CONFIG.topK}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <p className="text-xs text-slate-500">Seed cố định</p>
            <p className="text-xl font-black text-slate-900 mt-1 font-mono">
              {EVALUATION_CONFIG.seed}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-indigo-200 p-4 shadow-xs">
            <p className="text-xs text-slate-500">Evidence Retrieval Acc.</p>
            <p className="text-xl font-black text-emerald-600 mt-1 font-mono">
              {(evidenceQuality.evidenceRetrievalAccuracy * 100).toFixed(1)}%
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-indigo-200 p-4 shadow-xs">
            <p className="text-xs text-slate-500">Timestamp Localization</p>
            <p className="text-xl font-black text-emerald-600 mt-1 font-mono">
              {(evidenceQuality.timestampLocalizationQuality * 100).toFixed(1)}%
            </p>
          </div>
        </section>

        {/* Live Weight Tuner (Pro Interactive Research Control) */}
        <section className="bg-white rounded-2xl border border-indigo-200 p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Tinh chỉnh Trọng số Xếp hạng Trực tiếp (Live Weight Tuner)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Thay đổi trọng số của Model C để quan sát tác động tức thì lên Precision@4, NDCG@4, Coverage và Diversity.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setWeights(DEFAULT_RANKING_WEIGHTS)}
              className="self-start px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Khôi phục mặc định
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {(
              [
                { key: 'productClick', label: 'Click sản phẩm từ video', min: 0, max: 10, step: 0.5 },
                { key: 'watchComplete', label: 'Xem trọn vẹn video', min: 0, max: 5, step: 0.5 },
                { key: 'explicitCategoryPref', label: 'Danh mục tự chọn', min: 0, max: 6, step: 0.5 },
                { key: 'budgetWithinBonus', label: 'Thưởng hợp ngân sách', min: 0, max: 5, step: 0.5 },
                { key: 'diversityRepeatPenalty', label: 'Phạt lặp danh mục', min: -3, max: 0, step: 0.2 },
              ] as const
            ).map((ctrl) => (
              <div key={ctrl.key} className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-medium text-slate-700">{ctrl.label}</span>
                  <span className="font-mono font-bold text-indigo-600">{weights[ctrl.key]}</span>
                </div>
                <input
                  type="range"
                  min={ctrl.min}
                  max={ctrl.max}
                  step={ctrl.step}
                  value={weights[ctrl.key]}
                  onChange={(e) =>
                    setWeights((prev) => ({
                      ...prev,
                      [ctrl.key]: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-indigo-600 cursor-pointer"
                />
              </div>
            ))}
          </div>
        </section>

        {/* Metrics Comparison Table + Visual Bars */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Bảng so sánh hiệu năng (tính toán trực tiếp)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Trung bình trên {benchmark.scenarioDetails.length} kịch bản chuẩn. Nếu mô hình Hybrid thấp hơn ở một chỉ số, hệ thống hiển thị trung thực kết quả đó.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
                  <th className="p-3.5">Mô hình</th>
                  <th className="p-3.5">Precision@{EVALUATION_CONFIG.topK}</th>
                  <th className="p-3.5">NDCG@{EVALUATION_CONFIG.topK}</th>
                  <th className="p-3.5">Catalog Coverage</th>
                  <th className="p-3.5">Category Diversity</th>
                  <th className="p-3.5">Cold-start P@{EVALUATION_CONFIG.topK}</th>
                  <th className="p-3.5">Unsupported Rate</th>
                  <th className="p-3.5">Budget Violation</th>
                  <th className="p-3.5">Latency (ms)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {benchmark.summaries.map((m) => {
                  const isHighlight = m.modelId === 'model_c' || m.modelId === 'model_d_v4';
                  return (
                    <tr
                      key={m.modelId}
                      className={isHighlight ? 'bg-indigo-50/50 font-medium' : ''}
                    >
                      <td className="p-3.5 font-bold text-slate-900">{m.modelName}</td>
                      <td className="p-3.5 font-mono">{m.avgPrecisionAtK.toFixed(3)}</td>
                      <td className="p-3.5 font-mono">{m.avgNdcgAtK.toFixed(3)}</td>
                      <td className="p-3.5 font-mono">{(m.catalogCoverage * 100).toFixed(1)}%</td>
                      <td className="p-3.5 font-mono">{(m.avgDiversity * 100).toFixed(1)}%</td>
                      <td className="p-3.5 font-mono">{m.coldStartPrecision.toFixed(3)}</td>
                      <td className="p-3.5 font-mono">{(m.unsupportedAnswerRate * 100).toFixed(1)}%</td>
                      <td className="p-3.5 font-mono">{(m.budgetViolationRate * 100).toFixed(1)}%</td>
                      <td className="p-3.5 font-mono text-slate-500">{m.avgLatencyMs.toFixed(3)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Visual Bar Chart */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            {(
              [
                { key: 'avgPrecisionAtK', label: `Precision@${EVALUATION_CONFIG.topK}` },
                { key: 'avgNdcgAtK', label: `NDCG@${EVALUATION_CONFIG.topK}` },
                { key: 'catalogCoverage', label: 'Catalog Coverage' },
                { key: 'avgDiversity', label: 'Category Diversity' },
              ] as const
            ).map((metric) => (
              <div key={metric.key} className="space-y-2">
                <p className="text-xs font-bold text-slate-700">{metric.label}</p>
                {benchmark.summaries.map((m) => {
                  const val = m[metric.key];
                  const pct = Math.min(100, Math.round(val * 100));
                  return (
                    <div key={m.modelId} className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-600">{m.modelName}</span>
                        <span className="font-mono font-bold text-slate-900">{pct}%</span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            m.modelId === 'model_c'
                              ? 'bg-indigo-600'
                              : m.modelId === 'baseline_b'
                              ? 'bg-violet-400'
                              : 'bg-slate-400'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </section>

        {/* Interactive 5 Demo Scenarios */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Chạy thử 5 kịch bản đánh giá (1-Click Demo)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Chọn một kịch bản để kiểm tra top {EVALUATION_CONFIG.topK} sản phẩm, điểm chi tiết và giải thích của Model C so với Baseline.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {benchmark.scenarioDetails.map((d) => {
              const active = d.scenario.id === activeDetail?.scenario.id;
              return (
                <button
                  key={d.scenario.id}
                  type="button"
                  onClick={() => setSelectedScenarioId(d.scenario.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
                    active
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  {d.scenario.title}
                </button>
              );
            })}
          </div>

          {activeDetail && (
            <div className="space-y-5 pt-2 border-t border-slate-100">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-slate-900">{activeDetail.scenario.title}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{activeDetail.scenario.description}</p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Ground-truth phù hợp: <span className="font-mono">{activeDetail.scenario.relevantProductIds.join(', ')}</span>
                  </p>
                </div>
                <div className="flex gap-4 text-xs font-mono shrink-0">
                  <div>
                    <span className="text-slate-400 block">Base A P@4</span>
                    <strong>{activeDetail.metrics.baselineAPrecision.toFixed(2)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Base B P@4</span>
                    <strong>{activeDetail.metrics.baselineBPrecision.toFixed(2)}</strong>
                  </div>
                  <div className="text-indigo-600">
                    <span className="block">Model C P@4</span>
                    <strong>{activeDetail.metrics.modelCPrecision.toFixed(2)}</strong>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeDetail.modelCResults.map((item, idx) => {
                  const isRelevant = activeDetail.scenario.relevantProductIds.includes(
                    item.product.id
                  );
                  return (
                    <div
                      key={item.product.id}
                      className="rounded-xl border border-slate-200 p-4 space-y-2 bg-white"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-bold text-indigo-600">
                            Top #{idx + 1}
                          </span>
                          <Link
                            href={`/san-pham/${item.product.id}`}
                            className="block text-sm font-bold text-slate-900 hover:text-indigo-600"
                          >
                            {item.product.name}
                          </Link>
                          <p className="text-xs font-semibold text-slate-600">
                            {formatVND(item.product.price_amount)}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span
                            className={`inline-block text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                              isRelevant
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {isRelevant ? 'Khớp nhãn đúng' : 'Ngoài nhãn'}
                          </span>
                          <p className="text-[11px] font-mono text-slate-500 mt-1">
                            Điểm: {item.rawScore}
                          </p>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600">{item.reason}</p>
                      <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-1.5">
                        {item.contributions.map((c) => (
                          <span
                            key={c.key}
                            className={`text-[10px] px-2 py-0.5 rounded-md font-mono ${
                              c.points >= 0
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {c.label}: {c.points >= 0 ? `+${c.points}` : c.points}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="text-xs text-slate-500">
                So sánh nhanh ID trả về — Baseline A:{' '}
                <span className="font-mono">{activeDetail.baselineAIds.join(', ')}</span> · Baseline B:{' '}
                <span className="font-mono">{activeDetail.baselineBIds.join(', ')}</span>
              </div>
            </div>
          )}
        </section>

        {/* Methodology & Limitations */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-2">
            <h2 className="text-base font-bold text-slate-900">Công thức đo lường</h2>
            <ul className="text-xs text-slate-600 space-y-2 list-disc pl-4">
              <li>
                <strong>Precision@K:</strong> Tỷ lệ sản phẩm phù hợp (thuộc nhãn đúng) trong Top-K gợi ý: <code>|TopK ∩ Relevant| / K</code>.
              </li>
              <li>
                <strong>NDCG@K:</strong> Đánh giá chất lượng xếp hạng có xét đến vị trí ưu tiên (<code>DCG@K / IDCG@K</code> với trọng số <code>1 / log2(rank + 1)</code>).
              </li>
              <li>
                <strong>Catalog Coverage:</strong> Tỷ lệ sản phẩm duy nhất trong kho được xuất hiện qua toàn bộ tập kịch bản.
              </li>
              <li>
                <strong>Category Diversity:</strong> Tỷ lệ danh mục khác nhau trong danh sách Top-K của mỗi phiên.
              </li>
            </ul>
          </div>

          <div className="bg-amber-50 rounded-2xl border border-amber-200 p-6 space-y-2">
            <h2 className="text-base font-bold text-amber-950">
              Hạn chế của đánh giá tổng hợp (Synthetic Evaluation)
            </h2>
            <ul className="text-xs text-amber-900 space-y-2 list-disc pl-4">
              <li>
                Tập dữ liệu hiện tại có quy mô nhỏ ({MOCK_PRODUCTS.length} sản phẩm Demo) với nhãn phù hợp được định nghĩa trước theo kịch bản.
              </li>
              <li>
                Model C là mô hình heuristic có trọng số cấu hình được (không phải mạng nơ-ron học từ log thực tế).
              </li>
              <li>
                Khi tích hợp Backend thực tế, cần thu thập log tương tác ẩn danh có sự đồng ý (opt-in) và kiểm chứng A/B Testing trên lưu lượng thật.
              </li>
            </ul>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
