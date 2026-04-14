/**
 * Abstracción sobre la API de Stripe para facilitar el testing sin llamadas reales.
 */
export interface IStripeService {
  createPaymentIntent(params: {
    amountCents: number;
    currency: string;
    applicationFeeCents: number;
    stripeAccountId: string;
    orderId: string;
    storeId: string;
    storeSlug: string;
    idempotencyKey: string;
  }): Promise<{ id: string; clientSecret: string }>;

  createConnectAccount(params: {
    country: string;
    email?: string;
  }): Promise<{ stripeAccountId: string }>;

  createAccountLink(params: {
    stripeAccountId: string;
    refreshUrl: string;
    returnUrl: string;
  }): Promise<{ url: string }>;
}
