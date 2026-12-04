import { deepEqual, equal, rejects, throws } from "node:assert/strict";
import postgres from "postgres";
import {
  type Actor,
  AuthenticationError,
  guestActor,
} from "../../functions/_shared/auth.ts";
import {
  createRuntimePool,
  DatabaseTransactionError,
  type TransactionQuery,
  withActorTransaction,
} from "../../functions/_shared/db.ts";
import { ids, requireActor, signedHeaders } from "../fixtures/sprint1_auth.ts";

const testDsnName = "SMARTSHOP_T014_TEST_DB_URL";
const dbTestsEnabled =
  Deno.permissions.querySync({ name: "env", variable: testDsnName })
    .state === "granted";
const noContext = { id: "", kind: "" };

function localDbTest(name: string, run: (pool: postgres.Sql) => Promise<void>) {
  Deno.test({
    name,
    ignore: !dbTestsEnabled,
    async fn() {
      const url = new URL(Deno.env.get(testDsnName) ?? "postgresql://invalid");
      equal(url.protocol, "postgresql:");
      equal(url.hostname, "127.0.0.1");
      equal(url.pathname, "/smartshop_t014_context_test");
      equal(url.username, "app_runtime");
      equal(url.search, "");
      equal(url.hash, "");
      equal(Boolean(url.port && url.password), true);

      const pool = postgres(url.toString(), {
        max: 1,
        prepare: false,
        ssl: false,
        fetch_types: false,
        onnotice: () => {},
      });
      try {
        const [server] = await pool`
          select current_database() as db, inet_server_addr()::text as host, session_user as login
        `;
        deepEqual({ ...server }, {
          db: "smartshop_t014_context_test",
          host: "127.0.0.1/32",
          login: "app_runtime",
        });
        await run(pool);
      } finally {
        await pool.end({ timeout: 2 });
      }
    },
  });
}

async function readContext(sql: TransactionQuery) {
  const [context] = await sql<{ pid: number; id: string; kind: string }[]>`
    select pg_backend_pid() as pid,
           coalesce(current_setting('app.actor_id', true), '') as id,
           coalesce(current_setting('app.actor_kind', true), '') as kind
  `;
  return { ...context };
}

const login = async (id: string) =>
  await requireActor(await signedHeaders({ sub: id }));
const insufficientPrivilege = {
  name: "DatabaseTransactionError",
  sqlState: "42501",
};

Deno.test("T014 rejects a forged or copied Actor before opening a transaction", async () => {
  const verified = await login(ids.buyerA);
  const unreachablePool = {} as postgres.Sql;
  for (
    const fake of [{ ...verified }, { kind: "authenticated", id: ids.buyerB }, {
      ...guestActor,
    }]
  ) {
    await rejects(
      () =>
        withActorTransaction(
          unreachablePool,
          fake as Actor,
          () => Promise.resolve(),
        ),
      AuthenticationError,
    );
  }
});

Deno.test("T014 refuses privileged database logins and TLS overrides in runtime URLs", () => {
  for (
    const url of [
      "postgresql://postgres:fixture@127.0.0.1:5432/test",
      "postgresql://app_writer:fixture@127.0.0.1:5432/test",
      "postgresql://app_runtime:fixture@127.0.0.1:5432/test?sslmode=disable",
      "postgresql://app_runtime:fixture@127.0.0.1:5432/test?options=-crow_security=off",
    ]
  ) {
    throws(() => createRuntimePool(url), {
      message: "Invalid runtime database configuration.",
    });
  }
});

localDbTest(
  "T014 isolates Buyer A, Buyer B and Guest on the same connection",
  async (pool) => {
    const baseline = await readContext(pool);
    deepEqual(baseline, { ...noContext, pid: baseline.pid });

    const actors = [
      await login(ids.buyerA),
      await login(ids.buyerB),
      guestActor,
    ];
    const observed = await Promise.all(
      actors.map((actor) =>
        withActorTransaction(pool, actor, async (sql) => {
          const first = await readContext(sql);
          deepEqual(await readContext(sql), first);
          return first;
        })
      ),
    );
    deepEqual(
      observed,
      actors.map(({ id, kind }) => ({ id, kind, pid: baseline.pid })),
    );
    deepEqual(await readContext(pool), baseline);
  },
);

localDbTest(
  "T014 rolls back a write and clears context after an application error",
  async (pool) => {
    const buyerA = await login(ids.buyerA);
    const buyerB = await login(ids.buyerB);
    const baseline = await readContext(pool);
    await pool`create temp table test_transaction (actor_id uuid)`;

    await rejects(
      () =>
        withActorTransaction(pool, buyerA, async (sql) => {
          deepEqual(await readContext(sql), { ...buyerA, pid: baseline.pid });
          await sql`insert into pg_temp.test_transaction values (${buyerA.id})`;
          throw new Error("Fixture error details should stay private.");
        }),
      {
        name: "DatabaseTransactionError",
        message: "Database transaction failed.",
      },
    );

    deepEqual(await readContext(pool), baseline);
    await withActorTransaction(pool, buyerB, async (sql) => {
      deepEqual(await readContext(sql), { ...buyerB, pid: baseline.pid });
      deepEqual(
        [...(await sql`select actor_id from pg_temp.test_transaction`)],
        [],
      );
      await sql`insert into pg_temp.test_transaction values (${buyerB.id})`;
    });
    deepEqual(await readContext(pool), baseline);
    deepEqual(
      [...(await pool`select actor_id from pg_temp.test_transaction`)],
      [{
        actor_id: buyerB.id,
      }],
    );
  },
);

localDbTest(
  "T014 binds both Seller identities and resets context after SQL error",
  async (pool) => {
    const sellerA = await login(ids.sellerA);
    const sellerB = await login(ids.sellerB);
    const baseline = await readContext(pool);
    await rejects(
      () =>
        withActorTransaction(pool, sellerA, async (sql) => {
          deepEqual(await readContext(sql), { ...sellerA, pid: baseline.pid });
          await sql`select 1 / 0`;
        }),
      { name: "DatabaseTransactionError", sqlState: "22012" },
    );
    deepEqual(await readContext(pool), baseline);
    deepEqual(await withActorTransaction(pool, sellerB, readContext), {
      ...sellerB,
      pid: baseline.pid,
    });
    deepEqual(await readContext(pool), baseline);
  },
);

localDbTest(
  "T014 rejects a stale session-wide actor before running business SQL",
  async (pool) => {
    await pool`select set_config('app.actor_id', ${ids.buyerA}, false)`;
    let called = false;
    await rejects(
      () =>
        withActorTransaction(pool, guestActor, () => {
          called = true;
          return Promise.resolve();
        }),
      DatabaseTransactionError,
    );
    equal(called, false);
  },
);

localDbTest("T014 expires the transaction query after commit", async (pool) => {
  const buyerA = await login(ids.buyerA);
  const buyerB = await login(ids.buyerB);
  const staleQuery = await withActorTransaction(
    pool,
    buyerA,
    (query) => Promise.resolve(query),
  );
  await withActorTransaction(pool, buyerB, async (query) => {
    await rejects(
      () => staleQuery`select current_setting('app.actor_id')`,
      DatabaseTransactionError,
    );
    equal((await readContext(query)).id, buyerB.id);
  });
});

localDbTest(
  "T013 keeps order shipping, role lookup and audit denied for every actor",
  async (pool) => {
    const users = await Promise.all(Object.values(ids).map(login));
    for (const actor of [guestActor, ...users]) {
      await rejects(
        () =>
          withActorTransaction(
            pool,
            actor,
            async (sql) => await sql`select shipping_phone from app.orders`,
          ),
        insufficientPrivilege,
      );
      await rejects(
        () =>
          withActorTransaction(
            pool,
            actor,
            async (sql) => await sql`select * from app.user_roles`,
          ),
        insufficientPrivilege,
      );
      await rejects(
        () =>
          withActorTransaction(
            pool,
            actor,
            async (sql) => await sql`select * from app.audit_logs`,
          ),
        insufficientPrivilege,
      );
    }
    await rejects(async () => await pool`select id from app.orders`, {
      code: "42501",
    });
  },
);

localDbTest(
  "T013 denies runtime role switches and direct DML",
  async (pool) => {
    const buyer = await login(ids.buyerA);
    await rejects(
      () =>
        withActorTransaction(
          pool,
          buyer,
          async (sql) => await sql`set local role app_writer`,
        ),
      insufficientPrivilege,
    );
    await rejects(
      () =>
        withActorTransaction(
          pool,
          buyer,
          async (sql) => await sql`set local role app_owner`,
        ),
      insufficientPrivilege,
    );
    await rejects(
      () =>
        withActorTransaction(
          pool,
          buyer,
          async (sql) =>
            await sql`update app.profiles set display_name = 'denied' where id = ${buyer.id}`,
        ),
      insufficientPrivilege,
    );
  },
);
