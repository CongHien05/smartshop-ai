-- T013 public catalog increment. Run as the migration principal in one transaction.
SET LOCAL ROLE app_owner;
SET LOCAL search_path = pg_catalog;

DO $baseline$
BEGIN
  IF current_user <> 'app_owner'
     OR NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'app' AND nspowner = current_user::regrole)
     OR (SELECT count(*) FROM pg_class c
         WHERE c.relnamespace = 'app'::regnamespace AND c.relkind = 'r') <> 16
     OR (SELECT count(*) FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
         WHERE c.relnamespace = 'app'::regnamespace AND c.relkind = 'r'
           AND c.relowner = current_user::regrole AND c.relrowsecurity
           AND p.polname = 't013_pending_verified_context' AND p.polcmd = '*' AND NOT p.polpermissive
           AND p.polroles @> ARRAY['app_runtime'::regrole::oid, 'app_writer'::regrole::oid]
           AND pg_get_expr(p.polqual, p.polrelid) = 'false'
           AND pg_get_expr(p.polwithcheck, p.polrelid) = 'false') <> 16
     OR EXISTS (SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
                WHERE c.relnamespace = 'app'::regnamespace
                  AND p.polname <> 't013_pending_verified_context')
     OR EXISTS (SELECT 1 FROM pg_class c
                WHERE c.relnamespace = 'app'::regnamespace AND c.relkind = 'r'
                  AND (has_table_privilege('app_runtime', c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
                    OR has_any_column_privilege('app_runtime', c.oid, 'SELECT, INSERT, UPDATE, REFERENCES')))
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_runtime' AND rolcanlogin
                    AND NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication))
     OR pg_has_role('app_runtime', 'app_owner', 'MEMBER')
     OR pg_has_role('app_runtime', 'app_writer', 'MEMBER')
     OR has_schema_privilege('app_runtime', 'app', 'CREATE')
     OR EXISTS (SELECT 1 FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) AS api(role_name)
                WHERE has_schema_privilege(role_name, 'app', 'USAGE, CREATE')) THEN
    RAISE EXCEPTION 'Public catalog requires the sealed T013 baseline' USING ERRCODE = '42501';
  END IF;
END
$baseline$;

SET LOCAL ROLE NONE;
CREATE ROLE app_catalog_reader NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION NOINHERIT;
GRANT app_catalog_reader TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;

SET LOCAL ROLE app_owner;
GRANT USAGE, CREATE ON SCHEMA app TO app_catalog_reader;
GRANT SELECT (id) ON app.categories TO app_catalog_reader;
GRANT SELECT (id, owner_id) ON app.shops TO app_catalog_reader;
GRANT SELECT (user_id, role) ON app.user_roles TO app_catalog_reader;
GRANT SELECT (id, shop_id, category_id, name, description, attributes, price_amount, stock_quantity, created_at)
  ON app.products TO app_catalog_reader;
GRANT SELECT (id, product_id, position) ON app.product_images TO app_catalog_reader;

CREATE POLICY catalog_reader_categories ON app.categories FOR SELECT TO app_catalog_reader USING (is_active);
CREATE POLICY catalog_reader_sellers ON app.user_roles FOR SELECT TO app_catalog_reader USING (role = 'seller');
CREATE POLICY catalog_reader_shops ON app.shops FOR SELECT TO app_catalog_reader USING (true);
CREATE POLICY catalog_reader_products ON app.products FOR SELECT TO app_catalog_reader
  USING (status = 'active' AND moderation_hidden_at IS NULL);
CREATE POLICY catalog_reader_images ON app.product_images FOR SELECT TO app_catalog_reader USING (true);

-- The runtime may read only the Category projection. app_writer retains its barrier.
CREATE POLICY catalog_guest_categories ON app.categories FOR SELECT TO app_runtime
  USING (is_active AND current_setting('app.actor_kind', true) = 'guest'
                   AND current_setting('app.actor_id', true) = '');
GRANT SELECT (id, name, slug) ON app.categories TO app_runtime;

SET LOCAL ROLE app_catalog_reader;
-- The view owner owns no base tables and stays subject to all of its RLS policies.
-- No path, owner ID, role, moderation flags or raw stock is present in the view.
CREATE VIEW app.public_catalog_products WITH (security_barrier = true, security_invoker = false) AS
SELECT p.id, p.shop_id, p.category_id, p.name, p.price_amount, p.stock_quantity > 0 AS in_stock,
       p.created_at, p.description, p.attributes, media.images
FROM app.products p
JOIN app.categories c ON c.id = p.category_id
JOIN app.shops s ON s.id = p.shop_id
JOIN LATERAL (
  SELECT jsonb_agg(jsonb_build_object('id', i.id, 'position', i.position) ORDER BY i.position) AS images
  FROM app.product_images i
  WHERE i.product_id = p.id
) media ON media.images IS NOT NULL
WHERE current_setting('app.actor_kind', true) = 'guest'
  AND current_setting('app.actor_id', true) = ''
  AND EXISTS (SELECT 1 FROM app.user_roles r WHERE r.user_id = s.owner_id AND r.role = 'seller');

REVOKE ALL ON app.public_catalog_products FROM PUBLIC, anon, authenticated, service_role, app_writer, app_runtime;
GRANT SELECT (id, shop_id, category_id, name, price_amount, in_stock, created_at, description, attributes, images)
  ON app.public_catalog_products TO app_runtime;

SET LOCAL ROLE app_owner;
REVOKE CREATE ON SCHEMA app FROM app_catalog_reader;
ALTER POLICY t013_pending_verified_context ON app.categories TO app_writer;

SET LOCAL ROLE NONE;
-- Remove the migration session's temporary SET/INHERIT access to the view owner.
GRANT app_catalog_reader TO CURRENT_USER WITH INHERIT FALSE, SET FALSE;
