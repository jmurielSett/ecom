import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { ForbiddenError } from '../../../shared/errors.js';
import { protectedProcedure, router, tenantProcedure } from '../../../shared/trpc/trpc.js';
import { PostgresUserStoreRoleRepository } from '../../stores/infrastructure/PostgresStoreRepository.js';
import {
    AlreadySubscribedError,
    ListSubscribersUseCase,
    SubscribeUseCase,
    SubscriberNotFoundError,
    UnsubscribeUseCase,
} from '../domain/NewsletterUseCases.js';
import { PostgresNewsletterRepository } from './PostgresNewsletterRepository.js';

const newsletterRepo = new PostgresNewsletterRepository();
const roleRepo       = new PostgresUserStoreRoleRepository();

function mapError(err: unknown): never {
  if (err instanceof AlreadySubscribedError)
    throw new TRPCError({ code: 'CONFLICT', message: err.message });
  if (err instanceof SubscriberNotFoundError)
    throw new TRPCError({ code: 'NOT_FOUND', message: err.message });
  if (err instanceof ForbiddenError)
    throw new TRPCError({ code: 'FORBIDDEN', message: err.message });
  throw err;
}

export const newsletterRouter = router({
  /** POST — suscribirse al newsletter de la tienda (público) */
  subscribe: tenantProcedure
    .input(z.object({
      email:     z.string().email().max(255),
      firstName: z.string().max(100).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const useCase = new SubscribeUseCase(newsletterRepo);
      try {
        return await useCase.execute({
          storeId:   ctx.store.id,
          email:     input.email,
          firstName: input.firstName,
        });
      } catch (err) { mapError(err); }
    }),

  /** POST — darse de baja (público — el usuario solo necesita su email) */
  unsubscribe: tenantProcedure
    .input(z.object({ email: z.string().email() }))
    .mutation(async ({ ctx, input }) => {
      const useCase = new UnsubscribeUseCase(newsletterRepo);
      try {
        await useCase.execute(ctx.store.id, input.email);
        return { ok: true };
      } catch (err) { mapError(err); }
    }),

  // ── Admin ─────────────────────────────────────────────────────────────────

  admin: router({
    /** GET — lista de suscriptores (OWNER/STAFF) */
    list: protectedProcedure
      .input(z.object({
        isActive: z.boolean().optional(),
        search:   z.string().max(100).optional(),
        page:     z.number().int().min(1).default(1),
        limit:    z.number().int().min(1).max(100).default(20),
      }).optional())
      .query(async ({ ctx, input }) => {
        const useCase = new ListSubscribersUseCase(newsletterRepo, roleRepo);
        try {
          return await useCase.execute(ctx.userId, ctx.store.id, input ?? {});
        } catch (err) { mapError(err); }
      }),
  }),
});
