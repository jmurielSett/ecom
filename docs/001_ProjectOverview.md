# Visión General del Proyecto — eComm Multi-Tenant

## 1. Objetivo

Construir una plataforma SaaS de e-commerce donde múltiples tiendas (tenants) coexisten en la misma infraestructura. Cada tienda tiene su propia URL, catálogo de productos, gestor de pedidos, configuración de pagos y logística.

---

## 2. Actores del sistema

| Actor | Descripción |
|-------|-------------|
| **Platform Admin** | Administrador de la plataforma. Gestiona tenants, planes, comisiones y monitoreo global |
| **Store Owner** | Dueño de una tienda. Configura productos, precios, cuenta bancaria y empresa de reparto |
| **Store Staff** | Empleado del propietario con permisos limitados (gestión de pedidos, sin acceso financiero) |
| **Customer** | Usuario final que navega, compra y hace seguimiento de pedidos |
| **Guest** | Visitante no autenticado. Puede navegar y añadir al carrito (carrito persistido en cookie) |

---

## 3. Multi-tenancy: resolución de tienda

La tienda activa se resuelve en cada petición mediante la siguiente cadena de prioridad:

```
1. Dominio propio  →  www.tiendapaco.com  →  busca stores.custom_domain
2. Subdominio      →  tiendapaco.ecomm.app  →  busca stores.slug
3. Ruta de base    →  ecomm.app/tiendapaco  →  busca stores.slug (default)
```

El middleware `tenantResolver` se ejecuta antes de cualquier ruta y adjunta el objeto `store` al contexto de la petición. Si la tienda no existe o está inactiva, devuelve `404`.

### Aislamiento de datos

- Todas las entidades principales tienen una FK `store_id NOT NULL`
- Las queries siempre filtran por `store_id` antes de devolver datos
- Un usuario con rol `STORE_OWNER` solo puede ver/modificar datos de su propia tienda

---

## 4. Funcionalidades principales

### 4.1 Storefront (público / cliente)

| Funcionalidad | Descripción |
|---------------|-------------|
| Home de tienda | Banner hero, carrusel de destacados, categorías, newsletter |
| Catálogo | Listado de productos con filtros (categoría, precio, disponibilidad) |
| Ficha de producto | Fotos (galería), descripción, precio, precio rebajado, variantes (peso/talla), stock, botón añadir al carrito |
| Carrito | Persistido en cookie (guest) o BD (logged). Cálculo de subtotal + envío + impuestos |
| Checkout | Dirección de envío, método de pago (Stripe), confirmación de pedido |
| Zona privada cliente | Mis pedidos, seguimiento, historial, datos personales |
| Reseñas | Valoraciones de productos (1-5 estrellas + texto), solo clientes con compra verificada |
| Newsletter | Suscripción por email, gestionada por la tienda |

### 4.2 Panel de administración de tienda (Store Owner / Staff)

| Funcionalidad | Descripción |
|---------------|-------------|
| Dashboard | Ventas del día/semana/mes, pedidos pendientes, stock bajo |
| Gestión de productos | CRUD completo: fotos (hasta 8), precio, precio original, descripción, categoría, variantes, stock |
| Gestión de categorías | Árbol de categorías con imagen y orden |
| Gestión de pedidos | Lista, detalle, cambiar estado (PENDING → CONFIRMED → SHIPPED → DELIVERED / CANCELLED) |
| Configuración de tienda | Nombre, logo, colores, dominio propio, idioma, moneda |
| Configuración de pagos | Conectar cuenta Stripe (Stripe Connect OAuth) |
| Configuración de envíos | Tarifas planas, por peso, gratis desde cierto importe. Integración con transportistas españoles |
| Newsletter | Lista de suscriptores, envío de campañas (futuro) |
| Clientes | Lista de clientes, historial de compras |

### 4.3 Panel de plataforma (Platform Admin)

| Funcionalidad | Descripción |
|---------------|-------------|
| Gestión de tiendas | Crear, activar, suspender, eliminar tenants |
| Planes y facturación | Asignar plan (Free / Pro / Enterprise) con límites de productos/pedidos |
| Comisiones | Configurar % de comisión por venta (cobrado via Stripe Connect) |
| Monitoreo | Salud de la plataforma, errores, métricas de uso |

---

## 5. Modelo conceptual multi-tenant

```
Platform
  └── Store (tenant)
        ├── Products
        │     ├── ProductImages
        │     ├── ProductVariants
        │     └── Categories
        ├── Orders
        │     ├── OrderItems
        │     └── Shipments
        ├── Customers (users con rol CUSTOMER de esta tienda)
        ├── Reviews
        ├── Newsletter subscribers
        ├── PaymentConfig (Stripe Connect Account)
        └── ShippingConfig (transportista + tarifas)
```

---

## 6. Decisiones de diseño clave

### 6.1 Base de datos compartida, schema compartido (Shared DB, Shared Schema)
- Elegida por simplicidad y coste
- Protección mediante `store_id` en todas las queries (Row-Level Security a nivel aplicación)
- Escalable hasta ~500 tiendas sin cambios de arquitectura; si se necesita más, migrar a Shared DB Separate Schema

### 6.2 Carrito de compra
- **Guest**: `cart_id` UUID almacenado en cookie httpOnly. El carrito se persiste en BD (tabla `carts`) vinculado a `cart_id`
- **Logged**: al hacer login, el carrito guest se fusiona con el carrito del usuario si existe

### 6.3 Imágenes de producto
- Fase 1: almacenamiento local en disco con paths relativos (simple, sin dependencias externas)
- Fase 2 (producción): migrar a Cloudinary o S3-compatible (MinIO en self-hosted)
- El servicio `ImageStorageService` es una abstracción que permite cambiar la implementación sin tocar use cases

### 6.4 Pagos multi-tenant
- Stripe Connect (Plataforma → Tienda) para que cada tienda reciba pagos en su propia cuenta Stripe
- El platform admin configura su `Stripe Platform Account`
- Cada store owner completa el onboarding de Stripe Connect
- Opcionalmente, la plataforma cobra un `application_fee_amount` por transacción

### 6.5 Logística / envíos
- Abstracción `IShippingProvider` con implementaciones por transportista
- Cada tienda elige su transportista y configura sus credenciales API (o "manual" si no tiene integración)
- Transportistas soportados inicialmente: **Manual**, **Correos**, **MRW**, **SEUR**, **DHL**, **GLS**
- Para el MVP se implementa "Manual" y "Correos"

---

## 7. Fases de desarrollo sugeridas

### Fase 1 — MVP (tienda funcional)
- [ ] Multi-tenant resolver middleware
- [ ] CRUD de productos + fotos
- [ ] Carrito + Checkout básico (contra Stripe test)
- [ ] Gestión de pedidos (cambio de estado manual)
- [ ] Autenticación (registro, login, JWT httpOnly)
- [ ] Panel de administración básico

### Fase 2 — Operacional
- [ ] Stripe Connect onboarding real
- [ ] Integración con transportistas (Correos, MRW)
- [ ] Emails transaccionales (confirmación de pedido, envío, etc.)
- [ ] Reseñas verificadas
- [ ] Newsletter

### Fase 3 — Plataforma
- [ ] Panel Platform Admin
- [ ] Planes y facturación
- [ ] Dominios propios (DNS validation)
- [ ] SEO (sitemaps, meta tags por producto)
- [ ] Internacionalización (i18n)
