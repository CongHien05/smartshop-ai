-- Allow Admins to create active categories through the existing audited API.
SET LOCAL ROLE NONE;
GRANT app_writer TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;
SET LOCAL ROLE app_owner;
GRANT CREATE ON SCHEMA app TO app_writer;
GRANT INSERT (id, name, slug) ON app.categories TO app_writer;
CREATE POLICY writer_admin_categories_insert ON app.categories
FOR INSERT TO app_writer WITH CHECK ((SELECT app.is_authenticated_admin()) AND is_active);

ALTER TABLE app.audit_logs DROP CONSTRAINT audit_logs_action_target_check;
ALTER TABLE app.audit_logs ADD CONSTRAINT audit_logs_action_target_check CHECK (
  (action IN ('approve_seller', 'reject_seller') AND target_type = 'seller_application')
  OR (action = 'hide_content' AND target_type IN ('product', 'video', 'product_review'))
  OR (action IN ('suspend_account', 'reactivate_account') AND target_type = 'profile')
  OR (action = 'create_category' AND target_type = 'category')
);

SET LOCAL ROLE app_writer;
CREATE FUNCTION app.create_category(p_name text, p_slug text, p_request uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp SET row_security = on
AS $$
DECLARE
  actor uuid := app.admin_writer_actor_id();
  category_id uuid := gen_random_uuid();
BEGIN
  IF actor IS NULL OR NOT app.session_account_active() THEN RAISE SQLSTATE 'P0C02'; END IF;
  IF p_name IS NULL OR char_length(btrim(p_name)) NOT BETWEEN 1 AND 100
    OR p_slug IS NULL OR char_length(p_slug) NOT BETWEEN 1 AND 100
    OR p_slug COLLATE "C" !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR p_request IS NULL THEN
    RAISE SQLSTATE '22023';
  END IF;
  BEGIN
    INSERT INTO app.categories (id, name, slug) VALUES (category_id, btrim(p_name), p_slug);
  EXCEPTION WHEN unique_violation THEN
    RAISE SQLSTATE 'P0C03';
  END;
  INSERT INTO app.audit_logs (actor_id, action, target_type, target_id, request_id)
    VALUES (actor, 'create_category', 'category', category_id, p_request);
  RETURN jsonb_build_object('id', category_id, 'name', btrim(p_name), 'slug', p_slug);
END
$$;

REVOKE ALL ON FUNCTION app.create_category(text, text, uuid)
FROM PUBLIC, anon, authenticated, authenticator, service_role, app_runtime;
GRANT EXECUTE ON FUNCTION app.create_category(text, text, uuid) TO app_runtime;
SET LOCAL ROLE app_owner;
REVOKE CREATE ON SCHEMA app FROM app_writer;
SET LOCAL ROLE NONE;
GRANT app_writer TO CURRENT_USER WITH INHERIT FALSE, SET FALSE;
