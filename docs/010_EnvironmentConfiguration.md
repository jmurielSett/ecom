# Configuración de Variables de Entorno — eComm

## 1. Archivos de configuración

| Archivo | Propósito | ¿En Git? |
|---------|-----------|----------|
| `.env.example` | Plantilla con todas las variables y valores de ejemplo | ✅ Sí |
| `.env` | Configuración local de desarrollo | ❌ No |
| `.env.test` | Configuración de tests (BD de test separada) | ❌ No |

---

## 2. Variables de entorno completas (`.env.example`)

```bash
# ─── Aplicación ──────────────────────────────────────────────
NODE_ENV=development           # development | production | test
APP_PORT=3000
APP_URL=http://localhost:3000  # URL base del backend
CLIENT_URL=http://localhost:5173  # URL del frontend (CORS)

# ─── Base de datos (PostgreSQL) ──────────────────────────────
PG_HOST=localhost
PG_PORT=5432
PG_USER=ecomm_user
PG_PASSWORD=change_me_in_production
PG_DATABASE=ecomm_db
PG_DATABASE_TEST=ecomm_test_db
PG_SSL=false                   # true en producción

# ─── Redis ───────────────────────────────────────────────────
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=                # vacío en desarrollo
REDIS_TLS=false                # true en producción

# ─── Autenticación ───────────────────────────────────────────
JWT_ACCESS_SECRET=change_me_access_secret_minimum_32_chars_here
JWT_REFRESH_SECRET=change_me_refresh_secret_minimum_32_chars_here
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# ─── Cifrado de datos sensibles ──────────────────────────────
# 32 bytes en hexadecimal (64 chars hex) o base64
ENCRYPTION_KEY=change_me_32_bytes_hex_key_for_aes_256_gcm_0000000

# ─── Stripe ──────────────────────────────────────────────────
STRIPE_SECRET_KEY=sk_test_change_me
STRIPE_PUBLISHABLE_KEY=pk_test_change_me
STRIPE_WEBHOOK_SECRET=whsec_change_me
STRIPE_PLATFORM_ACCOUNT_ID=acct_change_me

# ─── Email (SMTP) ────────────────────────────────────────────
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false              # true para puerto 465
SMTP_USER=tu_email@gmail.com
SMTP_PASSWORD=app_password_aqui
EMAIL_FROM_NAME=eComm Platform
EMAIL_FROM_ADDRESS=noreply@ecomm.app

# ─── Almacenamiento de imágenes ──────────────────────────────
STORAGE_TYPE=local             # local | s3
STORAGE_LOCAL_PATH=./uploads   # ruta relativa al proyecto
STORAGE_LOCAL_URL=http://localhost:3000/uploads  # URL pública base

# Para S3 / MinIO (solo si STORAGE_TYPE=s3)
S3_ENDPOINT=https://s3.amazonaws.com
S3_BUCKET=ecomm-uploads
S3_REGION=eu-west-1
S3_ACCESS_KEY_ID=change_me
S3_SECRET_ACCESS_KEY=change_me
S3_PUBLIC_URL=https://ecomm-uploads.s3.eu-west-1.amazonaws.com

# ─── Multi-tenant ────────────────────────────────────────────
PLATFORM_DOMAIN=ecomm.app      # dominio base para subdominio-based routing

# ─── Rate Limiting ───────────────────────────────────────────
RATE_LIMIT_WINDOW_MS=900000    # 15 minutos en ms
RATE_LIMIT_MAX_REQUESTS=200    # peticiones por ventana (general)

# ─── Scheduler ───────────────────────────────────────────────
CLEANUP_CRON=0 2 * * *         # cada día a las 2:00 AM (limpiar carritos caducados)

# ─── Logging ─────────────────────────────────────────────────
LOG_LEVEL=debug                # trace | debug | info | warn | error
LOG_FORMAT=pretty              # pretty (dev) | json (prod)
```

---

## 3. Configuración por entorno

### Desarrollo local (`NODE_ENV=development`)
- PostgreSQL y Redis corren via Docker Compose
- SMTP puede usarse con [Mailpit](https://mailpit.axllent.org/) (captura local): `SMTP_HOST=localhost`, `SMTP_PORT=1025`
- Stripe: usar claves `sk_test_` y CLI de Stripe para webhooks: `stripe listen --forward-to localhost:3000/api/webhooks/stripe`
- `STORAGE_TYPE=local` → imágenes guardadas en `./uploads/`
- `LOG_FORMAT=pretty` → logs legibles en consola

### Tests (`NODE_ENV=test`)
- Base de datos separada: `PG_DATABASE_TEST=ecomm_test_db`
- Redis con prefijo de namespace: `ecomm_test:`
- SMTP desactivado (mock de Nodemailer en tests)
- Stripe mocked (no se hacen llamadas reales)
- `.env.test` cargado automáticamente por Vitest

### Producción (`NODE_ENV=production`)
- `PG_SSL=true`
- `REDIS_TLS=true`
- `STORAGE_TYPE=s3` con MinIO o AWS S3
- `LOG_FORMAT=json`
- `SMTP_SECURE=true` (puerto 465) o STARTTLS (puerto 587)
- `APP_URL` y `CLIENT_URL` con HTTPS

---

## 4. Validación de variables al arrancar

El archivo `src/config/env.ts` valida con Zod que todas las variables requeridas están definidas antes de que la app arranque:

```typescript
// src/config/env.ts
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']),
  APP_PORT: z.coerce.number().default(3000),
  PG_HOST: z.string().min(1),
  PG_PORT: z.coerce.number().default(5432),
  PG_USER: z.string().min(1),
  PG_PASSWORD: z.string().min(1),
  PG_DATABASE: z.string().min(1),
  REDIS_HOST: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  ENCRYPTION_KEY: z.string().min(64),
  STRIPE_SECRET_KEY: z.string().startsWith('sk_'),
  STRIPE_WEBHOOK_SECRET: z.string().startsWith('whsec_'),
  // ...resto
});

export const env = envSchema.parse(process.env);
```

Si falta alguna variable, la app **falla al arrancar** con un mensaje claro, en lugar de fallar silenciosamente en tiempo de ejecución.

---

## 5. Seguridad de variables de entorno en producción

- **Nunca** commitear `.env` ni `.env.test` en Git (añadir a `.gitignore`)
- En producción, usar el sistema de secretos del proveedor cloud (AWS Secrets Manager, Azure Key Vault, Doppler, etc.) o variables de entorno del Dockerfile
- La `ENCRYPTION_KEY` se genera con: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- Los secretos JWT se generan con: `node -e "console.log(require('crypto').randomBytes(64).toString('base64'))"`

---

## 6. Variables expuestas al Frontend (Vite)

Las variables que necesita el frontend se prefijan con `VITE_` en el `.env` y Vite las inyecta en `import.meta.env`:

```bash
# Variables públicas para el frontend (no secretas)
VITE_STRIPE_PUBLISHABLE_KEY=pk_test_change_me
VITE_API_URL=http://localhost:3000
VITE_STORE_SLUG=                # opcional: forzar slug en deploy dedicado
```

> ⚠️ **NUNCA** poner `VITE_STRIPE_SECRET_KEY` ni ningún secreto en variables `VITE_`. Estas variables son visibles en el bundle de producción.
