import test from 'node:test';
import assert from 'node:assert/strict';

import {
  calcNdcgAtK,
  formatBenchmarkAsCsv,
  runFullV61Benchmark,
} from '../lib/evaluation/benchmark-v61';

test('IDCG=0 guard returns 0 cleanly without NaN', () => {
  assert.equal(calcNdcgAtK(['prod-01'], [], 4), 0);
  assert.equal(calcNdcgAtK([], ['prod-01'], 4), 0);
  assert.equal(calcNdcgAtK(['prod-01'], ['prod-01'], 0), 0);
});

test('Stage 5 30-scenario synthetic benchmark & 12-case QA evaluation execute reproducibly', () => {
  const r4 = runFullV61Benchmark(4);
  const r5 = runFullV61Benchmark(5);

  assert.equal(r4.scenarioCount, 30);
  assert.equal(r4.qaMetrics.totalCases, 12);
  assert.equal(r4.models.length, 6);

  // Strict Model D must never exceed budget ceilings on any constrained scenario
  const modelD = r4.models.find((m) => m.id === 'model_d');
  if (!modelD) throw new Error('Expected model_d in benchmark');
  assert.equal(modelD.budgetViolationRate, 0);

  // Every metric must be finite, bounded [0, 1]
  for (const m of [...r4.models, ...r5.models]) {
    for (const v of [
      m.precisionAtK,
      m.recallAtK,
      m.ndcgAtK,
      m.catalogCoverage,
      m.intraListDiversity,
      m.budgetViolationRate,
      m.catalogUnsupportedRate,
      m.visualEvidenceCoverageRate,
    ]) {
      assert.ok(Number.isFinite(v) && v >= 0 && v <= 1, `Out of range metric ${v} on ${m.id}`);
    }
    // No fake visual evidence on technical fixtures
    assert.equal(m.visualEvidenceCoverageRate, 0);
  }

  // Grounded QA must maintain 100% safe abstention on CC0 fallback / unknown / version mismatch
  assert.equal(r4.qaMetrics.abstentionCorrectRate, 1);
  assert.ok(r4.qaMetrics.statusAccuracy >= 0.9);
  assert.ok(r4.qaMetrics.citationPrecision >= 0.8);

  // Engine performance & player pool memory budget check
  assert.ok(r4.perf.maxAllocatedPlayerSlots <= 2);
  assert.ok(r4.perf.recMeanMs < 5);

  // CSV export checks
  const csv = formatBenchmarkAsCsv(r4);
  assert.ok(csv.includes('baseline_a'));
  assert.ok(csv.includes('model_d'));
  assert.ok(csv.split('\n').length === 7);

  // Deterministic across runs
  const r4Again = runFullV61Benchmark(4);
  assert.deepEqual(r4Again.models, r4.models);
  assert.deepEqual(r4Again.qaMetrics, r4.qaMetrics);

  console.log('BENCHMARK_K4_JSON:', JSON.stringify(r4));
  console.log('BENCHMARK_K5_MODELS:', JSON.stringify(r5.models));
});
