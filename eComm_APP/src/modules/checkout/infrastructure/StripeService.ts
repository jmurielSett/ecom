import Stripe from 'stripe';
import { env } from '../../../config/env.js';
import type { IStripeService } from '../domain/IStripeService.js';

function getStripe(): Stripe {
  if (!env.STRIPE_SECRET_KEY) {
    throw new Error('STRIPE_SECRET_KEY no configurado');
  }
  return new Stripe(env.STRIPE_SECRET_KEY, { apiVersion: '2025-02-24.acacia' });
}

export class StripeService implements IStripeService {
  async createPaymentIntent(params: {
    amountCents: number;
    currency: string;
    applicationFeeCents: number;
    stripeAccountId: string;
    orderId: string;
    storeId: string;
    storeSlug: string;
    idempotencyKey: string;
  }): Promise<{ id: string; clientSecret: string }> {
    const stripe = getStripe();

    const intent = await stripe.paymentIntents.create(
      {
        amount:                  params.amountCents,
        currency:                params.currency,
        application_fee_amount:  params.applicationFeeCents,
        transfer_data: {
          destination: params.stripeAccountId,
        },
        metadata: {
          orderId:   params.orderId,
          storeId:   params.storeId,
          storeSlug: params.storeSlug,
        },
      },
      {
        idempotencyKey: params.idempotencyKey,
      },
    );

    return {
      id:           intent.id,
      clientSecret: intent.client_secret!,
    };
  }

  async createConnectAccount(params: {
    country: string;
    email?: string;
  }): Promise<{ stripeAccountId: string }> {
    const stripe = getStripe();

    const account = await stripe.accounts.create({
      type:    'standard',
      country: params.country,
      ...(params.email && { email: params.email }),
    });

    return { stripeAccountId: account.id };
  }

  async createAccountLink(params: {
    stripeAccountId: string;
    refreshUrl: string;
    returnUrl: string;
  }): Promise<{ url: string }> {
    const stripe = getStripe();

    const link = await stripe.accountLinks.create({
      account:     params.stripeAccountId,
      refresh_url: params.refreshUrl,
      return_url:  params.returnUrl,
      type:        'account_onboarding',
    });

    return { url: link.url };
  }
}

/**
 * Verifica la firma del webhook de Stripe y devuelve el evento parseado.
 * Lanza si la firma es inválida.
 */
export function constructStripeEvent(
  rawBody: Buffer,
  signature: string,
): Stripe.Event {
  if (!env.STRIPE_WEBHOOK_SECRET) {
    throw new Error('STRIPE_WEBHOOK_SECRET no configurado');
  }
  const stripe = getStripe();
  return stripe.webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
}
