import type { IOrderRepository, OrderStatus, ShippingAddress } from '../../orders/domain/IOrderRepository.js';
import type { IProductRepository } from '../../products/domain/IProductRepository.js';
import type { IPaymentRepository } from './IPaymentRepository.js';
import type { IStripeService } from './IStripeService.js';

// ─── Errors ───────────────────────────────────────────────────────────────────

export class PaymentNotConfiguredError extends Error {
  constructor() { super('La tienda no tiene Stripe configurado'); this.name = 'PaymentNotConfiguredError'; }
}

export class OrderNotFoundError extends Error {
  constructor() { super('Pedido no encontrado'); this.name = 'OrderNotFoundError'; }
}

// ─── Checkout types ─────────────────────────────────────────────────────────

export interface CheckoutItem {
  productVariantId: string;
  productName: string;
  variantName: string | null;
  quantity: number;
  unitPrice: number;
}

export interface CreatePaymentIntentInput {
  storeId: string;
  storeSlug: string;
  currency: string;
  userId: string | null;
  shippingAddress: ShippingAddress;
  items: CheckoutItem[];
  shippingAmount: number;
  taxAmount: number;
  discountAmount: number;
  notes?: string;
}

// ─── Use Cases ────────────────────────────────────────────────────────────────

/**
 * Crea una Order (PENDING_PAYMENT) y un Stripe PaymentIntent.
 * Devuelve el clientSecret para que el frontend confirme el pago con Stripe Elements.
 */
export class CreatePaymentIntentUseCase {
  constructor(
    private readonly orderRepo: IOrderRepository,
    private readonly paymentRepo: IPaymentRepository,
    private readonly stripeService: IStripeService,
  ) {}

  async execute(input: CreatePaymentIntentInput): Promise<{
    orderId: string;
    orderNumber: string;
    clientSecret: string;
  }> {
    const config = await this.paymentRepo.getConfig(input.storeId);
    if (!config?.stripeAccountId) throw new PaymentNotConfiguredError();

    const subtotal    = input.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
    const total       = subtotal + input.shippingAmount + input.taxAmount - input.discountAmount;
    const totalCents  = Math.round(total * 100);
    const feeCents    = Math.round(totalCents * (config.applicationFeePct / 100));

    const order = await this.orderRepo.create({
      storeId:        input.storeId,
      userId:         input.userId,
      shippingAddress: input.shippingAddress,
      currency:       input.currency,
      shippingAmount: input.shippingAmount,
      taxAmount:      input.taxAmount,
      discountAmount: input.discountAmount,
      notes:          input.notes,
      items:          input.items,
    });

    const intent = await this.stripeService.createPaymentIntent({
      amountCents:        totalCents,
      currency:           input.currency.toLowerCase(),
      applicationFeeCents: feeCents,
      stripeAccountId:    config.stripeAccountId,
      orderId:            order.id,
      storeId:            input.storeId,
      storeSlug:          input.storeSlug,
      idempotencyKey:     `order_${order.id}`,
    });

    await this.orderRepo.linkPaymentIntent(order.id, intent.id);

    return {
      orderId:      order.id,
      orderNumber:  order.orderNumber,
      clientSecret: intent.clientSecret,
    };
  }
}

/**
 * Genera el link de onboarding de Stripe Connect para que la tienda conecte su cuenta.
 * Si la tienda no tiene stripeAccountId, crea una nueva cuenta primero.
 */
export class GetOnboardingLinkUseCase {
  constructor(
    private readonly paymentRepo: IPaymentRepository,
    private readonly stripeService: IStripeService,
  ) {}

  async execute(storeId: string, refreshUrl: string, returnUrl: string): Promise<{ url: string }> {
    let config = await this.paymentRepo.getConfig(storeId);

    let stripeAccountId = config?.stripeAccountId ?? null;

    if (!stripeAccountId) {
      const account    = await this.stripeService.createConnectAccount({ country: 'ES' });
      stripeAccountId  = account.stripeAccountId;
      config           = await this.paymentRepo.upsertConfig(storeId, { stripeAccountId });
    }

    return this.stripeService.createAccountLink({
      stripeAccountId,
      refreshUrl,
      returnUrl,
    });
  }
}

/**
 * Procesa eventos del webhook de Stripe:
 * - payment_intent.succeeded  → Order CONFIRMED + reduce stock
 * - payment_intent.payment_failed → Order PAYMENT_FAILED
 * - charge.refunded           → Order REFUNDED
 * - account.updated           → actualiza stripe_onboarding_completed
 */
export class HandleStripeWebhookUseCase {
  constructor(
    private readonly orderRepo: IOrderRepository,
    private readonly paymentRepo: IPaymentRepository,
    private readonly productRepo: IProductRepository,
  ) {}

  async execute(eventType: string, eventData: Record<string, unknown>): Promise<void> {
    switch (eventType) {
      case 'payment_intent.succeeded':
        await this.onPaymentSucceeded(eventData);
        break;
      case 'payment_intent.payment_failed':
        await this.onPaymentFailed(eventData);
        break;
      case 'charge.refunded':
        await this.onChargeRefunded(eventData);
        break;
      case 'account.updated':
        await this.onAccountUpdated(eventData);
        break;
      // Ignorar eventos desconocidos — idempotente
    }
  }

  private async onPaymentSucceeded(data: Record<string, unknown>): Promise<void> {
    const paymentIntentId = data.id as string;
    const order = await this.orderRepo.findByPaymentIntentId(paymentIntentId);
    if (!order) return; // ya procesado o no es nuestro

    // Idempotencia: solo procesar si sigue en PENDING_PAYMENT
    if (order.status !== 'PENDING_PAYMENT') return;

    await this.orderRepo.updateStatus(order.id, order.storeId, 'CONFIRMED');

    // Reducir stock de cada variante
    for (const item of order.items) {
      if (item.productVariantId) {
        await this.productRepo.reduceStock(item.productVariantId, item.quantity);
      }
    }
  }

  private async onPaymentFailed(data: Record<string, unknown>): Promise<void> {
    const paymentIntentId = data.id as string;
    const order = await this.orderRepo.findByPaymentIntentId(paymentIntentId);
    if (!order) return;
    if (order.status !== 'PENDING_PAYMENT') return;

    await this.orderRepo.updateStatus(order.id, order.storeId, 'PAYMENT_FAILED');
  }

  private async onChargeRefunded(data: Record<string, unknown>): Promise<void> {
    const paymentIntentId = data.payment_intent as string | undefined;
    if (!paymentIntentId) return;

    const order = await this.orderRepo.findByPaymentIntentId(paymentIntentId);
    if (!order) return;

    const refundableStatuses: OrderStatus[] = ['CONFIRMED', 'PROCESSING', 'SHIPPED'];
    if (!refundableStatuses.includes(order.status)) return;

    await this.orderRepo.updateStatus(order.id, order.storeId, 'REFUNDED');
  }

  private async onAccountUpdated(data: Record<string, unknown>): Promise<void> {
    const stripeAccountId = data.id as string;
    const detailsSubmitted = data.details_submitted as boolean;

    // Buscar la tienda por stripeAccountId
    const config = await this.paymentRepo.getConfigByStripeAccountId(stripeAccountId);
    if (!config) return;

    if (detailsSubmitted && !config.stripeOnboardingCompleted) {
      await this.paymentRepo.upsertConfig(config.storeId, {
        stripeOnboardingCompleted: true,
      });
    }
  }
}
