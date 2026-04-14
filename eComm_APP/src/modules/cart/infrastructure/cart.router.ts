import { TRPCError } from '@trpc/server';
import type { Request } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { InsufficientStockError } from '../../../shared/errors.js';
import { router, tenantProcedure } from '../../../shared/trpc/trpc.js';
import {
    AddToCartUseCase,
    CartItemNotFoundError,
    ClearCartUseCase,
    GetCartUseCase,
    RemoveFromCartUseCase,
    UpdateCartItemUseCase,
    VariantNotAvailableError,
} from '../domain/CartUseCases.js';
import { PostgresCartRepository } from './PostgresCartRepository.js';

const cartRepo = new PostgresCartRepository();

type CookieRequest = Request & { cookies?: Record<string, string> };

/** Devuelve el sessionKey de la cookie cart_session o genera uno nuevo */
function getSessionKey(req: CookieRequest): string {
  return req.cookies?.['cart_session'] ?? randomUUID();
}

function mapCartError(err: unknown): never {
  if (err instanceof VariantNotAvailableError)
    throw new TRPCError({ code: 'BAD_REQUEST', message: err.message });
  if (err instanceof CartItemNotFoundError)
    throw new TRPCError({ code: 'NOT_FOUND', message: err.message });
  if (err instanceof InsufficientStockError)
    throw new TRPCError({ code: 'BAD_REQUEST', message: err.message });
  if (err instanceof RangeError)
    throw new TRPCError({ code: 'BAD_REQUEST', message: err.message });
  throw err;
}

export const cartRouter = router({
  /**
   * GET — carrito actual (usuario autenticado o invitado por sessionKey).
   * La cookie `cart_session` identifica al invitado.
   */
  get: tenantProcedure.query(async ({ ctx }) => {
    const useCase = new GetCartUseCase(cartRepo);
    const sessionKey = !ctx.userId ? getSessionKey(ctx.req as CookieRequest) : null;
    return useCase.execute(ctx.store.id, ctx.userId, sessionKey);
  }),

  /** POST — añadir o incrementar cantidad de un item */
  add: tenantProcedure
    .input(z.object({
      variantId: z.string().uuid(),
      quantity: z.number().int().min(1).max(99),
    }))
    .mutation(async ({ ctx, input }) => {
      const useCase = new AddToCartUseCase(cartRepo);
      const sessionKey = !ctx.userId ? getSessionKey(ctx.req as CookieRequest) : null;
      try {
        return await useCase.execute(
          ctx.store.id, ctx.userId, sessionKey, input.variantId, input.quantity,
        );
      } catch (err) { mapCartError(err); }
    }),

  /** PATCH — establecer cantidad exacta de un item */
  updateItem: tenantProcedure
    .input(z.object({
      variantId: z.string().uuid(),
      quantity: z.number().int().min(1).max(99),
    }))
    .mutation(async ({ ctx, input }) => {
      const useCase = new UpdateCartItemUseCase(cartRepo);
      const sessionKey = !ctx.userId ? getSessionKey(ctx.req as CookieRequest) : null;
      try {
        return await useCase.execute(
          ctx.store.id, ctx.userId, sessionKey, input.variantId, input.quantity,
        );
      } catch (err) { mapCartError(err); }
    }),

  /** DELETE item — quitar una variante del carrito */
  removeItem: tenantProcedure
    .input(z.object({ variantId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const useCase = new RemoveFromCartUseCase(cartRepo);
      const sessionKey = !ctx.userId ? getSessionKey(ctx.req as CookieRequest) : null;
      try {
        return await useCase.execute(ctx.store.id, ctx.userId, sessionKey, input.variantId);
      } catch (err) { mapCartError(err); }
    }),

  /** DELETE — vaciar todo el carrito */
  clear: tenantProcedure.mutation(async ({ ctx }) => {
    const useCase = new ClearCartUseCase(cartRepo);
    const sessionKey = !ctx.userId ? getSessionKey(ctx.req as CookieRequest) : null;
    await useCase.execute(ctx.store.id, ctx.userId, sessionKey);
    return { ok: true };
  }),

  /** POST — transferir carrito invitado al usuario autenticado tras login */
  mergeGuestCart: tenantProcedure
    .input(z.object({ sessionKey: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.userId) throw new TRPCError({ code: 'UNAUTHORIZED' });
      await cartRepo.mergeGuestCart(input.sessionKey, ctx.userId, ctx.store.id);
      return { ok: true };
    }),
});
