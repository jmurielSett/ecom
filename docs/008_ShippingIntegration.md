# Integración de Envíos y Logística

## 1. Problema: ¿Cómo integrar el reparto?

Para un e-commerce en España, la integración con transportistas implica:

1. **Crear un envío** en el sistema del transportista (obtener número de seguimiento)
2. **Generar etiqueta** de envío (PDF para imprimir y pegar en el paquete)
3. **Solicitar recogida** (el transportista pasa a recoger el paquete)
4. **Rastrear el paquete** (tracking events para mostrar al cliente)

Cada transportista tiene su propia API con formatos distintos. La solución es una **abstracción común** (`IShippingProvider`) con implementaciones intercambiables.

---

## 2. Abstracción: `IShippingProvider`

```typescript
// src/domain/interfaces/IShippingProvider.ts

export interface ShipmentRequest {
  orderNumber: string;
  senderName: string;
  senderAddress: Address;
  recipientName: string;
  recipientAddress: Address;
  recipientPhone: string;
  recipientEmail: string;
  weightGrams: number;
  description: string;          // "Pedido eComm ORD-2026-0001"
  declaredValueEur: number;
}

export interface ShipmentResponse {
  trackingNumber: string;
  trackingUrl: string;
  labelUrl: string;             // URL o base64 del PDF de la etiqueta
  carrierRef?: string;          // referencia interna del transportista
  estimatedDeliveryDate?: Date;
}

export interface TrackingEvent {
  timestamp: Date;
  status: string;               // Texto del transportista ("En tránsito", etc.)
  location?: string;
  code?: string;                // Código interno del transportista
}

export interface IShippingProvider {
  readonly carrier: ShippingCarrier;
  
  createShipment(request: ShipmentRequest, config: ShippingConfig): Promise<ShipmentResponse>;
  getTracking(trackingNumber: string, config: ShippingConfig): Promise<TrackingEvent[]>;
  cancelShipment?(trackingNumber: string, config: ShippingConfig): Promise<void>;
}

export type ShippingCarrier = 'MANUAL' | 'CORREOS' | 'MRW' | 'SEUR' | 'DHL' | 'GLS' | 'NACEX';
```

---

## 3. Implementaciones disponibles

### 3.1 `ManualShippingProvider` (MVP — siempre disponible)

Sin integración con API externa. El propietario introduce manualmente el número de seguimiento y la URL de tracking.

Comportamiento:
- `createShipment()` → devuelve un objeto vacío; el nº de tracking lo introduce el admin manualmente
- `getTracking()` → devuelve array vacío (no hay tracking automático)

Este modo es el **fallback** para cualquier tienda que no tenga contrato con un transportista o cuyo transportista no esté integrado.

### 3.2 `CorreosShippingProvider` (Fase 2)

Correos ofrece la API **Correos Online** para clientes con contrato.

- Documentación: API REST de Correos Empresas
- Credenciales requeridas: `username`, `password`, `contractCode`
- Productos soportados: Paquete Estándar, Paquete Premium, Certificado Rural

```typescript
// src/infrastructure/shipping/CorreosShippingProvider.ts
export class CorreosShippingProvider implements IShippingProvider {
  readonly carrier = 'CORREOS' as const;
  async createShipment(request, config) { ... }
  async getTracking(trackingNumber, config) { ... }
}
```

### 3.3 `MRWShippingProvider` (Fase 2)

MRW proporciona una API de integración (SOAP/REST).

- Credenciales: `franchiseCode`, `subscriberCode`, `departmentCode`, `username`, `password`

### 3.4 `SEURShippingProvider` (Fase 3)

SEUR API 2.0 (REST).

- Credenciales: `cit_usuario`, `cit_password`, `cit_codigo_abonado`

### 3.5 Otros (Fase 3)

DHL eCommerce Solutions, GLS, Nacex — misma interfaz.

---

## 4. Factory: `ShippingProviderFactory`

```typescript
// src/infrastructure/shipping/ShippingProviderFactory.ts

export class ShippingProviderFactory {
  static create(carrier: ShippingCarrier): IShippingProvider {
    switch (carrier) {
      case 'MANUAL':   return new ManualShippingProvider();
      case 'CORREOS':  return new CorreosShippingProvider();
      case 'MRW':      return new MRWShippingProvider();
      case 'SEUR':     return new SEURShippingProvider();
      default:         return new ManualShippingProvider();  // fallback seguro
    }
  }
}
```

---

## 5. Flujo de creación de envío desde el admin

```
Admin (propietario):
  1. Accede a detalle del pedido en estado CONFIRMED o PROCESSING
  2. Click "Crear envío"
  3. Selecciona transportista (o usa el configurado por defecto)
  4. [Si Manual]:
       Introduce nº de seguimiento y URL de tracking manualmente
       Click "Guardar"
  5. [Si transportista integrado]:
       Introduce/confirma datos de peso del paquete
       Click "Generar etiqueta"
       → Backend llama IShippingProvider.createShipment()
       → Se genera etiqueta (PDF)
       → Se muestra link "Descargar etiqueta"
       → Order status → SHIPPED automáticamente
       → Email de envío al cliente con tracking

Flujo backend (CreateShipmentUseCase):
  1. Obtener order + store + shipping config
  2. Desencriptar credenciales (si transportista integrado)
  3. ShippingProviderFactory.create(carrier)
  4. provider.createShipment(request, config)
  5. Guardar en tabla shipments:
     { orderId, carrier, trackingNumber, trackingUrl, labelUrl, status: LABEL_CREATED }
  6. Actualizar order.status = SHIPPED
  7. Enviar email de envío al cliente
```

---

## 6. Cálculo de tarifa de envío en checkout

```typescript
// src/domain/usecases/checkout/GetShippingRatesUseCase.ts

// Input: storeId, cartTotal (€), totalWeightGrams, destinationCountry
// Output: Array<{ id, name, amount, minDays, maxDays }>

function calculateRate(rate: ShippingRate, cartTotal: number, weightGrams: number): number | null {
  switch (rate.rateType) {
    case 'FLAT':
      return rate.flatAmount!;
    
    case 'FREE_ABOVE':
      return cartTotal >= rate.freeAboveAmount! ? 0 : null;   // null = no aplica
    
    case 'BY_WEIGHT': {
      const rules = rate.weightRules as Array<{ upToGrams: number; price: number }>;
      const rule = rules
        .sort((a, b) => a.upToGrams - b.upToGrams)
        .find(r => weightGrams <= r.upToGrams);
      return rule?.price ?? null;   // null = peso no cubierto
    }
  }
}
```

Las tarifas se evalúan en orden y se devuelven **solo las aplicables** (que devuelven un número, no null).

---

## 7. Tracking público para el cliente

El cliente puede rastrear su pedido desde `/:storeSlug/mi-cuenta/pedidos/:orderId`:

```typescript
// customer.orders.getById incluye:
{
  ...orderFields,
  shipment: {
    carrier: 'MRW',
    trackingNumber: '1234567890',
    trackingUrl: 'https://www.mrw.es/seguimiento_envios/solicitud_entrega.aspx?...',
    status: 'IN_TRANSIT',
    shippedAt: '2026-04-13T10:00:00Z'
  }
}
```

Para transportistas con API de tracking integrada (Fase 2), se muestran los eventos de tracking (timeline).

---

## 8. Ejemplo de configuración de transportista en el admin

### Correos (ejemplo con credenciales ficticio)

```
Transportista: Correos
Número de contrato: 0123456789
Usuario API: miusuario
Contraseña API: [encriptada en BD]
[Verificar conexión → GET /api/correos/health con credenciales]
```

### Manual (sin integración)

```
Transportista: Manual
Sin credenciales necesarias.
Nota: Los envíos se gestionan manualmente. Introduce 
el nº de seguimiento en cada pedido.
```

---

## 9. Variables de entorno de envíos

No hay variables globales de transportistas (cada tienda tiene sus credenciales en BD cifradas con `ENCRYPTION_KEY`).

La única variable relevante es:

| Variable | Descripción |
|----------|-------------|
| `ENCRYPTION_KEY` | Clave AES-256-GCM (32 bytes en hex/base64) para cifrar credenciales de transportista |

---

## 10. Consideraciones legales (España)

- Los e-commerces deben informar al cliente del **tiempo de entrega estimado** antes de completar la compra (Directiva 2011/83/UE, Ley 3/2014)
- El cliente tiene **14 días** para ejercer el derecho de desistimiento (devolución sin justificación)
- Estos textos se configuran en la sección de Política de Envíos del admin de cada tienda
