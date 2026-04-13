# Modelo de Datos — eComm Multi-Tenant

## 1. Convenciones

- Todas las tablas usan `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()` (trigger auto-actualizado)
- Nombres de tabla en **snake_case plural**
- FK nombradas `{tabla_referenciada_singular}_id`
- Soft delete mediante campo `deleted_at TIMESTAMPTZ` (NULL = activo)
- Todas las entidades de negocio incluyen `store_id` para aislamiento multi-tenant

---

## 2. Diagrama de entidades (ERD textual)

```
platforms ──< stores ──< products ──< product_images
                  |            └──< product_variants
                  |            └──> categories
                  |
                  ├──< categories
                  ├──< orders ──< order_items ──> product_variants
                  │         └──< shipments
                  ├──< carts ──< cart_items ──> product_variants
                  ├──< users ──< user_store_roles
                  ├──< reviews ──> products
                  ├──< newsletter_subscribers
                  ├──< payment_configs
                  └──< shipping_configs ──< shipping_rates
```

---

## 3. Tablas

### 3.1 `platforms`
Configuración global de la plataforma (solo 1 registro operacional).

```sql
CREATE TABLE platforms (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            VARCHAR(100) NOT NULL,
  stripe_platform_account_id  VARCHAR(255),
  default_commission_pct      NUMERIC(5,2) NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 3.2 `stores`
Un tenant = una tienda.

```sql
CREATE TABLE stores (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform_id     UUID NOT NULL REFERENCES platforms(id),
  slug            VARCHAR(100) NOT NULL UNIQUE,          -- URL: /tienda-paco
  name            VARCHAR(255) NOT NULL,
  description     TEXT,
  logo_url        VARCHAR(500),
  primary_color   VARCHAR(7),                            -- #HEX
  secondary_color VARCHAR(7),
  currency        CHAR(3) NOT NULL DEFAULT 'EUR',
  locale          VARCHAR(10) NOT NULL DEFAULT 'es-ES',
  custom_domain   VARCHAR(255) UNIQUE,                   -- www.tiendapaco.com
  plan            VARCHAR(20) NOT NULL DEFAULT 'FREE'    -- FREE | PRO | ENTERPRISE
                  CHECK (plan IN ('FREE','PRO','ENTERPRISE')),
  status          VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
                  CHECK (status IN ('ACTIVE','SUSPENDED','DELETED')),
  deleted_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_stores_slug ON stores(slug);
CREATE INDEX idx_stores_custom_domain ON stores(custom_domain);
```

### 3.3 `users`

Un usuario puede ser cliente de varias tiendas o propietario de una tienda. Los roles se asignan en `user_store_roles`.

```sql
CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email           VARCHAR(255) NOT NULL UNIQUE,
  password_hash   VARCHAR(255) NOT NULL,
  first_name      VARCHAR(100),
  last_name       VARCHAR(100),
  phone           VARCHAR(30),
  email_verified  BOOLEAN NOT NULL DEFAULT FALSE,
  is_platform_admin BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_email ON users(email);
```

### 3.4 `user_store_roles`
Relación N:M entre usuario, tienda y rol dentro de esa tienda.

```sql
CREATE TYPE store_role AS ENUM ('OWNER', 'STAFF', 'CUSTOMER');

CREATE TABLE user_store_roles (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  store_id  UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  role      store_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, store_id, role)
);

CREATE INDEX idx_user_store_roles_user ON user_store_roles(user_id);
CREATE INDEX idx_user_store_roles_store ON user_store_roles(store_id);
```

### 3.5 `refresh_tokens`
Persistencia de refresh tokens para invalidación y rotación.

```sql
CREATE TABLE refresh_tokens (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  VARCHAR(255) NOT NULL UNIQUE,  -- SHA-256 del token
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_refresh_tokens_user ON refresh_tokens(user_id);
```

### 3.6 `categories`
Categorías de productos, con jerarquía (parent opcional).

```sql
CREATE TABLE categories (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id    UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  parent_id   UUID REFERENCES categories(id),
  name        VARCHAR(150) NOT NULL,
  slug        VARCHAR(150) NOT NULL,
  description TEXT,
  image_url   VARCHAR(500),
  sort_order  INTEGER NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(store_id, slug)
);

CREATE INDEX idx_categories_store ON categories(store_id);
```

### 3.7 `products`

```sql
CREATE TABLE products (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id        UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  category_id     UUID REFERENCES categories(id),
  name            VARCHAR(255) NOT NULL,
  slug            VARCHAR(255) NOT NULL,
  description     TEXT,
  short_description VARCHAR(500),
  base_price      NUMERIC(10,2) NOT NULL CHECK (base_price >= 0),
  compare_price   NUMERIC(10,2) CHECK (compare_price >= 0),   -- precio tachado (antes)
  sku             VARCHAR(100),
  weight_grams    INTEGER,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  is_featured     BOOLEAN NOT NULL DEFAULT FALSE,
  allow_reviews   BOOLEAN NOT NULL DEFAULT TRUE,
  deleted_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(store_id, slug)
);

CREATE INDEX idx_products_store ON products(store_id);
CREATE INDEX idx_products_category ON products(category_id);
CREATE INDEX idx_products_featured ON products(store_id, is_featured) WHERE is_active = TRUE;
```

### 3.8 `product_images`

```sql
CREATE TABLE product_images (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id  UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  store_id    UUID NOT NULL REFERENCES stores(id),
  url         VARCHAR(500) NOT NULL,
  alt_text    VARCHAR(255),
  sort_order  INTEGER NOT NULL DEFAULT 0,
  is_cover    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_product_images_product ON product_images(product_id);
```

### 3.9 `product_variants`
Variantes de un producto (ej: peso "500g", "1kg", "5kg").

```sql
CREATE TABLE product_variants (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id   UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  store_id     UUID NOT NULL REFERENCES stores(id),
  name         VARCHAR(100) NOT NULL,                    -- "500g", "Pieza entera"
  sku          VARCHAR(100),
  price        NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  compare_price NUMERIC(10,2),
  stock        INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  weight_grams INTEGER,
  is_active    BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order   INTEGER NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_product_variants_product ON product_variants(product_id);
```

### 3.10 `carts`

```sql
CREATE TABLE carts (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id    UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  user_id     UUID REFERENCES users(id),         -- NULL = guest
  session_key VARCHAR(255),                       -- UUID para guests (de cookie)
  expires_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_carts_store_user ON carts(store_id, user_id);
CREATE INDEX idx_carts_session ON carts(session_key);
```

### 3.11 `cart_items`

```sql
CREATE TABLE cart_items (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id             UUID NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  product_variant_id  UUID NOT NULL REFERENCES product_variants(id),
  quantity            INTEGER NOT NULL CHECK (quantity > 0),
  unit_price          NUMERIC(10,2) NOT NULL,      -- precio capturado en el momento
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(cart_id, product_variant_id)
);
```

### 3.12 `addresses`
Reutilizable para billing y shipping de orders y perfiles de usuario.

```sql
CREATE TABLE addresses (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID REFERENCES users(id),
  store_id      UUID REFERENCES stores(id),
  first_name    VARCHAR(100) NOT NULL,
  last_name     VARCHAR(100) NOT NULL,
  company       VARCHAR(150),
  address_line1 VARCHAR(255) NOT NULL,
  address_line2 VARCHAR(255),
  city          VARCHAR(100) NOT NULL,
  province      VARCHAR(100),
  postal_code   VARCHAR(20) NOT NULL,
  country       CHAR(2) NOT NULL DEFAULT 'ES',     -- ISO 3166-1 alpha-2
  phone         VARCHAR(30),
  is_default    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_addresses_user ON addresses(user_id);
```

### 3.13 `orders`

```sql
CREATE TYPE order_status AS ENUM (
  'PENDING_PAYMENT',
  'PAYMENT_FAILED',
  'CONFIRMED',
  'PROCESSING',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'REFUNDED'
);

CREATE TABLE orders (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id          UUID NOT NULL REFERENCES stores(id),
  user_id           UUID REFERENCES users(id),              -- NULL = guest checkout
  order_number      VARCHAR(30) NOT NULL,                   -- "ORD-2026-0001" por store
  status            order_status NOT NULL DEFAULT 'PENDING_PAYMENT',
  subtotal          NUMERIC(10,2) NOT NULL,
  shipping_amount   NUMERIC(10,2) NOT NULL DEFAULT 0,
  tax_amount        NUMERIC(10,2) NOT NULL DEFAULT 0,
  discount_amount   NUMERIC(10,2) NOT NULL DEFAULT 0,
  total             NUMERIC(10,2) NOT NULL,
  currency          CHAR(3) NOT NULL DEFAULT 'EUR',

  -- Dirección de envío (snapshot en el momento del pedido)
  shipping_first_name    VARCHAR(100),
  shipping_last_name     VARCHAR(100),
  shipping_address_line1 VARCHAR(255),
  shipping_address_line2 VARCHAR(255),
  shipping_city          VARCHAR(100),
  shipping_province      VARCHAR(100),
  shipping_postal_code   VARCHAR(20),
  shipping_country       CHAR(2),
  shipping_phone         VARCHAR(30),

  -- Datos de pago
  stripe_payment_intent_id  VARCHAR(255),
  stripe_charge_id           VARCHAR(255),
  payment_method_type        VARCHAR(50),                   -- "card", "ideal", etc.

  notes           TEXT,
  cancelled_at    TIMESTAMPTZ,
  cancelled_reason TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(store_id, order_number)
);

CREATE INDEX idx_orders_store ON orders(store_id);
CREATE INDEX idx_orders_user ON orders(user_id);
CREATE INDEX idx_orders_status ON orders(store_id, status);
CREATE INDEX idx_orders_stripe_pi ON orders(stripe_payment_intent_id);
```

### 3.14 `order_items`

```sql
CREATE TABLE order_items (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id            UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_variant_id  UUID REFERENCES product_variants(id),  -- puede ser NULL si producto borrado
  product_name        VARCHAR(255) NOT NULL,                  -- snapshot
  variant_name        VARCHAR(100),                           -- snapshot
  quantity            INTEGER NOT NULL CHECK (quantity > 0),
  unit_price          NUMERIC(10,2) NOT NULL,
  total_price         NUMERIC(10,2) NOT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_order_items_order ON order_items(order_id);
```

### 3.15 `shipments`

```sql
CREATE TYPE shipment_status AS ENUM ('PENDING', 'LABEL_CREATED', 'IN_TRANSIT', 'DELIVERED', 'FAILED');

CREATE TABLE shipments (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id            UUID NOT NULL REFERENCES orders(id),
  store_id            UUID NOT NULL REFERENCES stores(id),
  carrier             VARCHAR(50) NOT NULL,                   -- "MANUAL","CORREOS","MRW","SEUR","DHL","GLS"
  tracking_number     VARCHAR(100),
  tracking_url        VARCHAR(500),
  status              shipment_status NOT NULL DEFAULT 'PENDING',
  carrier_response    JSONB,                                  -- respuesta raw del API del transportista
  shipped_at          TIMESTAMPTZ,
  delivered_at        TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_shipments_order ON shipments(order_id);
```

### 3.16 `reviews`

```sql
CREATE TABLE reviews (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id    UUID NOT NULL REFERENCES stores(id),
  product_id  UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES users(id),
  order_id    UUID REFERENCES orders(id),                    -- verificar compra
  rating      SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title       VARCHAR(255),
  body        TEXT,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,               -- compra verificada
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,               -- moderación
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(product_id, user_id)
);

CREATE INDEX idx_reviews_product ON reviews(product_id);
```

### 3.17 `payment_configs`
Configuración de pago de cada tienda (Stripe Connect).

```sql
CREATE TABLE payment_configs (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id                    UUID NOT NULL UNIQUE REFERENCES stores(id) ON DELETE CASCADE,
  stripe_account_id           VARCHAR(255),                  -- acct_xxxx
  stripe_onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  application_fee_pct         NUMERIC(5,2) NOT NULL DEFAULT 0,
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 3.18 `shipping_configs`
Configuración del transportista de cada tienda.

```sql
CREATE TABLE shipping_configs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id        UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  carrier         VARCHAR(50) NOT NULL DEFAULT 'MANUAL',
  api_key         TEXT,                                       -- ENCRIPTADO en BD
  api_secret      TEXT,                                       -- ENCRIPTADO en BD
  api_endpoint    VARCHAR(500),
  account_number  VARCHAR(100),
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(store_id, carrier)
);
```

### 3.19 `shipping_rates`
Tarifas de envío por tienda (plana, por peso, gratis a partir de importe).

```sql
CREATE TYPE shipping_rate_type AS ENUM ('FLAT', 'BY_WEIGHT', 'FREE_ABOVE');

CREATE TABLE shipping_rates (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id        UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  shipping_config_id UUID REFERENCES shipping_configs(id),
  name            VARCHAR(150) NOT NULL,                     -- "Envío estándar", "Envío express"
  rate_type       shipping_rate_type NOT NULL,
  flat_amount     NUMERIC(10,2),                             -- para FLAT
  free_above_amount NUMERIC(10,2),                           -- para FREE_ABOVE
  weight_rules    JSONB,                                     -- para BY_WEIGHT: [{up_to_grams, price}]
  min_days        SMALLINT,
  max_days        SMALLINT,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order      INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_shipping_rates_store ON shipping_rates(store_id);
```

### 3.20 `newsletter_subscribers`

```sql
CREATE TABLE newsletter_subscribers (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id    UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  email       VARCHAR(255) NOT NULL,
  first_name  VARCHAR(100),
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  subscribed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  unsubscribed_at TIMESTAMPTZ,
  UNIQUE(store_id, email)
);

CREATE INDEX idx_newsletter_store ON newsletter_subscribers(store_id);
```

### 3.21 `email_notifications`
Auditoría de todos los emails enviados por la plataforma.

```sql
CREATE TYPE email_notification_type AS ENUM (
  'ORDER_CONFIRMATION',
  'ORDER_SHIPPED',
  'ORDER_DELIVERED',
  'ORDER_CANCELLED',
  'PASSWORD_RESET',
  'EMAIL_VERIFICATION',
  'NEWSLETTER'
);

CREATE TABLE email_notifications (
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

CREATE INDEX idx_email_notif_store ON email_notifications(store_id);
CREATE INDEX idx_email_notif_order ON email_notifications(order_id);
```

---

## 4. Resumen de relaciones

| Tabla | Clave foránea principal | Cardinalidad |
|-------|------------------------|--------------|
| stores | platform_id → platforms | N:1 |
| user_store_roles | user_id → users, store_id → stores | N:N |
| products | store_id → stores, category_id → categories | N:1 |
| product_images | product_id → products | N:1 |
| product_variants | product_id → products | N:1 |
| carts | store_id → stores, user_id → users | N:1 |
| cart_items | cart_id → carts, product_variant_id → variants | N:1 |
| orders | store_id → stores, user_id → users | N:1 |
| order_items | order_id → orders, product_variant_id → variants | N:1 |
| shipments | order_id → orders | N:1 |
| reviews | product_id → products, user_id → users | N:1 |
| payment_configs | store_id → stores | 1:1 |
| shipping_configs | store_id → stores | N:1 |
| shipping_rates | store_id → stores | N:1 |

---

## 5. Migraciones

Se usa el sistema de migraciones secuencial del proyecto (ficheros `src/scripts/migrations/`):

```
001_create_platforms.sql
002_create_stores.sql
003_create_users.sql
004_create_user_store_roles.sql
005_create_refresh_tokens.sql
006_create_categories.sql
007_create_products.sql
008_create_product_images.sql
009_create_product_variants.sql
010_create_carts.sql
011_create_addresses.sql
012_create_orders.sql
013_create_order_items.sql
014_create_shipments.sql
015_create_reviews.sql
016_create_payment_configs.sql
017_create_shipping_configs.sql
018_create_shipping_rates.sql
019_create_newsletter_subscribers.sql
020_create_email_notifications.sql
```

Ejecutar con: `npm run db:migrate`
