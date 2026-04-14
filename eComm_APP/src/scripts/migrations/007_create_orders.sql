-- Migration: 007_create_orders
DO $$ BEGIN
  CREATE TYPE order_status AS ENUM (
    'PENDING_PAYMENT', 'PAYMENT_FAILED', 'CONFIRMED',
    'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS orders (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id                UUID NOT NULL REFERENCES stores(id),
  user_id                 UUID REFERENCES users(id),
  order_number            VARCHAR(30) NOT NULL,
  status                  order_status NOT NULL DEFAULT 'PENDING_PAYMENT',
  subtotal                NUMERIC(10,2) NOT NULL,
  shipping_amount         NUMERIC(10,2) NOT NULL DEFAULT 0,
  tax_amount              NUMERIC(10,2) NOT NULL DEFAULT 0,
  discount_amount         NUMERIC(10,2) NOT NULL DEFAULT 0,
  total                   NUMERIC(10,2) NOT NULL,
  currency                CHAR(3) NOT NULL DEFAULT 'EUR',

  -- Snapshot de dirección de envío
  shipping_first_name     VARCHAR(100),
  shipping_last_name      VARCHAR(100),
  shipping_address_line1  VARCHAR(255),
  shipping_address_line2  VARCHAR(255),
  shipping_city           VARCHAR(100),
  shipping_province       VARCHAR(100),
  shipping_postal_code    VARCHAR(20),
  shipping_country        CHAR(2),
  shipping_phone          VARCHAR(30),

  -- Pago
  stripe_payment_intent_id VARCHAR(255),
  stripe_charge_id         VARCHAR(255),
  payment_method_type      VARCHAR(50),

  notes             TEXT,
  cancelled_at      TIMESTAMPTZ,
  cancelled_reason  TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(store_id, order_number)
);

CREATE INDEX IF NOT EXISTS idx_orders_store     ON orders(store_id);
CREATE INDEX IF NOT EXISTS idx_orders_user      ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status    ON orders(store_id, status);
CREATE INDEX IF NOT EXISTS idx_orders_stripe_pi ON orders(stripe_payment_intent_id);

-- ─── Items del pedido ─────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS order_items (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id           UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_variant_id UUID REFERENCES product_variants(id),
  product_name       VARCHAR(255) NOT NULL,
  variant_name       VARCHAR(100),
  quantity           INTEGER NOT NULL CHECK (quantity > 0),
  unit_price         NUMERIC(10,2) NOT NULL,
  total_price        NUMERIC(10,2) NOT NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);

-- ─── Envíos ───────────────────────────────────────────────────────────────────

DO $$ BEGIN
  CREATE TYPE shipment_status AS ENUM (
    'PENDING', 'LABEL_CREATED', 'IN_TRANSIT', 'DELIVERED', 'FAILED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS shipments (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id         UUID NOT NULL REFERENCES orders(id),
  store_id         UUID NOT NULL REFERENCES stores(id),
  carrier          VARCHAR(50) NOT NULL,
  tracking_number  VARCHAR(100),
  tracking_url     VARCHAR(500),
  status           shipment_status NOT NULL DEFAULT 'PENDING',
  carrier_response JSONB,
  shipped_at       TIMESTAMPTZ,
  delivered_at     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shipments_order ON shipments(order_id);
