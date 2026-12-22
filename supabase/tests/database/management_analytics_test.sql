-- Run after Admin governance and management analytics fixtures. All test writes roll back.
BEGIN;
SET LOCAL ROLE app_runtime;
SET LOCAL app.actor_kind = 'authenticated';

DO $$
DECLARE
  admin constant text := '30000000-0000-4000-8000-000000000001';
  seller constant text := '10000000-0000-4000-8000-000000000001';
  buyer constant text := '10000000-0000-4000-8000-000000000002';
  other_seller constant text := '10000000-0000-4000-8000-000000000003';
  shop constant uuid := '20000000-0000-4000-8000-000000000001';
  product constant uuid := '40000000-0000-4000-8000-000000000011';
  video constant uuid := '60000000-0000-4000-8000-000000000001';
  order_id constant uuid := 'd0000000-0000-4000-8000-000000000006';
  other_order constant uuid := 'd0000000-0000-4000-8000-000000000005';
  pending_order constant uuid := 'd0000000-0000-4000-8000-000000000002';
  buyer_line constant uuid[] := ARRAY['80000000-0000-4000-8000-000000000023'::uuid];
  buyer_address constant uuid := '90000000-0000-4000-8000-000000000011';
  local_today date := (now() AT TIME ZONE INTERVAL '+07:00')::date;
  data jsonb;
  page1 jsonb;
  page2 jsonb;
  ranked jsonb;
  stock_before integer;
  suspensions_before integer;
BEGIN
  PERFORM set_config('app.actor_id', admin, true);
  data := app.admin_dashboard();
  IF data->>'users' <> '10' OR data->>'shops' <> '4' OR data->>'sellers' <> '3' OR data->>'products' <> '12'
    OR data->>'videos' <> '1' OR data->>'orders' <> '30' OR data#>>'{revenue,gross}' <> '3450000'
    OR data#>>'{revenue,undated_count}' <> '1' OR data#>>'{revenue,undated_gross}' <> '450000' THEN
    RAISE EXCEPTION 'Wrong admin counts or undated revenue: %', data;
  END IF;
  IF app.read_management_order(order_id)->>'shipping_name' <> 'Buyer B Order 6' THEN
    RAISE EXCEPTION 'Missing Admin order details';
  END IF;
  page1 := app.list_management('orders', 'Khách QA', NULL, NULL, 1, NULL, NULL);
  page2 := app.list_management('orders', 'Khách QA', NULL, NULL, 1,
    (page1->0->>'created_at')::timestamptz, (page1->0->>'id')::uuid);
  IF jsonb_array_length(page1) <> 2 OR jsonb_array_length(page2) <> 2
    OR page1->1->>'id' <> page2->0->>'id' OR page1->0->>'id' = page2->0->>'id' THEN
    RAISE EXCEPTION 'Invalid keyset page';
  END IF;

  PERFORM set_config('app.actor_id', seller, true);
  BEGIN
    PERFORM app.admin_dashboard();
    RAISE EXCEPTION 'Seller read Admin dashboard';
  EXCEPTION WHEN SQLSTATE 'P0C02' THEN NULL;
  END;
  data := app.seller_analytics();
  stock_before := (data#>>'{stock,units}')::integer;
  SELECT value INTO ranked FROM jsonb_array_elements(data->'best_sellers') WHERE value->>'product_id' = product::text;
  IF data->>'orders' <> '28' OR data#>>'{statuses,delivered}' <> '12' OR data#>>'{statuses,shipping}' <> '4'
    OR data#>>'{revenue,gross}' <> '3000000' OR ranked->>'quantity' <> '24' OR jsonb_array_length(data#>'{revenue,monthly}') <> 12 THEN
    RAISE EXCEPTION 'Wrong shop-only analytics: %', data;
  END IF;
  IF (SELECT count(*) FROM jsonb_array_elements(data#>'{revenue,daily}')
      WHERE value->>'period' IN ((local_today - 2)::text, (local_today - 1)::text) AND value->>'amount' = '1500000') <> 2 THEN
    RAISE EXCEPTION 'Revenue must split at Vietnam midnight without using order creation time';
  END IF;
  BEGIN
    PERFORM app.read_seller_order(other_order);
    RAISE EXCEPTION 'Seller read a different shop order';
  EXCEPTION WHEN SQLSTATE 'P0A01' THEN NULL;
  END;
  PERFORM app.advance_seller_order(order_id, 'shipping');
  PERFORM app.advance_seller_order(order_id, 'delivered');
  IF app.seller_analytics()#>>'{revenue,gross}' <> '3000020' THEN
    RAISE EXCEPTION 'A new delivery transition did not update revenue';
  END IF;
  PERFORM set_config('app.actor_id', admin, true);
  IF (app.read_management_order(order_id)->>'delivered_at')::timestamptz IS NULL THEN
    RAISE EXCEPTION 'Missing live delivery timestamp';
  END IF;
  PERFORM set_config('app.actor_id', buyer, true);
  PERFORM app.quote_checkout(buyer_line, buyer_address, 'demo_cod');
  PERFORM set_config('app.actor_id', admin, true);
  suspensions_before := jsonb_array_length(app.list_management('audit', seller, 'suspend_account', NULL, 20, NULL, NULL));
  PERFORM app.set_account_suspension(seller::uuid, true, gen_random_uuid());
  PERFORM app.set_account_suspension(seller::uuid, true, gen_random_uuid());
  IF jsonb_array_length(app.list_management('audit', seller, 'suspend_account', NULL, 20, NULL, NULL)) <> suspensions_before + 1 THEN
    RAISE EXCEPTION 'Suspension must write one audit event';
  END IF;
  BEGIN
    PERFORM app.set_account_suspension(admin::uuid, true, gen_random_uuid());
    RAISE EXCEPTION 'Admin suspended';
  EXCEPTION WHEN SQLSTATE 'P0C02' THEN NULL;
  END;

  PERFORM set_config('app.actor_id', seller, true);
  IF app.session_account_active() OR app.seller_has_shop_access() OR app.cart_has_buyer_access() THEN
    RAISE EXCEPTION 'Suspended seller used existing session';
  END IF;
  BEGIN
    PERFORM app.seller_analytics();
    RAISE EXCEPTION 'Suspended seller read analytics';
  EXCEPTION WHEN SQLSTATE 'P0C02' THEN NULL;
  END;
  PERFORM set_config('app.actor_id', buyer, true);
  IF app.read_buyer_order(order_id)->>'status' IS DISTINCT FROM 'delivered' THEN
    RAISE EXCEPTION 'Buyer lost past order when Seller suspended';
  END IF;
  BEGIN
    PERFORM app.quote_checkout(buyer_line, buyer_address, 'demo_cod');
    RAISE EXCEPTION 'Suspended Seller accepted a new checkout quote';
  EXCEPTION WHEN SQLSTATE 'P0C01' THEN NULL;
  END;
  IF app.cancel_buyer_order(pending_order)->>'status' IS DISTINCT FROM 'cancelled' THEN
    RAISE EXCEPTION 'Buyer could not cancel a pending order during suspension';
  END IF;

  PERFORM set_config('app.actor_kind', 'guest', true);
  PERFORM set_config('app.actor_id', '', true);
  IF EXISTS(SELECT FROM app.public_catalog_shops WHERE id = shop)
    OR EXISTS(SELECT FROM app.public_catalog_products WHERE id = product) THEN
    RAISE EXCEPTION 'Suspended Seller visible in guest catalog';
  END IF;
  BEGIN
    PERFORM app.resolve_public_video_path(video);
    RAISE EXCEPTION 'Suspended Seller can still serve fresh playback';
  EXCEPTION WHEN SQLSTATE 'P0V02' THEN NULL;
  END;

  PERFORM set_config('app.actor_kind', 'authenticated', true);
  PERFORM set_config('app.actor_id', admin, true);
  PERFORM app.set_account_suspension(seller::uuid, false, gen_random_uuid());
  PERFORM set_config('app.actor_id', buyer, true);
  PERFORM app.quote_checkout(buyer_line, buyer_address, 'demo_cod');
  PERFORM set_config('app.actor_id', seller, true);
  data := app.seller_analytics();
  IF NOT app.seller_has_shop_access() OR data#>>'{revenue,gross}' IS DISTINCT FROM '3000020'
    OR (data#>>'{stock,units}')::integer IS DISTINCT FROM stock_before + 1 THEN
    RAISE EXCEPTION 'Reactivation failed to restore Seller access and history';
  END IF;
  PERFORM set_config('app.actor_id', other_seller, true);
  IF app.seller_analytics()#>>'{revenue,gross}' <> '450000' THEN
    RAISE EXCEPTION 'Cross-shop totals leaked';
  END IF;
END
$$;
ROLLBACK;
