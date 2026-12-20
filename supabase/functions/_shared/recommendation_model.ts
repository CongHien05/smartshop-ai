export type Metadata = {
  id: string;
  name: string;
  description: string | null;
  category: string;
};
export const catalogLimit = 256;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
type Vector = [string, number][];
export type CatalogModel = {
  catalog_version: string;
  model_version: string;
  vectors: Record<string, Vector>;
};

function documents(rows: Metadata[]) {
  if (
    rows.length > catalogLimit ||
    new Set(rows.map((r) => r.id)).size !== rows.length
  ) {
    throw Error("Danh mục vượt giới hạn hoặc trùng UUID");
  }
  return rows.map((r) => {
    if (!uuid.test(r.id)) throw Error("UUID sản phẩm không hợp lệ");
    const text = [r.name, r.category, r.description ?? ""].map((s) =>
      s.normalize("NFC").toLocaleLowerCase("vi").slice(0, 1024)
    ).join(" ");
    const terms = text.match(/[\p{L}\p{N}]+/gu)?.slice(0, 128) ?? [];
    return {
      id: r.id,
      terms: [...terms, ...terms.slice(1).map((v, i) => terms[i] + " " + v)],
    };
  }).sort((a, b) => a.id < b.id ? -1 : 1);
}

export async function fitCatalog(rows: Metadata[]): Promise<CatalogModel> {
  const docs = documents(rows);
  const bytes = new TextEncoder().encode(JSON.stringify(docs));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const hash = Array.from(digest, (n) => n.toString(16).padStart(2, "0")).join(
    "",
  );
  const df = new Map<string, number>();
  for (const doc of docs) {
    for (const t of new Set(doc.terms)) df.set(t, (df.get(t) ?? 0) + 1);
  }
  const vectors: Record<string, Vector> = {};
  for (const doc of docs) {
    const tf = new Map<string, number>();
    for (const t of doc.terms) tf.set(t, (tf.get(t) ?? 0) + 1);
    const weights: Vector = Array.from(
      tf,
      ([t, count]) =>
        [t, count * (1 + Math.log((1 + docs.length) / (1 + df.get(t)!)))] as [
          string,
          number,
        ],
    );
    const norm = Math.hypot(...weights.map(([, w]) => w));
    vectors[doc.id] = weights.map(([t, w]) => [t, w / norm]);
  }
  return {
    catalog_version: hash,
    model_version: "vi-tfidf-v1-" + hash,
    vectors,
  };
}

// Chỉ nạp tổng số đơn đã giao theo sản phẩm từ một bản tổng hợp được duyệt.
export type Popularity = {
  source: "smartshop-delivered-orders";
  catalog_version: string;
  version: string;
  expires_at: string;
  counts: Record<string, number>;
};
export function rankCatalog(
  ids: string[],
  model: CatalogModel,
  history: string[],
  context?: string,
  popularity?: Popularity | null,
  now = Date.now(),
) {
  const seen = new Set(history);
  const candidates = ids.filter((id) => id !== context && !seen.has(id));
  const owned = [...seen].filter((id) => model.vectors[id]?.length);
  const contextId = context && model.vectors[context]?.length ? context : null;
  const reference = contextId ? [contextId] : owned;
  const profile = new Map<string, number>();
  for (const id of reference) {
    for (const [t, w] of model.vectors[id]) {
      profile.set(t, (profile.get(t) ?? 0) + w);
    }
  }
  const ordered = (score: (id: string) => number) =>
    candidates.map((id) => ({ id, score: score(id) }))
      .filter((row) => row.score > 0).sort((a, b) =>
        b.score - a.score || a.id.localeCompare(b.id)
      ).map((row) => row.id);
  const content = ordered((id) =>
    model.vectors[id]?.reduce(
      (s, [t, w]) => s + w * (profile.get(t) ?? 0),
      0,
    ) ?? 0
  );
  if (content.length) {
    return {
      ids: content,
      strategy: "content",
      personalized: !contextId && owned.length > 0,
      fallback_reason: null,
      model_version: model.model_version,
    };
  }
  if (
    popularity?.source === "smartshop-delivered-orders" && popularity.version &&
    popularity.counts && typeof popularity.counts === "object" &&
    popularity.catalog_version === model.catalog_version &&
    Date.parse(popularity.expires_at) > now
  ) {
    const popular = ordered((id) =>
      Number.isSafeInteger(popularity.counts[id]) ? popularity.counts[id] : 0
    );
    if (popular.length) {
      return {
        ids: popular,
        strategy: "popularity",
        personalized: false,
        fallback_reason: "NO_CONTENT_MATCH",
        model_version: popularity.version,
      };
    }
  }
  return {
    ids: candidates,
    strategy: "recent",
    personalized: false,
    fallback_reason: candidates.length
      ? (reference.length ? "NO_CONTENT_MATCH" : "NO_ELIGIBLE_SIGNAL")
      : "NO_ELIGIBLE_ITEMS",
    model_version: null,
  };
}
