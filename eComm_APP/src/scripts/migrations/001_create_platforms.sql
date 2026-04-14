-- Migration: 001_create_platforms
CREATE TABLE IF NOT EXISTS platforms (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                        VARCHAR(100) NOT NULL,
  stripe_platform_account_id  VARCHAR(255),
  default_commission_pct      NUMERIC(5,2) NOT NULL DEFAULT 0,
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
