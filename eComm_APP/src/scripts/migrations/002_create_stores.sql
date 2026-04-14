-- Migration: 002_create_stores
CREATE TABLE IF NOT EXISTS stores (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform_id     UUID NOT NULL REFERENCES platforms(id),
  slug            VARCHAR(100) NOT NULL UNIQUE,
  name            VARCHAR(255) NOT NULL,
  description     TEXT,
  logo_url        VARCHAR(500),
  primary_color   VARCHAR(7),
  secondary_color VARCHAR(7),
  currency        CHAR(3) NOT NULL DEFAULT 'EUR',
  locale          VARCHAR(10) NOT NULL DEFAULT 'es-ES',
  custom_domain   VARCHAR(255) UNIQUE,
  plan            VARCHAR(20) NOT NULL DEFAULT 'FREE'
                  CHECK (plan IN ('FREE','PRO','ENTERPRISE')),
  status          VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
                  CHECK (status IN ('ACTIVE','SUSPENDED','DELETED')),
  deleted_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stores_slug ON stores(slug);
CREATE INDEX IF NOT EXISTS idx_stores_custom_domain ON stores(custom_domain);
