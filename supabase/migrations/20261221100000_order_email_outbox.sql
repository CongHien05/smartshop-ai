-- Sprint 17B. Run as the migration principal in one transaction.
SET LOCAL ROLE NONE;
CREATE ROLE app_order_email_enqueue NOLOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT NOCREATEROLE NOCREATEDB NOREPLICATION;
CREATE ROLE app_order_email_store NOLOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT NOCREATEROLE NOCREATEDB NOREPLICATION;
CREATE ROLE app_order_email_worker LOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT NOCREATEROLE NOCREATEDB NOREPLICATION PASSWORD NULL;
GRANT app_order_email_enqueue, app_order_email_store TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;

-- Use the authoritative Auth row even when auth.users has RLS enabled.
-- This role has no login and can execute only the lease-bound worker routines.
GRANT USAGE ON SCHEMA auth TO app_order_email_store;
GRANT SELECT (id, email, email_confirmed_at, email_change) ON auth.users TO app_order_email_store;
CREATE POLICY order_email_verified_auth ON auth.users FOR SELECT TO app_order_email_store
  USING (email_confirmed_at IS NOT NULL AND nullif(btrim(email),'') IS NOT NULL
    AND nullif(btrim(email_change),'') IS NULL);

SET LOCAL ROLE app_owner;
SET LOCAL search_path = pg_catalog, pg_temp;
GRANT USAGE, CREATE ON SCHEMA app TO app_order_email_enqueue, app_order_email_store;
GRANT USAGE ON SCHEMA app TO app_order_email_worker;

CREATE TABLE app.order_email_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES app.orders(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  status text NOT NULL CHECK (status IN ('pending','confirmed','shipping','delivered','cancelled')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  template_version smallint NOT NULL DEFAULT 1 CHECK (template_version > 0),
  delivery_state text NOT NULL DEFAULT 'queued'
    CHECK (delivery_state IN ('queued','leased','accepted','skipped','failed','unknown')),
  attempt_count smallint NOT NULL DEFAULT 0 CHECK (attempt_count BETWEEN 0 AND 6),
  available_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  lease_token uuid,
  lease_expires_at timestamptz,
  provider_binding text CHECK (provider_binding IN ('fake','resend')),
  payload_fingerprint text CHECK (payload_fingerprint ~ '^[0-9a-f]{64}$'),
  first_send_at timestamptz,
  delivery_uncertain boolean NOT NULL DEFAULT false,
  provider_message_id text CHECK (provider_message_id ~ '^[A-Za-z0-9_-]{1,128}$'),
  result_code text CHECK (result_code IN
    ('accepted','recipient_unavailable','retry','uncertain','provider_rejected','binding_changed','retry_exhausted','pre_enable')),
  UNIQUE (order_id, status),
  CHECK ((lease_token IS NULL) = (lease_expires_at IS NULL)),
  CHECK ((delivery_state = 'leased') = (lease_token IS NOT NULL)),
  CHECK ((provider_binding IS NULL) = (payload_fingerprint IS NULL)),
  CHECK ((provider_binding IS NULL) = (first_send_at IS NULL)),
  CHECK ((delivery_state = 'accepted') = (provider_message_id IS NOT NULL))
);

CREATE INDEX order_email_outbox_ready ON app.order_email_outbox(available_at, id)
  WHERE delivery_state = 'queued';
CREATE INDEX order_email_outbox_expiring ON app.order_email_outbox(lease_expires_at, id)
  WHERE delivery_state = 'leased';

ALTER TABLE app.order_email_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.order_email_outbox FORCE ROW LEVEL SECURITY;
REVOKE ALL ON app.order_email_outbox
  FROM PUBLIC, anon, authenticated, authenticator, service_role, app_runtime, app_order_email_worker;
GRANT INSERT (order_id,status,created_at), SELECT (order_id,status) ON app.order_email_outbox TO app_order_email_enqueue;
GRANT SELECT, UPDATE (delivery_state,attempt_count,available_at,lease_token,lease_expires_at,
  provider_binding,payload_fingerprint,first_send_at,delivery_uncertain,provider_message_id,result_code)
  ON app.order_email_outbox TO app_order_email_store;
GRANT SELECT (id,buyer_id) ON app.orders TO app_order_email_store;

CREATE POLICY order_email_enqueue ON app.order_email_outbox FOR INSERT TO app_order_email_enqueue WITH CHECK (true);
CREATE POLICY order_email_enrolled ON app.order_email_outbox FOR SELECT TO app_order_email_enqueue USING (status='pending');
CREATE POLICY order_email_store_read ON app.order_email_outbox FOR SELECT TO app_order_email_store USING (true);
CREATE POLICY order_email_store_update ON app.order_email_outbox FOR UPDATE TO app_order_email_store USING (true) WITH CHECK (true);
CREATE POLICY order_email_read_order_owner ON app.orders FOR SELECT TO app_order_email_store USING (true);

SET LOCAL ROLE app_order_email_enqueue;

CREATE FUNCTION app.enqueue_order_email() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp SET row_security = on
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'pending' THEN RETURN NEW; END IF;
  ELSIF NEW.status = OLD.status OR NOT EXISTS (
    SELECT FROM app.order_email_outbox WHERE order_id = NEW.id AND status = 'pending'
  ) THEN
    RETURN NEW;
  END IF;

  INSERT INTO app.order_email_outbox(order_id,status,created_at)
  VALUES (NEW.id,NEW.status,CASE WHEN TG_OP='INSERT' THEN NEW.created_at ELSE clock_timestamp() END)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION app.enqueue_order_email()
  FROM PUBLIC, anon, authenticated, authenticator, service_role, app_runtime, app_order_email_worker;
GRANT EXECUTE ON FUNCTION app.enqueue_order_email() TO app_owner;

SET LOCAL ROLE app_owner;
CREATE TRIGGER order_email_after_change AFTER INSERT OR UPDATE OF status ON app.orders
FOR EACH ROW EXECUTE FUNCTION app.enqueue_order_email();

SET LOCAL ROLE app_order_email_store;

CREATE FUNCTION app.claim_order_email(p_not_before timestamptz) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp SET row_security = on
AS $$
DECLARE
  claimed jsonb;
  tick timestamptz := clock_timestamp();
BEGIN
  IF p_not_before IS NULL OR NOT isfinite(p_not_before) THEN RAISE SQLSTATE '22023'; END IF;
  IF p_not_before > tick THEN RETURN NULL; END IF;

  -- Close exhausted, pre-activation and expired events without dispatching them.
  -- Bound the sweep so a large old backlog cannot dominate one claim.
  WITH abandoned AS (
    SELECT e.id, start.created_at < p_not_before AS pre_enable
    FROM app.order_email_outbox e
    JOIN app.order_email_outbox start ON start.order_id=e.order_id AND start.status='pending'
    WHERE (e.delivery_state='queued' OR (e.delivery_state='leased' AND e.lease_expires_at<=tick))
      AND (start.created_at < p_not_before OR e.attempt_count>=6 OR
        e.created_at + interval '24 hours' <= tick + interval '25 seconds' OR
        e.first_send_at + interval '12 hours' <= tick + interval '25 seconds')
    ORDER BY e.created_at,e.id LIMIT 20 FOR UPDATE OF e SKIP LOCKED
  )
  UPDATE app.order_email_outbox e
    SET delivery_state=CASE
          WHEN e.delivery_uncertain OR (e.delivery_state='leased' AND e.first_send_at IS NOT NULL) THEN 'unknown'
          WHEN a.pre_enable THEN 'skipped' ELSE 'failed' END,
        delivery_uncertain=e.delivery_uncertain OR (e.delivery_state='leased' AND e.first_send_at IS NOT NULL),
        result_code=CASE WHEN a.pre_enable THEN 'pre_enable' ELSE 'retry_exhausted' END,
        lease_token=NULL, lease_expires_at=NULL
  FROM abandoned a WHERE e.id=a.id;

  WITH next AS (
    SELECT e.id
    FROM app.order_email_outbox e
    JOIN app.order_email_outbox start ON start.order_id=e.order_id AND start.status='pending'
    WHERE ((e.delivery_state='queued' AND e.available_at<=tick)
      OR (e.delivery_state='leased' AND e.lease_expires_at<=tick))
      AND start.created_at>=p_not_before
      AND e.attempt_count<6 AND e.created_at+interval '24 hours'>tick+interval '25 seconds'
      AND (e.first_send_at IS NULL OR e.first_send_at+interval '12 hours'>tick+interval '25 seconds')
    ORDER BY e.created_at,e.id LIMIT 1 FOR UPDATE OF e SKIP LOCKED
  )
  UPDATE app.order_email_outbox e
    SET delivery_state='leased', attempt_count=e.attempt_count+1, lease_token=gen_random_uuid(),
        lease_expires_at=tick+interval '90 seconds',
        delivery_uncertain=e.delivery_uncertain OR (e.delivery_state='leased' AND e.first_send_at IS NOT NULL)
    FROM next WHERE e.id=next.id
    RETURNING jsonb_build_object('id',e.id,'lease_token',e.lease_token) INTO claimed;

  RETURN claimed;
END
$$;

CREATE FUNCTION app.resolve_order_email(p_id uuid,p_lease uuid) RETURNS jsonb
LANGUAGE sql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp SET row_security = on
RETURN (
  SELECT jsonb_build_object('order_id',o.id,'status',e.status,'occurred_at',e.created_at,
    'template_version',e.template_version,'recipient',u.email)
  FROM app.order_email_outbox e JOIN app.orders o ON o.id=e.order_id
  LEFT JOIN auth.users u ON u.id=o.buyer_id AND u.email_confirmed_at IS NOT NULL
    AND nullif(btrim(u.email),'') IS NOT NULL AND nullif(btrim(u.email_change),'') IS NULL
  WHERE e.id=p_id AND e.lease_token=p_lease AND e.delivery_state='leased'
    AND e.lease_expires_at>clock_timestamp()+interval '25 seconds'
    AND e.created_at+interval '24 hours'>clock_timestamp()+interval '25 seconds'
    AND (e.first_send_at IS NULL OR e.first_send_at+interval '12 hours'>clock_timestamp()+interval '25 seconds')
);

CREATE FUNCTION app.prepare_order_email(p_id uuid,p_lease uuid,p_provider text,p_fingerprint text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp SET row_security = on
AS $$
BEGIN
  IF p_provider IS NULL OR p_provider NOT IN ('fake','resend')
    OR p_fingerprint IS NULL OR p_fingerprint !~ '^[0-9a-f]{64}$' THEN RAISE SQLSTATE '22023'; END IF;

  UPDATE app.order_email_outbox
  SET provider_binding=coalesce(provider_binding,p_provider),
      payload_fingerprint=coalesce(payload_fingerprint,p_fingerprint),
      first_send_at=coalesce(first_send_at,clock_timestamp())
  WHERE id=p_id AND lease_token=p_lease AND delivery_state='leased'
    AND lease_expires_at>clock_timestamp()+interval '25 seconds'
    AND created_at+interval '24 hours'>clock_timestamp()+interval '25 seconds'
    AND (first_send_at IS NULL OR first_send_at+interval '12 hours'>clock_timestamp()+interval '25 seconds')
    AND (provider_binding IS NULL OR (provider_binding=p_provider AND payload_fingerprint=p_fingerprint));

  RETURN FOUND;
END
$$;

CREATE FUNCTION app.finish_order_email(
  p_id uuid,p_lease uuid,p_outcome text,p_message_id text,p_retry_after integer
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp SET row_security = on
AS $$
DECLARE
  event app.order_email_outbox%ROWTYPE;
  tick timestamptz;
  next_at timestamptz;
  next_state text;
  reason text;
  uncertain boolean;
BEGIN
  IF p_outcome IS NULL OR p_outcome NOT IN ('accepted','skip','retry','uncertain','permanent','binding_changed','unknown')
    OR p_retry_after IS NULL OR p_retry_after NOT BETWEEN 0 AND 86400
    OR (p_outcome='accepted' AND (p_message_id IS NULL OR p_message_id !~ '^[A-Za-z0-9_-]{1,128}$'))
    OR (p_outcome<>'accepted' AND p_message_id IS NOT NULL) THEN RAISE SQLSTATE '22023'; END IF;

  SELECT * INTO event FROM app.order_email_outbox
    WHERE id=p_id AND lease_token=p_lease AND delivery_state='leased' FOR UPDATE;
  tick := clock_timestamp();
  IF NOT FOUND OR event.lease_expires_at<=tick THEN RETURN NULL; END IF;
  IF p_outcome IN ('accepted','retry','uncertain','permanent','unknown') AND event.first_send_at IS NULL
  THEN RAISE SQLSTATE '22023'; END IF;

  uncertain := event.delivery_uncertain OR p_outcome IN ('uncertain','unknown');
  CASE p_outcome
    WHEN 'accepted' THEN next_state := 'accepted'; reason := 'accepted'; uncertain := false;
    WHEN 'skip' THEN
      next_state := CASE WHEN uncertain THEN 'unknown' ELSE 'skipped' END;
      reason := 'recipient_unavailable';
    WHEN 'binding_changed' THEN
      next_state := CASE WHEN uncertain THEN 'unknown' ELSE 'skipped' END;
      reason := 'binding_changed';
    WHEN 'permanent' THEN
      next_state := CASE WHEN uncertain THEN 'unknown' ELSE 'failed' END;
      reason := 'provider_rejected';
    WHEN 'unknown' THEN next_state := 'unknown'; reason := 'uncertain';
    ELSE
      next_at := tick + make_interval(secs => greatest(p_retry_after,
        (ARRAY[60,300,900,3600,10800,10800])[event.attempt_count] * (1 + random() * 0.2)));
      IF event.attempt_count>=6 OR next_at+interval '25 seconds'>=
          least(event.created_at+interval '24 hours',event.first_send_at+interval '12 hours') THEN
        next_state := CASE WHEN uncertain THEN 'unknown' ELSE 'failed' END;
        reason := 'retry_exhausted';
      ELSE
        next_state := 'queued';
        reason := p_outcome;
      END IF;
  END CASE;

  UPDATE app.order_email_outbox
  SET delivery_state=next_state, result_code=reason, delivery_uncertain=uncertain,
      available_at=CASE WHEN next_state='queued' THEN next_at ELSE available_at END,
      lease_token=NULL, lease_expires_at=NULL, provider_message_id=p_message_id
  WHERE id=p_id;

  RETURN next_state;
END
$$;

REVOKE ALL ON FUNCTION app.claim_order_email(timestamptz), app.resolve_order_email(uuid,uuid),
  app.prepare_order_email(uuid,uuid,text,text), app.finish_order_email(uuid,uuid,text,text,integer)
  FROM PUBLIC, anon, authenticated, authenticator, service_role, app_runtime;
GRANT EXECUTE ON FUNCTION app.claim_order_email(timestamptz), app.resolve_order_email(uuid,uuid),
  app.prepare_order_email(uuid,uuid,text,text), app.finish_order_email(uuid,uuid,text,text,integer)
  TO app_order_email_worker;

SET LOCAL ROLE app_owner;
REVOKE CREATE ON SCHEMA app FROM app_order_email_enqueue, app_order_email_store;
SET LOCAL ROLE NONE;
REVOKE app_order_email_enqueue, app_order_email_store FROM CURRENT_USER;
