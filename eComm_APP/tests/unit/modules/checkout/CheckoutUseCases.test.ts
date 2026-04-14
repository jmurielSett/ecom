import { describe, expect, it, vi } from 'vitest';
import {
    CheckoutItem,
    CreatePaymentIntentInput,
    CreatePaymentIntentUseCase,
    GetOnboardingLinkUseCase,
    HandleStripeWebhookUseCase,
    PaymentNotConfiguredError
} from '../../../../src/modules/checkout/domain/CheckoutUseCases';
import type { IPaymentRepository, PaymentConfigRecord } from '../../../../src/modules/checkout/domain/IPaymentRepository';
import type { IStripeService } from '../../../../src/modules/checkout/domain/IStripeService';
import type { IOrderRepository, OrderRecord, ShippingAddress } from '../../../../src/modules/orders/domain/IOrderRepository';
import type { IProductRepository } from '../../../../src/modules/products/domain/IProductRepository';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const STORE_ID   = 'store-id';
const ORDER_ID   = 'order-id';
const INTENT_ID  = 'pi_test123';
const CLIENT_SECRET = 'pi_test123_secret_xxx';

const addr: ShippingAddress = {
  firstName: 'Ana', lastName: 'García', addressLine1: 'C/ Mayor 1',
  addressLine2: null, city: 'Madrid', province: 'Madrid',
  postalCode: '28001', country: 'ES', phone: null,
};

const items: CheckoutItem[] = [
  { productVariantId: 'var-1', productName: 'Camiseta', variantName: 'M', quantity: 2, unitPrice: 20 },
];

const baseInput: CreatePaymentIntentInput = {
  storeId:        STORE_ID,
  storeSlug:      'mi-tienda',
  currency:       'EUR',
  userId:         'user-id',
  shippingAddress: addr,
  items,
  shippingAmount:  4.99,
  taxAmount:       0,
  discountAmount:  0,
};

const paymentConfig: PaymentConfigRecord = {
  id: 'cfg-id', storeId: STORE_ID,
  stripeAccountId: 'acct_testXXX',
  stripeOnboardingCompleted: true,
  applicationFeePct: 2,
  createdAt: new Date(), updatedAt: new Date(),
};

const orderRecord: OrderRecord = {
  id: ORDER_ID, storeId: STORE_ID, userId: 'user-id',
  orderNumber: 'ORD-00001', status: 'PENDING_PAYMENT',
  subtotal: 40, shippingAmount: 4.99, taxAmount: 0, discountAmount: 0, total: 44.99,
  currency: 'EUR', shippingAddress: addr,
  stripePaymentIntentId: null, notes: null,
  cancelledAt: null, cancelledReason: null,
  items: items.map((i, idx) => ({
    id: `item-${idx}`, productVariantId: i.productVariantId,
    productName: i.productName, variantName: i.variantName,
    quantity: i.quantity, unitPrice: i.unitPrice,
    totalPrice: i.unitPrice * i.quantity,
  })),
  createdAt: new Date(), updatedAt: new Date(),
};

// ─── Mocks ────────────────────────────────────────────────────────────────────

function makePaymentRepo(opts: { config?: PaymentConfigRecord | null } = {}): IPaymentRepository {
  const cfg = 'config' in opts ? opts.config ?? null : paymentConfig;
  return {
    getConfig:                   vi.fn(async () => cfg),
    getConfigByStripeAccountId:  vi.fn(async () => cfg),
    upsertConfig:                vi.fn(async (_sid, input) => ({
      ...paymentConfig,
      ...input,
    }) as PaymentConfigRecord),
  };
}

function makeOrderRepo(opts: { order?: OrderRecord | null } = {}): IOrderRepository {
  const ord = 'order' in opts ? opts.order ?? null : orderRecord;
  return {
    create:                  vi.fn(async () => orderRecord),
    findById:                vi.fn(async () => ord),
    findByIdForUser:         vi.fn(async () => ord),
    findByPaymentIntentId:   vi.fn(async () => ord),
    listByUser:              vi.fn(async () => ({ items: [], total: 0, page: 1, limit: 20 })),
    listByStore:             vi.fn(async () => ({ items: [], total: 0, page: 1, limit: 20 })),
    updateStatus:            vi.fn(async () => ({ ...orderRecord, status: 'CONFIRMED' } as OrderRecord)),
    linkPaymentIntent:       vi.fn(async () => {}),
    generateOrderNumber:     vi.fn(async () => 'ORD-00001'),
  };
}

function makeStripeService(): IStripeService {
  return {
    createPaymentIntent:  vi.fn(async () => ({ id: INTENT_ID, clientSecret: CLIENT_SECRET })),
    createConnectAccount: vi.fn(async () => ({ stripeAccountId: 'acct_new' })),
    createAccountLink:    vi.fn(async () => ({ url: 'https://connect.stripe.com/setup/...' })),
  };
}

function makeProductRepo(): IProductRepository {
  return {
    findByStore:  vi.fn(async () => ({ items: [], total: 0, page: 1, limit: 20 })),
    findById:     vi.fn(async () => null),
    findBySlug:   vi.fn(async () => null),
    create:       vi.fn(async () => { throw new Error('not needed'); }),
    update:       vi.fn(async () => { throw new Error('not needed'); }),
    softDelete:   vi.fn(async () => {}),
    existsBySlug: vi.fn(async () => false),
    reduceStock:  vi.fn(async () => {}),
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('CreatePaymentIntentUseCase', () => {
  it('crea la order y el PaymentIntent, devuelve clientSecret', async () => {
    const paymentRepo = makePaymentRepo();
    const orderRepo   = makeOrderRepo();
    const stripe      = makeStripeService();

    const result = await new CreatePaymentIntentUseCase(orderRepo, paymentRepo, stripe)
      .execute(baseInput);

    expect(result.clientSecret).toBe(CLIENT_SECRET);
    expect(result.orderId).toBe(ORDER_ID);
    expect(result.orderNumber).toBe('ORD-00001');
    expect(orderRepo.create).toHaveBeenCalledOnce();
    expect(orderRepo.linkPaymentIntent).toHaveBeenCalledWith(ORDER_ID, INTENT_ID);
  });

  it('calcula el total y los céntimos correctamente', async () => {
    const stripe = makeStripeService();
    const orderRepo   = makeOrderRepo();
    const paymentRepo = makePaymentRepo();

    await new CreatePaymentIntentUseCase(orderRepo, paymentRepo, stripe)
      .execute({ ...baseInput, shippingAmount: 5, taxAmount: 2, discountAmount: 1 });

    // items: 2×20 = 40; +5 shipping +2 tax -1 discount = 46€ → 4600 céntimos
    // fee 2% de 4600 = 92
    expect(stripe.createPaymentIntent).toHaveBeenCalledWith(
      expect.objectContaining({ amountCents: 4600, applicationFeeCents: 92 }),
    );
  });

  it('lanza PaymentNotConfiguredError si no hay stripeAccountId', async () => {
    const paymentRepo = makePaymentRepo({
      config: { ...paymentConfig, stripeAccountId: null },
    });
    await expect(
      new CreatePaymentIntentUseCase(makeOrderRepo(), paymentRepo, makeStripeService())
        .execute(baseInput),
    ).rejects.toBeInstanceOf(PaymentNotConfiguredError);
  });

  it('lanza PaymentNotConfiguredError si no hay config en absoluto', async () => {
    const paymentRepo = makePaymentRepo({ config: null });
    await expect(
      new CreatePaymentIntentUseCase(makeOrderRepo(), paymentRepo, makeStripeService())
        .execute(baseInput),
    ).rejects.toBeInstanceOf(PaymentNotConfiguredError);
  });
});

describe('GetOnboardingLinkUseCase', () => {
  it('devuelve la URL de onboarding cuando ya existe stripeAccountId', async () => {
    const paymentRepo = makePaymentRepo();
    const stripe      = makeStripeService();

    const result = await new GetOnboardingLinkUseCase(paymentRepo, stripe)
      .execute(STORE_ID, 'https://example.com/refresh', 'https://example.com/return');

    expect(result.url).toContain('stripe.com');
    expect(stripe.createConnectAccount).not.toHaveBeenCalled();
    expect(stripe.createAccountLink).toHaveBeenCalledOnce();
  });

  it('crea una nueva cuenta Stripe si no hay stripeAccountId', async () => {
    const paymentRepo = makePaymentRepo({
      config: { ...paymentConfig, stripeAccountId: null },
    });
    const stripe = makeStripeService();

    await new GetOnboardingLinkUseCase(paymentRepo, stripe)
      .execute(STORE_ID, 'https://example.com/refresh', 'https://example.com/return');

    expect(stripe.createConnectAccount).toHaveBeenCalledOnce();
    expect(paymentRepo.upsertConfig).toHaveBeenCalledWith(
      STORE_ID,
      expect.objectContaining({ stripeAccountId: 'acct_new' }),
    );
  });

  it('crea cuenta y link si no hay config en absoluto', async () => {
    const paymentRepo = makePaymentRepo({ config: null });
    const stripe      = makeStripeService();

    const result = await new GetOnboardingLinkUseCase(paymentRepo, stripe)
      .execute(STORE_ID, 'https://r.com', 'https://ret.com');

    expect(stripe.createConnectAccount).toHaveBeenCalledOnce();
    expect(result.url).toBeDefined();
  });
});

describe('HandleStripeWebhookUseCase', () => {
  it('payment_intent.succeeded → Order CONFIRMED + reduce stock', async () => {
    const orderRepo   = makeOrderRepo();
    const paymentRepo = makePaymentRepo();
    const productRepo = makeProductRepo();

    await new HandleStripeWebhookUseCase(orderRepo, paymentRepo, productRepo)
      .execute('payment_intent.succeeded', { id: INTENT_ID });

    expect(orderRepo.updateStatus).toHaveBeenCalledWith(ORDER_ID, STORE_ID, 'CONFIRMED');
    expect(productRepo.reduceStock).toHaveBeenCalledWith('var-1', 2);
  });

  it('payment_intent.succeeded → idempotente si ya está CONFIRMED', async () => {
    const orderRepo = makeOrderRepo({
      order: { ...orderRecord, status: 'CONFIRMED' },
    });
    const productRepo = makeProductRepo();

    await new HandleStripeWebhookUseCase(orderRepo, makePaymentRepo(), productRepo)
      .execute('payment_intent.succeeded', { id: INTENT_ID });

    expect(orderRepo.updateStatus).not.toHaveBeenCalled();
    expect(productRepo.reduceStock).not.toHaveBeenCalled();
  });

  it('payment_intent.payment_failed → Order PAYMENT_FAILED', async () => {
    const orderRepo = makeOrderRepo();

    await new HandleStripeWebhookUseCase(orderRepo, makePaymentRepo(), makeProductRepo())
      .execute('payment_intent.payment_failed', { id: INTENT_ID });

    expect(orderRepo.updateStatus).toHaveBeenCalledWith(ORDER_ID, STORE_ID, 'PAYMENT_FAILED');
  });

  it('payment_intent.payment_failed → idempotente si ya está PAYMENT_FAILED', async () => {
    const orderRepo = makeOrderRepo({
      order: { ...orderRecord, status: 'PAYMENT_FAILED' },
    });

    await new HandleStripeWebhookUseCase(orderRepo, makePaymentRepo(), makeProductRepo())
      .execute('payment_intent.payment_failed', { id: INTENT_ID });

    expect(orderRepo.updateStatus).not.toHaveBeenCalled();
  });

  it('charge.refunded → Order REFUNDED cuando está CONFIRMED', async () => {
    const orderRepo = makeOrderRepo({
      order: { ...orderRecord, status: 'CONFIRMED' },
    });

    await new HandleStripeWebhookUseCase(orderRepo, makePaymentRepo(), makeProductRepo())
      .execute('charge.refunded', { payment_intent: INTENT_ID });

    expect(orderRepo.updateStatus).toHaveBeenCalledWith(ORDER_ID, STORE_ID, 'REFUNDED');
  });

  it('charge.refunded → ignora si no hay payment_intent en el evento', async () => {
    const orderRepo = makeOrderRepo();

    await new HandleStripeWebhookUseCase(orderRepo, makePaymentRepo(), makeProductRepo())
      .execute('charge.refunded', { charge: 'ch_xxx' });

    expect(orderRepo.updateStatus).not.toHaveBeenCalled();
  });

  it('account.updated → marca onboarding completado', async () => {
    const paymentRepo = makePaymentRepo({
      config: { ...paymentConfig, stripeOnboardingCompleted: false },
    });

    await new HandleStripeWebhookUseCase(makeOrderRepo(), paymentRepo, makeProductRepo())
      .execute('account.updated', { id: 'acct_testXXX', details_submitted: true });

    expect(paymentRepo.upsertConfig).toHaveBeenCalledWith(
      STORE_ID,
      expect.objectContaining({ stripeOnboardingCompleted: true }),
    );
  });

  it('account.updated → no hace nada si ya estaba completado', async () => {
    const paymentRepo = makePaymentRepo(); // stripeOnboardingCompleted: true por defecto

    await new HandleStripeWebhookUseCase(makeOrderRepo(), paymentRepo, makeProductRepo())
      .execute('account.updated', { id: 'acct_testXXX', details_submitted: true });

    expect(paymentRepo.upsertConfig).not.toHaveBeenCalled();
  });

  it('eventos desconocidos → no lanza error', async () => {
    await expect(
      new HandleStripeWebhookUseCase(makeOrderRepo(), makePaymentRepo(), makeProductRepo())
        .execute('customer.created', { id: 'cus_xxx' }),
    ).resolves.toBeUndefined();
  });
});
