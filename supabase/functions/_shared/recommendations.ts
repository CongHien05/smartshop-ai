import { guestActor } from "./auth.ts";
import { card, type CardRow } from "./catalog_access.ts";
import { withActorTransaction } from "./db.ts";
import { ApiError } from "./http.ts";
import type { HandlerInput } from "./router.ts";
import {
  catalogLimit,
  fitCatalog,
  type Metadata,
  type Popularity,
  rankCatalog,
} from "./recommendation_model.ts";
import { enforceQuota, type QuotaStore } from "./video_quota.ts";

export function recommendationHandler(
  { pool, quota, now = Date.now, popularity }: {
    pool: Parameters<typeof withActorTransaction>[0];
    quota?: QuotaStore;
    now?: () => number;
    popularity?: Popularity | null;
  },
) {
  return async ({ actor, query, requestId }: HandlerInput) => {
    if (!quota) throw new ApiError("SERVICE_UNAVAILABLE");
    await enforceQuota(quota, "recommendations", actor.id, now());
    try {
      // Chỉ chiếu ID hàng từ tám đơn đã giao gần nhất của chủ phiên.
      const history = await withActorTransaction(
        pool,
        actor,
        (sql) =>
          sql<{ id: string }[]>`
        with recent as (
          select o.value->>'id' as id from jsonb_array_elements(
            app.list_buyer_orders('delivered',8,null,null)) with ordinality o(value,n)
          where o.n<=8
        )
        select distinct i->>'product_id' as id from recent
        cross join lateral jsonb_array_elements(app.read_buyer_order(recent.id::uuid)->'items') i
        order by id limit 256
      `,
      );
      // View công khai chỉ cấp dữ liệu trong giao dịch Guest.
      const rows = await withActorTransaction(
        pool,
        guestActor,
        (sql) =>
          sql<(CardRow & Metadata)[]>`
        select p.id,p.shop_id,p.category_id,p.name,p.price_amount::text,p.in_stock,
               left(p.description,1024) as description,c.name as category
        from app.public_catalog_products p join app.categories c on c.id=p.category_id
        where p.in_stock
        order by p.created_at desc,p.id desc limit ${catalogLimit}
      `,
      );
      const model = await fitCatalog(rows);
      const live = new Map(
        rows.filter((r) => r.in_stock).map((r) => [r.id, r]),
      );
      const { ids, ...info } = rankCatalog(
        [...live.keys()],
        model,
        history.map((r) => r.id),
        String(query.context_product_id ?? "").toLowerCase(),
        popularity,
        now(),
      );
      const items = ids.slice(0, Number(query.limit ?? 4)).map((id) =>
        card(live.get(id)!, null)
      );
      return {
        data: {
          items,
          ...info,
          catalog_version: model.catalog_version,
          request_id: requestId,
        },
      };
    } catch {
      throw new ApiError("SERVICE_UNAVAILABLE");
    }
  };
}
