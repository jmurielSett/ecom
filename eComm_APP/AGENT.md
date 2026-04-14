# AGENT.md — Guía para Asistentes IA

## Propósito

Punto de entrada para IAs que trabajen en este proyecto. Contiene el índice completo de documentación y las convenciones del proyecto.

## Stack tecnológico

- **Backend**: Node.js 22 + TypeScript + Express 5.x + tRPC 11.x
- **Frontend**: React 19 + Vite 6 (en `client/`)
- **Base de datos**: PostgreSQL 16 con queries SQL directas (`pg`)
- **Cache**: Redis 7 (`ioredis`)
- **Auth**: JWT (Access 15min + Refresh 7d) en cookies httpOnly. Ver [004_Authentication.md](../docs/004_Authentication.md)
- **Arquitectura**: Módulos verticales + Clean Architecture dentro de cada módulo
- **Testing**: TDD con Vitest (unit + integration) + Playwright (E2E)
- **Contenedores**: Docker Compose

## Arquitectura: Módulos + Clean Architecture

La estructura combina **módulos verticales** (todo lo de "auth" junto, todo lo de "products" junto) con **capas Clean Architecture dentro de cada módulo** (domain sin dependencias externas, infrastructure con las implementaciones concretas).

### Regla de dependencias (invariante)

```
domain/  →  SIN imports de infrastructure/, librerías externas ni otros módulos
             Define: entidades, interfaces (contratos) y use cases (lógica pura)

infrastructure/  →  IMPLEMENTA las interfaces del domain/
                     Puede importar: pg, stripe, ioredis, nodemailer...
```

**Ejemplo correcto**:
```typescript
// ✅ domain/LoginUseCase.ts — solo conoce la interfaz
constructor(private userRepo: IUserRepository, private hasher: IHasher) {}

// ✅ infrastructure/PostgresUserRepository.ts — implementa la interfaz
export class PostgresUserRepository implements IUserRepository { ... }

// ❌ NUNCA en domain/
import { Pool } from 'pg';   // NO — dependencia de infraestructura en dominio
```

### Estructura de un módulo

```
src/modules/[nombre]/
  domain/
    [nombre].entity.ts          # Tipos puros de dominio
    I[Nombre]Repository.ts      # Interfaz (contrato) del repositorio
    [Accion][Nombre]UseCase.ts  # Caso de uso (lógica de negocio)
  infrastructure/
    Postgres[Nombre]Repository.ts  # Implementación PostgreSQL
    [nombre].router.ts              # Router tRPC
    [nombre].schema.ts              # Schemas Zod de validación
```

## Estructura del proyecto

```
eComm_APP/
├── src/
│   ├── app.ts                    # Express app: middlewares, routers montados
│   ├── server.ts                 # Bootstrap HTTP server
│   ├── config/
│   │   └── env.ts                # Validación de variables de entorno con Zod
│   ├── shared/                   # Infraestructura transversal (sin lógica de negocio)
│   │   ├── db/
│   │   │   └── index.ts          # Pool PostgreSQL
│   │   ├── cache/
│   │   │   └── index.ts          # Cliente Redis (ioredis)
│   │   ├── security/
│   │   │   ├── hashing.ts        # bcrypt wrapper
│   │   │   └── encryption.ts     # AES-256-GCM
│   │   ├── email/
│   │   │   └── email.service.ts  # Nodemailer + plantillas
│   │   ├── storage/
│   │   │   └── storage.service.ts # Subida de imágenes (local / S3)
│   │   ├── trpc/
│   │   │   ├── trpc.ts           # Instancia tRPC + context type
│   │   │   └── router.ts         # Root router (monta todos los módulos)
│   │   ├── middleware/
│   │   │   ├── tenantResolver.ts # Resuelve tienda activa → ctx.store
│   │   │   ├── authMiddleware.ts # Verifica JWT → ctx.user
│   │   │   └── rateLimiter.ts    # express-rate-limit + Redis
│   │   └── errors.ts             # Errores de dominio base
│   ├── modules/
│   │   ├── auth/
│   │   │   ├── domain/
│   │   │   │   ├── auth.entity.ts
│   │   │   │   ├── IUserRepository.ts
│   │   │   │   ├── LoginUseCase.ts
│   │   │   │   └── RegisterUseCase.ts
│   │   │   └── infrastructure/
│   │   │       ├── PostgresUserRepository.ts
│   │   │       ├── auth.schema.ts
│   │   │       └── auth.router.ts
│   │   ├── stores/
│   │   │   ├── domain/
│   │   │   └── infrastructure/
│   │   ├── products/
│   │   │   ├── domain/
│   │   │   └── infrastructure/
│   │   ├── categories/
│   │   ├── cart/
│   │   ├── checkout/
│   │   ├── orders/
│   │   ├── shipping/
│   │   ├── reviews/
│   │   ├── newsletter/
│   │   └── platform/
│   └── scripts/
│       ├── migrate.ts
│       ├── reset.ts
│       ├── seed.ts
│       └── migrations/
│           ├── 001_create_platforms.sql
│           ├── 002_create_stores.sql
│           └── ...
├── client/                       # Frontend React + Vite
│   ├── index.html
│   ├── vite.config.ts
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       ├── trpc.ts               # tRPC client setup
│       ├── hooks/
│       ├── pages/
│       │   ├── storefront/
│       │   └── admin/
│       └── components/
└── tests/
    ├── setup.ts                  # Global: conexión BD test, truncate entre tests
    ├── helpers/
    │   ├── factories.ts          # Creadores de datos de prueba
    │   └── db.ts                 # Helpers de BD para tests
    ├── unit/
    │   └── modules/
    │       ├── auth/
    │       ├── products/
    │       └── ...
    ├── integration/
    │   └── modules/
    └── e2e/
```

## Workflow TDD

El proyecto sigue **Red → Green → Refactor**:

1. **RED**: Escribir el test del use case antes del código. El test no compila / falla.
2. **GREEN**: Implementar el mínimo código para que el test pase.
3. **REFACTOR**: Limpiar sin romper los tests.

### Orden de implementación por módulo

```
1. test unitario del use case (RED)        → tests/unit/modules/[mod]/[UseCase].test.ts
2. entidad de dominio                      → src/modules/[mod]/domain/[mod].entity.ts
3. interfaz del repositorio                → src/modules/[mod]/domain/I[Mod]Repository.ts
4. use case                                → src/modules/[mod]/domain/[UseCase].ts (GREEN)
5. schema Zod                              → src/modules/[mod]/infrastructure/[mod].schema.ts
6. test de integración del repositorio     → tests/integration/modules/[mod]/...
7. repositorio PostgreSQL                  → src/modules/[mod]/infrastructure/Postgres[Mod]Repository.ts
8. router tRPC                             → src/modules/[mod]/infrastructure/[mod].router.ts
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

### Cifrado de datos sensibles en BD

Los campos sensibles almacenados en PostgreSQL (credenciales de APIs de transportistas, webhooks secrets, etc.) **siempre** se cifran con AES-256-GCM antes de persistir.

**Patrón obligatorio en el repositorio:**
```typescript
import { decrypt, encrypt } from '../../../shared/security/encryption.js';

// Al guardar (INSERT / UPDATE):
api_key: input.apiKey ? encrypt(input.apiKey) : null,

// Al leer para uso interno (llamadas a APIs externas):
apiKey: row.api_key ? decrypt(row.api_key) : null,

// Al devolver al frontend (NUNCA enviar el secreto en claro):
apiKey: row.api_key ? '••••••••' : null,
```

- La clave de cifrado viene de `ENCRYPTION_KEY` en `.env` (mínimo 64 chars hex)
- `ENCRYPTION_KEY` es validada por Zod en `src/config/env.ts` al arrancar
- El formato almacenado es `iv_hex:authTag_hex:ciphertext_hex` (columna `TEXT`)
- Aplica a: `shipping_configs.api_key`, `shipping_configs.api_secret`, `payment_configs` (Stripe keys internas), cualquier webhook secret de terceros
