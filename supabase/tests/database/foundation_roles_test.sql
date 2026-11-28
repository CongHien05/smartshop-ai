-- Run after T004 in a standalone session on a disposable PostgreSQL database.
-- Use the migration principal, with Supabase API roles present, and stop on the first error.
-- The probes are rolled back. Do not run this file against hosted environments in T004.
BEGIN;
SET LOCAL search_path = pg_catalog;

DO $test$
DECLARE
  app_role name;
BEGIN
  IF (
    SELECT pg_get_userbyid(nspowner)
    FROM pg_namespace
    WHERE nspname = 'app'
  ) IS DISTINCT FROM 'app_owner' THEN
    RAISE EXCEPTION 'app schema must be owned by app_owner';
  END IF;

  FOREACH app_role IN ARRAY ARRAY['app_owner', 'app_runtime', 'app_writer']::name[]
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_roles
      WHERE rolname = app_role
        AND rolcanlogin = (app_role = 'app_runtime')
        AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolinherit OR rolreplication OR rolbypassrls)
    ) THEN
      RAISE EXCEPTION 'Unexpected role attributes for %', app_role;
    END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1
    FROM pg_auth_members AS membership
    JOIN pg_roles AS member_role ON member_role.oid = membership.member
    WHERE member_role.rolname IN ('app_runtime', 'app_writer')
  ) THEN
    RAISE EXCEPTION 'Runtime and writer must have no role memberships';
  END IF;

  IF NOT pg_has_role(current_user, 'app_owner', 'SET') THEN
    RAISE EXCEPTION 'The migration principal must be able to SET ROLE app_owner';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_roles AS api_role
    CROSS JOIN pg_roles AS app_role_target
    WHERE api_role.rolname IN ('anon', 'authenticated', 'authenticator', 'service_role')
      AND app_role_target.rolname IN ('app_owner', 'app_runtime', 'app_writer')
      AND pg_has_role(api_role.oid, app_role_target.oid, 'SET')
  ) THEN
    RAISE EXCEPTION 'A Data API role can SET ROLE to an application role';
  END IF;

  FOREACH app_role IN ARRAY ARRAY['app_runtime', 'app_writer']::name[]
  LOOP
    IF NOT has_schema_privilege(app_role, 'app', 'USAGE')
      OR has_schema_privilege(app_role, 'app', 'CREATE') THEN
      RAISE EXCEPTION 'Expected USAGE only on app for %', app_role;
    END IF;
  END LOOP;

  FOREACH app_role IN ARRAY ARRAY['anon', 'authenticated', 'authenticator', 'service_role']::name[]
  LOOP
    IF has_schema_privilege(app_role, 'app', 'USAGE, CREATE') THEN
      RAISE EXCEPTION 'Unexpected app schema access for %', app_role;
    END IF;
  END LOOP;
END
$test$;

SET LOCAL ROLE app_owner;

CREATE TABLE app.t004_table_probe (id bigint);
CREATE SEQUENCE app.t004_sequence_probe;
CREATE FUNCTION app.t004_function_probe() RETURNS integer
  LANGUAGE sql SECURITY INVOKER SET search_path = ''
  AS 'SELECT 1';

DO $test$
DECLARE
  app_role name;
BEGIN
  IF (
    SELECT count(*)
    FROM pg_class
    WHERE oid IN ('app.t004_table_probe'::regclass, 'app.t004_sequence_probe'::regclass)
      AND relowner = 'app_owner'::regrole
  ) <> 2 OR NOT EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE oid = 'app.t004_function_probe()'::regprocedure
      AND proowner = 'app_owner'::regrole
  ) THEN
    RAISE EXCEPTION 'All probe objects must be owned by app_owner';
  END IF;

  FOREACH app_role IN ARRAY ARRAY['anon', 'authenticated', 'authenticator', 'service_role', 'app_runtime', 'app_writer']::name[]
  LOOP
    IF has_table_privilege(app_role, 'app.t004_table_probe', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
      OR has_sequence_privilege(app_role, 'app.t004_sequence_probe', 'USAGE, SELECT, UPDATE')
      OR has_function_privilege(app_role, 'app.t004_function_probe()', 'EXECUTE') THEN
      RAISE EXCEPTION 'Unexpected default app object privileges for %', app_role;
    END IF;
  END LOOP;
END
$test$;

ROLLBACK;
