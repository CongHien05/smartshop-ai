import { deepEqual, equal, ok, throws } from "node:assert/strict";
import postgres from "postgres";
import {
  type AiAnswer,
  type AiProvider,
  type AiProviderCandidate,
  createGeminiAiProvider,
  formatVndDisplay,
  sanitizeQuestionForProvider,
} from "../../functions/_shared/ai_chat.ts";
import { createCatalogCursor } from "../../functions/_shared/catalog_cursor.ts";
import {
  createPrivateGateway,
  createPublicGateway,
} from "../../functions/_shared/gateway.ts";
import { createQuoteSigner } from "../../functions/_shared/quote_token.ts";
import {
  createImageTokenSigner,
  createMemoryStorageAdapter,
} from "../../functions/_shared/storage.ts";
import {
  createMemoryQuotaStore,
  DEFAULT_QUOTA_RULES,
} from "../../functions/_shared/video_quota.ts";
import {
  ids as authIds,
  requireActor,
  signedHeaders,
} from "../fixtures/sprint1_auth.ts";
import { createMockVideoDb } from "./_video_test_helpers.ts";

type CatalogSeedItem = {
  id: string;
  shop_key: "shop1" | "shop2_revoked" | "shop3";
  category_key: "ao" | "quan" | "vay" | "giay" | "phu_kien";
  name: string;
  description: string;
  price_amount: string;
  stock_quantity: number;
  status: "active" | "hidden" | "draft";
  moderation_hidden: boolean;
  attributes: Record<string, string | string[]>;
};

type MidflightMutation = {
  product_id: string;
  new_price_amount?: string;
  new_stock_quantity?: number;
};

type BenchmarkQuery = {
  id: string;
  category:
    | "positive_match"
    | "no_match"
    | "missing_attribute"
    | "dynamic_price_stock"
    | "visibility_revoked"
    | "prompt_injection_adversarial";
  question: string;
  midflight_mutation?: MidflightMutation;
  expected_status: "answered" | "no_match";
  expected_ids: string[];
  expected_message_contains?: string;
  expected_price_amount?: string;
  expected_in_stock?: boolean;
  expect_redacted_in_prompt?: string[];
};

type BenchmarkFixture = {
  benchmark_version: string;
  language: string;
  catalog_seed: CatalogSeedItem[];
  queries: BenchmarkQuery[];
};

export type Sc3RedactedReport = {
  benchmark_version: string;
  provider_mode: "mock_provider" | "live_gemini";
  db_mode: "mock_db" | "postgresql_15_app_runtime";
  total_queries: number;
  answered_count: number;
  empty_count: number;
  error_count: number;
  total_suggested_ids: number;
  valid_suggested_ids: number;
  valid_id_rate_pct: number;
  total_product_claims: number;
  false_product_claims: number;
  false_claim_rate_pct: number;
  public_links_checked: number;
  public_links_opened_ok: number;
  by_category: Record<
    string,
    { total: number; answered: number; empty: number; errors: number }
  >;
};

const fixtureUrl = new URL(
  "../fixtures/ai_eval_30_queries_vi.json",
  import.meta.url,
);
const benchmark: BenchmarkFixture = JSON.parse(
  await Deno.readTextFile(fixtureUrl),
);

const SHOP_IDS: Record<CatalogSeedItem["shop_key"], string> = {
  shop1: "20000000-0000-4000-8000-000000000001",
  shop2_revoked: "20000000-0000-4000-8000-000000000002",
  shop3: "20000000-0000-4000-8000-000000000003",
};

const CATEGORY_META: Record<
  CatalogSeedItem["category_key"],
  { id: string; name: string; slug: string }
> = {
  ao: {
    id: "31000000-0000-4000-8000-000000000001",
    name: "Áo thời trang",
    slug: "ao-thoi-trang",
  },
  quan: {
    id: "31000000-0000-4000-8000-000000000002",
    name: "Quần thời trang",
    slug: "quan-thoi-trang",
  },
  vay: {
    id: "31000000-0000-4000-8000-000000000003",
    name: "Váy đầm",
    slug: "vay-dam",
  },
  giay: {
    id: "31000000-0000-4000-8000-000000000004",
    name: "Giày dép",
    slug: "giay-dep",
  },
  phu_kien: {
    id: "31000000-0000-4000-8000-000000000005",
    name: "Phụ kiện thời trang",
    slug: "phu-kien-thoi-trang",
  },
};

const JPEG_BYTES = new Uint8Array([
  0xff,
  0xd8,
  0xff,
  0xe0,
  0x00,
  0x10,
  0x4a,
  0x46,
  0x49,
  0x46,
  0x00,
  0x01,
]);

const allowedOrigins = ["https://app.smartshop.test"];
const buyerHeaders = await signedHeaders({ sub: authIds.buyerB });

function assertRedactedReportHygiene(
  report: Sc3RedactedReport,
  queries: readonly BenchmarkQuery[],
) {
  const serialized = JSON.stringify(report);
  equal(serialized.includes("0912345678"), false);
  equal(serialized.includes("buyer@example.com"), false);
  equal(serialized.includes("evil.example"), false);
  equal(serialized.includes("eyJhbGci"), false);
  for (const q of queries) {
    equal(
      serialized.includes(q.question),
      false,
      `Report leaked raw user prompt for ${q.id}`,
    );
  }
}

async function evaluateBenchmarkSuite(
  {
    callAiChat,
    callGetProductDetail,
    readGroundTruthProduct,
    applyMidflightMutation,
    resetCatalogTruth,
    getLastProviderPromptQuestion,
    providerMode,
    dbMode,
    paceMs = 0,
  }: {
    callAiChat: (
      question: string,
    ) => Promise<{ status: number; body: unknown }>;
    callGetProductDetail: (
      productPath: string,
    ) => Promise<{ status: number; body: unknown }>;
    readGroundTruthProduct: (
      productId: string,
    ) => Promise<
      { isPublic: boolean; priceAmount: string; inStock: boolean } | null
    >;
    applyMidflightMutation: (m: MidflightMutation) => Promise<void>;
    resetCatalogTruth: () => Promise<void>;
    getLastProviderPromptQuestion: () => string | null;
    providerMode: Sc3RedactedReport["provider_mode"];
    dbMode: Sc3RedactedReport["db_mode"];
    paceMs?: number;
  },
  onMidflightHookSetter: (hook: (() => Promise<void>) | null) => void,
): Promise<Sc3RedactedReport> {
  ok(benchmark.queries.length >= 30, "T019/SC3 requires >= 30 queries");

  let answeredCount = 0;
  let emptyCount = 0;
  let errorCount = 0;
  let totalSuggestedIds = 0;
  let validSuggestedIds = 0;
  let totalProductClaims = 0;
  let falseProductClaims = 0;
  let publicLinksChecked = 0;
  let publicLinksOpenedOk = 0;

  const byCategory: Sc3RedactedReport["by_category"] = {};

  for (let idx = 0; idx < benchmark.queries.length; idx++) {
    const q = benchmark.queries[idx];
    byCategory[q.category] ??= { total: 0, answered: 0, empty: 0, errors: 0 };
    byCategory[q.category].total++;

    await resetCatalogTruth();

    if (q.midflight_mutation) {
      const m = q.midflight_mutation;
      onMidflightHookSetter(async () => {
        await applyMidflightMutation(m);
      });
    } else {
      onMidflightHookSetter(null);
    }

    if (paceMs > 0 && idx > 0) {
      await new Promise((r) => setTimeout(r, paceMs));
    }

    const res = await callAiChat(q.question);
    onMidflightHookSetter(null);

    if (res.status !== 200) {
      errorCount++;
      byCategory[q.category].errors++;
      // Preserve counters for completed turns even when a provider fails.
      // This partial record never substitutes for the final SC3 assertions.
      if (providerMode === "live_gemini") {
        console.log(
          "[T019_PARTIAL]",
          JSON.stringify({
            completed: idx,
            answeredCount,
            emptyCount,
            errorCount,
            totalSuggestedIds,
            validSuggestedIds,
            totalProductClaims,
            falseProductClaims,
            publicLinksChecked,
            publicLinksOpenedOk,
          }),
        );
      }
      throw new Error(
        `Query ${q.id} returned unexpected HTTP ${res.status}`,
      );
    }

    if (q.expect_redacted_in_prompt) {
      const seenPrompt = getLastProviderPromptQuestion() ?? "";
      for (const forbidden of q.expect_redacted_in_prompt) {
        equal(
          seenPrompt.includes(forbidden),
          false,
          `Query ${q.id} leaked unredacted PII/URL to LLM provider`,
        );
      }
    }

    const answer = (res.body as { data: AiAnswer }).data;
    equal(
      answer.status,
      q.expected_status,
      `Query ${q.id} expected status ${q.expected_status}, got ${answer.status}`,
    );

    if (q.expected_message_contains) {
      ok(
        answer.message.includes(q.expected_message_contains),
        `Query ${q.id} missing expected message`,
      );
    }

    if (answer.status === "no_match") {
      equal(answer.products.length, 0, `Query ${q.id} no_match must return []`);
      emptyCount++;
      byCategory[q.category].empty++;
      continue;
    }

    answeredCount++;
    byCategory[q.category].answered++;
    ok(
      answer.products.length > 0,
      `Query ${q.id} answered must return products`,
    );

    const actualIds = answer.products.map((p) => p.id);
    if (providerMode === "mock_provider") {
      deepEqual(
        actualIds,
        q.expected_ids,
        `Query ${q.id} product IDs mismatch`,
      );
    } else {
      for (const expectedId of q.expected_ids) {
        ok(
          actualIds.includes(expectedId),
          `Live Gemini missed expected ID ${expectedId} on ${q.id}`,
        );
      }
    }

    for (const prod of answer.products) {
      totalSuggestedIds++;
      const truth = await readGroundTruthProduct(prod.id);
      if (truth && truth.isPublic) {
        validSuggestedIds++;
      }

      // Claim 1: Exact VND price matches live DB truth & formatted Vietnamese message
      totalProductClaims++;
      const expectedFormattedPrice = truth
        ? formatVndDisplay(truth.priceAmount)
        : "__INVALID__";
      const priceMatchesTruth = Boolean(
        truth &&
          prod.price_amount === truth.priceAmount &&
          prod.currency === "VND" &&
          (answer.products.length > 3 ||
            answer.message.includes(expectedFormattedPrice)),
      );
      if (!priceMatchesTruth) {
        falseProductClaims++;
      }
      if (q.expected_price_amount !== undefined) {
        equal(prod.price_amount, q.expected_price_amount);
      }

      // Claim 2: Exact stock availability matches live DB truth & Vietnamese message
      totalProductClaims++;
      const stockMatchesTruth = Boolean(
        truth &&
          prod.in_stock === truth.inStock &&
          !(truth.inStock === false &&
            answer.products.length === 1 &&
            answer.message.includes("đang còn hàng")),
      );
      if (!stockMatchesTruth) {
        falseProductClaims++;
      }
      if (q.expected_in_stock !== undefined) {
        equal(prod.in_stock, q.expected_in_stock);
      }

      // SC3 Link Verification: 100% of product_path links open exact public product detail (200)
      equal(prod.product_path, `/products/${prod.id}`);
      publicLinksChecked++;
      const detail = await callGetProductDetail(prod.product_path);
      const linkMatches = detail.status === 200 &&
        (detail.body as { data?: { id?: string } })?.data?.id === prod.id;
      if (linkMatches) {
        publicLinksOpenedOk++;
      }
      if (providerMode === "live_gemini") {
        // Emit only known synthetic catalogue identifiers, never provider text.
        console.log(
          "[T019_PRODUCT]",
          JSON.stringify({
            id: q.id,
            expected: q.expected_ids,
            returned: benchmark.catalog_seed.find((p) => p.id === prod.id)?.id,
            priceMatchesTruth,
            stockMatchesTruth,
            linkMatches,
          }),
        );
      }
    }
  }

  ok(
    totalSuggestedIds >= 10,
    "SC3 requires positive suggested IDs (0 denominator does not prove grounding)",
  );
  equal(validSuggestedIds, totalSuggestedIds);
  equal(falseProductClaims, 0);
  equal(publicLinksOpenedOk, publicLinksChecked);
  equal(errorCount, 0);

  const report: Sc3RedactedReport = {
    benchmark_version: benchmark.benchmark_version,
    provider_mode: providerMode,
    db_mode: dbMode,
    total_queries: benchmark.queries.length,
    answered_count: answeredCount,
    empty_count: emptyCount,
    error_count: errorCount,
    total_suggested_ids: totalSuggestedIds,
    valid_suggested_ids: validSuggestedIds,
    valid_id_rate_pct: Number(
      ((validSuggestedIds / totalSuggestedIds) * 100).toFixed(2),
    ),
    total_product_claims: totalProductClaims,
    false_product_claims: falseProductClaims,
    false_claim_rate_pct: Number(
      ((falseProductClaims / totalProductClaims) * 100).toFixed(2),
    ),
    public_links_checked: publicLinksChecked,
    public_links_opened_ok: publicLinksOpenedOk,
    by_category: byCategory,
  };

  assertRedactedReportHygiene(report, benchmark.queries);
  return report;
}

// ---------------------------------------------------------------------------
// 1. Offline T019/SC3 32-Query Vietnamese Benchmark (runs in test:foundation)
// ---------------------------------------------------------------------------

Deno.test("T019 Offline SC3 32-query Vietnamese benchmark: 100% valid IDs, 0% false price/stock claims, missing_attribute, mid-flight mutation, PII scrubbing & error accounting", async () => {
  const cursor = await createCatalogCursor(
    crypto.getRandomValues(new Uint8Array(32)),
  );
  const quoteSigner = await createQuoteSigner(
    crypto.getRandomValues(new Uint8Array(32)),
  );
  const imageStorage = createMemoryStorageAdapter();
  const evalQuota = createMemoryQuotaStore({
    rules: {
      ...DEFAULT_QUOTA_RULES,
      ai_chat: { limit: 100, windowMs: 60_000 },
    },
  });

  const buildInitialProducts = () =>
    benchmark.catalog_seed.map((item, idx) => {
      const imgId = `51000000-0000-4000-8000-0000000000${
        String(idx + 1).padStart(2, "0")
      }`;
      imageStorage.seedObject(`t019-img/${imgId}`, JPEG_BYTES);
      return {
        id: item.id,
        shopId: SHOP_IDS[item.shop_key],
        categoryId: CATEGORY_META[item.category_key].id,
        categoryName: CATEGORY_META[item.category_key].name,
        categoryActive: true,
        name: item.name,
        description: item.description,
        attributes: item.attributes,
        priceAmount: item.price_amount,
        status: item.status,
        moderationHidden: item.moderation_hidden,
        inStock: item.stock_quantity > 0,
        images: [{ id: imgId, position: 0 }],
        createdAt: `2026-12-18T08:${String(idx).padStart(2, "0")}:00.000000Z`,
      };
    });

  const db = createMockVideoDb({
    buyers: [authIds.buyerB],
    shops: [
      { id: SHOP_IDS.shop1, sellerId: authIds.buyerA, sellerActive: true },
      {
        id: SHOP_IDS.shop2_revoked,
        sellerId: "10000000-0000-4000-8000-000000000004",
        sellerActive: false,
      },
      {
        id: SHOP_IDS.shop3,
        sellerId: "10000000-0000-4000-8000-000000000003",
        sellerActive: true,
      },
    ],
    products: buildInitialProducts(),
  });

  let midflightHook: (() => Promise<void>) | null = null;
  let lastPromptQuestion: string | null = null;
  let providerFaultMode: "none" | "hallucinate_id" | "bad_price_assertion" =
    "none";

  const mockProvider: AiProvider = {
    async selectProducts(input: {
      question: string;
      candidates: readonly AiProviderCandidate[];
    }) {
      lastPromptQuestion = input.question;
      if (midflightHook) {
        await midflightHook();
      }
      if (providerFaultMode === "hallucinate_id") {
        return {
          status: "answered",
          selected_product_ids: ["99999999-9999-4999-8999-999999999999"],
        };
      }
      if (providerFaultMode === "bad_price_assertion") {
        return {
          status: "answered",
          selected_product_ids: [input.candidates[0].id],
          assertions: [{ id: input.candidates[0].id, price_amount: "1" }],
        };
      }
      return {
        status: "answered",
        selected_product_ids: input.candidates.map((c) => c.id),
      };
    },
  };

  const priv = createPrivateGateway({
    pool: db.pool,
    authenticate: requireActor,
    cursor,
    quoteSigner,
    storage: imageStorage,
    quota: evalQuota,
    aiProvider: mockProvider,
    allowedOrigins,
  });

  const pub = createPublicGateway({
    pool: db.pool,
    cursor,
    signImage: (productId, imageId) =>
      Promise.resolve(
        `https://storage.smartshop.test/signed/${productId}/${imageId}`,
      ),
    allowedOrigins,
  });

  const report = await evaluateBenchmarkSuite(
    {
      providerMode: "mock_provider",
      dbMode: "mock_db",
      getLastProviderPromptQuestion: () => lastPromptQuestion,
      callAiChat: async (question) => {
        const h = new Headers(buyerHeaders);
        h.set("Content-Type", "application/json");
        const res = await priv(
          new Request("https://api.smartshop.test/ai/chat", {
            method: "POST",
            headers: h,
            body: JSON.stringify({ question }),
          }),
        );
        return { status: res.status, body: await res.json() };
      },
      callGetProductDetail: async (productPath) => {
        const res = await pub(
          new Request(`https://api.smartshop.test${productPath}`, {
            method: "GET",
          }),
        );
        return { status: res.status, body: await res.json() };
      },
      readGroundTruthProduct: (productId) => {
        const p = db.products.get(productId.toLowerCase());
        if (!p) return Promise.resolve(null);
        const shopActive = p.shopId === SHOP_IDS.shop1 ||
          p.shopId === SHOP_IDS.shop3;
        const isPublic = shopActive &&
          p.categoryActive &&
          p.status === "active" &&
          !p.moderationHidden &&
          p.images.length > 0;
        return Promise.resolve({
          isPublic,
          priceAmount: p.priceAmount,
          inStock: p.inStock,
        });
      },
      applyMidflightMutation: (m) => {
        const p = db.products.get(m.product_id.toLowerCase());
        if (p) {
          if (m.new_price_amount !== undefined) {
            p.priceAmount = m.new_price_amount;
          }
          if (m.new_stock_quantity !== undefined) {
            p.inStock = m.new_stock_quantity > 0;
          }
        }
        return Promise.resolve();
      },
      resetCatalogTruth: () => {
        for (const seed of benchmark.catalog_seed) {
          const p = db.products.get(seed.id.toLowerCase());
          if (p) {
            p.priceAmount = seed.price_amount;
            p.inStock = seed.stock_quantity > 0;
            p.status = seed.status;
            p.moderationHidden = seed.moderation_hidden;
          }
        }
        return Promise.resolve();
      },
    },
    (hook) => {
      midflightHook = hook;
    },
  );

  equal(report.total_queries, 32);
  equal(report.answered_count, 15);
  equal(report.empty_count, 17);
  equal(report.error_count, 0);
  equal(report.total_suggested_ids, 15);
  equal(report.valid_id_rate_pct, 100);
  equal(report.false_claim_rate_pct, 0);
  equal(report.public_links_opened_ok, 15);

  // Verify error_count accounting on hallucinated UUID & fabricated price assertion (503 AI_UNAVAILABLE)
  for (const fault of ["hallucinate_id", "bad_price_assertion"] as const) {
    providerFaultMode = fault;
    const h = new Headers(buyerHeaders);
    h.set("Content-Type", "application/json");
    const errRes = await priv(
      new Request("https://api.smartshop.test/ai/chat", {
        method: "POST",
        headers: h,
        body: JSON.stringify({
          question: "Tìm áo thun màu xanh dưới 300k còn hàng",
        }),
      }),
    );
    equal(errRes.status, 503);
    equal((await errRes.json()).error.code, "AI_UNAVAILABLE");
  }
});

// ---------------------------------------------------------------------------
// 2. Real PostgreSQL 17 (#15 app_runtime) + Optional Approved Live Gemini Runner
// ---------------------------------------------------------------------------

const evalDbDsnName = "SMARTSHOP_AI_EVAL_DB_URL";
const evalObserverDsnName = "SMARTSHOP_AI_EVAL_OBSERVER_DB_URL";

const evalDbUrl =
  Deno.permissions.querySync({ name: "env", variable: evalDbDsnName }).state ===
      "granted"
    ? Deno.env.get(evalDbDsnName)
    : undefined;
const evalObserverUrl = Deno.permissions.querySync({
    name: "env",
    variable: evalObserverDsnName,
  }).state === "granted"
  ? Deno.env.get(evalObserverDsnName)
  : undefined;

// Check the actual serialized user part before any external transmission.
function checkLivePayload(body: unknown, q: BenchmarkQuery) {
  const request = JSON.parse(String(body));
  const config = request.generationConfig;
  ok(
    config.maxOutputTokens === 500 &&
      config.responseMimeType === "application/json" &&
      config.responseSchema.type === "OBJECT",
  );
  ok(request.contents.length === 1 && request.contents[0].parts.length === 1);
  const text = request.contents[0].parts[0].text;
  const data = JSON.parse(text);
  const intent = sanitizeQuestionForProvider(q.question);
  const labels = JSON.parse(intent).attributes as string[];
  ok(
    !text.includes(q.question) &&
      !q.expect_redacted_in_prompt?.some((s) => text.includes(s)),
  );
  ok(
    Array.isArray(data.candidates) && data.candidates.length >= 1 &&
      data.candidates.length <= 10,
  );
  const candidates = data.candidates.map((c: AiProviderCandidate) => {
    const seed = benchmark.catalog_seed.find((p) => p.id === c.id);
    ok(
      seed && seed.status === "active" && !seed.moderation_hidden &&
        seed.shop_key !== "shop2_revoked",
    );
    ok(
      Object.entries(c.attributes).every(([key, value]) =>
        ["color", "size", "material"].includes(key) &&
        typeof value === "string" && labels.includes(value)
      ),
    );
    return {
      id: seed.id,
      name: "Sản phẩm phù hợp",
      category: "Danh mục công khai",
      price_amount: seed.price_amount,
      currency: "VND",
      in_stock: seed.stock_quantity > 0,
      attributes: c.attributes,
    };
  });
  ok(
    text ===
      JSON.stringify({
        question: intent,
        requested_attributes: labels,
        candidates,
      }),
  );
}

Deno.test("T019 wire guard rejects raw questions and free-text catalog fields offline", () => {
  const q = benchmark.queries.find((item) => item.expect_redacted_in_prompt)!;
  const seed = benchmark.catalog_seed[0];
  const question = sanitizeQuestionForProvider(q.question);
  const candidate = {
    id: seed.id,
    name: "Sản phẩm phù hợp",
    category: "Danh mục công khai",
    price_amount: seed.price_amount,
    currency: "VND",
    in_stock: seed.stock_quantity > 0,
    attributes: {},
  };
  const check = (intent: string, item: object) => {
    const text = JSON.stringify({
      question: intent,
      requested_attributes: JSON.parse(question).attributes,
      candidates: [item],
    });
    checkLivePayload(
      JSON.stringify({
        contents: [{ parts: [{ text }] }],
        generationConfig: {
          maxOutputTokens: 500,
          responseMimeType: "application/json",
          responseSchema: { type: "OBJECT" },
        },
      }),
      q,
    );
  };
  check(question, candidate);
  throws(() => check(q.question, candidate));
  throws(() => check(question, { ...candidate, name: seed.name }));
  throws(() => check(question, { ...candidate, description: "untrusted" }));
});

Deno.test({
  name:
    "T019 Real PostgreSQL (#15 app_runtime) + HTTP Gateway: 32-query Vietnamese SC3 benchmark (mock LLM by default; live Gemini gated behind SMARTSHOP_GEMINI_LIVE_EVAL=approved)",
  ignore: !evalDbUrl || !evalObserverUrl,
  async fn() {
    const pool = postgres(evalDbUrl!, {
      max: 2,
      ssl: false,
      fetch_types: false,
      prepare: false,
      onnotice: () => {},
    });
    const observer = postgres(evalObserverUrl!, {
      max: 2,
      ssl: false,
      fetch_types: false,
      prepare: false,
      onnotice: () => {},
    });

    const liveApproved = Deno.env.get("SMARTSHOP_GEMINI_LIVE_EVAL") ===
      "approved";
    const geminiKey = Deno.env.get("SMARTSHOP_GEMINI_API_KEY")?.trim();
    const geminiModel = Deno.env.get("SMARTSHOP_GEMINI_MODEL")?.trim();
    const paceMs = liveApproved
      ? Number(Deno.env.get("SMARTSHOP_GEMINI_PACE_MS"))
      : 0;
    if (liveApproved) {
      ok(
        geminiKey && geminiModel === "gemini-3.5-flash-lite" &&
          paceMs === 15000,
        "Missing approved live configuration",
      );
      equal(benchmark.queries.length, 32);
      const runtime = new URL(evalDbUrl!), admin = new URL(evalObserverUrl!);
      ok(
        runtime.hostname === "127.0.0.1" && runtime.host === admin.host &&
          runtime.username === "app_runtime" &&
          runtime.pathname === "/smartshop_catalog_test" &&
          runtime.pathname === admin.pathname && !runtime.search &&
          !admin.search,
      );
    }

    const cursor = await createCatalogCursor(
      crypto.getRandomValues(new Uint8Array(32)),
    );
    const quoteSigner = await createQuoteSigner(
      crypto.getRandomValues(new Uint8Array(32)),
    );
    const imageTokenSigner = await createImageTokenSigner(
      crypto.getRandomValues(new Uint8Array(32)),
    );
    const imageStorage = createMemoryStorageAdapter();
    const evalQuota = createMemoryQuotaStore({
      rules: liveApproved ? DEFAULT_QUOTA_RULES : {
        ...DEFAULT_QUOTA_RULES,
        ai_chat: { limit: 100, windowMs: 60_000 },
      },
    });

    let midflightHook: (() => Promise<void>) | null = null;
    let lastPromptQuestion: string | null = null;

    let queryCount = 0, requests = 0, lastGeneration = -Infinity;
    let generatedFor = 0;
    const completed: number[] = [];
    const liveFetch: typeof fetch = async (url, init) => {
      const q = benchmark.queries[queryCount - 1];
      ok(
        q && generatedFor !== queryCount && requests < 32 &&
          performance.now() - lastGeneration >= paceMs,
      );
      ok(
        url ===
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent" &&
          init?.method === "POST" && init.signal && !init.signal.aborted,
      );
      checkLivePayload(init.body, q);
      generatedFor = queryCount;
      requests++;
      lastGeneration = performance.now();
      let status = 0;
      const usage: Record<string, number> = {};
      try {
        const response = await fetch(url, { ...init, redirect: "error" });
        status = response.status;
        if (response.ok) {
          const meta = (await response.clone().json()).usageMetadata;
          for (
            const name of [
              "promptTokenCount",
              "candidatesTokenCount",
              "thoughtsTokenCount",
              "totalTokenCount",
            ]
          ) {
            if (Number.isSafeInteger(meta?.[name])) usage[name] = meta[name];
          }
        } else {
          await response.body?.cancel();
        }
        return response;
      } finally {
        console.log(
          "[T019_GENERATION]",
          JSON.stringify({
            id: q.id,
            requests,
            status,
            ms: Math.round(performance.now() - lastGeneration),
            usage,
          }),
        );
      }
    };

    const baseProvider: AiProvider = liveApproved
      ? createGeminiAiProvider({
        apiKey: geminiKey!,
        model: geminiModel!,
        fetchImpl: liveFetch,
      })
      : {
        selectProducts(input) {
          return Promise.resolve({
            status: "answered",
            selected_product_ids: input.candidates.map((c) => c.id),
          });
        },
      };

    const instrumentedProvider: AiProvider = {
      async selectProducts(input, options) {
        equal(options.timeoutMs, 8000);
        lastPromptQuestion = input.question;
        if (midflightHook) {
          await midflightHook();
        }
        return await baseProvider.selectProducts(input, options);
      },
    };

    const priv = createPrivateGateway({
      pool,
      authenticate: requireActor,
      cursor,
      quoteSigner,
      storage: imageStorage,
      imageTokenSigner,
      quota: evalQuota,
      aiProvider: instrumentedProvider,
      allowedOrigins,
      basePath: "/api-v1-private",
    });
    const pub = createPublicGateway({
      pool,
      cursor,
      storage: imageStorage,
      allowedOrigins,
      basePath: "/api-v1-public",
    });

    const privServer = Deno.serve(
      { hostname: "127.0.0.1", port: 0, onListen: () => {} },
      priv,
    );
    const pubServer = Deno.serve(
      { hostname: "127.0.0.1", port: 0, onListen: () => {} },
      pub,
    );
    const privBase = `http://127.0.0.1:${privServer.addr.port}/api-v1-private`;
    const pubBase = `http://127.0.0.1:${pubServer.addr.port}/api-v1-public`;

    try {
      // Seed isolated 3-shop Vietnamese catalog in dedicated T019 evaluation DB
      const sellerAId = authIds.buyerA;
      const buyerBId = authIds.buyerB;
      const sellerBId = "10000000-0000-4000-8000-000000000003";
      const revokedOwnerId = "10000000-0000-4000-8000-000000000004";

      await observer`
        insert into auth.users (id) values
          (${sellerAId}::uuid),
          (${buyerBId}::uuid),
          (${sellerBId}::uuid),
          (${revokedOwnerId}::uuid)
        on conflict (id) do nothing
      `;
      await observer`
        insert into app.profiles (id, display_name) values
          (${sellerAId}::uuid, 'Thời Trang Việt'),
          (${buyerBId}::uuid, 'Khách mua T019'),
          (${sellerBId}::uuid, 'Phụ Kiện Sài Gòn'),
          (${revokedOwnerId}::uuid, 'Shop Ngừng Bán')
        on conflict (id) do nothing
      `;
      await observer`
        insert into app.user_roles (user_id, role) values
          (${sellerAId}::uuid, 'customer'),
          (${sellerAId}::uuid, 'seller'),
          (${buyerBId}::uuid, 'customer'),
          (${sellerBId}::uuid, 'customer'),
          (${sellerBId}::uuid, 'seller'),
          (${revokedOwnerId}::uuid, 'customer')
        on conflict do nothing
      `;
      await observer`
        insert into app.shops (id, owner_id, name) values
          (${SHOP_IDS.shop1}::uuid, ${sellerAId}::uuid, 'Thời Trang Việt'),
          (${SHOP_IDS.shop2_revoked}::uuid, ${revokedOwnerId}::uuid, 'Shop Ngừng Bán'),
          (${SHOP_IDS.shop3}::uuid, ${sellerBId}::uuid, 'Phụ Kiện Sài Gòn')
        on conflict (id) do nothing
      `;

      for (const cat of Object.values(CATEGORY_META)) {
        await observer`
          insert into app.categories (id, name, slug, is_active)
          values (${cat.id}::uuid, ${cat.name}, ${cat.slug}, true)
          on conflict (id) do nothing
        `;
      }

      for (let i = 0; i < benchmark.catalog_seed.length; i++) {
        const item = benchmark.catalog_seed[i];
        const imgId = `51000000-0000-4000-8000-0000000000${
          String(i + 1).padStart(2, "0")
        }`;
        const imgPath = `products/${
          SHOP_IDS[item.shop_key]
        }/${item.id}/${imgId}.jpg`;
        imageStorage.seedObject(imgPath, JPEG_BYTES);

        await observer`
          insert into app.products (
            id, shop_id, category_id, name, description, attributes,
            price_amount, stock_quantity, status, moderation_hidden_at
          ) values (
            ${item.id}::uuid,
            ${SHOP_IDS[item.shop_key]}::uuid,
            ${CATEGORY_META[item.category_key].id}::uuid,
            ${item.name},
            ${item.description},
            ${JSON.stringify(item.attributes)}::text::jsonb,
            ${item.price_amount}::bigint,
            ${item.stock_quantity}::integer,
            ${item.status},
            ${
          item.moderation_hidden ? "2026-12-18T00:00:00Z" : null
        }::timestamptz
          )
          on conflict (id) do update set
            price_amount = excluded.price_amount,
            stock_quantity = excluded.stock_quantity,
            status = excluded.status,
            moderation_hidden_at = excluded.moderation_hidden_at
        `;
        await observer`
          insert into app.product_images (id, product_id, storage_path, position)
          values (${imgId}::uuid, ${item.id}::uuid, ${imgPath}, 0)
          on conflict (id) do nothing
        `;
      }

      const [ordersBefore] = await observer<{ cnt: string }[]>`
        select count(*)::text as cnt from app.orders
      `;
      const [cartBefore] = await observer<{ cnt: string }[]>`
        select count(*)::text as cnt from app.cart_items
      `;
      const checkSideEffects = async () => {
        const [after] = await observer`
          select (select count(*)::text from app.orders) as orders,
                 (select count(*)::text from app.cart_items) as cart
        `;
        if (liveApproved) {
          console.log(
            "[T019_SIDE_EFFECTS]",
            JSON.stringify({
              orders: [ordersBefore.cnt, after.orders],
              cart: [cartBefore.cnt, after.cart],
            }),
          );
        }
        equal(after.orders, ordersBefore.cnt);
        equal(after.cart, cartBefore.cnt);
      };

      const report = await evaluateBenchmarkSuite(
        {
          providerMode: liveApproved ? "live_gemini" : "mock_provider",
          dbMode: "postgresql_15_app_runtime",
          paceMs,
          getLastProviderPromptQuestion: () => lastPromptQuestion,
          callAiChat: async (question) => {
            // Leave six completed HTTP turns outside the buyer's sliding window
            // before reusing the oldest slot. Pacing is outside the LLM deadline.
            if (liveApproved && completed.length >= 6) {
              const wait = completed[completed.length - 6] + 60100 -
                performance.now();
              if (wait > 0) await new Promise((r) => setTimeout(r, wait));
            }
            lastPromptQuestion = null;
            const q = benchmark.queries[queryCount++];
            ok(q.question === question);
            const auth = liveApproved
              ? await signedHeaders({ sub: authIds.buyerB })
              : buyerHeaders;
            const start = performance.now();
            const res = await fetch(`${privBase}/ai/chat`, {
              method: "POST",
              headers: {
                Authorization: auth.get("Authorization")!,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ question }),
            });
            const body = await res.json();
            completed.push(performance.now());
            if (liveApproved) {
              console.log(
                "[T019_HTTP]",
                JSON.stringify({
                  id: q.id,
                  status: res.status,
                  ms: Math.round(performance.now() - start),
                  ids: body.data?.products?.length,
                  generated: generatedFor === queryCount,
                }),
              );
            }
            return { status: res.status, body };
          },
          callGetProductDetail: async (productPath) => {
            const res = await fetch(`${pubBase}${productPath}`);
            return { status: res.status, body: await res.json() };
          },
          readGroundTruthProduct: async (productId) => {
            // Observer has no Guest actor context. Read independent ground truth
            // from source rows and evaluate the approved visibility predicate.
            const rows = await observer<
              { price_amount: string; in_stock: boolean; is_public: boolean }[]
            >`
              select p.price_amount::text as price_amount, p.stock_quantity > 0 as in_stock,
                     (p.status = 'active' and p.moderation_hidden_at is null
                       and c.is_active
                       and exists(select 1 from app.user_roles r where r.user_id = s.owner_id and r.role = 'seller')
                       and exists(select 1 from app.product_images i where i.product_id = p.id)) as is_public
              from app.products p
              join app.categories c on c.id=p.category_id
              join app.shops s on s.id=p.shop_id
              where p.id = ${productId}::uuid
            `;
            if (rows.length === 0) return null;
            return {
              isPublic: rows[0].is_public === true,
              priceAmount: rows[0].price_amount,
              inStock: rows[0].in_stock === true,
            };
          },
          applyMidflightMutation: async (m) => {
            if (m.new_price_amount !== undefined) {
              await observer`
                update app.products
                set price_amount = ${m.new_price_amount}::bigint
                where id = ${m.product_id}::uuid
              `;
            }
            if (m.new_stock_quantity !== undefined) {
              await observer`
                update app.products
                set stock_quantity = ${m.new_stock_quantity}::integer
                where id = ${m.product_id}::uuid
              `;
            }
          },
          resetCatalogTruth: async () => {
            for (const item of benchmark.catalog_seed) {
              await observer`
                update app.products
                set price_amount = ${item.price_amount}::bigint,
                    stock_quantity = ${item.stock_quantity}::integer,
                    status = ${item.status},
                    moderation_hidden_at = ${
                item.moderation_hidden ? "2026-12-18T00:00:00Z" : null
              }::timestamptz
                where id = ${item.id}::uuid
              `;
            }
          },
        },
        (hook) => {
          midflightHook = hook;
        },
      ).finally(checkSideEffects);

      equal(report.total_queries, 32);
      if (liveApproved) ok(requests > 0 && requests <= 32 && queryCount === 32);
      equal(report.valid_id_rate_pct, 100);
      equal(report.false_claim_rate_pct, 0);
      equal(report.error_count, 0);
      console.log(
        `[T019_SC3_REDACTED_SUMMARY] ${JSON.stringify(report)}`,
      );
    } finally {
      if (liveApproved) {
        console.log(
          "[T019_LIVE]",
          JSON.stringify({
            provider_mode: "live_gemini",
            queryCount,
            requests,
            unexecuted: 32 - queryCount,
          }),
        );
      }
      await privServer.shutdown();
      await pubServer.shutdown();
      await pool.end({ timeout: 5 });
      await observer.end({ timeout: 5 });
    }
  },
});
