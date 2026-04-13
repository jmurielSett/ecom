# Autenticación y Autorización — eComm Multi-Tenant

## 1. Estrategia de seguridad

Sigue el mismo patrón de doble token establecido en `secHTTPS/auth_APP`:

| Token | TTL | Storage | Uso |
|-------|-----|---------|-----|
| **Access Token** (JWT) | 15 min | Cookie httpOnly | Autenticar cada request |
| **Refresh Token** (opaco) | 7 días | Cookie httpOnly | Obtener nuevo access token |

Los tokens se almacenan **exclusivamente en cookies httpOnly** (NO en localStorage) para proteger contra XSS.

---

## 2. Cookies de seguridad

```typescript
// Access Token
res.cookie('accessToken', accessToken, {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  maxAge: 15 * 60 * 1000,     // 15 minutos
  path: '/'
});

// Refresh Token
res.cookie('refreshToken', refreshToken, {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  maxAge: 7 * 24 * 60 * 60 * 1000,  // 7 días
  path: '/trpc/auth/refreshToken'     // path restringido
});
```

---

## 3. Estructura del JWT (Access Token)

```json
{
  "sub": "user-uuid",
  "email": "usuario@ejemplo.com",
  "isPlatformAdmin": false,
  "storeRoles": [
    { "storeId": "store-uuid", "role": "OWNER" }
  ],
  "iat": 1744579200,
  "exp": 1744580100
}
```

El payload **no contiene datos sensibles** (sin password_hash, sin datos bancarios).

---

## 4. Roles y permisos

### 4.1 Roles globales

| Campo | Descripción |
|-------|-------------|
| `users.is_platform_admin = true` | Acceso completo a todo. Solo 1-3 usuarios. |

### 4.2 Roles por tienda (`user_store_roles.role`)

| Rol | Descripción |
|-----|-------------|
| `OWNER` | Propietario de la tienda. Acceso total al admin panel de su tienda |
| `STAFF` | Empleado. Acceso a pedidos y productos, **sin** acceso a finanzas ni configuración |
| `CUSTOMER` | Cliente registrado. Acceso a su historial de pedidos y perfil |

### 4.3 Tabla de permisos resumida

| Acción | Guest | Customer | Staff | Owner | Platform Admin |
|--------|-------|----------|-------|-------|---------------|
| Ver catálogo | ✅ | ✅ | ✅ | ✅ | ✅ |
| Añadir al carrito | ✅ | ✅ | ✅ | ✅ | ✅ |
| Realizar pedido | ✅* | ✅ | ✅ | ✅ | ✅ |
| Ver mis pedidos | ❌ | ✅ | — | — | ✅ |
| Escribir reseña | ❌ | ✅** | — | — | ✅ |
| Admin: ver pedidos | ❌ | ❌ | ✅ | ✅ | ✅ |
| Admin: gestionar productos | ❌ | ❌ | ✅ | ✅ | ✅ |
| Admin: configurar pagos | ❌ | ❌ | ❌ | ✅ | ✅ |
| Admin: configurar tienda | ❌ | ❌ | ❌ | ✅ | ✅ |
| Platform: gestionar tiendas | ❌ | ❌ | ❌ | ❌ | ✅ |

*Guest checkout con email.  
**Solo si tiene pedido completado con ese producto (compra verificada).

---

## 5. Flujo de autenticación completo

```
┌─────────────────────────────────────────────────────────────────┐
│                        LOGIN                                     │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  1. POST /trpc/auth.login { email, password }                   │
│  2. Backend verifica:                                            │
│     - Busca user por email (users.email)                        │
│     - Compara password con bcrypt.compare()                     │
│     - Verifica email_verified = true                            │
│  3. Genera:                                                      │
│     - Access Token JWT firmado con JWT_ACCESS_SECRET            │
│     - Refresh Token (UUID v4 aleatorio)                         │
│     - Guarda hash SHA-256 del refresh token en refresh_tokens   │
│  4. Set cookies httpOnly                                         │
│  5. Devuelve: { user } (sin tokens en body)                     │
│                                                                  │
├─────────────────────────────────────────────────────────────────┤
│                     REQUEST AUTENTICADO                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  1. Cookie accessToken llega automáticamente                     │
│  2. authMiddleware extrae y verifica JWT                        │
│  3. Adjunta ctx.user al context de tRPC                         │
│                                                                  │
├─────────────────────────────────────────────────────────────────┤
│                    RENOVAR ACCESS TOKEN                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  1. POST /trpc/auth.refreshToken (cookie refreshToken)          │
│  2. Backend:                                                     │
│     - Lee refresh token de cookie                               │
│     - Calcula SHA-256 y busca en refresh_tokens                 │
│     - Verifica expires_at > NOW() y revoked_at IS NULL          │
│     - Invalida el token viejo (revoked_at = NOW())              │
│     - Genera nuevo refresh token + access token (rotación)      │
│  3. Set nuevas cookies                                           │
│                                                                  │
├─────────────────────────────────────────────────────────────────┤
│                         LOGOUT                                   │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  1. POST /trpc/auth.logout                                      │
│  2. Backend: revoked_at = NOW() en refresh_tokens               │
│  3. Clear cookies (maxAge: 0)                                   │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## 6. Registro de usuarios

### 6.1 Registro como cliente (storefront)

```typescript
// Input
{
  email: string;           // válido, único
  password: string;        // min 8 chars, 1 mayúscula, 1 número
  firstName: string;       // max 100 chars
  lastName: string;        // max 100 chars
  storeSlug: string;       // para asignar rol CUSTOMER automáticamente
}
```

Flujo:
1. Crear `users` record con `email_verified = false`
2. Crear `user_store_roles` con `role = CUSTOMER` para la tienda
3. Enviar email con token de verificación (link válido 24h)
4. Al verificar email: `email_verified = true`

### 6.2 Creación de Store Owner (solo Platform Admin)

El Platform Admin crea la tienda y el usuario propietario desde el panel de plataforma.

```typescript
// admin.stores.create
{
  storeName: string;
  storeSlug: string;
  ownerEmail: string;
  ownerFirstName: string;
  ownerLastName: string;
  plan: 'FREE' | 'PRO' | 'ENTERPRISE';
}
```

Se envía email al propietario para que establezca su contraseña.

---

## 7. Verificación de token vs verificación en BD

| Escenario | Método | Por qué |
|-----------|--------|---------|
| Endpoints de lectura pública de la tienda | Solo JWT (stateless) | Performance — no BD |
| Modificar productos, pedidos | JWT + verificar rol en claim | Roles en JWT, TTL corto |
| Cambiar contraseña, cuenta bancaria | JWT + query BD (VerifyUserAccess) | Seguridad máxima |
| Webhook de Stripe | Verificar `stripe-signature` header | JWT no aplica |

---

## 8. Seguridad adicional

### 8.1 Hash de contraseñas

```typescript
// Almacenamiento
const passwordHash = await bcrypt.hash(password, 12);  // cost factor 12

// Verificación
const valid = await bcrypt.compare(inputPassword, storedHash);
```

### 8.2 Protección CSRF

- `SameSite: strict` en cookies previene CSRF en la mayoría de casos
- Para acciones críticas (pago, cambiar email), exigir re-confirmación de contraseña

### 8.3 Rate limiting en auth

```
POST auth.login:     10 intentos / 15 min / IP
POST auth.register:  5 intentos / hora / IP
POST auth.refreshToken: 60 / hora / usuario
```

### 8.4 Tokens de verificación de email y reset de contraseña

- Generados como `crypto.randomBytes(32).toString('hex')`
- Almacenados como SHA-256 en BD (nunca el token plano)
- TTL: 24h (email verification), 1h (password reset)
- Un solo uso: invalidar inmediatamente tras uso

### 8.5 Encriptación de credenciales de transportista

Los campos `shipping_configs.api_key` y `api_secret` se almacenan cifrados con AES-256-GCM usando la variable de entorno `ENCRYPTION_KEY` (32 bytes, base64).

```typescript
// src/infrastructure/security/encryption.ts
export function encrypt(plaintext: string): string;
export function decrypt(ciphertext: string): string;
```

---

## 9. Variables de entorno relacionadas

| Variable | Descripción |
|----------|-------------|
| `JWT_ACCESS_SECRET` | Clave de firma del access token (min 32 chars) |
| `JWT_REFRESH_SECRET` | Clave de firma del refresh token (min 32 chars) |
| `JWT_ACCESS_EXPIRES_IN` | Expiración access token (default: `15m`) |
| `JWT_REFRESH_EXPIRES_IN` | Expiración refresh token (default: `7d`) |
| `ENCRYPTION_KEY` | Clave AES-256-GCM para datos sensibles (32 bytes en base64) |
