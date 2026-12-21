// Phép đo độc lập. Chỉ đọc bảng sản phẩm UCI, không có tuyến HTTP.
type CSR = { data: number[]; indices: number[]; indptr: number[] };
type Case = { ids: string[]; weights: number[]; expected: number[][] };
const cases: Case[] = await new Response(Deno.stdin.readable).json();
const before = Deno.memoryUsage();
const start = performance.now();
const path = "ml/artifacts/";
const manifest = JSON.parse(Deno.readTextFileSync(path + "manifest.json"));
let bytes = 0;
let hashMs = 0;
async function read(name: string) {
  const buf = Deno.readFileSync(path + name);
  bytes += buf.length;
  const t = performance.now();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  const hash = Array.from(
    new Uint8Array(digest),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  if (hash !== manifest.artifacts[name].sha256) throw Error(name);
  hashMs += performance.now() - t;
  return JSON.parse(new TextDecoder().decode(buf));
}
const { ids, scores }: { ids: string[]; scores: number[] } = await read(
  "popularity.json",
);
const { content, als }: { content: CSR; als: CSR } = await read(
  "neighbors.json",
);
const cfg = await read("config.json");
const index = new Map(ids.map((s, i) => [s, i]));
const loadMs = performance.now() - start;
const loaded = Deno.memoryUsage();
let maxRss = loaded.rss;
function rank(c: Case, mode: number) {
  const known = c.ids.flatMap((s, k) => {
    const i = index.get(s);
    return i === undefined ? [] : [[i, c.weights[k]]];
  });
  const seen = new Set(known.map(([i]) => i));
  const pool = scores.map((_, i) => i).filter((i) => !seen.has(i));
  const total = known.reduce((v, [, w]) => v + w, 0);
  function affinity(graph: CSR) {
    const a = new Float32Array(ids.length);
    for (const [i, w] of known) {
      for (let j = graph.indptr[i]; j < graph.indptr[i + 1]; j++) {
        a[graph.indices[j]] += Math.fround(graph.data[j] * w);
      }
    }
    return a.map((x) => x / total);
  }
  let points: number[] | Float32Array = scores;
  if (total && mode === 3) {
    const parts = [scores, affinity(content), affinity(als)];
    const sum = new Float32Array(ids.length);
    parts.forEach((x, k) => {
      let min = Infinity, max = -Infinity;
      for (const i of pool) {
        min = Math.min(min, x[i]);
        max = Math.max(max, x[i]);
      }
      if (max > min) {
        for (const i of pool) {
          sum[i] += Math.fround(
            cfg.weights[k] * Math.fround((x[i] - min) / (max - min)),
          );
        }
      }
    });
    points = sum;
  } else if (total && mode) points = affinity(mode === 1 ? content : als);
  if (!pool.some((i) => points[i] > 0)) points = scores;
  return pool.sort((a, b) => points[b] - points[a] || a - b).slice(0, 4);
}
if (cases.length !== 101) throw Error("Thiếu hồ sơ");
const matches = [0, 0, 0, 0];
const eq = (a: number[], b: number[]) =>
  JSON.stringify(a) === JSON.stringify(b);
for (const c of cases) {
  for (let k = 0; k < 4; k++) if (eq(rank(c, k), c.expected[k])) matches[k]++;
  maxRss = Math.max(maxRss, Deno.memoryUsage().rss);
}
const unknown = {
  ids: ["00000000-0000-0000-0000-000000000000"],
  weights: [1],
  expected: [],
};
const mixed = {
  ...cases[1],
  ids: [...cases[1].ids, ...unknown.ids],
  weights: [...cases[1].weights, 1],
};
if (
  !eq(rank(unknown, 3), cases[0].expected[0]) ||
  !eq(rank(mixed, 3), cases[1].expected[3])
) throw Error("ID lạ");
const latency = matches.map((_, mode) => {
  const samples = [];
  for (let j = 0; j < 510; j++) {
    const c = cases[1 + j % 100];
    const t = performance.now();
    rank(c, mode);
    if (j >= 10) samples.push(performance.now() - t);
    maxRss = Math.max(maxRss, Deno.memoryUsage().rss);
  }
  samples.sort((a, b) => a - b);
  return { p50: samples[249], p95: samples[474] };
});
console.log(
  JSON.stringify({
    deno: Deno.version.deno,
    bytes,
    loadMs,
    hashMs,
    before,
    loaded,
    maxRss,
    matches,
    unknown: true,
    latency,
  }),
);
if (matches.some((n) => n !== 101)) Deno.exit(1);
