import type { Request, Response } from 'express';
import { PostgresOrderRepository } from '../../orders/infrastructure/PostgresOrderRepository.js';
import { PostgresProductRepository } from '../../products/infrastructure/PostgresProductRepository.js';
import { HandleStripeWebhookUseCase } from '../domain/CheckoutUseCases.js';
import { PostgresPaymentRepository } from './PostgresPaymentRepository.js';
import { constructStripeEvent } from './StripeService.js';

const orderRepo   = new PostgresOrderRepository();
const paymentRepo = new PostgresPaymentRepository();
const productRepo = new PostgresProductRepository();

/**
 * Handler para POST /api/webhooks/stripe
 * El body llega como Buffer (express.raw) — montado en app.ts ANTES de express.json().
 * La firma se verifica con stripe.webhooks.constructEvent().
 */
export async function stripeWebhookHandler(req: Request, res: Response): Promise<void> {
  const sig = req.headers['stripe-signature'];

  if (!sig || typeof sig !== 'string') {
    res.status(400).send('Missing stripe-signature header');
    return;
  }

  let event;
  try {
    event = constructStripeEvent(req.body as Buffer, sig);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Webhook signature invalid';
    res.status(400).send(`Webhook Error: ${msg}`);
    return;
  }

  // Devolver 200 inmediatamente — Stripe reintentará si hay error posterior
  res.status(200).json({ received: true });

  // Procesar el evento de forma asíncrona (fire and forget)
  const useCase = new HandleStripeWebhookUseCase(orderRepo, paymentRepo, productRepo);
  useCase
    .execute(event.type, event.data.object as unknown as Record<string, unknown>)
    .catch((err) => {
      console.error(`[stripe-webhook] Error procesando ${event.type}:`, err);
    });
}
