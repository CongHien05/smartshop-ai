-- Run with psql -X -w and TLS verify-full against the approved direct test endpoint.
-- The client must pin the hostname and CA. SQL only observes the authenticated session.
BEGIN READ ONLY;
SET LOCAL search_path = pg_catalog;

WITH auth_id AS (
  SELECT attrelid, attnum, atttypid
  FROM pg_attribute
  WHERE attrelid = to_regclass('auth.users')
    AND attname = 'id'
    AND NOT attisdropped
),
observed AS (
  SELECT
    session_user AS login_role,
    current_user AS effective_role,
    current_database() AS database_name,
    current_setting('server_version_num')::integer AS server_version_num,
    current_setting('transaction_read_only') AS read_only,
    inet_server_port() AS server_port,
    pg_is_in_recovery() AS in_recovery,
    (SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()) AS tls,
    principal.rolcanlogin AS role_can_login,
    principal.rolsuper AS role_is_superuser,
    principal.rolcreaterole AS role_can_create_role,
    principal.rolinherit AS role_default_inherit,
    has_database_privilege(principal.oid, current_database(), 'CREATE') AS database_create,
    has_schema_privilege(principal.oid, to_regnamespace('auth')::oid, 'USAGE') AS auth_schema_usage,
    has_column_privilege(principal.oid, auth_id.attrelid, auth_id.attnum, 'REFERENCES') AS auth_id_references,
    EXISTS (
      SELECT 1
      FROM pg_constraint
      WHERE conrelid = auth_id.attrelid
        AND contype = 'p'
        AND conkey = ARRAY[auth_id.attnum]
        AND auth_id.atttypid = 'uuid'::regtype
    ) AS auth_id_uuid_pk,
    to_regnamespace('app')::text AS app_schema,
    to_regnamespace('supabase_migrations')::text AS journal_schema,
    to_regclass('supabase_migrations.schema_migrations')::text AS journal,
    (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')) AS platform_roles,
    (SELECT count(*) FROM pg_roles WHERE rolname IN ('app_owner', 'app_runtime', 'app_writer')) AS app_roles,
    (
      SELECT count(*)
      FROM pg_class AS relation
      JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
      WHERE namespace.nspname = 'public' AND relation.relkind IN ('r', 'p', 'v', 'm', 'f')
    ) AS public_relations
  FROM pg_roles AS principal
  LEFT JOIN auth_id ON true
  WHERE principal.rolname = session_user
)
SELECT observed.*,
  CASE WHEN login_role = 'postgres' AND effective_role = login_role
    AND database_name = 'postgres' AND server_version_num = 170012
    AND server_port = 5432 AND tls AND read_only = 'on' AND NOT in_recovery
    AND role_can_login AND NOT role_is_superuser AND role_can_create_role
    AND database_create AND auth_schema_usage AND auth_id_references AND auth_id_uuid_pk
    AND platform_roles = 3
    THEN 'PASS' ELSE 'BLOCKED'
  END AS executor_gate,
  CASE WHEN app_schema IS NULL AND journal_schema IS NULL AND journal IS NULL
    AND app_roles = 0 AND public_relations = 0
    THEN 'PASS' ELSE 'BLOCKED'
  END AS baseline_gate
FROM observed;

ROLLBACK;
