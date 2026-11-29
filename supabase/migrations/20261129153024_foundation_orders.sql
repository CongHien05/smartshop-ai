-- Database Design v1.0 §4.8–4.13 và §8.1. Chạy bằng role migration của T004
-- trong một transaction. Với psql, dùng --single-transaction.
SET LOCAL ROLE app_owner;

DO $ownership$
BEGIN
  IF current_user <> 'app_owner' THEN
    RAISE EXCEPTION 'T008 yêu cầu SET LOCAL ROLE app_owner trong transaction' USING ERRCODE = '42501';
  END IF;
END
$ownership$;

CREATE TABLE app.addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES app.profiles (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  recipient_name text NOT NULL,
  recipient_phone text NOT NULL,
  address_text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT addresses_recipient_name_check CHECK (recipient_name ~ '[^[:space:]]'),
  CONSTRAINT addresses_recipient_phone_check CHECK (recipient_phone ~ '[^[:space:]]'),
  CONSTRAINT addresses_address_text_check CHECK (address_text ~ '[^[:space:]]')
);

CREATE INDEX addresses_customer_created_at_idx ON app.addresses (customer_id, created_at DESC, id DESC);

CREATE TABLE app.carts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL UNIQUE REFERENCES app.profiles (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app.cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id uuid NOT NULL REFERENCES app.carts (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES app.products (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  quantity integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cart_id, product_id),
  CONSTRAINT cart_items_quantity_check CHECK (quantity > 0)
);

CREATE INDEX cart_items_product_id_idx ON app.cart_items (product_id);

CREATE TABLE app.checkout_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES app.profiles (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  idempotency_key uuid NOT NULL,
  hash_version smallint NOT NULL DEFAULT 1,
  request_hash bytea NOT NULL,
  status text NOT NULL DEFAULT 'processing',
  result_code text,
  finished_at timestamptz,
  replay_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (customer_id, idempotency_key),
  UNIQUE (id, customer_id),
  CONSTRAINT checkout_requests_hash_version_check CHECK (hash_version > 0),
  CONSTRAINT checkout_requests_request_hash_check CHECK (octet_length(request_hash) = 32),
  CONSTRAINT checkout_requests_status_check CHECK (status IN ('processing', 'succeeded', 'rejected')),
  CONSTRAINT checkout_requests_result_code_check CHECK (
    (status = 'rejected' AND result_code IS NOT NULL AND result_code ~ '[^[:space:]]')
    OR (status <> 'rejected' AND result_code IS NULL)
  ),
  -- Tính 24 giờ thực, kể cả khi múi giờ phiên đổi DST.
  CONSTRAINT checkout_requests_replay_window_check CHECK (
    (status = 'processing' AND finished_at IS NULL AND replay_until IS NULL)
    OR (status <> 'processing' AND finished_at IS NOT NULL AND replay_until IS NOT NULL
        AND isfinite(finished_at) AND isfinite(replay_until)
        AND replay_until >= finished_at + interval '24 hours')
  )
);

-- Snapshot giao hàng độc lập với địa chỉ nguồn; nghiệp vụ xác minh địa chỉ lúc checkout.
CREATE TABLE app.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id uuid NOT NULL REFERENCES app.profiles (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  shop_id uuid NOT NULL REFERENCES app.shops (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  checkout_request_id uuid NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending',
  payment_method text NOT NULL,
  total_amount bigint NOT NULL,
  shipping_name text NOT NULL,
  shipping_phone text NOT NULL,
  shipping_address text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, shop_id),
  CONSTRAINT orders_checkout_request_buyer_fkey FOREIGN KEY (checkout_request_id, buyer_id)
    REFERENCES app.checkout_requests (id, customer_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT orders_status_check CHECK (status IN ('pending', 'confirmed', 'shipping', 'delivered', 'cancelled')),
  CONSTRAINT orders_payment_method_check CHECK (payment_method IN ('demo_cod', 'demo_paid')),
  CONSTRAINT orders_total_amount_check CHECK (total_amount >= 0),
  CONSTRAINT orders_shipping_name_check CHECK (shipping_name ~ '[^[:space:]]'),
  CONSTRAINT orders_shipping_phone_check CHECK (shipping_phone ~ '[^[:space:]]'),
  CONSTRAINT orders_shipping_address_check CHECK (shipping_address ~ '[^[:space:]]')
);

CREATE INDEX orders_buyer_created_at_idx ON app.orders (buyer_id, created_at DESC, id DESC);
CREATE INDEX orders_shop_created_at_idx ON app.orders (shop_id, created_at DESC, id DESC);
CREATE INDEX orders_created_at_idx ON app.orders (created_at DESC, id DESC);

CREATE TABLE app.order_items (
  order_id uuid NOT NULL,
  product_id uuid NOT NULL,
  shop_id uuid NOT NULL,
  product_name text NOT NULL,
  unit_price bigint NOT NULL,
  quantity integer NOT NULL,
  PRIMARY KEY (order_id, product_id),
  CONSTRAINT order_items_order_shop_fkey FOREIGN KEY (order_id, shop_id)
    REFERENCES app.orders (id, shop_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT order_items_product_shop_fkey FOREIGN KEY (product_id, shop_id)
    REFERENCES app.products (id, shop_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT order_items_product_name_check CHECK (product_name ~ '[^[:space:]]'),
  CONSTRAINT order_items_unit_price_check CHECK (unit_price >= 0),
  CONSTRAINT order_items_quantity_check CHECK (quantity > 0)
);

CREATE INDEX order_items_product_shop_idx ON app.order_items (product_id, shop_id);

-- Dùng default ACL từ T004. T013 bổ sung policy và grants theo DB §8.
ALTER TABLE app.addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.checkout_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.order_items ENABLE ROW LEVEL SECURITY;

-- Trả về role đăng nhập để CLI ghi migration journal trong cùng transaction.
SET LOCAL ROLE NONE;
