-- Extend the seeded Admin governance fixture in the dedicated loopback database.
DO $$
BEGIN
  IF current_database() <> 'smartshop_catalog_test' OR inet_server_addr() <> '127.0.0.1'::inet THEN
    RAISE EXCEPTION 'Expected the disposable loopback fixture database';
  END IF;
END
$$;

WITH cases AS (
  SELECT n, gen_random_uuid() AS id, gen_random_uuid() AS idempotency_key,
    '10000000-0000-4000-8000-000000000002'::uuid AS buyer_id,
    '20000000-0000-4000-8000-000000000001'::uuid AS shop_id,
    ((now() AT TIME ZONE INTERVAL '+07:00')::date - 1)::timestamp AT TIME ZONE INTERVAL '+07:00' AS vietnam_midnight
  FROM generate_series(1, 24) n
), requests AS (
  INSERT INTO app.checkout_requests (id, customer_id, idempotency_key, hash_version, request_hash, status, finished_at, replay_until)
  SELECT id, buyer_id, idempotency_key, 1, decode(repeat('09', 32), 'hex'), 'succeeded',
    now() - interval '30 days', now() - interval '29 days' FROM cases
  RETURNING id
), orders AS (
  INSERT INTO app.orders (buyer_id, shop_id, checkout_request_id, status, payment_method, total_amount,
    shipping_name, shipping_phone, shipping_address, created_at, delivered_at)
  SELECT c.buyer_id, c.shop_id, c.id,
    CASE WHEN n <= 12 THEN 'delivered' WHEN n <= 16 THEN 'shipping' ELSE 'pending' END,
    'demo_cod', 250000, 'Khách QA Sprint 23', '+84900000230', '23 đường Demo, TP. Hồ Chí Minh',
    now() - interval '30 days',
    CASE WHEN n <= 6 THEN vietnam_midnight - interval '1 second' WHEN n <= 12 THEN vietnam_midnight END
  FROM cases c JOIN requests r ON r.id = c.id
  RETURNING id, shop_id
)
INSERT INTO app.order_items (order_id, product_id, shop_id, product_name, unit_price, quantity)
SELECT id, '40000000-0000-4000-8000-000000000011', shop_id, 'Áo hoodie', 125000, 2 FROM orders;
