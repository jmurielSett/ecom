# AGENT.md — Guía para Asistentes IA

## Propósito

Punto de entrada para IAs que trabajen en este proyecto. Contiene el índice completo de documentación y las convenciones del proyecto.

## Stack tecnológico

- **Backend**: Node.js 22 + TypeScript + Express 5.x + tRPC 11.x
- **Frontend**: React 19 + Vite 6 (en `client/`)
- **Base de datos**: PostgreSQL 16 con queries SQL directas (`pg`)
- **Cache**: Redis 7 (`ioredis`)
- **Auth**: JWT (Access 15min + Refresh 7d) en cookies httpOnly. Ver [004_Authentication.md](../docs/004_Authentication.md)
- **Arquitectura**: Clean Architecture — Domain / Infrastructure (mismo patrón que secHTTPS)
- **Testing**: Vitest (unit + integration) + Playwright (E2E)
- **Contenedores**: Docker Compose

## Estructura del proyecto

```
eComm_APP/
├── src/                         # Backend Node.js/Express
│   ├── app.ts                   # Express app: middlewares, routers
│   ├── server.ts                # Bootstrap HTTP server
│   ├── config/
│   │   └── env.ts               # Validación de env vars con Zod
│   ├── domain/
│   │   ├── entities/            # Tipos de dominio (Store, Product, Order...)
│   │   ├── interfaces/          # IProductRepository, IShippingProvider...
│   │   └── usecases/            # Lógica de negocio pura (sin infra)
│   │       ├── auth/
│   │       ├── cart/
│   │       ├── checkout/
│   │       ├── products/
│   │       ├── orders/
│   │       ├── admin/
│   │       └── platform/
│   └── infrastructure/
│       ├── persistence/         # PostgreSQL repositories
│       ├── transport/
│       │   ├── trpc/            # Routers tRPC (storefront, cart, checkout, admin, platform)
│       │   ├── controllers/     # REST controllers (webhooks Stripe, upload imágenes)
│       │   └── middleware/      # tenantResolver, authMiddleware, rateLimiter
│       ├── shipping/            # Implementaciones IShippingProvider
│       ├── storage/             # ImageStorageService (local / S3)
│       ├── email/               # EmailService (Nodemailer + React Email)
│       ├── cache/               # RedisCache
│       └── security/            # encryption.ts, hashing.ts
├── client/                      # Frontend React + Vite
│   ├── index.html
│   ├── vite.config.ts
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       ├── trpc.ts              # tRPC client setup
│       ├── hooks/
│       │   └── useStore.ts      # Resolución del tenant activo
│       ├── pages/
│       │   ├── storefront/      # Home, Catálogo, Producto, Carrito, Checkout, Cuenta
│       │   └── admin/           # Dashboard, Productos, Pedidos, Configuración
│       └── components/
└── tests/
    ├── unit/
    ├── integration/
    └── e2e/
```

## Índice de documentación

### Arquitectura y dominio

#### [001_ProjectOverview.md](../docs/001_ProjectOverview.md)
- Visión general del proyecto
- Actores del sistema (Platform Admin, Store Owner, Staff, Customer, Guest)
- Multi-tenancy: resolución de tienda por slug, subdominio y dominio propio
- Aislamiento de datos (`store_id` en todas las entidades)
- **Consultar antes de**: implementar cualquier feature nueva, middleware de tenant, lógica de roles

#### [002_DataModel.md](../docs/002_DataModel.md)
- Esquema completo de PostgreSQL (21 tablas con SQL DDL)
- ERD textual y relaciones entre entidades
- Convenciones de nomenclatura (snake_case, UUIDs, timestamps)
- Lista de migraciones
- **Consultar antes de**: modificar el esquema, crear nuevas entidades, añadir campos

#### [003_ApiDesign.md](../docs/003_ApiDesign.md)
- Árbol completo de routers tRPC (storefront, cart, checkout, customer, admin, platform)
- Endpoints REST (webhooks, upload, sitemap, health)
- Modelos de input/output de los endpoints más importantes
- Middlewares de autorización (`requireAuth`, `requireStoreRole`, `requirePlatformAdmin`)
- Rate limiting por endpoint
- **Consultar antes de**: implementar cualquier endpoint o router

#### [004_Authentication.md](../docs/004_Authentication.md)
- Estrategia Access Token + Refresh Token en cookies httpOnly
- Estructura del JWT payload
- Roles: PLATFORM_ADMIN, OWNER, STAFF, CUSTOMER
- Flujo completo de login, refresh y logout
- Flujo de registro de clientes
- Hashing de contraseñas (bcrypt, cost 12)
- Encriptación de datos sensibles (AES-256-GCM)
- **Consultar antes de**: implementar auth, añadir nuevos roles, middleware de autorización

### Funcionalidades

#### [005_StorefrontFeatures.md](../docs/005_StorefrontFeatures.md)
- Todas las páginas del storefront (Home, Catálogo, Producto, Carrito, Checkout, Cuenta)
- Persistencia del carrito (guest vs autenticado, fusión al login)
- Flujo completo de checkout con Stripe Elements
- SEO, i18n, tematización por tienda (CSS custom properties)
- **Consultar antes de**: implementar cualquier página del storefront

#### [006_AdminDashboard.md](../docs/006_AdminDashboard.md)
- Layout y navegación del panel de administración
- Dashboard con KPIs y gráficos
- CRUD de productos con subida de imágenes
- Gestión de pedidos: estados, cambio de estado, creación de envíos
- Configuración de tienda, pagos (Stripe Connect) y envíos (transportistas)
- **Consultar antes de**: implementar cualquier página del admin

#### [007_PaymentIntegration.md](../docs/007_PaymentIntegration.md)
- Arquitectura Stripe Connect Standard
- Flujo de onboarding del propietario
- Flujo de pago del cliente con PaymentIntents
- Cálculo de comisión de plataforma
- Reembolsos
- Webhooks de Stripe (verificación de firma, idempotencia)
- **Consultar antes de**: tocar cualquier cosa relacionada con pagos

#### [008_ShippingIntegration.md](../docs/008_ShippingIntegration.md)
- Interfaz `IShippingProvider` y `ShippingProviderFactory`
- Implementaciones: Manual, Correos, MRW, SEUR, DHL, GLS
- Cálculo de tarifas de envío (FLAT, BY_WEIGHT, FREE_ABOVE)
- Flujo de creación de envío desde el admin
- **Consultar antes de**: implementar lógica de envíos, añadir nuevo transportista

### Infraestructura

#### [009_TechStack.md](../docs/009_TechStack.md)
- Stack completo con versiones y justificaciones
- Estructura del proyecto (Clean Architecture)
- Diagrama de capas
- Scripts npm disponibles
- **Consultar antes de**: añadir nuevas dependencias, tomar decisiones de arquitectura

#### [010_EnvironmentConfiguration.md](../docs/010_EnvironmentConfiguration.md)
- Variables de entorno completas con `.env.example` comentado
- Configuración por entorno (dev, test, prod)
- Validación con Zod al arrancar
- Seguridad de secretos
- Variables expuestas al frontend (`VITE_*`)
- **Consultar antes de**: añadir nuevas variables de entorno

#### [011_Testing.md](../docs/011_Testing.md)
- Herramientas (Vitest + Playwright)
- Estructura del directorio de tests
- Configuración de Vitest
- Helpers y factories de datos de prueba
- Ejemplos de tests unitarios, integración y E2E
- Mocks de servicios externos (Stripe, Nodemailer)
- **Consultar antes de**: escribir cualquier test

---

## Convenciones del proyecto

### Nombrado de archivos
- Clases/Componentes: PascalCase (`CreateProductUseCase.ts`, `ProductCard.tsx`)
- Utilidades/Hooks: camelCase (`useStore.ts`, `slugify.ts`)
- Docs: `NNN_NombreDescriptivo.md` (3 dígitos + guión bajo + PascalCase)
- Migraciones SQL: `NNN_accion_tabla.sql` (`001_create_platforms.sql`)

### Regla Multi-tenant crítica
**Toda** query que acceda a datos de negocio (productos, pedidos, clientes, etc.) **debe** incluir `WHERE store_id = $N` o equivalente. El `tenantResolver` middleware pone `ctx.store.id` disponible; los use cases lo reciben como parámetro.

### Manejo de errores
- Use cases lanzan errores del dominio (`ProductNotFoundError`, `InsufficientStockError`)
- El router tRPC convierte errores de dominio a `TRPCError` con el código HTTP apropiado
- Nunca exponer stack traces al cliente en producción

### Validación
- Toda la validación de inputs con **Zod** en el router tRPC (input/output schemas)
- Los schemas Zod compartidos entre backend y frontend están en `src/types/schemas.ts`
