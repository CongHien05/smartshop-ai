-- Sprint 24: authenticated buyers can read their own latest seller application.
SET LOCAL ROLE NONE;
GRANT app_writer TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;
SET LOCAL ROLE app_owner;
GRANT CREATE ON SCHEMA app TO app_writer;
SET LOCAL ROLE app_writer;

CREATE FUNCTION app.read_own_seller_application() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = on
AS $$
DECLARE
  actor uuid := app.cart_writer_buyer_id();
  application jsonb;
BEGIN
  IF actor IS NULL OR NOT app.session_account_active() THEN
    RAISE EXCEPTION 'Seller application access denied' USING ERRCODE = 'P0C02';
  END IF;

  SELECT jsonb_build_object(
    'id', a.id,
    'customer_id', a.customer_id,
    'status', a.status,
    'created_at', a.created_at,
    'reviewed_at', a.reviewed_at
  ) INTO application
  FROM app.seller_applications a
  WHERE a.customer_id = actor
  ORDER BY a.created_at DESC, a.id DESC
  LIMIT 1;

  RETURN jsonb_build_object('application', application);
END
$$;

REVOKE ALL ON FUNCTION app.read_own_seller_application()
FROM PUBLIC, anon, authenticated, authenticator, service_role, app_runtime;
GRANT EXECUTE ON FUNCTION app.read_own_seller_application() TO app_runtime;
SET LOCAL ROLE app_owner;
REVOKE CREATE ON SCHEMA app FROM app_writer;
SET LOCAL ROLE NONE;
GRANT app_writer TO CURRENT_USER WITH INHERIT FALSE, SET FALSE;
