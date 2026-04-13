# Stack Tecnológico — eComm Multi-Tenant

## 1. Resumen del stack

| Capa | Tecnología | Versión | Justificación |
|------|------------|---------|---------------|
| **Lenguaje** | TypeScript | 5.x | Seguridad de tipos en todo el stack |
| **Runtime** | Node.js | 22.x LTS | LTS estable, soporte nativo ESM |
| **Framework HTTP** | Express | 5.x | Mismo que secHTTPS. Maduro, flexible |
| **API type-safe** | tRPC | 11.x | Mismo que secHTTPS. Elimina contrato manual entre BE y FE |
| **Frontend** | React | 19.x | Ecosistema maduro, SSR opcional vía RSC |
| **Build frontend** | Vite | 6.x | Velocidad de desarrollo HMR |
| **Base de datos** | PostgreSQL | 16.x | Misma que secHTTPS. ACID, JSON, arrays |
| **ORM / Query** | node-postgres (`pg`) | 8.x | Queries SQL explícitas, sin magia. Mismo patrón que secHTTPS |
| **Cache / Sesiones** | Redis | 7.x | Rate limiting, carrito session, cache de tiendas |
| **Almacenamiento imágenes** | Local disk (Fase 1) → S3/MinIO (Fase 2) | — | Simplicidad primero, escalable después |
| **Procesamiento imágenes** | sharp | 0.33.x | Redimensionado de fotos de producto en servidor |
| **Pagos** | Stripe | 17.x (SDK) | Stripe Connect para multi-tenant. Estándar de la industria |
| **Email** | Nodemailer | 7.x | Mismo que secHTTPS. SMTP configurable |
| **Plantillas email** | @react-email/components | — | Templates React compilados a HTML |
| **Validación** | Zod | 3.x | Schemas compartidos tRPC/frontend |
| **Auth tokens** | jsonwebtoken | 9.x | JWT con RS256 o HS256 |
| **Hash contraseñas** | bcrypt | 5.x | Cost factor 12 |
| **Logs** | pino | 9.x | Logging estructurado JSON, bajo overhead |
| **Rate limiting** | express-rate-limit | 7.x | Protección de endpoints auth |
| **Scheduler** | node-cron | 3.x | Tareas periódicas (limpiar carritos caducados, etc.) |
| **Testing unitario** | Vitest | 4.x | Mismo que secHTTPS |
| **Testing E2E** | Playwright | 1.x | Mismo que secHTTPS |
| **Contenedores** | Docker + Docker Compose | 27.x | Mismo que secHTTPS |
| **CI (futuro)** | GitHub Actions | — | Pipeline: test → build → deploy |

---

## 2. Decisiones de diseño

### 2.1 Por qué node-postgres (`pg`) y no Prisma/TypeORM

Se elige `pg` (raw SQL) siguiendo el patrón establecido en secHTTPS por:
- **Transparencia**: las queries se ven directamente, sin magia de ORM
- **Control**: multi-tenant requiere `WHERE store_id = $1` en todas las queries; con ORM global puede olvidarse
- **Rendimiento**: sin overhead de ORM para queries con JOINs complejos (dashboard, catálogo)
- **Migraciones propias**: sistema de migraciones secuencial simple (archivos `.sql` numerados)

### 2.2 Por qué Redis además de PostgreSQL

| Caso de uso | Justificación |
|-------------|---------------|
| **Rate limiting** | `express-rate-limit` con `rate-limit-redis`: contadores atómicos distribuidos |
| **Cache de tiendas** | `stores` se consulta en cada request. Cache TTL 5 min en Redis |
| **Blacklist de tokens** | Refresh tokens revocados en tiempo real (opcional, alternativa a BD) |
| **Cola de emails** | Buffer para envíos masivos (newsletter), evita bloquear el hilo principal |

### 2.3 Por qué tRPC y no GraphQL o REST puro

- **Type safety de extremo a extremo**: el frontend TypeScript conoce los tipos exactos del backend sin generar código
- **Refactor seguro**: cambiar un router del backend genera errores de compilación en el frontend si el contrato cambia
- **Velocidad de desarrollo**: sin `swagger.yaml`, sin `codegen`, sin endpoints REST manuales para la SPA
- **REST se mantiene** para: webhooks de Stripe (reciben raw body) y endpoints que necesitan URL canónica (sitemap, robots.txt)

### 2.4 Por qué Stripe Connect Standard (no Custom/Express)

| Modelo | Onboarding | KYC | Gestión cuenta | Uso ideal |
|--------|-----------|-----|----------------|-----------|
| **Standard** | El comerciante en Stripe | Stripe | El comerciante | Plataforma de marketplaces, SaaS |
| Express | En tu app (Stripe hosted) | Stripe | Limitado | Marketplaces ágiles |
| Custom | En tu app (tú construyes) | Tú | Tú | Control máximo, más trabajo |

**Standard** es la elección correcta porque las tiendas (pequeños comercios) son negocios reales que pueden gestionar su propia cuenta Stripe. La plataforma no necesita gestionar su KYC.

### 2.5 Por qué sharp para imágenes

- Opera en C nativo (libvips), muy rápido
- Redimensionado automático al subir → las imágenes servidas son siempre del tamaño correcto
- Genera thumbnails y versiones múltiples desde la imagen original
- Soporta WebP (ahorra ~30% de tamaño vs JPEG)

### 2.6 Estructura del proyecto (Clean Architecture)

Sigue la misma arquitectura que secHTTPS_APP:

```
src/
  domain/
    entities/           # Tipos de dominio (Product, Order, Store...)
    interfaces/         # IProductRepository, IShippingProvider...
    usecases/           # Lógica de negocio pura (sin dependencias de infraestructura)
      checkout/
      products/
      orders/
      auth/
      ...
  infrastructure/
    persistence/        # PostgreSQL repositories
    transport/
      trpc/             # Routers tRPC
      controllers/      # Controladores REST (webhooks, upload)
      middleware/        # authMiddleware, tenantResolver, rateLimiter
    shipping/           # Implementaciones de transportistas
    storage/            # ImageStorageService (local o S3)
    email/              # EmailService (Nodemailer + plantillas)
    cache/              # RedisCache
    security/           # Encryption, hashing
  types/
    index.ts            # Tipos compartidos
  app.ts                # Express app setup
  server.ts             # HTTP server bootstrap
```

---

## 3. Diagrama de capas

```
┌─────────────────────────────────────────────────────────────┐
│  Frontend (React + Vite)                                    │
│  - tRPC Client                                              │
│  - Stripe Elements                                          │
│  - React Query (cache de datos)                             │
└────────────────────────┬────────────────────────────────────┘
                         │ HTTP / tRPC / REST
┌────────────────────────▼────────────────────────────────────┐
│  Backend (Node.js + Express + tRPC)                         │
│  - tenantResolver middleware                                │
│  - authMiddleware                                           │
│  - rateLimiter                                              │
│  - tRPC routers → UseCases → Repositories                  │
│  - REST controllers (webhooks, upload)                      │
└────────┬───────────────────────────────┬────────────────────┘
         │                               │
┌────────▼──────────┐        ┌───────────▼──────────┐
│  PostgreSQL 16    │        │  Redis 7              │
│  - Datos de negocio│       │  - Rate limit counters│
│  - Usuarios       │        │  - Cache tiendas      │
│  - Pedidos        │        │  - Queue emails       │
└───────────────────┘        └──────────────────────┘
         │
┌────────▼──────────────────────────────────────────────────┐
│  Servicios externos                                        │
│  - Stripe (pagos)          POST https://api.stripe.com    │
│  - SMTP (emails)           Nodemailer                     │
│  - Transportistas (envíos) Correos API, MRW API...        │
└────────────────────────────────────────────────────────────┘
```

---

## 4. Versiones de Node.js y compatibilidad

- Node.js **22.x LTS** (activo hasta Abril 2027)
- Imagen Docker base: `node:22-alpine` (imagen ligera)
- package.json engines: `{ "node": ">=22.0.0" }`

---

## 5. Scripts npm disponibles

```json
{
  "scripts": {
    "dev":            "concurrently \"npm run dev:backend\" \"npm run dev:frontend\"",
    "dev:backend":    "tsx watch src/server.ts",
    "dev:frontend":   "vite --config client/vite.config.ts",
    "build":          "tsc -p tsconfig.build.json && vite build --config client/vite.config.ts",
    "start":          "node dist/server.js",
    "test":           "vitest run",
    "test:watch":     "vitest",
    "test:coverage":  "vitest run --coverage",
    "test:e2e":       "playwright test",
    "db:migrate":     "tsx src/scripts/migrate.ts",
    "db:reset":       "tsx src/scripts/reset.ts",
    "db:seed":        "tsx src/scripts/seed.ts",
    "lint":           "eslint src client/src --ext .ts,.tsx",
    "typecheck":      "tsc --noEmit"
  }
}
```
