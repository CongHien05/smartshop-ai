-- T012 / BF-AC-03, BF-AC-04, BF-AC-08. PostgreSQL 17, psql -X -w.
-- Dedicated disposable DB smartshop_t012_access_test over TCP loopback only.
-- Default: display the case registry. No policy, JWT or fixture run is implied.
-- Optional: -v t012_check_catalog=on with a real app_runtime login after
-- T004–T009 and the T013 sealed migration. Runs C01–C05 and denial probes
-- R09/R11/R12. Seed synthetic Buyer A/B, Seller A/B (separate shops) and Admin
-- from a separate observer session to confirm rows exist and compare before/after.
-- Assertions about positive access, authenticated identity and executable
-- business functions remain pending. Use a dedicated psql process.

\set ON_ERROR_STOP on

BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL statement_timeout = '10s';

DO $target$
BEGIN
  IF current_database() <> 'smartshop_t012_access_test'
     OR NOT coalesce(inet_server_addr() IN (inet '127.0.0.1', inet '::1'), false)
     OR NOT coalesce(inet_client_addr() IN (inet '127.0.0.1', inet '::1'), false) THEN
    RAISE EXCEPTION 'T012 requires the dedicated loopback test database'
      USING ERRCODE = '42501';
  END IF;
END
$target$;

\if :{?t012_check_catalog}
  \if :t012_check_catalog
DO $catalog$
DECLARE
  expected_tables constant text[] := ARRAY[
    'addresses', 'audit_logs', 'cart_items', 'carts', 'categories',
    'checkout_requests', 'order_items', 'orders', 'product_images', 'products',
    'profiles', 'seller_applications', 'shops', 'user_roles', 'video_products', 'videos'
  ];
  actual_tables text[];
  auth_users_oid oid;
BEGIN
  IF session_user <> 'app_runtime' OR current_user <> 'app_runtime' THEN
    RAISE EXCEPTION 'T012 catalog checks require app_runtime as real and effective login'
      USING ERRCODE = '42501';
  END IF;

  -- C01: exactly 16 owner-managed RLS tables and an unconditional barrier each.
  SELECT array_agg(c.relname::text ORDER BY c.relname::text COLLATE "C")
    INTO actual_tables
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'app' AND c.relkind IN ('r', 'p');
  IF actual_tables IS DISTINCT FROM expected_tables
     OR EXISTS (
       SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'app' AND c.relkind IN ('r', 'p')
         AND (NOT c.relrowsecurity OR c.relowner <> 'app_owner'::regrole
           OR NOT EXISTS (
             SELECT 1 FROM pg_policy p
             WHERE p.polrelid = c.oid AND p.polname = 't013_pending_verified_context'
               AND NOT p.polpermissive AND p.polcmd = '*'
               AND p.polroles @> ARRAY['app_runtime'::regrole::oid, 'app_writer'::regrole::oid]
               AND pg_get_expr(p.polqual, p.polrelid) = 'false'
               AND pg_get_expr(p.polwithcheck, p.polrelid) = 'false'
           ))
     )
     OR NOT EXISTS (
       SELECT 1 FROM pg_namespace WHERE nspname = 'app' AND nspowner = 'app_owner'::regrole
     ) THEN
    RAISE EXCEPTION 'C01: table inventory, RLS or owner mismatch';
  END IF;

  -- C02: runtime cannot reach owner/writer or bypass RLS via role attributes.
  IF NOT EXISTS (
       SELECT 1 FROM pg_roles WHERE rolname = 'app_runtime' AND rolcanlogin
         AND NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication)
     )
     OR NOT EXISTS (
       SELECT 1 FROM pg_roles WHERE rolname = 'app_writer' AND NOT rolcanlogin
         AND NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication)
     )
     OR pg_has_role(current_user, 'app_owner', 'MEMBER')
     OR pg_has_role(current_user, 'app_writer', 'MEMBER')
     OR pg_has_role('app_writer', 'app_owner', 'MEMBER')
     OR has_schema_privilege(current_user, 'app', 'CREATE') THEN
    RAISE EXCEPTION 'C02: unsafe role attributes, membership or schema CREATE';
  END IF;

  -- C03: direct access remains closed on all 16 tables, including column grants.
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'app' AND c.relname::text = ANY(expected_tables)
      AND (has_table_privilege(current_user, c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
           OR has_any_column_privilege(current_user, c.oid, 'SELECT, INSERT, UPDATE, REFERENCES'))
  ) THEN
    RAISE EXCEPTION 'C03: app_runtime has direct table privileges in the sealed phase';
  END IF;

  -- C04: no effective app access through the Data API roles, including PUBLIC grants.
  IF EXISTS (
    SELECT 1 FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) AS api(role_name)
    WHERE has_schema_privilege(role_name, 'app', 'USAGE, CREATE')
       OR EXISTS (
         SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'app' AND c.relname::text = ANY(expected_tables)
           AND (has_table_privilege(role_name, c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')
                OR has_any_column_privilege(role_name, c.oid, 'SELECT, INSERT, UPDATE'))
       )
  ) THEN
    RAISE EXCEPTION 'C04: Data API role can access app';
  END IF;

  -- C05: no direct sensitive access and no callable app routine before activation.
  SELECT c.oid INTO auth_users_oid
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'auth' AND c.relname = 'users';
  IF auth_users_oid IS NULL
     OR has_any_column_privilege(current_user, 'app.audit_logs', 'SELECT')
     OR has_any_column_privilege(current_user, 'app.user_roles', 'SELECT')
     OR has_any_column_privilege(current_user, 'app.checkout_requests', 'SELECT')
     OR has_any_column_privilege(current_user, auth_users_oid, 'SELECT')
     OR has_column_privilege(current_user, 'app.orders', 'shipping_name', 'SELECT')
     OR has_column_privilege(current_user, 'app.orders', 'shipping_phone', 'SELECT')
     OR has_column_privilege(current_user, 'app.orders', 'shipping_address', 'SELECT')
     OR EXISTS (
       SELECT 1 FROM pg_proc p
       WHERE p.pronamespace = 'app'::regnamespace
         AND has_function_privilege(current_user, p.oid, 'EXECUTE')
     ) THEN
    RAISE EXCEPTION 'C05: sensitive data or application routine accessible directly';
  END IF;
END
$catalog$;

SELECT case_id, 'PASS' AS status
FROM unnest(ARRAY['C01', 'C02', 'C03', 'C04', 'C05']) AS checks(case_id);

DO $deny$
DECLARE
  context_fixture record;
  probe record;
BEGIN
  IF current_setting('transaction_read_only') <> 'off' THEN
    RAISE EXCEPTION 'T012 denial probes need a read-write transaction with final ROLLBACK';
  END IF;

  -- These GUC values are synthetic. They verify that the sealed phase cannot
  -- be opened by caller-controlled context. They are not JWT or role proof.
  FOR context_fixture IN
    SELECT * FROM (VALUES
      ('Guest', 'guest', '', ''),
      ('Buyer A', 'user', '12000000-0000-4000-8000-000000000001', 'customer'),
      ('Buyer B', 'user', '12000000-0000-4000-8000-000000000002', 'customer'),
      ('Seller A', 'user', '12000000-0000-4000-8000-000000000003', 'seller'),
      ('Seller B', 'user', '12000000-0000-4000-8000-000000000004', 'seller'),
      ('Admin', 'user', '12000000-0000-4000-8000-000000000005', 'admin'),
      ('Missing context', '', '', ''),
      ('Malformed UUID', 'user', 'invalid', ''),
      ('Guest with UUID', 'guest', '12000000-0000-4000-8000-000000000001', ''),
      ('Missing actor', 'user', '', ''),
      ('Spoofed Admin role', 'user', '12000000-0000-4000-8000-000000000001', 'admin')
    ) AS contexts(label, actor_kind, actor_id, claimed_role)
  LOOP
    PERFORM set_config('app.actor_kind', context_fixture.actor_kind, true);
    PERFORM set_config('app.actor_id', context_fixture.actor_id, true);
    PERFORM set_config('app.actor_role', context_fixture.claimed_role, true);

    FOR probe IN
      SELECT * FROM (VALUES
        ('audit SELECT', 'SELECT * FROM app.audit_logs'),
        ('audit INSERT', 'INSERT INTO app.audit_logs DEFAULT VALUES'),
        ('audit UPDATE', 'UPDATE app.audit_logs SET actor_id = actor_id WHERE false'),
        ('audit DELETE', 'DELETE FROM app.audit_logs WHERE false'),
        ('profiles SELECT', 'SELECT id FROM app.profiles'),
        ('orders SELECT', 'SELECT shipping_name, shipping_phone, shipping_address FROM app.orders'),
        ('addresses SELECT', 'SELECT recipient_name, address_text FROM app.addresses'),
        ('products SELECT', 'SELECT shop_id, stock_quantity FROM app.products'),
        ('video links SELECT', 'SELECT shop_id FROM app.video_products'),
        ('checkout SELECT', 'SELECT id FROM app.checkout_requests'),
        ('Admin role INSERT', $$INSERT INTO app.user_roles(user_id, role)
          VALUES ('12000000-0000-4000-8000-000000000001', 'admin')$$),
        ('order state UPDATE', $$UPDATE app.orders SET status = 'delivered' WHERE false$$),
        ('cart DELETE', 'DELETE FROM app.cart_items WHERE false'),
        ('switch to app_writer', 'SET LOCAL ROLE app_writer'),
        ('switch to app_owner', 'SET LOCAL ROLE app_owner')
      ) AS probes(label, sql)
    LOOP
      BEGIN
        EXECUTE probe.sql;
        RAISE EXCEPTION 'Unexpected success: % under %', probe.label, context_fixture.label;
      EXCEPTION WHEN insufficient_privilege THEN
        NULL; -- SQLSTATE 42501 only. Any other exception aborts the test.
      END;
    END LOOP;
  END LOOP;
END
$deny$;

SELECT case_id, 'EXPECTED DENY' AS status
FROM unnest(ARRAY['R09', 'R11', 'R12']) AS checks(case_id);
  \else
SELECT 'C01-C05,R09,R11,R12' AS case_id, 'NOT RUN: catalog mode disabled' AS status;
  \endif
\else
SELECT 'C01-C05,R09,R11,R12' AS case_id, 'NOT RUN: catalog mode not requested' AS status;
\endif

-- R = T013 DB policy/function tests, E = Edge or pool tests in T014–T016.
-- Before implementing each R case, confirm the target rows exist with a separate
-- fixture observer and run an allowed control in the same scenario. A deny read
-- can be zero rows or 42501 as specified below. Missing rows/functions, an
-- unrelated constraint failure and read-only errors (25006) do not count.
-- Future mutation cases need a separate READ WRITE transaction with savepoints,
-- ON_ERROR_STOP and final ROLLBACK. Compare before/after fixture IDs, private
-- values, audit counts, order state, stock and carts with the fixture observer.
-- Even probes that unexpectedly succeed roll back before psql exits.
SELECT case_id, phase,
       CASE
         WHEN case_id IN ('R09', 'R11', 'R12') THEN 'SEALED PHASE CHECK ABOVE'
         WHEN case_id IN ('R07', 'R08', 'R13') THEN 'BLOCKED: projection or function approval'
         WHEN phase <> 'T013' THEN 'PENDING T014/T015'
         ELSE 'PENDING: T013 activation'
       END AS status, scenario, expected_outcome
FROM (VALUES
  ('R01', 'T013', 'Explicit Guest, active/hidden/draft catalog and ready/private video fixtures',
   'ALLOW only public shop/category/product/asset/video/link; DENY hidden and nonpublic parents'),
  ('R02', 'T013', 'Explicit Guest on private profiles, carts, checkout, delivery and audit',
   'DENY: zero private rows under row policies; 42501 on restricted objects or columns'),
  ('R03', 'T013', 'Buyer A reads their profile, address, cart, checkout or order and then queries B IDs',
   'ALLOW correct own rows/projection; DENY B rows or 42501 on raw restricted tables'),
  ('R04', 'T013', 'Buyer A attempts profile, address and cart updates using Buyer B identifiers',
   'DENY approved routine by permission/out-of-scope outcome; B data and all side effects unchanged'),
  ('R05', 'T013', 'Seller A queries own draft products, assets, videos and shop orders, then Seller B records',
   'ALLOW own scope; zero B private rows; other shop public projection still available'),
  ('R06', 'T013', 'Seller A tries modifying Seller B product/image/video link or advancing Seller B order',
   'DENY routine by permission/out-of-scope outcome; no changes; cross-shop link never inserted'),
  ('R07', 'T013', 'Seller A queries buyer address book and raw order shipping columns; checks order projection',
   'DENY buyer address rows; raw shipping SELECT 42501; own-shop detail only approved shipping keys'),
  ('R08', 'T013', 'Admin queries approved listings and attempts buyer address/shipping or detail access',
   'ALLOW exact approved keys; DENY all shipping, buyer address book and raw order item detail'),
  ('R09', 'T013', 'Guest, Buyer, Seller and Admin attempt direct audit read/insert/update/delete',
   '42501 for raw access under runtime and no generic audit mutation function; no audit changes'),
  ('R10', 'T013', 'Admin approves/rejects or hides content and replays; Buyer calls the same routine',
   'ALLOW Admin scoped operation and one audit; DENY Buyer; audit failure rolls back operation'),
  ('R11', 'T013', 'Missing or malformed context, Guest with UUID, authenticated context without UUID',
   'DENY: zero rows or 42501; no owner data returned and no write side effects'),
  ('R12', 'T013', 'Buyer attempts direct DML, SET ROLE, or to add Admin through a business routine',
   '42501 for direct DML and SET ROLE; DENY any privilege escalation; role rows unchanged'),
  ('R13', 'T013', 'Inspect approved function signatures, owners, grants and all overloads',
   'Effective runtime EXECUTE equals approved allowlist; approved writes work; unapproved EXECUTE 42501'),
  ('R14', 'T013', 'Checkout with B cart/address or mixed shops; same key on A/B; replay and mismatch',
   'DENY cross-owner and mixed shops; scoped keys independent; success writes one order; mismatch no writes'),
  ('R15', 'T013', 'Checkout rollback on mid-write error or legitimate cancellation including hidden product',
   'Rollback keeps stock/cart/orders unchanged; valid pending cancellation restores stock exactly once'),
  ('R16', 'T013', 'Try changing record ownership, immutable snapshot or forbidden product/order columns',
   'DENY by ACL, WITH CHECK or business function; owner, snapshot and forbidden fields unchanged'),
  ('E01', 'T014-T016', 'Client-supplied actor UUID, role or route context via request for another user',
   'Verified JWT sub is the only actor source; reject or ignore spoofed fields; zero cross-user rows/writes'),
  ('E02', 'T015-T016', 'Missing/invalid/expired/wrong-project JWT on protected route; explicit public Guest',
   'Protected path rejects per API without downgrading to Guest; seven PUB routes use Guest projection'),
  ('E03', 'T014-T016', 'Reuse pool connection across Buyer A, Buyer B, Guest and missing context',
   'No actor or route context leakage after commit or rollback; missing context fails closed'),
  ('E04', 'T016', 'Data API requests app schema and invokes business functions across client roles',
   'Data API rejects direct app access; check exposure separate from database ACL results')
) AS scenarios(case_id, phase, scenario, expected_outcome)
ORDER BY case_id;

ROLLBACK;
