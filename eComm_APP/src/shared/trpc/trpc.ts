import { TRPCError, initTRPC } from '@trpc/server';
import type { Context } from './context';

const t = initTRPC.context<Context>().create();

export const router = t.router;
export const middleware = t.middleware;

/** Sin restricciones — health check, datos públicos de la tienda. */
export const publicProcedure = t.procedure;

/**
 * Requiere contexto de tienda.  El tenantResolver Express middleware debe
 * haber resuelto `req.store` antes de que llegue a tRPC.
 */
export const tenantProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.store) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Tienda no encontrada' });
  }
  return next({ ctx: { ...ctx, store: ctx.store } });
});

/**
 * Requiere usuario autenticado (JWT válido) con contexto de tienda.
 */
export const protectedProcedure = tenantProcedure.use(({ ctx, next }) => {
  if (!ctx.userId) {
    throw new TRPCError({ code: 'UNAUTHORIZED', message: 'No autenticado' });
  }
  return next({ ctx: { ...ctx, userId: ctx.userId } });
});
