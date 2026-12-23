-- Run only on the local admin governance fixture. Roll back all writes.
BEGIN;
SET LOCAL ROLE app_runtime;
SET LOCAL app.actor_kind = 'authenticated';
DO $$
DECLARE
  admin constant text := '30000000-0000-4000-8000-000000000001';
  buyer constant text := '10000000-0000-4000-8000-000000000002';
  seller constant text := '10000000-0000-4000-8000-000000000001';
  created jsonb;
  account text;
BEGIN
  FOREACH account IN ARRAY ARRAY[buyer, seller] LOOP
    PERFORM set_config('app.actor_id', account, true);
    BEGIN
      PERFORM app.create_category('Đồ chơi', 'do-choi', gen_random_uuid());
      RAISE EXCEPTION 'Non-admin unexpectedly created category';
    EXCEPTION WHEN SQLSTATE 'P0C02' THEN NULL;
    END;
  END LOOP;
  PERFORM set_config('app.actor_id', admin, true);
  created := app.create_category('Đồ chơi', 'do-choi', gen_random_uuid());
  IF created->>'name' <> 'Đồ chơi' OR created->>'slug' <> 'do-choi' THEN
    RAISE EXCEPTION 'Unexpected category response';
  END IF;
  BEGIN
    PERFORM app.create_category('Duplicate', 'do-choi', gen_random_uuid());
    RAISE EXCEPTION 'Duplicate accepted';
  EXCEPTION WHEN SQLSTATE 'P0C03' THEN NULL;
  END;
  PERFORM set_config('app.actor_kind', 'guest', true);
  PERFORM set_config('app.actor_id', '', true);
  IF NOT EXISTS (SELECT 1 FROM app.categories WHERE id = (created->>'id')::uuid) THEN
    RAISE EXCEPTION 'Created category not publicly visible';
  END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
  IF (SELECT count(*) FROM app.audit_logs WHERE action = 'create_category' AND target_type = 'category') <> 1 THEN
    RAISE EXCEPTION 'Missing or duplicate audit action';
  END IF;
END $$;
ROLLBACK;
