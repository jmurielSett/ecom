import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { protectedProcedure, router, tenantProcedure } from '../../../shared/trpc/trpc.js';
import { PostgresOrderRepository } from '../../orders/infrastructure/PostgresOrderRepository.js';
import {
    CreatePaymentIntentUseCase,
    GetOnboardingLinkUseCase,
    PaymentNotConfiguredError,
} from '../domain/CheckoutUseCases.js';
import { PostgresPaymentRepository } from './PostgresPaymentRepository.js';
import { StripeService } from './StripeService.js';

const paymentRepo = new PostgresPaymentRepository();
const orderRepo   = new PostgresOrderRepository();
const stripe      = new StripeService();

function mapError(err: unknown): never {
  if (err instanceof PaymentNotConfiguredError)
    throw new TRPCError({ code: 'BAD_REQUEST', message: err.message });
  throw err;
}

const addressSchema = z.object({
  firstName:    z.string().max(100),
  lastName:     z.string().max(100),
  addressLine1: z.string().max(255),
  addressLine2: z.string().max(255).nullish().transform(v => v ?? null),
  city:         z.string().max(100),
  province:     z.string().max(100).nullish().transform(v => v ?? null),
  postalCode:   z.string().max(20),
  country:      z.string().length(2),
  phone:        z.string().max(30).nullish().transform(v => v ?? null),
});

export const checkoutRouter = router({
  /**
   * POST — crea la Order + PaymentIntent y devuelve el clientSecret.
   * Público (tenantProcedure) — el userId viene del contexto de autenticación si existe.
   */
  createIntent: tenantProcedure
    .input(z.object({
      currency:        z.string().length(3).default('EUR'),
      shippingAddress: addressSchema,
      items: z.array(z.object({
        productVariantId: z.string().uuid(),
        productName:      z.string().max(255),
        variantName:      z.string().max(100).nullable(),
        quantity:         z.number().int().positive(),
        unitPrice:        z.number().positive(),
      })).min(1),
      shippingAmount:  z.number().min(0).default(0),
      taxAmount:       z.number().min(0).default(0),
      discountAmount:  z.number().min(0).default(0),
      notes:           z.string().max(500).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const useCase = new CreatePaymentIntentUseCase(orderRepo, paymentRepo, stripe);
      try {
        return await useCase.execute({
          storeId:         ctx.store.id,
          storeSlug:       ctx.store.slug,
          currency:        input.currency,
          userId:          ctx.userId ?? null,
          shippingAddress: input.shippingAddress,
          items:           input.items,
          shippingAmount:  input.shippingAmount,
          taxAmount:       input.taxAmount,
          discountAmount:  input.discountAmount,
          notes:           input.notes,
        });
      } catch (err) { mapError(err); }
    }),

  // ── Admin ─────────────────────────────────────────────────────────────────

  admin: router({
    /** GET — configuración de pagos de la tienda (OWNER) */
    getConfig: protectedProcedure
      .query(async ({ ctx }) => {
        return paymentRepo.getConfig(ctx.store.id);
      }),

    /** POST/PUT — guardar/actualizar configuración de pagos (OWNER) */
    upsertConfig: protectedProcedure
      .input(z.object({
        applicationFeePct: z.number().min(0).max(100).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        return paymentRepo.upsertConfig(ctx.store.id, input);
      }),

    /** POST — genera el link de onboarding de Stripe Connect (OWNER) */
    getOnboardingLink: protectedProcedure
      .input(z.object({
        refreshUrl: z.string().url().max(500),
        returnUrl:  z.string().url().max(500),
      }))
      .mutation(async ({ ctx, input }) => {
        const useCase = new GetOnboardingLinkUseCase(paymentRepo, stripe);
        try {
          return await useCase.execute(ctx.store.id, input.refreshUrl, input.returnUrl);
        } catch (err) { mapError(err); }
      }),
  }),
});
