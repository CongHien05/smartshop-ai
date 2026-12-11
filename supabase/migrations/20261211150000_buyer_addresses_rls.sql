-- Sprint 6B: Buyer Addresses RLS, least-privilege app_writer grants, and
-- allowlisted SECURITY DEFINER routines. Run as the migration principal in one transaction.
SET LOCAL ROLE app_owner;
SET LOCAL search_path = pg_catalog;

DO $baseline$
DECLARE
  callable_fns text[];
  expected_callable_fns constant text[] := ARRAY[
    'app.cart_has_buyer_access()',
    'app.read_own_cart()',
    'app.set_cart_quantity(uuid,integer)'
  ];
BEGIN
  IF current_user <> 'app_owner'
     OR NOT EXISTS (
       SELECT 1 FROM pg_namespace
       WHERE nspname = 'app' AND nspowner = current_user::regrole
     )
     OR (SELECT count(*) FROM pg_class c
         WHERE c.relnamespace = 'app'::regnamespace AND c.relkind = 'r'
           AND c.relowner = current_user::regrole AND c.relrowsecurity) <> 16
     OR (SELECT count(*) FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
         WHERE c.relnamespace = 'app'::regnamespace AND c.relkind = 'r'
           AND p.polname = 't013_pending_verified_context' AND p.polcmd = '*' AND NOT p.polpermissive
           AND 'app_runtime'::regrole::oid = ANY(p.polroles)
           AND pg_get_expr(p.polqual, p.polrelid) = 'false'
           AND pg_get_expr(p.polwithcheck, p.polrelid) = 'false') <> 15
     OR (SELECT count(*) FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
         WHERE c.relnamespace = 'app'::regnamespace AND c.relkind = 'r'
           AND p.polname = 't013_pending_verified_context' AND p.polcmd = '*' AND NOT p.polpermissive
           AND 'app_writer'::regrole::oid = ANY(p.polroles)
           AND pg_get_expr(p.polqual, p.polrelid) = 'false'
           AND pg_get_expr(p.polwithcheck, p.polrelid) = 'false') <> 9
     OR NOT EXISTS (
       SELECT 1 FROM pg_policy p
       WHERE p.polrelid = 'app.addresses'::regclass
         AND p.polname = 't013_pending_verified_context' AND p.polcmd = '*' AND NOT p.polpermissive
         AND p.polroles @> ARRAY['app_runtime'::regrole::oid, 'app_writer'::regrole::oid]
     )
     OR has_table_privilege('app_writer', 'app.addresses', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_any_column_privilege('app_writer', 'app.addresses', 'SELECT, INSERT, UPDATE, REFERENCES')
     OR has_table_privilege('app_runtime', 'app.addresses', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_any_column_privilege('app_runtime', 'app.addresses', 'SELECT, INSERT, UPDATE, REFERENCES')
     OR NOT EXISTS (
       SELECT 1 FROM pg_proc p
       WHERE p.pronamespace = 'app'::regnamespace
         AND p.proname = 'cart_writer_buyer_id'
         AND p.proowner = 'app_writer'::regrole
         AND p.prosecdef = false
     )
     OR NOT EXISTS (
       SELECT 1 FROM pg_default_acl
       WHERE defaclrole = 'app_writer'::regrole
         AND defaclnamespace = 0
         AND defaclobjtype = 'f'
     )
     OR has_schema_privilege('app_writer', 'app', 'CREATE')
     OR EXISTS (
       SELECT 1 FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) AS api(role_name)
       WHERE has_schema_privilege(api.role_name, 'app', 'USAGE, CREATE')
     ) THEN
    RAISE EXCEPTION 'Buyer Addresses RLS requires the sealed Sprint 6A Cart baseline' USING ERRCODE = '42501';
  END IF;

  SELECT array_agg(p.oid::regprocedure::text ORDER BY p.oid::regprocedure::text COLLATE "C")
  INTO callable_fns
  FROM pg_proc p
  WHERE p.pronamespace = 'app'::regnamespace
    AND has_function_privilege('app_runtime', p.oid, 'EXECUTE');

  IF callable_fns IS DISTINCT FROM expected_callable_fns THEN
    RAISE EXCEPTION 'Unexpected app_runtime EXECUTE allowlist before Sprint 6B: %', callable_fns USING ERRCODE = '42501';
  END IF;
END
$baseline$;

-- Temporarily allow the migration session to assume app_writer to create
-- SECURITY DEFINER Address routines owned by app_writer.
SET LOCAL ROLE NONE;
GRANT app_writer TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;

SET LOCAL ROLE app_owner;
GRANT CREATE ON SCHEMA app TO app_writer;

-- Least-privilege column grants for app_writer on app.addresses.
-- No DELETE in P0 (DB Design §8.2) and no UPDATE on customer_id/id/created_at.
-- app_runtime receives zero new table or column privileges.
GRANT SELECT (id, customer_id, recipient_name, recipient_phone, address_text, created_at),
      INSERT (customer_id, recipient_name, recipient_phone, address_text),
      UPDATE (recipient_name, recipient_phone, address_text, updated_at)
  ON app.addresses TO app_writer;

-- Lift the restrictive barrier on app.addresses ONLY for app_writer.
-- app_runtime retains all 15 restrictive barriers; app_writer retains 8 barriers
-- on remaining non-activated tables (audit_logs, checkout_requests, order_items,
-- orders, profiles, seller_applications, video_products, videos).
ALTER POLICY t013_pending_verified_context ON app.addresses TO app_runtime;

CREATE POLICY writer_addresses_select ON app.addresses
  FOR SELECT TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND customer_id::text = pg_catalog.current_setting('app.actor_id', true)
    AND EXISTS (
      SELECT 1 FROM app.user_roles r
      WHERE r.user_id = app.addresses.customer_id
        AND r.role IN ('customer', 'seller')
    )
  );

CREATE POLICY writer_addresses_insert ON app.addresses
  FOR INSERT TO app_writer
  WITH CHECK (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND customer_id::text = pg_catalog.current_setting('app.actor_id', true)
    AND EXISTS (
      SELECT 1 FROM app.user_roles r
      WHERE r.user_id = app.addresses.customer_id
        AND r.role IN ('customer', 'seller')
    )
  );

CREATE POLICY writer_addresses_update ON app.addresses
  FOR UPDATE TO app_writer
  USING (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND customer_id::text = pg_catalog.current_setting('app.actor_id', true)
    AND EXISTS (
      SELECT 1 FROM app.user_roles r
      WHERE r.user_id = app.addresses.customer_id
        AND r.role IN ('customer', 'seller')
    )
  )
  WITH CHECK (
    pg_catalog.current_setting('app.actor_kind', true) = 'authenticated'
    AND customer_id::text = pg_catalog.current_setting('app.actor_id', true)
    AND EXISTS (
      SELECT 1 FROM app.user_roles r
      WHERE r.user_id = app.addresses.customer_id
        AND r.role IN ('customer', 'seller')
    )
  );

-- Switch to app_writer to author Address routines (default privileges already hardened).
SET LOCAL ROLE app_writer;
SET LOCAL search_path = pg_catalog, pg_temp;

-- Allowlist entrypoint 1: list caller's own addresses with keyset pagination (created_at DESC, id DESC).
CREATE FUNCTION app.list_own_addresses(
  page_limit integer,
  cursor_created_at timestamptz DEFAULT NULL,
  cursor_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  buyer uuid := app.cart_writer_buyer_id();
BEGIN
  IF buyer IS NULL THEN
    RAISE EXCEPTION 'Address access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF page_limit IS NULL OR page_limit < 1 OR page_limit > 50 THEN
    RAISE EXCEPTION 'Invalid address pagination limit' USING ERRCODE = '22023';
  END IF;
  IF (cursor_created_at IS NULL) IS DISTINCT FROM (cursor_id IS NULL) THEN
    RAISE EXCEPTION 'Incomplete address cursor' USING ERRCODE = '22023';
  END IF;

  RETURN (
    WITH page AS (
      SELECT a.id, a.recipient_name, a.recipient_phone, a.address_text, a.created_at
      FROM app.addresses a
      WHERE a.customer_id = buyer
        AND (
          cursor_id IS NULL
          OR (a.created_at, a.id) < (cursor_created_at, cursor_id)
        )
      ORDER BY a.created_at DESC, a.id DESC
      LIMIT page_limit + 1
    )
    SELECT coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', p.id,
          'recipient_name', p.recipient_name,
          'recipient_phone', p.recipient_phone,
          'address_text', p.address_text,
          'sort_value', pg_catalog.to_jsonb(p.created_at) #>> '{}'
        )
        ORDER BY p.created_at DESC, p.id DESC
      ),
      '[]'::jsonb
    )
    FROM page p
  );
END;
$$;

-- Allowlist entrypoint 2: create a shipping address owned by the verified Buyer.
CREATE FUNCTION app.create_address(
  p_recipient_name text,
  p_recipient_phone text,
  p_address_text text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  buyer uuid := app.cart_writer_buyer_id();
  created record;
BEGIN
  IF buyer IS NULL THEN
    RAISE EXCEPTION 'Address access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF p_recipient_name IS NULL OR pg_catalog.btrim(p_recipient_name) = ''
     OR p_address_text IS NULL OR pg_catalog.btrim(p_address_text) = ''
     OR p_recipient_phone IS NULL
     OR p_recipient_phone !~ '^\+?[0-9 ().-]+$'
     OR p_recipient_phone !~ '[0-9]' THEN
    RAISE EXCEPTION 'Invalid address input' USING ERRCODE = '22023';
  END IF;

  INSERT INTO app.addresses (customer_id, recipient_name, recipient_phone, address_text)
  VALUES (buyer, p_recipient_name, p_recipient_phone, p_address_text)
  RETURNING id, recipient_name, recipient_phone, address_text
  INTO created;

  RETURN pg_catalog.jsonb_build_object(
    'id', created.id,
    'recipient_name', created.recipient_name,
    'recipient_phone', created.recipient_phone,
    'address_text', created.address_text
  );
END;
$$;

-- Allowlist entrypoint 3: update allowed fields on caller's own address.
CREATE FUNCTION app.update_address(
  target_id uuid,
  patch jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  buyer uuid := app.cart_writer_buyer_id();
  new_name text;
  new_phone text;
  new_address text;
  updated record;
BEGIN
  IF buyer IS NULL THEN
    RAISE EXCEPTION 'Address access denied' USING ERRCODE = 'P0C02';
  END IF;
  IF target_id IS NULL
     OR patch IS NULL
     OR pg_catalog.jsonb_typeof(patch) <> 'object'
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.jsonb_object_keys(patch))
     OR EXISTS (
       SELECT 1
       FROM pg_catalog.jsonb_object_keys(patch) AS k(key)
       WHERE k.key NOT IN ('recipient_name', 'recipient_phone', 'address_text')
     ) THEN
    RAISE EXCEPTION 'Invalid address patch' USING ERRCODE = '22023';
  END IF;

  IF patch ? 'recipient_name' THEN
    IF pg_catalog.jsonb_typeof(patch->'recipient_name') <> 'string'
       OR pg_catalog.btrim(patch->>'recipient_name') = '' THEN
      RAISE EXCEPTION 'Invalid recipient_name' USING ERRCODE = '22023';
    END IF;
    new_name := patch->>'recipient_name';
  END IF;

  IF patch ? 'recipient_phone' THEN
    IF pg_catalog.jsonb_typeof(patch->'recipient_phone') <> 'string'
       OR (patch->>'recipient_phone') !~ '^\+?[0-9 ().-]+$'
       OR (patch->>'recipient_phone') !~ '[0-9]' THEN
      RAISE EXCEPTION 'Invalid recipient_phone' USING ERRCODE = '22023';
    END IF;
    new_phone := patch->>'recipient_phone';
  END IF;

  IF patch ? 'address_text' THEN
    IF pg_catalog.jsonb_typeof(patch->'address_text') <> 'string'
       OR pg_catalog.btrim(patch->>'address_text') = '' THEN
      RAISE EXCEPTION 'Invalid address_text' USING ERRCODE = '22023';
    END IF;
    new_address := patch->>'address_text';
  END IF;

  UPDATE app.addresses
  SET recipient_name = coalesce(new_name, recipient_name),
      recipient_phone = coalesce(new_phone, recipient_phone),
      address_text = coalesce(new_address, address_text),
      updated_at = pg_catalog.statement_timestamp()
  WHERE id = target_id
    AND customer_id = buyer
  RETURNING id, recipient_name, recipient_phone, address_text
  INTO updated;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Address not found' USING ERRCODE = 'P0A01';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'id', updated.id,
    'recipient_name', updated.recipient_name,
    'recipient_phone', updated.recipient_phone,
    'address_text', updated.address_text
  );
END;
$$;

-- Defense-in-depth REVOKE and narrow EXECUTE allowlist for app_runtime.
REVOKE ALL ON FUNCTION
  app.list_own_addresses(integer, timestamptz, uuid),
  app.create_address(text, text, text),
  app.update_address(uuid, jsonb)
FROM PUBLIC, anon, authenticated, service_role, app_runtime, app_owner, app_catalog_reader;

GRANT EXECUTE ON FUNCTION
  app.list_own_addresses(integer, timestamptz, uuid),
  app.create_address(text, text, text),
  app.update_address(uuid, jsonb)
TO app_runtime;

-- Remove temporary schema CREATE privilege from app_writer and SET privilege from migration login.
SET LOCAL ROLE app_owner;
REVOKE CREATE ON SCHEMA app FROM app_writer;

SET LOCAL ROLE NONE;
GRANT app_writer TO CURRENT_USER WITH INHERIT FALSE, SET FALSE;
