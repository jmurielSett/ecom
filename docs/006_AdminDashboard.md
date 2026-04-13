# Panel de Administración — eComm Multi-Tenant

## 1. Acceso

- URL: `/:storeSlug/admin` o subdominio `admin.ecomm.app/:storeSlug`
- Requiere autenticación con rol `OWNER` o `STAFF` en la tienda
- El `Platform Admin` puede acceder a cualquier tienda

---

## 2. Layout del panel

```
┌─────────────────────────────────────────────────────────────────┐
│  Logo + nombre tienda               [Notificaciones] [Perfil ▼] │
├────────────┬────────────────────────────────────────────────────┤
│  Sidebar   │                  Área principal                     │
│            │                                                     │
│ Dashboard  │                                                     │
│ Pedidos  ● │   (●  indica items que necesitan atención)          │
│ Productos  │                                                     │
│ Categorías │                                                     │
│ Clientes   │                                                     │
│ Reseñas    │                                                     │
│ Newsletter │                                                     │
│ ─────────  │                                                     │
│ ⚙ Config  │                                                     │
│  Tienda    │                                                     │
│  Pagos     │                                                     │
│  Envíos    │                                                     │
└────────────┴────────────────────────────────────────────────────┘
```

---

## 3. Dashboard (`/admin/dashboard`)

### KPIs principales (periodo configurable: hoy / 7 días / 30 días / año)

| Métrica | Cálculo |
|---------|---------|
| **Ventas totales** | SUM(orders.total) WHERE status IN (CONFIRMED, PROCESSING, SHIPPED, DELIVERED) |
| **Número de pedidos** | COUNT(orders) mismos estados |
| **Ticket medio** | Ventas / Pedidos |
| **Clientes nuevos** | COUNT(usuarios creados en periodo) |

### Widgets adicionales

- **Gráfico de ventas**: barras diarias para el periodo seleccionado
- **Últimos 5 pedidos**: número, cliente, fecha, total, estado (badge de color)
- **Stock bajo**: productos con alguna variante con `stock <= 3` (configurable)
- **Pedidos pendientes**: count de `PENDING_PAYMENT` y `CONFIRMED` → botón "Ver pedidos"

---

## 4. Gestión de productos (`/admin/productos`)

### 4.1 Listado

- Tabla con: foto, nombre, categoria, precio base, stock (suma variantes), estado, acciones
- Filtros: por categoría, estado (activo/inactivo), búsqueda por nombre
- Ordenación por: nombre, precio, stock, fecha creación
- Selección múltiple → acción masiva: activar / desactivar / eliminar
- Paginación

### 4.2 Crear / Editar producto

**Sección: Información básica**
```
Nombre *
Slug (auto-generado, editable)
Descripción corta (textarea, max 500 chars)
Descripción completa (editor rich text — TipTap)
```

**Sección: Multimedia**
```
Galería de imágenes:
- Drag & drop para subir (hasta 8 fotos)
- Reordenar con drag
- Seleccionar imagen de portada (cover)
- Eliminar imágenes individualmente
- Formatos: jpg, png, webp — max 5MB/imagen
- Redimensionado automático: 800x800px (thumbnail: 200x200px)
```

**Sección: Precios**
```
Precio base *
Precio comparación (precio tachado, para mostrar descuento)
```

**Sección: Variantes**
```
Lista de variantes (ej: "500g", "1kg", "Pieza entera"):
  - Nombre *
  - Precio *
  - Precio comparación
  - Stock *
  - SKU
  - Peso (gramos)
Botón "+ Añadir variante"
Si solo hay 1 variante, se usa para el stock del producto directamente
```

**Sección: Organización**
```
Categoría (selector con árbol)
Destacado (toggle)
Activo (toggle)
Permite reseñas (toggle)
Peso del producto (gramos) — para calcular envío por peso
SKU general
```

### 4.3 Flujo de subida de imágenes

```
1. Usuario selecciona/arrastra imagen en el form
2. POST /api/stores/:slug/products/:id/images
   (multipart/form-data con el archivo)
3. Backend:
   - Valida tipo MIME (image/jpeg, image/png, image/webp)
   - Valida tamaño ≤ 5MB
   - Genera UUID filename
   - Redimensiona a max 800x800 (preservando ratio) — librería: sharp
   - Genera thumbnail 200x200
   - Guarda en /uploads/stores/:storeId/products/:productId/
   - Crea registro en product_images
4. Devuelve URL relativa
```

---

## 5. Gestión de categorías (`/admin/categorias`)

- Árbol de categorías con drag & drop para reordenar
- Crear categoría: nombre, slug, imagen, categoría padre (opcional)
- Editar nombre, slug, imagen, orden
- Eliminar (solo si sin productos activos)

---

## 6. Gestión de pedidos (`/admin/pedidos`)

### 6.1 Listado

- Filtros: por estado, rango de fechas, búsqueda por número/cliente/email
- Columns: número pedido, fecha, cliente, total, estado (badge), acción
- Exportar CSV (solo OWNER)

### 6.2 Detalle del pedido

```
─ Información del pedido ─────────────────────────────
  Número: ORD-2026-0001
  Fecha: 13 abr 2026 15:32
  Estado: [CONFIRMED ▼]  ← dropdown para cambiar estado

─ Cliente ────────────────────────────────────────────
  Ana García | ana@email.com | +34 600 000 000
  [Ver perfil cliente]

─ Artículos ──────────────────────────────────────────
  Jamón Gran Reserva (1kg)  ×1  →  €198,00
  ─────────────────────────────
  Subtotal: €198,00
  Envío (MRW Estándar 2-4 días): €6,90
  Total: €204,90

─ Dirección de envío ─────────────────────────────────
  Ana García
  Calle Mayor 1, 2ºB
  28001 Madrid, España
  +34 600 000 000

─ Pago ───────────────────────────────────────────────
  Stripe PaymentIntent: pi_xxxxx
  Método: Visa •••• 4242
  Estado pago: Cobrado

─ Envío ──────────────────────────────────────────────
  Sin envío creado
  [Crear envío]  ← abre modal para introducir nº de seguimiento
```

### 6.3 Cambio de estado del pedido

| Transición | Acción asociada |
|------------|-----------------|
| → `CONFIRMED` | Email "Pedido confirmado" al cliente |
| → `PROCESSING` | Email "Tu pedido está siendo preparado" |
| → `SHIPPED` | Email "Tu pedido está en camino" + tracking number |
| → `DELIVERED` | Email "Tu pedido ha sido entregado". Habilita formulario de reseña |
| → `CANCELLED` | Email "Pedido cancelado". Si cobrado, iniciar reembolso en Stripe |

### 6.4 Crear envío (modal)

```
Transportista: [MRW ▼] / [Correos ▼] / [SEUR ▼] / [Manual]
Número de seguimiento: [_______________]
URL de seguimiento: [_______________]  (auto si transportista integrado)
[Guardar y marcar como enviado]
```

---

## 7. Gestión de clientes (`/admin/clientes`)

- Listado: nombre, email, pedidos totales, importe total, fecha registro
- Ficha de cliente: datos personales, historial de pedidos, reseñas escritas
- Sin edición de datos del cliente (respeto a la privacidad; solo el cliente puede editar sus datos)

---

## 8. Gestión de reseñas (`/admin/resenas`)

- Listado de reseñas pendientes de moderación (`is_approved = false`)
- Vista de reseña: producto, cliente, valoración, texto, fecha
- Acciones: **Aprobar** / **Rechazar** (elimina la reseña)
- Tab "Todas las reseñas" para ver y gestionar las ya aprobadas

---

## 9. Newsletter (`/admin/newsletter`)

- Listado de suscriptores: email, nombre, fecha suscripción, estado (activo/dado de baja)
- Exportar CSV
- Fase 2: envío de campañas de email desde el admin

---

## 10. Configuración de la tienda (`/admin/configuracion/tienda`)

| Campo | Descripción |
|-------|-------------|
| Nombre de la tienda | Aparece en <title> y en el header |
| Logo | Subir imagen (png/svg, max 2MB) |
| Color primario | Color picker (HEX) |
| Color secundario | Color picker (HEX) |
| Descripción corta | Se usa en meta description y SEO |
| Dominio propio | Campo texto (ej: `www.tiendapaco.com`) + instrucciones DNS |
| Moneda | Selector (EUR, USD, GBP…) |
| Idioma | Selector (es-ES, ca-ES, en-GB…) |
| Redes sociales | Links a Instagram, Facebook, TikTok, etc. |
| Horario / Dirección física | Texto libre (mostrado en footer) |
| Política de devoluciones | Editor rich text |
| Política de envíos | Editor rich text |
| Aviso legal | Editor rich text |
| Política de privacidad | Editor rich text |

---

## 11. Configuración de pagos (`/admin/configuracion/pagos`)

Solo accesible para rol `OWNER`.

```
Estado de Stripe Connect:
  ⚠️ Sin configurar → [Conectar con Stripe]
  ✅ Conectado → acct_xxxxxxxxxxxx
               → Pagos activos: Sí/No
               → [Ver en Stripe Dashboard]

Comisión de plataforma: X% (solo visible, configurado por Platform Admin)
```

**Flujo de conexión con Stripe**:
1. Click "Conectar con Stripe" → backend genera `AccountLink` de Stripe → redirige a Stripe
2. Store owner completa el onboarding de Stripe (datos fiscales, cuenta bancaria)
3. Stripe redirige de vuelta a `/:storeSlug/admin/configuracion/pagos?setup=complete`
4. Backend recibe webhook `account.updated` y actualiza `payment_configs.stripe_onboarding_completed = true`

---

## 12. Configuración de envíos (`/admin/configuracion/envios`)

### 12.1 Transportista

```
Transportista activo: [Manual ▼]
  - Manual: sin integración. El propietario gestiona envíos de forma manual
  - Correos: requiere credenciales
  - MRW: requiere credenciales
  - SEUR: requiere credenciales
  - DHL: requiere credenciales
  - GLS: requiere credenciales

[Si selecciona transportista con integración]
  API Key: [__________]
  Número de contrato: [__________]
  [Verificar conexión]
```

Las credenciales se guardan cifradas en `shipping_configs`.

### 12.2 Tarifas de envío

```
+ Añadir tarifa
  ┌────────────────────────────────────────────┐
  │ Nombre: "Envío estándar 2-4 días"          │
  │ Tipo: ● Precio fijo  ○ Por peso  ○ Gratis  │
  │        desde importe                        │
  │ Para tipo fijo: Precio: €6,90              │
  │ Para gratis desde: A partir de €50 → gratis│
  │ Días entrega: mín 2  máx 4                 │
  │ [Guardar]                                  │
  └────────────────────────────────────────────┘

Tarifas configuradas:
  Envío estándar 2-4 días      €6,90 fijo        [Editar] [Eliminar]
  Envío express 24h            €12,90 fijo       [Editar] [Eliminar]
  Envío gratis desde €50       Gratis >€50       [Editar] [Eliminar]
```
