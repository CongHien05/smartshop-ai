-- Database Design v1.0 §8.1. Use the authorized migration role on a fresh baseline.
-- The migration principal needs CREATEROLE and CREATE on the database (PostgreSQL 16+).
-- Existing names should cause a failure so the operator can review the actual baseline.
CREATE ROLE app_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
CREATE ROLE app_writer NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
CREATE ROLE app_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;

-- The migration principal receives SET and INHERIT. Future app DDL should use
-- SET LOCAL ROLE app_owner in the migration transaction so default ACLs apply.
-- Provision runtime credentials separately.
GRANT app_owner TO CURRENT_USER WITH INHERIT TRUE, SET TRUE;
CREATE SCHEMA app AUTHORIZATION app_owner;

REVOKE ALL PRIVILEGES ON SCHEMA app FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA app TO app_runtime, app_writer;

-- PostgreSQL adds per-schema defaults to global defaults. Remove the creator's global
-- defaults, including PUBLIC EXECUTE on functions. app_owner is dedicated to app objects.
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner
  REVOKE ALL PRIVILEGES ON TABLES FROM PUBLIC, anon, authenticated, service_role, app_runtime, app_writer;
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner
  REVOKE ALL PRIVILEGES ON SEQUENCES FROM PUBLIC, anon, authenticated, service_role, app_runtime, app_writer;
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner
  REVOKE ALL PRIVILEGES ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role, app_runtime, app_writer;
