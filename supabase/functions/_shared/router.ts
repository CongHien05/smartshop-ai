import {
  type Actor,
  assertTrustedActor,
  AuthenticationError,
  guestActor,
} from "./auth.ts";
import {
  ApiError,
  errorResponse,
  type FieldCheck,
  type Fields,
  isObject,
  type JsonObject,
  matchesFields,
  parseBody,
  responseHeaders,
  successResponse,
} from "./http.ts";

type Access = "PUB" | "U" | "C" | "S" | "A";
type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
type RouteSpec = {
  access: Access;
  status: 200 | 201 | 204;
  page?: true;
  query?: Fields;
  body?: {
    required: Fields;
    optional?: Fields;
    validate?: (body: JsonObject) => void;
  };
  idempotency?: true;
};

const uuid: FieldCheck = (value) =>
  typeof value === "string" &&
  /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const string: FieldCheck = (value) => typeof value === "string";
const text: FieldCheck = (value) =>
  typeof value === "string" && value.trim().length > 0;
const boolean: FieldCheck = (value) => typeof value === "boolean";
const nullableText: FieldCheck = (value) =>
  value === null || typeof value === "string";
const quantity: FieldCheck = (value) =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 &&
  value <= 2147483647;
const significantDigits = (value: string) => value.replace(/^0+/, "") || "0";
const amount: FieldCheck = (value) => {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return false;
  const digits = significantDigits(value);
  return digits.length <= 19 && BigInt(digits) <= 9223372036854775807n;
};
const oneOf = (...values: string[]): FieldCheck => (value) =>
  typeof value === "string" && values.includes(value);
const uuidList: FieldCheck = (value) =>
  Array.isArray(value) && value.every(uuid);
const uniqueIds = (ids: string[]) =>
  new Set(ids.map((id) => id.toLowerCase())).size === ids.length;

const productStatus = oneOf("draft", "active", "hidden");
const orderStatus = oneOf(
  "pending",
  "confirmed",
  "shipping",
  "delivered",
  "cancelled",
);
const applicationStatus = oneOf("pending", "approved", "rejected");
const product = { name: text, category_id: uuid, price_amount: amount };
const productOptional = { description: nullableText, attributes: isObject };
const address = {
  recipient_name: text,
  recipient_phone: (value: unknown) =>
    typeof value === "string" && /^\+?[\d ().-]+$/.test(value) &&
    /\d/.test(value),
  address_text: text,
};
const upload = {
  content_type: (value: unknown) =>
    typeof value === "string" && /^[\w!#$&^.+-]+\/[\w!#$&^.+-]+$/.test(value),
  size_bytes: (value: unknown) =>
    typeof value === "number" && Number.isSafeInteger(value) && value > 0,
};
const quote = {
  cart_item_ids: uuidList,
  address_id: uuid,
  payment_method: oneOf("demo_cod", "demo_paid"),
};

function validateCartSelection(body: JsonObject) {
  const ids = body.cart_item_ids as string[];
  if (!ids.length || !uniqueIds(ids)) {
    throw new ApiError("CART_SELECTION_INVALID");
  }
}

function validImages(value: unknown): boolean {
  if (!Array.isArray(value)) return false;
  const positions = new Set<number>();
  for (const entry of value) {
    if (
      !matchesFields(entry, { position: quantity }, {
        image_id: uuid,
        image_token: text,
      })
    ) return false;
    if (
      Object.hasOwn(entry, "image_id") === Object.hasOwn(entry, "image_token")
    ) return false;
    positions.add(entry.position as number);
  }
  return positions.size === value.length;
}

const managementPage = {
  access: "A",
  status: 200,
  page: true,
  query: {
    q: (value: unknown) => typeof value === "string" && value.length <= 120,
    status: (value: unknown) =>
      typeof value === "string" && /^[a-z_]{1,32}$/.test(value),
    role: oneOf("customer", "seller", "admin"),
  },
} as const;

const registry = {
  "GET /recommendations": {
    access: "C",
    status: 200,
    query: {
      limit: (value) =>
        typeof value === "string" && /^(?:[1-9]|10)$/.test(value),
      context_product_id: uuid,
    },
  },
  "GET /me": { access: "U", status: 200 },
  "PATCH /me": {
    access: "U",
    status: 200,
    body: { required: { display_name: text } },
  },
  "GET /seller-applications": { access: "C", status: 200 },
  "POST /seller-applications": { access: "C", status: 201 },
  "GET /shops/{id}": { access: "PUB", status: 200, page: true },
  "GET /categories": { access: "PUB", status: 200, page: true },
  "GET /products": {
    access: "PUB",
    status: 200,
    page: true,
    query: {
      q: string,
      category_id: uuid,
      min_price: amount,
      max_price: amount,
    },
  },
  "GET /products/{id}": { access: "PUB", status: 200 },
  "GET /products/{id}/reviews": { access: "PUB", status: 200, page: true },
  "POST /products/{id}/reviews": {
    access: "C",
    status: 201,
    body: {
      required: {
        order_id: uuid,
        stars: (value) =>
          typeof value === "number" && Number.isInteger(value) && value >= 1 &&
          value <= 5,
        body: (value) =>
          typeof value === "string" && value.isWellFormed() &&
          !value.includes("\0"),
      },
    },
  },
  "GET /seller/products": {
    access: "S",
    status: 200,
    page: true,
    query: { status: productStatus },
  },
  "POST /seller/products": {
    access: "S",
    status: 201,
    body: { required: product, optional: productOptional },
  },
  "POST /seller/products/{id}/image-upload-session": {
    access: "S",
    status: 201,
    body: { required: upload },
  },
  "PATCH /seller/products/{id}": {
    access: "S",
    status: 200,
    body: {
      required: {},
      optional: {
        ...product,
        ...productOptional,
        status: productStatus,
        stock_quantity: quantity,
        expected_stock_quantity: quantity,
        images: validImages,
      },
      validate: (body) => {
        if (
          Object.hasOwn(body, "stock_quantity") !==
            Object.hasOwn(body, "expected_stock_quantity")
        ) {
          throw new ApiError("VALIDATION_ERROR");
        }
      },
    },
  },
  "GET /cart": { access: "C", status: 200 },
  "PUT /cart": {
    access: "C",
    status: 200,
    body: { required: { product_id: uuid, quantity } },
  },
  "GET /addresses": { access: "C", status: 200, page: true },
  "POST /addresses": { access: "C", status: 201, body: { required: address } },
  "PATCH /addresses/{id}": {
    access: "C",
    status: 200,
    body: { required: {}, optional: address },
  },
  "POST /checkout/quote": {
    access: "C",
    status: 200,
    body: { required: quote, validate: validateCartSelection },
  },
  "POST /checkout": {
    access: "C",
    status: 200,
    idempotency: true,
    body: {
      required: { ...quote, quote_token: text },
      validate: validateCartSelection,
    },
  },
  "GET /orders": {
    access: "C",
    status: 200,
    page: true,
    query: { status: orderStatus },
  },
  "GET /orders/{id}": { access: "C", status: 200 },
  "PATCH /orders/{id}/cancel": { access: "C", status: 200 },
  "GET /seller/orders": {
    access: "S",
    status: 200,
    page: true,
    query: { status: orderStatus },
  },
  "GET /seller/orders/{id}": { access: "S", status: 200 },
  "PATCH /seller/orders/{id}": {
    access: "S",
    status: 200,
    body: { required: { status: oneOf("confirmed", "shipping", "delivered") } },
  },
  "POST /seller/videos/upload-session": {
    access: "S",
    status: 201,
    body: { required: upload },
  },
  "POST /seller/videos": {
    access: "S",
    status: 200,
    body: { required: { video_id: uuid } },
  },
  "GET /seller/videos": { access: "S", status: 200, page: true },
  "PATCH /seller/videos/{id}": {
    access: "S",
    status: 200,
    body: {
      required: {},
      optional: {
        caption: nullableText,
        product_ids: uuidList,
        is_public: boolean,
      },
      validate: (body) => {
        if (Array.isArray(body.product_ids) && !uniqueIds(body.product_ids)) {
          throw new ApiError("PRODUCT_LINK_INVALID");
        }
      },
    },
  },
  "DELETE /seller/videos/{id}": { access: "S", status: 204 },
  "GET /videos/feed": { access: "PUB", status: 200, page: true },
  "GET /videos/{id}/playback": { access: "PUB", status: 200 },
  "GET /videos/{id}/products": { access: "PUB", status: 200, page: true },
  "POST /ai/chat": {
    access: "C",
    status: 200,
    body: { required: { question: text } },
  },
  "GET /admin/seller-applications": {
    access: "A",
    status: 200,
    page: true,
    query: { status: applicationStatus },
  },
  "PATCH /admin/seller-applications/{id}": {
    access: "A",
    status: 200,
    body: { required: { decision: oneOf("approved", "rejected") } },
  },
  "GET /admin/users": { access: "A", status: 200, page: true },
  "GET /admin/dashboard": { access: "A", status: 200 },
  "POST /admin/categories": {
    access: "A",
    status: 201,
    body: {
      required: {
        name: (value) =>
          typeof value === "string" && text(value) &&
          value.trim().length <= 100,
        slug: (value) =>
          typeof value === "string" && value.length <= 100 &&
          /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value),
      },
    },
  },
  "GET /seller/analytics": { access: "S", status: 200 },
  "GET /admin/management/users": managementPage,
  "GET /admin/management/shops": managementPage,
  "GET /admin/management/applications": managementPage,
  "GET /admin/management/orders": managementPage,
  "GET /admin/management/products": managementPage,
  "GET /admin/management/videos": managementPage,
  "GET /admin/management/reviews": managementPage,
  "GET /admin/management/audit": managementPage,
  "GET /admin/management/orders/{id}": { access: "A", status: 200 },
  "PATCH /admin/management/users/{id}/suspension": {
    access: "A",
    status: 200,
    body: { required: { suspended: boolean } },
  },
  "PATCH /admin/content/{id}/visibility": {
    access: "A",
    status: 200,
    body: {
      required: {
        resource_type: oneOf("product", "video"),
        visible: (value) => value === false,
      },
    },
  },
  "GET /admin/reviews": {
    access: "A",
    status: 200,
    page: true,
    query: { visibility: oneOf("visible", "hidden", "all") },
  },
  "PATCH /admin/reviews/{id}/visibility": {
    access: "A",
    status: 200,
    body: { required: { visible: (value) => value === false } },
  },
  "GET /admin/orders": {
    access: "A",
    status: 200,
    page: true,
    query: { status: orderStatus, shop_id: uuid },
  },
} satisfies Record<`${Method} /${string}`, RouteSpec>;

export type RouteKey = keyof typeof registry;
type RouteInfo = Readonly<{
  key: RouteKey;
  method: string;
  path: string;
  access: Access;
  status: RouteSpec["status"];
}>;

export const apiV1Routes: readonly RouteInfo[] = Object.freeze(
  (Object.keys(registry) as RouteKey[]).map((key) => {
    const [method, path] = key.split(" ");
    return Object.freeze({
      key,
      method,
      path,
      access: registry[key].access,
      status: registry[key].status,
    });
  }),
);

const matchers = apiV1Routes.map((route) => ({
  ...route,
  pattern: new RegExp(`^${route.path.replace("{id}", "([^/]+)")}$`),
  spec: registry[route.key] as RouteSpec,
}));

type Query = Readonly<
  Record<string, string | number> & { limit?: number; cursor?: string }
>;

function parseQuery(params: URLSearchParams, route: RouteSpec): Query {
  const query: Record<string, string | number> = Object.create(null);
  const fields = route.query ?? {};
  for (const [name, value] of params) {
    if (Object.hasOwn(query, name)) throw new ApiError("VALIDATION_ERROR");
    if (route.page && name === "limit") {
      if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 50) {
        throw new ApiError("VALIDATION_ERROR");
      }
      query.limit = Number(value);
    } else if (route.page && name === "cursor" && text(value)) {
      query.cursor = value;
    } else {
      if (!Object.hasOwn(fields, name) || !fields[name](value)) {
        throw new ApiError("VALIDATION_ERROR");
      }
      query[name] = name === "limit" ? Number(value) : value;
    }
  }
  if (route.page) query.limit ??= 20;
  if (
    typeof query.min_price === "string" &&
    typeof query.max_price === "string" &&
    BigInt(significantDigits(query.min_price)) >
      BigInt(significantDigits(query.max_price))
  ) {
    throw new ApiError("VALIDATION_ERROR");
  }
  return query;
}

export type HandlerInput = Readonly<{
  actor: Actor;
  id?: string;
  query: Query;
  body?: JsonObject;
  idempotencyKey?: string;
  requestId: string;
}>;
type HandlerResult = { data: unknown } | {
  processing: true;
  retryAfter: number;
} | void;
type Handler = (input: HandlerInput) => HandlerResult | Promise<HandlerResult>;
type BusinessAccess = Exclude<Access, "PUB" | "U">;

type RouterOptions =
  & {
    allowedOrigins: readonly string[];
    maxBodyBytes: number;
    basePath?: string;
    handlers?: Partial<Record<RouteKey, Handler>>;
  }
  & ({ surface: "public" } | {
    surface: "private";
    authenticate: (headers: Headers) => Promise<Actor>;
    isActive?: (actor: Actor) => Promise<boolean>;
    authorize?: (actor: Actor, access: BusinessAccess) => Promise<boolean>;
  });

const corsHeaders = [
  "apikey",
  "authorization",
  "content-type",
  "idempotency-key",
  "x-client-info",
];

function readId(segment: string): string {
  let id: string;
  try {
    id = decodeURIComponent(segment);
  } catch {
    throw new ApiError("VALIDATION_ERROR");
  }
  if (!uuid(id)) throw new ApiError("VALIDATION_ERROR");
  return id.toLowerCase();
}

export function createRouter(
  options: RouterOptions,
): (request: Request) => Promise<Response> {
  const { surface, maxBodyBytes, basePath = "" } = options;
  if (
    !Number.isSafeInteger(maxBodyBytes) || maxBodyBytes < 1 ||
    (basePath !== "" && !/^\/(?:[a-z0-9-]+\/)*[a-z0-9-]+$/.test(basePath))
  ) {
    throw new Error("Invalid API router configuration.");
  }
  const origins = new Set(options.allowedOrigins);
  for (const origin of origins) {
    let url: URL;
    try {
      url = new URL(origin);
    } catch {
      throw new Error("Invalid API CORS origin.");
    }
    if (
      url.origin !== origin ||
      (url.protocol !== "https:" && url.protocol !== "http:")
    ) {
      throw new Error("Invalid API CORS origin.");
    }
  }
  const handlers = { ...options.handlers };
  const routes = matchers.filter(({ access }) =>
    (access === "PUB") === (surface === "public")
  );

  return async function routeRequest(request) {
    const origin = request.headers.get("Origin");
    const allowed = origin !== null && origins.has(origin);
    const headers = responseHeaders(allowed ? origin : undefined);
    try {
      if (origin !== null && !allowed) throw new ApiError("FORBIDDEN");

      const { pathname, searchParams } = new URL(request.url);
      if (basePath && !pathname.startsWith(`${basePath}/`)) {
        throw new ApiError("NOT_FOUND");
      }
      const path = pathname.slice(basePath.length);
      const preflight = allowed && request.method === "OPTIONS";
      const method = preflight
        ? request.headers.get("Access-Control-Request-Method")
        : request.method;
      const route = routes.find(({ method: candidate, pattern }) =>
        candidate === method && pattern.test(path)
      );
      if (!route) throw new ApiError("NOT_FOUND");

      if (preflight) {
        const requested = request.headers.get("Access-Control-Request-Headers");
        if (
          requested &&
          !requested.split(",").every((name) =>
            corsHeaders.includes(name.trim().toLowerCase())
          )
        ) {
          throw new ApiError("FORBIDDEN");
        }
        headers.append(
          "Vary",
          "Access-Control-Request-Method, Access-Control-Request-Headers",
        );
        headers.set("Access-Control-Allow-Methods", route.method);
        headers.set("Access-Control-Allow-Headers", corsHeaders.join(", "));
        return successResponse(headers, 204, undefined);
      }

      let actor = guestActor;
      if (options.surface === "private") {
        actor = await options.authenticate(request.headers);
        assertTrustedActor(actor);
        if (actor.kind !== "authenticated") throw new AuthenticationError();
        if (options.isActive && !await options.isActive(actor)) {
          throw new ApiError("FORBIDDEN");
        }
      }
      const handle = handlers[route.key];
      if (handle && route.access !== "PUB" && route.access !== "U") {
        if (
          options.surface !== "private" ||
          await options.authorize?.(actor, route.access) !== true
        ) {
          throw new ApiError("FORBIDDEN");
        }
      }
      const segment = route.pattern.exec(path)?.[1];
      const id = segment === undefined ? undefined : readId(segment);
      const query = parseQuery(searchParams, route.spec);
      let idempotencyKey: string | undefined;
      if (route.spec.idempotency) {
        const key = request.headers.get("Idempotency-Key");
        if (!key || !uuid(key)) throw new ApiError("IDEMPOTENCY_KEY_INVALID");
        idempotencyKey = key.toLowerCase();
      }
      const body = await parseBody(request, maxBodyBytes, route.spec.body);
      if (body) route.spec.body?.validate?.(body);

      if (!handle) throw new ApiError("SERVICE_UNAVAILABLE");
      const result = await handle({
        actor,
        id,
        query,
        body,
        idempotencyKey,
        requestId: headers.get("X-Request-Id")!,
      });
      if (route.status === 204 && result === undefined) {
        return successResponse(headers, 204, undefined);
      }
      if (route.spec.idempotency && result && "processing" in result) {
        return successResponse(
          headers,
          202,
          { state: "processing" },
          result.retryAfter,
        );
      }
      if (route.status === 204 || !result || !("data" in result)) {
        throw new ApiError("INTERNAL_ERROR");
      }
      return successResponse(headers, route.status, result.data);
    } catch (error) {
      return errorResponse(
        headers,
        error instanceof AuthenticationError
          ? new ApiError("UNAUTHENTICATED")
          : error,
      );
    }
  };
}
