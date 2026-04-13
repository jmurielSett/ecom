# Funcionalidades del Storefront — eComm Multi-Tenant

## 1. Resolución multi-tenant en el frontend

El cliente React detecta en qué tienda está mediante:

```typescript
// client/src/hooks/useStore.ts
// El store slug se obtiene de:
// 1. Variable de entorno VITE_STORE_SLUG (deploy dedicado por tienda)
// 2. Primer segmento de window.location.pathname
// 3. Subdominio de window.location.hostname

export function resolveStoreSlug(): string | null { ... }
```

Para el MVP se usa el **primer segmento de ruta** como método de resolución, lo que permite hospedar todas las tiendas en el mismo dominio sin configuración de subdominio.

---

## 2. Páginas del storefront

### 2.1 Home de la tienda (`/:storeSlug`)

Secciones:

| Sección | Contenido |
|---------|-----------|
| **Hero banner** | Imagen o carrusel (hasta 3 slides), título, subtítulo, botón CTA configurable desde el admin |
| **Categorías destacadas** | Grid de categorías con imagen y nombre |
| **Productos destacados** | Hasta 8 productos marcados como `is_featured = true` |
| **Franja de confianza** | Iconos: envío, devolución, pago seguro, atención |
| **Reseñas** | Últimas 3-5 reseñas aprobadas de la tienda |
| **Newsletter** | Input de email + botón suscribirse |
| **Footer** | Logo, navegación, redes sociales, métodos de pago, política legal |

### 2.2 Catálogo (`/:storeSlug/productos`)

- **Sidebar / filtros**: por categoría (árbol), rango de precio, disponibilidad
- **Grid de productos** con:
  - Foto principal (`product_images.is_cover = true`)
  - Nombre del producto
  - Precio (y precio tachado si hay `compare_price`)
  - Indicador de descuento (`-15%`)
  - Estrellas de valoración (media) y número de reseñas
  - Botón "Ver producto"
- **Paginación** (o carga infinita, opcional)
- **Ordenación**: Novedades, Precio ↑, Precio ↓, Más valorados

### 2.3 Ficha de producto (`/:storeSlug/productos/:productSlug`)

- **Galería de imágenes**: imagen principal (grande) + miniaturas. Click → zoom o lightbox
- **Nombre, descripción, precio / precio tachado**
- **Selector de variante** (si hay variantes): botones o dropdown con nombre y precio
- **Selector de cantidad**: input numérico con - / +. Bloqueado si stock = 0
- **Botón "Añadir al carrito"**; si sin stock: "Agotado"
- **Indicador de stock**: "Solo quedan 3 unidades" si stock < 5
- **Tabs de información**: Descripción | Información de envío | Devoluciones
- **Breadcrumb**: Home > Categoría > Nombre producto
- **Reseñas**:
  - Media de valoraciones (estrellas)
  - Lista de reseñas aprobadas con nombre, fecha, texto
  - Formulario para añadir reseña (solo si autenticado y con compra verificada)
- **Productos relacionados** (misma categoría, hasta 4)

### 2.4 Carrito (sidebar o página `/:storeSlug/carrito`)

- **Lista de items**: foto miniatura, nombre, variante, precio unitario, selector cantidad, botón eliminar
- **Resumen**: Subtotal, envío (calculado al introducir código postal o al ir al checkout), total
- **Botón "Tramitar pedido"** → redirige a checkout
- **Vaciar carrito**
- Carrito accesible desde header (icono con badge de cantidad)

**Persistencia del carrito**:
- Cookie `cartId` (UUID v4) enviada desde el backend al primer producto añadido
- Asociada a la tabla `carts` con `session_key = cartId`
- Al hacer login, el carrito guest se **fusiona** con el carrito del usuario (si ya tenía uno)
- Expiración del carrito guest: 7 días desde última modificación

### 2.5 Checkout (`/:storeSlug/checkout`)

Flujo de 3 pasos:

```
Paso 1: Información
  - Email (o login si no autenticado)
  - Nombre y apellidos
  - Dirección de envío (line1, line2, ciudad, provincia, CP, país, teléfono)
  - Guardar dirección para próximas compras (si autenticado)

Paso 2: Envío
  - Listado de tarifas de envío disponibles para el CP/país
  - Selección de tarifa
  - Resumen de carrito actualizado con envío

Paso 3: Pago
  - Formulario de Stripe Elements (card + nombre del titular)
  - Resumen final del pedido
  - Botón "Pagar [X]€"
  - Indicadores de seguridad (candado HTTPS, logos Visa/MC/Amex)
```

**Flujo de pago con Stripe**:
1. Frontend llama `checkout.createIntent` → backend crea `PaymentIntent` en Stripe y `order` con status `PENDING_PAYMENT`
2. Frontend monta `@stripe/stripe-js` Elements con el `clientSecret`
3. Usuario introduce datos de tarjeta y confirma
4. Stripe envía webhook `payment_intent.succeeded` al backend
5. Backend confirma el pedido: `status = CONFIRMED`, reduce stock, envía email de confirmación

**Página de confirmación** (`/:storeSlug/checkout/confirmacion`):
- Número de pedido "ORD-2026-0001"
- Resumen de artículos comprados
- Datos de envío
- "En breve recibirás un email de confirmación en [email]"
- Botón "Seguir comprando"

### 2.6 Área de cliente (`/:storeSlug/mi-cuenta`)

Requiere autenticación. Apartados:

| Sección | Contenido |
|---------|-----------|
| **Dashboard** | Resumen: últimos pedidos, acceso rápido |
| **Mis pedidos** | Lista con estado, fecha, total. Click → detalle con items y seguimiento |
| **Seguimiento** | Número de tracking + enlace a transportista (si disponible) |
| **Mis direcciones** | CRUD de direcciones guardadas |
| **Mis datos** | Editar nombre, teléfono. Cambiar contraseña |
| **Mis reseñas** | Productos comprados pendientes de reseña + reseñas escritas |

### 2.7 Autenticación (storefront)

- **Login**: `/:storeSlug/login` — email + password, link "¿Olvidaste tu contraseña?"
- **Registro**: `/:storeSlug/registro` — nombre, email, password, confirmación
- **Verificar email**: link en email → `/:storeSlug/verificar-email?token=xxx`
- **Recuperar contraseña**: formulario email → `/:storeSlug/reset-password?token=xxx`

---

## 3. Header de la tienda

| Elemento | Descripción |
|----------|-------------|
| Logo | Configurable desde admin. Click → home |
| Navegación | Links a categorías principales (configurables) |
| Buscador | Input de búsqueda con resultados en tiempo real (debounce 300ms) |
| Icono cuenta | Dropdown: Login / Registro o Mi cuenta / Cerrar sesión |
| Icono carrito | Badge con número de items. Click → sidebar carrito |

---

## 4. SEO del storefront

- Cada página genera meta tags `<title>` y `<meta name="description">` dinámicos usando datos del producto/categoría/tienda
- Las páginas de producto generan structured data JSON-LD (`Product`, `Review`, `AggregateRating`) para Google
- Sitemap XML generado desde `/api/stores/:slug/sitemap.xml`
- URLs amigables con slugs (sin IDs en la URL)

---

## 5. Internacionalización (i18n)

- **Fase 1 (MVP)**: Solo español (`es-ES`)
- **Fase 2**: soporte de idioma configurable por tienda. Librería: `i18next`
- La tienda tiene campo `locale` (`es-ES`, `ca-ES`, `en-GB`, etc.)
- Formatos de fecha, moneda y número adaptados al `locale`

---

## 6. Diseño y tematización

Cada tienda puede personalizar:

| Campo admin | Efecto visual |
|-------------|---------------|
| `primary_color` | Color de botones, links, badges |
| `secondary_color` | Color de fondo destacado, footer |
| `logo_url` | Logo en header y footer |
| `store.name` | Título de la pestaña del navegador |

Los estilos se inyectan como **CSS Custom Properties** en `:root` al cargar la tienda:

```css
:root {
  --color-primary: #8B1A1A;
  --color-secondary: #F5E6C8;
}
```

---

## 7. Métodos de pago en la ficha de checkout

Stripe Elements soporta automáticamente:
- Tarjetas: Visa, Mastercard, American Express, Maestro
- Apple Pay / Google Pay (si el dispositivo lo soporta)
- SEPA Direct Debit (para pagos recurrentes, futuro)
- Klarna (paga en 3) — activable desde Stripe Dashboard de la tienda

Los logos de métodos de pago se muestran en el footer del storefront como referencia visual.
