-- Sprint 19B: the approved one-event worker must not sweep older queued events.
SET LOCAL ROLE NONE;
GRANT app_order_email_store TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;
SET LOCAL ROLE app_owner;
GRANT CREATE ON SCHEMA app TO app_order_email_store;
SET LOCAL ROLE app_order_email_store;
SET LOCAL search_path = pg_catalog, pg_temp;

CREATE OR REPLACE FUNCTION app.claim_order_email(p_not_before timestamptz) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp SET row_security = on
AS $$
DECLARE
  claimed jsonb;
  requested_id uuid := nullif(pg_catalog.current_setting('app.order_email_claim_id', true), '')::uuid;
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
    WHERE (requested_id IS NULL OR e.id=requested_id)
      AND (e.delivery_state='queued' OR (e.delivery_state='leased' AND e.lease_expires_at<=tick))
      AND (start.created_at < p_not_before OR e.attempt_count>=6 OR
        e.created_at + interval '24 hours' <= tick + interval '35 seconds' OR
        e.first_send_at + interval '12 hours' <= tick + interval '35 seconds')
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
    WHERE (requested_id IS NULL OR e.id=requested_id)
      AND ((e.delivery_state='queued' AND e.available_at<=tick)
      OR (e.delivery_state='leased' AND e.lease_expires_at<=tick))
      AND start.created_at>=p_not_before
      AND e.attempt_count<6 AND e.created_at+interval '24 hours'>tick+interval '35 seconds'
      AND (e.first_send_at IS NULL OR e.first_send_at+interval '12 hours'>tick+interval '35 seconds')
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

SET LOCAL ROLE app_owner;
REVOKE CREATE ON SCHEMA app FROM app_order_email_store;
SET LOCAL ROLE NONE;
REVOKE app_order_email_store FROM CURRENT_USER;
