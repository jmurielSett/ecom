# Diseño de API — eComm Multi-Tenant

## 1. Estrategia de API

La aplicación expone dos tipos de API coexistentes:

| Tipo | Path base | Uso | 
|------|-----------|-----|
| **REST** | `/api/` | Webhooks de Stripe, Shopify-compat, endpoints públicos SEO-friendly |
| **tRPC** | `/trpc` | Toda la lógica de la SPA (frontend React) — type-safe end-to-end |

El **tenant activo** se resuelve en cada petición. El middleware `tenantResolver` extrae el slug desde:
1. Header `X-Store-Slug` (llamadas internas / móvil)
2. Subdominio del host (`tiendapaco.ecomm.app`)
3. Primer segmento de ruta (`/tiendapaco/...`)
4. Dominio propio si coincide con `stores.custom_domain`

---

## 2. Estructura de rutas tRPC

```
trpc/
├── auth
│   ├── register
│   ├── login
│   ├── logout
│   ├── refreshToken
│   ├── me
│   └── verifyEmail
│
├── storefront                     # Rutas públicas (sin auth)
│   ├── store.getBySlug
│   ├── categories.list
│   ├── products.list
│   ├── products.getBySlug
│   ├── reviews.listByProduct
│   └── newsletter.subscribe
│
├── cart                           # Guest o autenticado
│   ├── cart.get
│   ├── cart.addItem
│   ├── cart.updateItem
│   ├── cart.removeItem
│   └── cart.clear
│
├── checkout
│   ├── checkout.createIntent      # Crea Stripe PaymentIntent
│   ├── checkout.confirm           # Confirma y crea Order
│   └── checkout.getShippingRates
│
├── customer                       # Requiere rol CUSTOMER
│   ├── orders.list
│   ├── orders.getById
│   ├── addresses.list
│   ├── addresses.create
│   ├── addresses.update
│   ├── addresses.delete
│   ├── reviews.create
│   └── profile.update
│
├── admin                          # Requiere rol OWNER o STAFF en la tienda
│   ├── dashboard.getSummary
│   │
│   ├── products.list
│   ├── products.getById
│   ├── products.create
│   ├── products.update
│   ├── products.delete
│   ├── products.uploadImage
│   ├── products.reorderImages
│   ├── products.deleteImage
│   │
│   ├── variants.create
│   ├── variants.update
│   ├── variants.delete
│   │
│   ├── categories.list
│   ├── categories.create
│   ├── categories.update
│   ├── categories.delete
│   │
│   ├── orders.list
│   ├── orders.getById
│   ├── orders.updateStatus
│   ├── orders.createShipment
│   │
│   ├── customers.list
│   ├── customers.getById
│   │
│   ├── reviews.list
│   ├── reviews.approve
│   ├── reviews.reject
│   │
│   ├── newsletter.listSubscribers
│   │
│   ├── store.getSettings
│   ├── store.updateSettings
│   ├── store.uploadLogo
│   │
│   ├── payment.getConfig
│   ├── payment.createOnboardingLink    # Stripe Connect
│   ├── payment.getOnboardingStatus
│   │
│   └── shipping.getConfig
│       shipping.updateConfig
│       shipping.listRates
│       shipping.createRate
│       shipping.updateRate
│       shipping.deleteRate
│
└── platform                       # Requiere is_platform_admin = true
    ├── stores.list
    ├── stores.create
    ├── stores.suspend
    ├── stores.activate
    ├── stores.delete
    └── metrics.getSummary
```

---

## 3. Endpoints REST

### 3.1 Webhooks de Stripe

```
POST /api/webhooks/stripe
  Header: stripe-signature (verificado con STRIPE_WEBHOOK_SECRET)
  Body: Stripe event (raw)
  
  Eventos manejados:
  - payment_intent.succeeded    → Confirmar pedido, reducir stock
  - payment_intent.failed       → Marcar order como PAYMENT_FAILED
  - account.updated             → Actualizar onboarding status de tienda
```

### 3.2 Imágenes de producto (upload)

```
POST /api/stores/:storeSlug/products/:productId/images
  Auth: Bearer token (rol OWNER / STAFF)
  Content-Type: multipart/form-data
  Body: { image: File }
  Response: { id, url, sort_order }

DELETE /api/stores/:storeSlug/products/:productId/images/:imageId
  Auth: Bearer token (rol OWNER / STAFF)
```

### 3.3 Sitemap y SEO (público)

```
GET /api/stores/:storeSlug/sitemap.xml
GET /api/stores/:storeSlug/robots.txt
```

### 3.4 Health check de plataforma

```
GET /api/health
  Response: { status: "ok", timestamp, version }
```

---

## 4. Modelos de entrada/salida (ejemplos clave)

### 4.1 `auth.login`

```typescript
// Input
{
  email: string;
  password: string;
  storeSlug?: string;  // si login desde storefront
}

// Output
{
  user: {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    roles: Array<{ storeId: string; role: 'OWNER' | 'STAFF' | 'CUSTOMER' }>;
    isPlatformAdmin: boolean;
  };
  // Access token en cookie httpOnly: accessToken (15 min)
  // Refresh token en cookie httpOnly: refreshToken (7 días)
}
```

### 4.2 `storefront.products.list`

```typescript
// Input
{
  storeSlug: string;
  categorySlug?: string;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  featured?: boolean;
  page?: number;   // default: 1
  limit?: number;  // default: 20, max: 100
  sort?: 'price_asc' | 'price_desc' | 'name_asc' | 'newest';
}

// Output
{
  items: Array<{
    id: string;
    name: string;
    slug: string;
    shortDescription: string | null;
    basePrice: number;
    comparePrice: number | null;
    coverImageUrl: string | null;
    category: { id: string; name: string; slug: string } | null;
    averageRating: number | null;
    reviewCount: number;
    inStock: boolean;
  }>;
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}
```

### 4.3 `storefront.products.getBySlug`

```typescript
// Input
{ storeSlug: string; productSlug: string }

// Output
{
  id: string;
  name: string;
  slug: string;
  description: string | null;
  shortDescription: string | null;
  basePrice: number;
  comparePrice: number | null;
  images: Array<{ id: string; url: string; altText: string | null; sortOrder: number; isCover: boolean }>;
  variants: Array<{
    id: string;
    name: string;
    price: number;
    comparePrice: number | null;
    stock: number;
    weightGrams: number | null;
    isActive: boolean;
  }>;
  category: { id: string; name: string; slug: string } | null;
  averageRating: number | null;
  reviewCount: number;
  relatedProducts: Array<{ id: string; name: string; slug: string; coverImageUrl: string | null; basePrice: number }>;
}
```

### 4.4 `cart.addItem`

```typescript
// Input
{
  storeSlug: string;
  productVariantId: string;
  quantity: number;  // min: 1, max: 99
}

// Output
{
  cart: {
    id: string;
    items: Array<{
      id: string;
      productVariantId: string;
      productName: string;
      variantName: string;
      coverImageUrl: string | null;
      unitPrice: number;
      quantity: number;
      lineTotal: number;
    }>;
    subtotal: number;
    itemCount: number;
  };
}
```

### 4.5 `checkout.createIntent`

```typescript
// Input
{
  storeSlug: string;
  shippingAddress: {
    firstName: string;
    lastName: string;
    addressLine1: string;
    addressLine2?: string;
    city: string;
    province?: string;
    postalCode: string;
    country: string;   // ISO 3166-1 alpha-2
    phone?: string;
  };
  shippingRateId: string;
  customerEmail: string;  // para enviar confirmación si guest
}

// Output
{
  clientSecret: string;            // Stripe PaymentIntent client_secret
  orderId: string;                 // order pre-creada en PENDING_PAYMENT
  amount: number;                  // total en céntimos
  currency: string;
}
```

### 4.6 `admin.products.create`

```typescript
// Input
{
  name: string;
  slug?: string;            // auto-generado desde name si no se provee
  description?: string;
  shortDescription?: string;
  basePrice: number;
  comparePrice?: number;
  categoryId?: string;
  weightGrams?: number;
  isActive?: boolean;       // default: true
  isFeatured?: boolean;     // default: false
  variants: Array<{
    name: string;
    price: number;
    comparePrice?: number;
    stock: number;
    sku?: string;
    weightGrams?: number;
  }>;
}

// Output: Product completo con variantes
```

### 4.7 `admin.orders.updateStatus`

```typescript
// Input
{
  orderId: string;
  status: 'CONFIRMED' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
  cancelledReason?: string;    // requerido si status = CANCELLED
}

// Output: Order actualizada
// Efecto: dispara email de notificación al cliente
```

---

## 5. Códigos de respuesta HTTP

| Código | Significado |
|--------|-------------|
| 200 | OK |
| 201 | Recurso creado |
| 400 | Validación de entrada fallida |
| 401 | No autenticado |
| 403 | Sin permisos (autenticado pero sin rol suficiente) |
| 404 | Recurso no encontrado (incluye store no encontrada: tenant 404) |
| 409 | Conflicto (ej: slug duplicado, email ya registrado) |
| 422 | Entidad no procesable (stock insuficiente, etc.) |
| 429 | Rate limit excedido |
| 500 | Error interno |

---

## 6. Rate limiting

| Endpoint | Límite |
|----------|--------|
| `auth.login` | 10 intentos / 15 min / IP |
| `auth.register` | 5 / hora / IP |
| `checkout.*` | 30 / hora / usuario |
| General (público) | 200 / min / IP |
| Admin | 500 / min / usuario |

Implementado con `express-rate-limit` + store Redis.

---

## 7. Contexto tRPC

```typescript
export interface TRPCContext {
  // BD
  db: DatabaseConnection;
  
  // Multi-tenant
  store: Store | null;    // resuelto por tenantResolver middleware
  
  // Auth
  user: {
    id: string;
    email: string;
    isPlatformAdmin: boolean;
    storeRoles: Array<{ storeId: string; role: StoreRole }>;
  } | null;
  
  // Request info
  req: Request;
  res: Response;
}
```

### Helpers de autorización reutilizables

```typescript
// src/infrastructure/trpc/middleware/auth.ts

export const requireAuth = t.middleware(({ ctx, next }) => {
  if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
  return next({ ctx: { ...ctx, user: ctx.user } });
});

export const requireStore = t.middleware(({ ctx, next }) => {
  if (!ctx.store) throw new TRPCError({ code: 'NOT_FOUND', message: 'Store not found' });
  return next({ ctx: { ...ctx, store: ctx.store } });
});

export const requireStoreRole = (minRole: 'STAFF' | 'OWNER') =>
  t.middleware(({ ctx, next }) => {
    if (!ctx.user || !ctx.store)
      throw new TRPCError({ code: 'UNAUTHORIZED' });
    const roleEntry = ctx.user.storeRoles.find(r => r.storeId === ctx.store!.id);
    if (!roleEntry) throw new TRPCError({ code: 'FORBIDDEN' });
    if (minRole === 'OWNER' && roleEntry.role !== 'OWNER')
      throw new TRPCError({ code: 'FORBIDDEN' });
    return next();
  });

export const requirePlatformAdmin = t.middleware(({ ctx, next }) => {
  if (!ctx.user?.isPlatformAdmin)
    throw new TRPCError({ code: 'FORBIDDEN' });
  return next();
});
```
