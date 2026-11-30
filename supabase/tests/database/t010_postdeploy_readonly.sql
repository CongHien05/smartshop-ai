-- T010 acceptance after the five migrations, before Auth fixtures, seed, or later grants.
-- Use the approved direct test endpoint with verify-full. Run this file with psql -X -w -f
-- in a fresh session. The separate Data API check is in the hosted-readiness runbook.
\set ON_ERROR_STOP on
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL search_path = pg_catalog;
SET LOCAL statement_timeout = '15s';

SELECT session_user AS login_role, current_user AS effective_role, current_database() AS database_name,
       current_setting('transaction_read_only') AS read_only,
       (SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()) AS tls;

SELECT coalesce(
  has_column_privilege(current_user, to_regclass('supabase_migrations.schema_migrations'), 'version', 'SELECT'),
  false
) AS journal_readable
\gset
\if :journal_readable
SELECT CASE WHEN array_agg(version ORDER BY version) = ARRAY[
         '20261128180238', '20261129150817', '20261129152232', '20261129153024', '20261129153925'
       ] THEN 'PASS' ELSE 'FAIL' END AS journal_gate,
       count(*) AS journal_count, array_agg(version ORDER BY version) AS journal_versions
FROM supabase_migrations.schema_migrations;
\else
SELECT 'BLOCKED' AS journal_gate, 'Journal absent or not readable' AS detail;
\endif

\ir schema_test.sql

WITH app_relations AS (
  SELECT relation.*
  FROM pg_class AS relation
  WHERE relnamespace = to_regnamespace('app')
)
SELECT (SELECT pg_get_userbyid(nspowner) FROM pg_namespace WHERE nspname = 'app') AS schema_owner,
       count(*) FILTER (WHERE relkind IN ('r', 'p')) AS app_tables,
       count(*) FILTER (WHERE relkind IN ('r', 'p') AND relrowsecurity) AS tables_with_rls,
       count(*) FILTER (WHERE relkind IN ('r', 'p', 'i', 'I')
                        AND pg_get_userbyid(relowner) <> 'app_owner') AS wrong_table_or_index_owner,
       (SELECT count(*) FROM pg_policy WHERE polrelid IN (SELECT oid FROM app_relations)) AS policy_count
FROM app_relations;

SELECT pg_has_role(current_user, to_regrole('app_owner')::oid, 'SET') AS executor_can_set_owner,
       pg_has_role(current_user, to_regrole('app_owner')::oid, 'USAGE') AS executor_inherits_owner,
       has_table_privilege(current_user, to_regclass('supabase_migrations.schema_migrations'), 'INSERT') AS executor_journal_insert,
       has_table_privilege(to_regrole('app_owner')::oid, to_regclass('supabase_migrations.schema_migrations'), 'INSERT') AS app_owner_journal_insert;

WITH restricted_roles(role_name, expected_schema_usage) AS (
  VALUES ('anon', false), ('authenticated', false), ('authenticator', false), ('service_role', false),
         ('app_runtime', true), ('app_writer', true)
), app_tables AS (
  SELECT oid FROM pg_class WHERE relnamespace = to_regnamespace('app') AND relkind IN ('r', 'p')
), role_acl AS (
  SELECT restricted.role_name, actual.oid IS NOT NULL AS role_exists, restricted.expected_schema_usage,
         has_schema_privilege(actual.oid, to_regnamespace('app')::oid, 'USAGE') AS schema_usage,
         has_schema_privilege(actual.oid, to_regnamespace('app')::oid, 'CREATE') AS schema_create,
         EXISTS (
           SELECT 1 FROM app_tables
           WHERE has_table_privilege(actual.oid, oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
              OR has_any_column_privilege(actual.oid, oid, 'SELECT, INSERT, UPDATE, REFERENCES')
         ) AS any_table_or_column_access,
         actual.rolbypassrls AS bypass_rls
  FROM restricted_roles AS restricted
  LEFT JOIN pg_roles AS actual ON actual.rolname = restricted.role_name
)
SELECT *, CASE WHEN role_exists AND schema_usage = expected_schema_usage AND NOT schema_create
                 AND NOT any_table_or_column_access AND (NOT expected_schema_usage OR NOT bypass_rls)
               THEN 'PASS' ELSE 'FAIL' END AS acl_gate
FROM role_acl
ORDER BY role_name;

SELECT NOT EXISTS (
  SELECT 1
  FROM pg_namespace AS namespace
  CROSS JOIN LATERAL aclexplode(coalesce(namespace.nspacl, acldefault('n', namespace.nspowner))) AS acl
  WHERE namespace.nspname = 'app' AND acl.grantee = 0
) AS no_public_schema_grant;

-- A schema-specific default adds to the global/default ACL. Check both scopes.
WITH owner_role AS (
  SELECT oid FROM pg_roles WHERE rolname = 'app_owner'
), object_kinds(kind, catalog_type, builtin_type) AS (
  VALUES ('table', 'r'::"char", 'r'::"char"), ('sequence', 'S'::"char", 's'::"char"),
         ('function', 'f'::"char", 'f'::"char")
), defaults AS (
  SELECT kind, owner.oid AS owner_oid, coalesce(entry.defaclacl, acldefault(builtin_type, owner.oid)) AS acl
  FROM owner_role AS owner CROSS JOIN object_kinds
  LEFT JOIN pg_default_acl AS entry ON entry.defaclrole = owner.oid
    AND entry.defaclobjtype = catalog_type AND entry.defaclnamespace = 0
  UNION ALL
  SELECT kind, owner.oid, entry.defaclacl
  FROM owner_role AS owner CROSS JOIN object_kinds
  JOIN pg_default_acl AS entry ON entry.defaclrole = owner.oid
    AND entry.defaclobjtype = catalog_type AND entry.defaclnamespace = to_regnamespace('app')
)
SELECT kind, count(*) FILTER (WHERE exploded.grantee <> defaults.owner_oid) AS non_owner_default_grants
FROM defaults
LEFT JOIN LATERAL aclexplode(defaults.acl) AS exploded ON true
GROUP BY kind
ORDER BY kind;

ROLLBACK;
