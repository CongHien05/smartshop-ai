-- psql target guard for T005. Run before schema_constraints_test.sql in the same
-- dedicated psql process with -X -w -v ON_ERROR_STOP=1 and the direct Test endpoint.
\getenv t010_seller_a SMARTSHOP_T010_SELLER_A
SET statement_timeout = '15s';
SET lock_timeout = '5s';

BEGIN READ ONLY;
SET LOCAL search_path = pg_catalog;

-- gset requires exactly one row and suppresses the shop UUID in the output.
SELECT s.id::text AS t010_shop_id
FROM app.shops s
JOIN auth.users u ON u.id = s.owner_id
JOIN app.user_roles r ON r.user_id = u.id AND r.role = 'seller'
WHERE s.owner_id = :'t010_seller_a'::uuid
  AND s.name = 'T010 Shop A'
  AND u.email = 't010-seller-a@example.test'
  AND u.email_confirmed_at IS NOT NULL
  AND current_database() = 'postgres'
  AND session_user = 'postgres'
  AND current_user = 'postgres'
  AND inet_server_port() = 5432
  AND (SELECT oid FROM pg_database WHERE datname = current_database()) = 5
  AND EXISTS (SELECT 1 FROM pg_stat_ssl WHERE pid = pg_backend_pid() AND ssl)
\gset

ROLLBACK;

SELECT pg_catalog.set_config('smartshop_test.synthetic_shop_id', :'t010_shop_id', false) <> '' AS t010_shop_bound;
