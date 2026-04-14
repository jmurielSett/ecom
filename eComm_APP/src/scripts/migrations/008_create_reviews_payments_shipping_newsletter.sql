-- Migration: 008_create_reviews_and_payments
CREATE TABLE IF NOT EXISTS reviews (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id    UUID NOT NULL REFERENCES stores(id),
  product_id  UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES users(id),
  order_id    UUID REFERENCES orders(id),
  rating      SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title       VARCHAR(255),
  body        TEXT,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(product_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_reviews_product ON reviews(product_id);

-- ─── Configuración de pagos (Stripe Connect) ──────────────────────────────────

CREATE TABLE IF NOT EXISTS payment_configs (
  id                           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id                     UUID NOT NULL UNIQUE REFERENCES stores(id) ON DELETE CASCADE,
  stripe_account_id            VARCHAR(255),
  stripe_onboarding_completed  BOOLEAN NOT NULL DEFAULT FALSE,
  application_fee_pct          NUMERIC(5,2) NOT NULL DEFAULT 0,
  created_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Configuración de envíos ──────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS shipping_configs (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id       UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  carrier        VARCHAR(50) NOT NULL DEFAULT 'MANUAL',
  api_key        TEXT,
  api_secret     TEXT,
  api_endpoint   VARCHAR(500),
  account_number VARCHAR(100),
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(store_id, carrier)
);

DO $$ BEGIN
  CREATE TYPE shipping_rate_type AS ENUM ('FLAT', 'BY_WEIGHT', 'FREE_ABOVE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS shipping_rates (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id            UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  shipping_config_id  UUID REFERENCES shipping_configs(id),
  name                VARCHAR(150) NOT NULL,
  rate_type           shipping_rate_type NOT NULL,
  flat_amount         NUMERIC(10,2),
  free_above_amount   NUMERIC(10,2),
  weight_rules        JSONB,
  min_days            SMALLINT,
  max_days            SMALLINT,
  is_active           BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order          INTEGER NOT NULL DEFAULT 0,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shipping_rates_store ON shipping_rates(store_id);

-- ─── Newsletter ───────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id         UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  email            VARCHAR(255) NOT NULL,
  first_name       VARCHAR(100),
  is_active        BOOLEAN NOT NULL DEFAULT TRUE,
  subscribed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  unsubscribed_at  TIMESTAMPTZ,
  UNIQUE(store_id, email)
);

CREATE INDEX IF NOT EXISTS idx_newsletter_store ON newsletter_subscribers(store_id);

-- ─── Auditoría de emails ──────────────────────────────────────────────────────

DO $$ BEGIN
  CREATE TYPE email_notification_type AS ENUM (
    'ORDER_CONFIRMATION', 'ORDER_SHIPPED', 'ORDER_DELIVERED',
    'ORDER_CANCELLED', 'PASSWORD_RESET', 'EMAIL_VERIFICATION', 'NEWSLETTER'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS email_notifications (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id      UUID REFERENCES stores(id),
  user_id       UUID REFERENCES users(id),
  order_id      UUID REFERENCES orders(id),
  type          email_notification_type NOT NULL,
  recipient     VARCHAR(255) NOT NULL,
  subject       VARCHAR(500),
  sent_at       TIMESTAMPTZ,
  result        VARCHAR(10) NOT NULL CHECK (result IN ('SENT','ERROR')),
  error_message TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_notif_store ON email_notifications(store_id);
CREATE INDEX IF NOT EXISTS idx_email_notif_order ON email_notifications(order_id);
