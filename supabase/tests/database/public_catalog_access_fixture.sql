-- Run in the dedicated loopback database with psql -X -v ON_ERROR_STOP=1 -1.
-- Reuse the isolated dataset. Discard every fixture policy and privilege before
-- committing so the activation suite can only read via the actual migration.
\ir public_catalog_fixture.sql

DROP POLICY catalog_fixture_read ON app.categories;
DROP POLICY catalog_fixture_read ON app.products;
DROP POLICY catalog_fixture_read ON app.shops;
DROP POLICY catalog_fixture_read ON app.user_roles;
DROP POLICY catalog_fixture_read ON app.product_images;
DROP OWNED BY catalog_test_reader;
DROP ROLE catalog_test_reader;
