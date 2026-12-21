import type { Actor } from "./auth.ts";
import type { createCatalogCursor } from "./catalog_cursor.ts";
import {
  DatabaseTransactionError,
  type TransactionQuery,
  withActorTransaction,
} from "./db.ts";
import { ApiError } from "./http.ts";
import type { HandlerInput } from "./router.ts";
import { StorageUnavailableError } from "./storage.ts";
import { enforceQuota, type QuotaStore } from "./video_quota.ts";
import {
  isAllowedVideoMime,
  MAX_VIDEO_BYTES,
  parseDeclaredSizeFromVideoPath,
  verifyMp4Video,
  type VideoStorageAdapter,
} from "./video_storage.ts";

export type VideoUploadStatus = "pending" | "ready" | "rejected";

export type SellerVideo = {
  id: string;
  caption: string | null;
  upload_status: VideoUploadStatus;
  is_public: boolean;
  moderation_hidden: boolean;
  product_ids: string[];
  duration_ms: number | null;
};

type OpenUploadResult = {
  video_id: string;
  storage_path: string;
  expires_at: string;
};

type ReadUploadResult = {
  video: SellerVideo;
  storage_path: string;
  expires_at: string;
};

type SellerVideoListRow = {
  item: SellerVideo;
  at: string;
};

type Cursor = Awaited<ReturnType<typeof createCatalogCursor>>;

export function mapVideoSqlError(
  error: DatabaseTransactionError,
): ApiError | undefined {
  switch (error.sqlState) {
    case "P0V01":
      return new ApiError("FORBIDDEN");
    case "P0V02":
      return new ApiError("NOT_FOUND");
    case "P0V03":
      return new ApiError("PRODUCT_LINK_INVALID");
    case "P0V04":
      return new ApiError("VIDEO_NOT_READY");
    case "P0V05":
      return new ApiError("UPLOAD_EXPIRED");
    case "P0V06":
      return new ApiError("MEDIA_INVALID");
    case "P0V07":
      return new ApiError("VALIDATION_ERROR");
    case "42501":
    case "42883":
    case "55P03":
    case "57014":
    case "40001":
    case "40P01":
      return new ApiError("SERVICE_UNAVAILABLE");
    default:
      return undefined;
  }
}

export function assertSafeHttpsUrl(raw: string): string {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new ApiError("MEDIA_UNAVAILABLE");
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
    throw new ApiError("MEDIA_UNAVAILABLE");
  }
  return parsed.href;
}

export function normalizeUtcIso(raw: string): string {
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) {
    throw new ApiError("INTERNAL_ERROR");
  }
  return new Date(ms).toISOString();
}

function serializeSellerVideo(raw: SellerVideo): SellerVideo {
  const productIds = Array.isArray(raw.product_ids)
    ? [...raw.product_ids].map((id) => id.toLowerCase()).sort()
    : [];
  return {
    id: raw.id.toLowerCase(),
    caption: raw.caption ?? null,
    upload_status: raw.upload_status,
    is_public: raw.is_public === true,
    moderation_hidden: raw.moderation_hidden === true,
    product_ids: productIds,
    duration_ms: raw.duration_ms ?? null,
  };
}

export function createSellerVideoHandlers(
  {
    pool,
    cursor,
    videoStorage,
    quota,
    now = () => Date.now(),
  }: {
    pool: Parameters<typeof withActorTransaction>[0];
    cursor: Cursor;
    videoStorage?: VideoStorageAdapter;
    quota?: QuotaStore;
    now?: () => number;
  },
) {
  async function run<T>(
    actor: Actor,
    query: (sql: TransactionQuery) => Promise<T>,
  ): Promise<T> {
    try {
      return await withActorTransaction(pool, actor, query);
    } catch (error) {
      if (!(error instanceof DatabaseTransactionError)) throw error;
      const mapped = mapVideoSqlError(error);
      if (mapped) throw mapped;
      throw error;
    }
  }

  return {
    // V1: POST /seller/videos/upload-session -> 201 { video_id, upload: UploadGrant }
    "POST /seller/videos/upload-session": async (
      { actor, body }: HandlerInput,
    ) => {
      if (!body) throw new ApiError("VALIDATION_ERROR");
      await enforceQuota(quota, "media_upload", actor.id, now());

      const contentType = body.content_type as string;
      const sizeBytes = body.size_bytes as number;
      if (
        !isAllowedVideoMime(contentType) ||
        !Number.isSafeInteger(sizeBytes) ||
        sizeBytes < 1 ||
        sizeBytes > MAX_VIDEO_BYTES
      ) {
        throw new ApiError("MEDIA_INVALID");
      }
      if (!videoStorage) {
        throw new ApiError("MEDIA_UNAVAILABLE");
      }

      const [row] = await run(
        actor,
        (sql) =>
          sql<{ result: OpenUploadResult }[]>`
          select app.open_seller_video_upload(
            ${contentType}::text,
            ${sizeBytes}::bigint
          ) as result
        `,
      );
      const session = row?.result;
      if (!session?.video_id || !session.storage_path || !session.expires_at) {
        throw new ApiError("INTERNAL_ERROR");
      }

      const businessExpiresAt = normalizeUtcIso(session.expires_at);
      let grant;
      try {
        grant = await videoStorage.createSignedTusUpload(
          session.storage_path,
          businessExpiresAt,
        );
      } catch (error) {
        if (error instanceof StorageUnavailableError) {
          throw new ApiError("MEDIA_UNAVAILABLE");
        }
        throw new ApiError("MEDIA_UNAVAILABLE");
      }

      return {
        data: {
          video_id: session.video_id.toLowerCase(),
          upload: {
            transport: grant.transport,
            upload_url: assertSafeHttpsUrl(grant.upload_url),
            upload_token: grant.upload_token,
            expires_at: businessExpiresAt,
          },
        },
      };
    },

    // V2: POST /seller/videos -> 200 SellerVideo (finalize + real MP4 verification + idempotency)
    "POST /seller/videos": async ({ actor, body }: HandlerInput) => {
      if (!body) throw new ApiError("VALIDATION_ERROR");
      const videoId = (body.video_id as string).toLowerCase();

      // Step 1: Read & authorize ownership in a short DB transaction (no I/O inside tx).
      const [readRow] = await run(
        actor,
        (sql) =>
          sql<{ result: ReadUploadResult }[]>`
          select app.read_seller_video_upload(${videoId}::uuid) as result
        `,
      );
      const session = readRow?.result;
      if (!session?.video || !session.storage_path || !session.expires_at) {
        throw new ApiError("INTERNAL_ERROR");
      }

      // Idempotent terminal states: ready returns 200 even after upload expiry;
      // rejected keeps returning 422 MEDIA_INVALID even after upload expiry (AC02, AC11).
      if (session.video.upload_status === "ready") {
        return { data: serializeSellerVideo(session.video) };
      }
      if (session.video.upload_status === "rejected") {
        throw new ApiError("MEDIA_INVALID");
      }

      const expiresAtMs = Date.parse(session.expires_at);
      if (!Number.isFinite(expiresAtMs) || now() >= expiresAtMs) {
        throw new ApiError("UPLOAD_EXPIRED");
      }

      if (!videoStorage) {
        throw new ApiError("MEDIA_UNAVAILABLE");
      }

      const declaredSizeBytes = parseDeclaredSizeFromVideoPath(
        session.storage_path,
      );
      if (declaredSizeBytes === null) {
        throw new ApiError("INTERNAL_ERROR");
      }

      // Step 2: Inspect & verify actual Storage bytes outside any DB transaction.
      let inspected;
      try {
        inspected = await videoStorage.inspectVideoObject(session.storage_path);
      } catch (error) {
        if (error instanceof StorageUnavailableError) {
          throw new ApiError("MEDIA_UNAVAILABLE");
        }
        throw new ApiError("MEDIA_UNAVAILABLE");
      }

      if (!inspected.exists) {
        throw new ApiError("UPLOAD_INCOMPLETE");
      }

      let verified;
      try {
        verified = await verifyMp4Video(inspected, { declaredSizeBytes });
      } catch (error) {
        if (error instanceof StorageUnavailableError) {
          // Transient Storage/Range failure must NOT permanently reject the video (AC11).
          throw new ApiError("MEDIA_UNAVAILABLE");
        }
        throw new ApiError("MEDIA_UNAVAILABLE");
      }

      if (!verified.valid) {
        // Step 3a: Persist permanent rejection in its own transaction before returning 422.
        // If a concurrent finalize already won and marked it ready, return 200 ready (contract #4).
        const [rejectRow] = await run(
          actor,
          (sql) =>
            sql<{ result: SellerVideo }[]>`
            select app.reject_seller_video_upload(
              ${videoId}::uuid,
              ${session.storage_path}::text
            ) as result
          `,
        );
        if (rejectRow?.result?.upload_status === "ready") {
          return { data: serializeSellerVideo(rejectRow.result) };
        }
        throw new ApiError("MEDIA_INVALID");
      }

      // Step 3b: Commit ready state atomically with verified measurements.
      const [finalRow] = await run(
        actor,
        (sql) =>
          sql<{ result: SellerVideo }[]>`
          select app.finalize_seller_video_upload(
            ${videoId}::uuid,
            ${session.storage_path}::text,
            ${verified.sizeBytes}::bigint,
            ${verified.durationMs}::integer,
            ${verified.contentType}::text
          ) as result
        `,
      );
      if (!finalRow?.result) {
        throw new ApiError("INTERNAL_ERROR");
      }
      return { data: serializeSellerVideo(finalRow.result) };
    },

    // V3: GET /seller/videos -> 200 Page<SellerVideo>
    "GET /seller/videos": async ({ actor, query }: HandlerInput) => {
      const limit = query.limit ?? 20;
      const scope = JSON.stringify([
        "seller:videos:v1:created_at-desc,id-desc",
        actor.id.toLowerCase(),
      ]);
      const after = await cursor.read(scope, query.cursor);

      const [row] = await run(
        actor,
        (sql) =>
          sql<{ result: SellerVideoListRow[] }[]>`
          select app.list_seller_videos(
            ${limit + 1}::integer,
            ${after?.[0] ?? null}::text::timestamptz,
            ${after?.[1] ?? null}::uuid
          ) as result
        `,
      );
      const rows = Array.isArray(row?.result) ? row.result : [];
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      const next_cursor = last && rows.length > limit
        ? await cursor.issue(scope, [last.at, last.item.id.toLowerCase()])
        : null;
      const items = page.map((entry) => serializeSellerVideo(entry.item));
      return { data: { items, next_cursor } };
    },

    // V4: PATCH /seller/videos/{id} -> 200 SellerVideo
    "PATCH /seller/videos/{id}": async ({ actor, id, body }: HandlerInput) => {
      if (!id || !body || Object.keys(body).length === 0) {
        throw new ApiError("VALIDATION_ERROR");
      }

      const patch: Record<string, unknown> = {};
      if (Object.hasOwn(body, "caption")) {
        patch.caption = body.caption;
      }
      if (Object.hasOwn(body, "product_ids")) {
        patch.product_ids = (body.product_ids as string[]).map((pid) =>
          pid.toLowerCase()
        );
      }
      if (Object.hasOwn(body, "is_public")) {
        patch.is_public = body.is_public;
      }

      const [row] = await run(
        actor,
        (sql) =>
          sql<{ result: SellerVideo }[]>`
          select app.update_seller_video(
            ${id}::uuid,
            ${JSON.stringify(patch)}::text::jsonb
          ) as result
        `,
      );
      if (!row?.result) {
        throw new ApiError("INTERNAL_ERROR");
      }
      return { data: serializeSellerVideo(row.result) };
    },

    // V5: DELETE /seller/videos/{id} -> 204 empty (idempotent for owner)
    "DELETE /seller/videos/{id}": async ({ actor, id }: HandlerInput) => {
      if (!id) throw new ApiError("VALIDATION_ERROR");
      await run(
        actor,
        (sql) =>
          sql`
          select app.soft_delete_seller_video(${id}::uuid)
        `,
      );
      return undefined;
    },
  };
}
