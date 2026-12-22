import { deepEqual, equal, ok } from "node:assert/strict";
import postgres from "postgres";
import { createCatalogCursor } from "../../functions/_shared/catalog_cursor.ts";
import {
  createPrivateGateway,
  createPublicGateway,
} from "../../functions/_shared/gateway.ts";
import { createQuoteSigner } from "../../functions/_shared/quote_token.ts";
import { ids, requireActor, signedHeaders } from "../fixtures/sprint1_auth.ts";

const envName = "SMARTSHOP_MANAGEMENT_TEST_DB_URL";
const enabled =
  Deno.permissions.querySync({ name: "env", variable: envName }).state ===
    "granted";

Deno.test({
  name:
    "Sprint 23 live management: scoped cursors, shop isolation, suspension of a live session and reactivation",
  ignore: !enabled,
  async fn() {
    const dsn = new URL(Deno.env.get(envName) ?? "");
    equal(dsn.hostname, "127.0.0.1");
    equal(dsn.pathname, "/smartshop_catalog_test");
    equal(dsn.username, "app_runtime");
    const pool = postgres(dsn.href, {
      max: 1,
      ssl: false,
      prepare: false,
      fetch_types: false,
    });
    const cursor = await createCatalogCursor(
      crypto.getRandomValues(new Uint8Array(32)),
    );
    const privateGateway = createPrivateGateway({
      pool,
      cursor,
      allowedOrigins: [],
      authenticate: requireActor,
      quoteSigner: await createQuoteSigner(
        crypto.getRandomValues(new Uint8Array(32)),
      ),
    });
    const publicGateway = createPublicGateway({
      pool,
      cursor,
      allowedOrigins: [],
    });
    const admin = await signedHeaders({ sub: ids.admin });
    const seller = await signedHeaders({
      sub: ids.buyerA,
      app_metadata: { role: "admin" },
    });
    const buyer = await signedHeaders({ sub: ids.buyerB });
    const shop = "20000000-0000-4000-8000-000000000001";
    const originalOrder = "d0000000-0000-4000-8000-000000000006";
    const foreignOrder = "d0000000-0000-4000-8000-000000000005";
    const suspend = "/admin/management/users/" + ids.buyerA + "/suspension";

    async function call(
      path: string,
      status: number,
      headers?: Headers,
      body?: object,
    ) {
      const requestHeaders = new Headers(headers);
      if (body) requestHeaders.set("Content-Type", "application/json");
      const response = await (headers ? privateGateway : publicGateway)(
        new Request("https://fixture.invalid" + path, {
          method: body ? "PATCH" : "GET",
          headers: requestHeaders,
          body: body ? JSON.stringify(body) : undefined,
        }),
      );
      const payload = await response.json();
      equal(response.status, status, path + " " + JSON.stringify(payload));
      return payload;
    }

    let restore = false;
    try {
      equal((await call("/admin/dashboard", 200, admin)).data.orders, 30);
      await call("/admin/dashboard", 403, seller);
      await call("/admin/management/orders/" + originalOrder, 403, buyer);
      equal(
        (await call("/admin/management/orders/" + originalOrder, 200, admin))
          .data.id,
        originalOrder,
      );
      await call("/seller/orders/" + foreignOrder, 404, seller);
      const initial = (await call("/seller/analytics", 200, seller)).data;
      equal(initial.revenue.gross, "3000000");
      equal(initial.orders, 28);
      const page = "/admin/management/orders?limit=2";
      const first = (await call(page, 200, admin)).data;
      ok(first.next_cursor);
      const next = (await call(
        page + "&cursor=" + encodeURIComponent(first.next_cursor),
        200,
        admin,
      )).data;
      equal(next.items.length, 2);
      ok(
        next.items.every((row: { id: string }) =>
          !first.items.some((other: { id: string }) => other.id === row.id)
        ),
      );
      await call(
        page + "&status=shipping&cursor=" +
          encodeURIComponent(first.next_cursor),
        400,
        admin,
      );

      await call(suspend, 403, seller, { suspended: true });
      await call(
        "/admin/management/users/" + ids.admin + "/suspension",
        403,
        admin,
        { suspended: true },
      );
      await call(suspend, 400, admin, { suspended: true, role: "admin" });
      restore = true;
      await call(suspend, 200, admin, { suspended: true });
      await call("/me", 403, seller);
      await call("/seller/analytics", 403, seller);
      await call("/seller/orders/" + originalOrder, 403, seller, {
        status: "shipping",
      });
      await call("/orders/" + originalOrder, 200, buyer);
      await call("/shops/" + shop, 404);
      await call(suspend, 200, admin, { suspended: false });
      restore = false;
      deepEqual((await call("/seller/analytics", 200, seller)).data, initial);
      await call("/shops/" + shop, 200);
      const audit =
        (await call("/admin/management/audit?q=" + ids.buyerA, 200, admin))
          .data;
      deepEqual(
        audit.items.slice(0, 2).map((row: { action: string }) => row.action),
        ["reactivate_account", "suspend_account"],
      );
    } finally {
      try {
        if (restore) await call(suspend, 200, admin, { suspended: false });
      } finally {
        await pool.end({ timeout: 5 });
      }
    }
  },
});
