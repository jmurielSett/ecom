# Integración de Pagos — Stripe Connect

## 1. Arquitectura Stripe Connect

La plataforma usa **Stripe Connect** en modelo **Standard** para que cada tienda reciba los pagos directamente en su propia cuenta Stripe. La plataforma puede cobrar una comisión configurada en `payment_configs.application_fee_pct`.

```
┌─────────────────────────────────────────────────────────────────┐
│              Stripe Platform Account (eComm)                    │
│              platform_stripe_account_id                         │
└───────────────────────┬─────────────────────────────────────────┘
                        │  Stripe Connect Standard
              ┌─────────┴──────────┐
              │                    │
    ┌─────────▼────────┐  ┌────────▼─────────┐
    │  Tienda Paco     │  │  Tienda ElOlivo  │
    │  acct_xxxxxxxx   │  │  acct_yyyyyyyy   │
    │  (cuenta Stripe  │  │  (cuenta Stripe  │
    │   propia)        │  │   propia)        │
    └──────────────────┘  └──────────────────┘
```

### Ventajas de Stripe Connect Standard
- La tienda gestiona su propia cuenta Stripe (sus propios informes fiscales)
- La plataforma no toca el dinero de las tiendas directamente
- Stripe gestiona el KYC (verificación de identidad) de cada tienda
- Cumplimiento PSD2/3DS2 gestionado por Stripe

---

## 2. Flujo de onboarding de la tienda

```
1. Store Owner accede a /admin/configuracion/pagos
2. Click "Conectar con Stripe"
3. Backend:
   a. Crea cuenta Stripe Connect Standard via API:
      stripe.accounts.create({ type: 'standard', country: 'ES', ... })
   b. Guarda stripe_account_id en payment_configs
   c. Genera AccountLink:
      stripe.accountLinks.create({
        account: stripeAccountId,
        refresh_url: 'https://ecomm.app/:slug/admin/configuracion/pagos?setup=refresh',
        return_url:  'https://ecomm.app/:slug/admin/configuracion/pagos?setup=complete',
        type: 'account_onboarding'
      })
   d. Redirige al Store Owner a la URL de Stripe
4. Store Owner completa el formulario de Stripe (datos personales, cuenta bancaria IBAN)
5. Stripe redirige a return_url
6. Webhook account.updated → payment_configs.stripe_onboarding_completed = true
```

---

## 3. Flujo de pago de un cliente

```
Cliente                     Frontend (React)              Backend              Stripe
   │                              │                           │                    │
   │  Fill checkout form          │                           │                    │
   ├─────────────────────────────►│                           │                    │
   │                              │ checkout.createIntent     │                    │
   │                              ├──────────────────────────►│                    │
   │                              │                           │ PaymentIntents.create
   │                              │                           │ amount, currency   │
   │                              │                           │ application_fee    │
   │                              │                           ├───────────────────►│
   │                              │                           │◄───────────────────┤
   │                              │                           │  { clientSecret }  │
   │                              │◄──────────────────────────┤                    │
   │                              │  clientSecret + orderId   │                    │
   │  Stripe Elements UI          │                           │                    │
   │◄─────────────────────────────┤                           │                    │
   │  Enter card details          │                           │                    │
   ├─────────────────────────────►│                           │                    │
   │                              │ stripe.confirmPayment()   │                    │
   │                              ├───────────────────────────────────────────────►│
   │                              │                           │  payment_intent    │
   │                              │                           │  .succeeded        │
   │                              │                           │◄───────────────────┤
   │                              │                           │ Webhook handler:   │
   │                              │                           │ - Order CONFIRMED  │
   │                              │                           │ - Reduce stock     │
   │                              │                           │ - Send email       │
   │  Redirect to /confirmacion   │                           │                    │
   │◄─────────────────────────────┤                           │                    │
```

### Nota sobre idempotencia de la Order
- La Order se crea en estado `PENDING_PAYMENT` al llamar `checkout.createIntent`
- El stock se reserva temporalmente (campo `product_variants.stock` no se reduce hasta`payment_intent.succeeded`)
- Si el pago falla, la Order pasa a `PAYMENT_FAILED` y el stock reservado se libera
- Stripe `PaymentIntent.id` se guarda en `orders.stripe_payment_intent_id` para lookup en webhook

---

## 4. Cálculo de la comisión de plataforma

```typescript
// src/domain/usecases/checkout/CreatePaymentIntentUseCase.ts

const applicationFeeAmount = Math.round(
  orderTotal * (paymentConfig.applicationFeePct / 100)
);

const paymentIntent = await stripe.paymentIntents.create({
  amount: Math.round(orderTotal * 100),          // en céntimos
  currency: store.currency.toLowerCase(),
  application_fee_amount: applicationFeeAmount,  // en céntimos
  transfer_data: {
    destination: paymentConfig.stripeAccountId,  // cuenta Stripe de la tienda
  },
  metadata: {
    orderId: order.id,
    storeId: store.id,
    storeSlug: store.slug,
  }
}, {
  idempotencyKey: `order_${order.id}`,           // evitar duplicados
});
```

---

## 5. Reembolsos

Cuando el propietario cancela un pedido ya cobrado:

```typescript
// admin.orders.updateStatus → status = CANCELLED + ya cobrado

const refund = await stripe.refunds.create({
  payment_intent: order.stripePaymentIntentId,
  reason: 'requested_by_customer',  // o 'duplicate' | 'fraudulent'
}, {
  stripeAccount: paymentConfig.stripeAccountId,
});

// Actualizar order: status = REFUNDED
// Enviar email de cancelación + reembolso al cliente
```

---

## 6. Webhooks de Stripe

El endpoint `/api/webhooks/stripe` recibe eventos de Stripe y los procesa.

**Verificación de firma obligatoria**:

```typescript
// src/infrastructure/transport/controllers/StripeWebhookController.ts

const sig = req.headers['stripe-signature'] as string;
const event = stripe.webhooks.constructEvent(
  req.rawBody,        // body SIN parsear (raw Buffer)
  sig,
  process.env.STRIPE_WEBHOOK_SECRET!
);
```

> ⚠️ El body de la ruta `/api/webhooks/stripe` debe ser `express.raw({ type: 'application/json' })`, NO `express.json()`.

**Eventos manejados**:

| Evento | Acción |
|--------|--------|
| `payment_intent.succeeded` | Order → CONFIRMED. Reduce stock. Email confirmación |
| `payment_intent.payment_failed` | Order → PAYMENT_FAILED. Libera reserva de stock |
| `account.updated` | Actualiza `payment_configs.stripe_onboarding_completed` |
| `charge.refunded` | Order → REFUNDED. Email al cliente |

---

## 7. Idempotencia y resiliencia

- Cada webhook puede llegar más de una vez. La lógica de procesamiento es **idempotente** (verifica el estado actual antes de modificarlo).
- Los webhooks se procesan de forma asíncrona: el endpoint devuelve 200 inmediatamente y delega a una cola de procesamiento o simplemente a un async handler.
- Si falla el procesamiento del webhook, se registra el error y Stripe reintentará automáticamente.

---

## 8. Variables de entorno Stripe

| Variable | Descripción |
|----------|-------------|
| `STRIPE_SECRET_KEY` | `sk_live_xxx` (prod) o `sk_test_xxx` (dev/test) |
| `STRIPE_PUBLISHABLE_KEY` | `pk_live_xxx` — se expone al frontend (no secreta) |
| `STRIPE_WEBHOOK_SECRET` | `whsec_xxx` — para verificar firma de webhooks |
| `STRIPE_PLATFORM_ACCOUNT_ID` | Account ID la cuenta plataforma (para comisiones) |

En desarrollo, usar `stripe listen --forward-to localhost:3000/api/webhooks/stripe` para recibir webhooks localmente.

---

## 9. Métodos de pago habilitados

Por defecto (configurables desde el Stripe Dashboard de cada tienda):

| Método | Región | Notas |
|--------|--------|-------|
| Visa / Mastercard | Global | Siempre activo |
| American Express | Global | Activar manualmente |
| Maestro | Europa | |
| Apple Pay | iOS/Safari | Requiere HTTPS y domain verification |
| Google Pay | Android/Chrome | |
| SEPA Direct Debit | Europa | Para pagos diferidos |
| Klarna | BE, DE, ES, NL, AT | "Compra ahora, paga después" |
