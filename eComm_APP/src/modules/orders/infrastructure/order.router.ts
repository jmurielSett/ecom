import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { ForbiddenError, InvalidOrderTransitionError, OrderNotFoundError } from '../../../shared/errors.js';
import { protectedProcedure, router } from '../../../shared/trpc/trpc.js';
import { PostgresCartRepository } from '../../cart/infrastructure/PostgresCartRepository.js';
import { PostgresUserStoreRoleRepository } from '../../stores/infrastructure/PostgresStoreRepository.js';
import {
    CreateOrderFromCartUseCase,
    GetOrderUseCase,
    ListMyOrdersUseCase,
    ListStoreOrdersUseCase,
    UpdateOrderStatusUseCase,
} from '../domain/OrderUseCases.js';
import { PostgresOrderRepository } from './PostgresOrderRepository.js';

const orderRepo  = new PostgresOrderRepository();
const cartRepo   = new PostgresCartRepository();
const roleRepo   = new PostgresUserStoreRoleRepository();

// ─── Schemas ──────────────────────────────────────────────────────────────────

const shippingAddressSchema = z.object({
  firstName:    z.string().min(1).max(100),
  lastName:     z.string().min(1).max(100),
  addressLine1: z.string().min(1).max(255),
  addressLine2: z.string().max(255).nullable().optional(),
  city:         z.string().min(1).max(100),
  province:     z.string().max(100).nullable().optional(),
  postalCode:   z.string().min(1).max(20),
  country:      z.string().length(2),
  phone:        z.string().max(30).nullable().optional(),
});

const orderStatusSchema = z.enum([
  'PENDING_PAYMENT', 'PAYMENT_FAILED', 'CONFIRMED',
  'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED',
]);

const listFiltersSchema = z.object({
  status: orderStatusSchema.optional(),
  page:   z.number().int().min(1).default(1),
  limit:  z.number().int().min(1).max(100).default(20),
});

// ─── Error mapping ────────────────────────────────────────────────────────────

function mapOrderError(err: unknown): never {
  if (err instanceof OrderNotFoundError)
    throw new TRPCError({ code: 'NOT_FOUND', message: err.message });
  if (err instanceof ForbiddenError)
    throw new TRPCError({ code: 'FORBIDDEN', message: err.message });
  if (err instanceof InvalidOrderTransitionError)
    throw new TRPCError({ code: 'BAD_REQUEST', message: err.message });
  throw err;
}

// ─── Router ───────────────────────────────────────────────────────────────────

export const ordersRouter = router({
  /**
   * POST — crear pedido a partir del carrito del usuario.
   * Requiere usuario autenticado.
   */
  createFromCart: protectedProcedure
    .input(z.object({
      shippingAddress: shippingAddressSchema,
      currency:        z.string().length(3).default('EUR'),
      notes:           z.string().max(500).optional(),
      sessionKey:      z.string().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const useCase = new CreateOrderFromCartUseCase(orderRepo, cartRepo);
      try {
        return await useCase.execute(
          ctx.store.id,
          ctx.userId,
          input.sessionKey ?? null,
          {
            firstName:    input.shippingAddress.firstName,
            lastName:     input.shippingAddress.lastName,
            addressLine1: input.shippingAddress.addressLine1,
            addressLine2: input.shippingAddress.addressLine2 ?? null,
            city:         input.shippingAddress.city,
            province:     input.shippingAddress.province ?? null,
            postalCode:   input.shippingAddress.postalCode,
            country:      input.shippingAddress.country,
            phone:        input.shippingAddress.phone ?? null,
          },
          input.currency,
          input.notes,
        );
      } catch (err) { mapOrderError(err); }
    }),

  /** GET — pedido propio por ID */
  getMyOrder: protectedProcedure
    .input(z.object({ orderId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const useCase = new GetOrderUseCase(orderRepo);
      try {
        return await useCase.executeForUser(ctx.store.id, input.orderId, ctx.userId);
      } catch (err) { mapOrderError(err); }
    }),

  /** GET — lista de pedidos del usuario autenticado */
  listMyOrders: protectedProcedure
    .input(listFiltersSchema.optional())
    .query(async ({ ctx, input }) => {
      const useCase = new ListMyOrdersUseCase(orderRepo);
      return useCase.execute(ctx.store.id, ctx.userId, input ?? {});
    }),

  // ── Admin endpoints ────────────────────────────────────────────────────────

  admin: router({
    /** GET — cualquier pedido de la tienda (requiere OWNER/STAFF) */
    getOrder: protectedProcedure
      .input(z.object({ orderId: z.string().uuid() }))
      .query(async ({ ctx, input }) => {
        const useCase = new GetOrderUseCase(orderRepo);
        try {
          return await useCase.executeForStaff(ctx.store.id, input.orderId, ctx.userId, roleRepo);
        } catch (err) { mapOrderError(err); }
      }),

    /** GET — lista de todos los pedidos de la tienda (requiere OWNER/STAFF) */
    listOrders: protectedProcedure
      .input(listFiltersSchema.optional())
      .query(async ({ ctx, input }) => {
        const useCase = new ListStoreOrdersUseCase(orderRepo, roleRepo);
        try {
          return await useCase.execute(ctx.userId, ctx.store.id, input ?? {});
        } catch (err) { mapOrderError(err); }
      }),

    /** PATCH — cambiar estado de un pedido (requiere OWNER/STAFF) */
    updateStatus: protectedProcedure
      .input(z.object({
        orderId: z.string().uuid(),
        status:  orderStatusSchema,
        reason:  z.string().max(500).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const useCase = new UpdateOrderStatusUseCase(orderRepo, roleRepo);
        try {
          return await useCase.execute(
            ctx.userId, ctx.store.id, input.orderId, input.status, input.reason,
          );
        } catch (err) { mapOrderError(err); }
      }),
  }),
});
