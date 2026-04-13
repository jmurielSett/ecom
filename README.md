# eComm — Plataforma E-Commerce Multi-Tenant

Plataforma de tiendas online multi-tenant donde cada tienda es identificada por su slug de ruta (`/tienda-slug`), subdominio o dominio propio. Un propietario gestiona sus productos, pedidos, pagos y logística desde un panel de administración. Los clientes navegan, compran y hacen seguimiento de sus pedidos.

## Proyectos de referencia

Este proyecto sigue las convenciones establecidas en el proyecto [`secHTTPS`](../secHTTPS), incluyendo:
- Clean Architecture (Domain / Use Cases / Infrastructure)
- TypeScript + Express 5.x + tRPC
- React + Vite (frontend en `client/`)
- PostgreSQL + Docker
- JWT Access + Refresh tokens (httpOnly cookies)
- Vitest + Playwright

## Estructura del repositorio

```
eComm/
├── docker-compose.yml          # Orquestación: PostgreSQL, Redis, App
├── README.md                   # Este archivo
├── docs/                       # Documentación transversal del proyecto
│   ├── 001_ProjectOverview.md
│   ├── 002_DataModel.md
│   ├── 003_ApiDesign.md
│   ├── 004_Authentication.md
│   ├── 005_StorefrontFeatures.md
│   ├── 006_AdminDashboard.md
│   ├── 007_PaymentIntegration.md
│   ├── 008_ShippingIntegration.md
│   ├── 009_TechStack.md
│   ├── 010_EnvironmentConfiguration.md
│   └── 011_Testing.md
└── eComm_APP/                  # Aplicación principal
    ├── package.json
    ├── tsconfig.json
    ├── vitest.config.ts
    ├── playwright.config.ts
    ├── AGENT.md                # Punto de entrada para IA
    ├── src/                    # Backend (Node.js + Express + tRPC)
    │   ├── app.ts
    │   ├── server.ts
    │   ├── domain/
    │   ├── infrastructure/
    │   ├── scripts/
    │   └── types/
    ├── client/                 # Frontend (React + Vite)
    │   ├── index.html
    │   └── src/
    └── tests/
        ├── unit/
        ├── integration/
        └── e2e/
```

## Quick Start (desarrollo local)

```bash
# 1. Levantar base de datos y Redis
docker compose up -d

# 2. Instalar dependencias
cd eComm_APP && npm install

# 3. Copiar y configurar variables de entorno
cp .env.example .env

# 4. Ejecutar migraciones
npm run db:migrate

# 5. Arrancar backend (puerto 3000) y frontend (puerto 5173)
npm run dev
```

## Documentación

Ver [AGENT.md](./eComm_APP/AGENT.md) para guía completa de la arquitectura y todo el índice de documentación.
