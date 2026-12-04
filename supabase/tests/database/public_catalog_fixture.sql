-- Load with psql -X -v ON_ERROR_STOP=1 -1, after the six baseline migrations.
-- This read role and its policies belong only to the disposable test database.
DO $$
BEGIN
  IF current_database() <> 'smartshop_catalog_test' OR inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet THEN
    RAISE EXCEPTION 'Public catalog fixture requires the dedicated loopback database';
  END IF;
END
$$;

CREATE ROLE catalog_test_reader LOGIN NOSUPERUSER NOBYPASSRLS;
GRANT USAGE ON SCHEMA app TO catalog_test_reader;
GRANT SELECT (id, name, slug, is_active) ON app.categories TO catalog_test_reader;
GRANT SELECT (id, shop_id, category_id, name, description, attributes, price_amount, stock_quantity,
              created_at, status, moderation_hidden_at) ON app.products TO catalog_test_reader;
GRANT SELECT (id, owner_id) ON app.shops TO catalog_test_reader;
GRANT SELECT (user_id, role) ON app.user_roles TO catalog_test_reader;
GRANT SELECT (id, product_id, storage_path, position) ON app.product_images TO catalog_test_reader;
CREATE POLICY catalog_fixture_read ON app.categories FOR SELECT TO catalog_test_reader USING (true);
CREATE POLICY catalog_fixture_read ON app.products FOR SELECT TO catalog_test_reader USING (true);
CREATE POLICY catalog_fixture_read ON app.shops FOR SELECT TO catalog_test_reader USING (true);
CREATE POLICY catalog_fixture_read ON app.user_roles FOR SELECT TO catalog_test_reader USING (true);
CREATE POLICY catalog_fixture_read ON app.product_images FOR SELECT TO catalog_test_reader USING (true);

INSERT INTO auth.users(id) VALUES ('10000000-0000-4000-8000-000000000001'), ('10000000-0000-4000-8000-000000000002');
INSERT INTO app.profiles(id) SELECT id FROM auth.users;
INSERT INTO app.user_roles(user_id, role) VALUES
  ('10000000-0000-4000-8000-000000000001', 'seller'), ('10000000-0000-4000-8000-000000000002', 'customer');
INSERT INTO app.shops(id, owner_id, name) VALUES
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Fixture seller'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'Fixture non-seller');
INSERT INTO app.categories(id, name, slug, is_active) VALUES
  ('30000000-0000-4000-8000-000000000001', 'A', 'a-first', true),
  ('30000000-0000-4000-8000-000000000002', 'B', 'b', true),
  ('30000000-0000-4000-8000-000000000003', 'A', 'a-second', true),
  ('30000000-0000-4000-8000-000000000004', 'A', 'inactive', false);

INSERT INTO app.products(id, shop_id, category_id, name, description, attributes, price_amount,
                         stock_quantity, status, moderation_hidden_at, created_at)
SELECT ('40000000-0000-4000-8000-0000000000' || suffix)::uuid,
       ('20000000-0000-4000-8000-00000000000' || shop)::uuid,
       ('30000000-0000-4000-8000-00000000000' || category)::uuid,
       name, description, '{"material":"cotton"}'::jsonb, price, stock, status, moderation_at::timestamptz, created_at::timestamptz
FROM (VALUES
  ('01', '1', '1', 'Basic shirt', 'Soft cotton',    10::bigint,  2, 'active', null,         '2026-01-01 00:00:00.123456+00'),
  ('02', '1', '1', 'Pro shirt',   null,   9223372036854775807, 0, 'active', null,         '2026-01-01 00:00:00.123456+00'),
  ('03', '1', '2', 'Travel bag',  null,                    30, 1, 'active', null,         '2026-01-01 00:00:00.123457+00'),
  ('04', '1', '1', 'Draft',       null,                    10, 1, 'draft',  null,         '2026-01-02 00:00:00+00'),
  ('05', '1', '1', 'Hidden',      null,                    10, 1, 'hidden', null,         '2026-01-02 00:00:00+00'),
  ('06', '1', '1', 'Moderated',   null,                    10, 1, 'active', '2026-01-02', '2026-01-02 00:00:00+00'),
  ('07', '2', '1', 'Wrong shop',  null,                    10, 1, 'active', null,         '2026-01-02 00:00:00+00'),
  ('08', '1', '4', 'Inactive category', null,              10, 1, 'active', null,         '2026-01-02 00:00:00+00'),
  ('09', '1', '1', 'No verified image', null,              10, 1, 'active', null,         '2026-01-02 00:00:00+00')
) AS f(suffix, shop, category, name, description, price, stock, status, moderation_at, created_at);

INSERT INTO app.product_images(id, product_id, storage_path, position)
SELECT ('50000000-0000-4000-8000-0000000000' || right(id::text, 2))::uuid,
       id, 'fixture-private-path/' || right(id::text, 2), 0
FROM app.products WHERE name <> 'No verified image';
INSERT INTO app.product_images(id, product_id, storage_path, position) VALUES
  ('50000000-0000-4000-8000-000000000011', '40000000-0000-4000-8000-000000000001', 'fixture-private-path/11', 1);
