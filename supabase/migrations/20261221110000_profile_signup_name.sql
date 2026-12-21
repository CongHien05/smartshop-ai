-- Sprint 19B: preserve verified signup display name with the existing profile RPC.
SET LOCAL ROLE NONE;
GRANT app_writer TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;
SET LOCAL ROLE app_owner;
GRANT CREATE ON SCHEMA app TO app_writer;
SET LOCAL ROLE app_writer;
SET LOCAL search_path = pg_catalog, pg_temp;

CREATE OR REPLACE FUNCTION app.ensure_profile() RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  actor_kind text := pg_catalog.current_setting('app.actor_kind', true);
  raw_actor text := pg_catalog.current_setting('app.actor_id', true);
  actor uuid;
  v_created_id uuid;
  v_signup_name text := pg_catalog.btrim(pg_catalog.current_setting('app.signup_display_name', true));
  v_profile record;
  v_roles jsonb;
BEGIN
  IF actor_kind IS DISTINCT FROM 'authenticated'
     OR raw_actor IS NULL
     OR raw_actor !~ '^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
     OR raw_actor = '00000000-0000-0000-0000-000000000000' THEN
    RAISE EXCEPTION 'Identity access denied' USING ERRCODE = 'P0C02';
  END IF;

  actor := raw_actor::uuid;

  INSERT INTO app.profiles (id)
  VALUES (actor)
  ON CONFLICT (id) DO NOTHING
  RETURNING id INTO v_created_id;

  IF v_created_id IS NOT NULL THEN
    INSERT INTO app.user_roles (user_id, role)
    VALUES (actor, 'customer')
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;

  -- Initialize only a missing name; a concurrent or previous explicit edit wins.
  IF pg_catalog.char_length(v_signup_name) BETWEEN 2 AND 120
     AND v_signup_name !~ '[[:cntrl:]]' THEN
    UPDATE app.profiles SET display_name = v_signup_name, updated_at = pg_catalog.now()
    WHERE id = actor AND display_name IS NULL;
  END IF;

  SELECT p.id, p.display_name
  INTO v_profile
  FROM app.profiles p
  WHERE p.id = actor;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found' USING ERRCODE = 'P0A01';
  END IF;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      r.role
      ORDER BY CASE r.role
        WHEN 'customer' THEN 1
        WHEN 'seller' THEN 2
        WHEN 'admin' THEN 3
        ELSE 4
      END
    ),
    '[]'::jsonb
  )
  INTO v_roles
  FROM app.user_roles r
  WHERE r.user_id = actor;

  RETURN pg_catalog.jsonb_build_object(
    'id', v_profile.id,
    'display_name', v_profile.display_name,
    'roles', v_roles
  );
END;
$$;

SET LOCAL ROLE app_owner;
REVOKE CREATE ON SCHEMA app FROM app_writer;
SET LOCAL ROLE NONE;
REVOKE app_writer FROM CURRENT_USER;
