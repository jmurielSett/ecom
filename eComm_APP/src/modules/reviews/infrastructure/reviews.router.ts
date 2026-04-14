import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { ForbiddenError } from '../../../shared/errors.js';
import { protectedProcedure, router, tenantProcedure } from '../../../shared/trpc/trpc.js';
import { PostgresUserStoreRoleRepository } from '../../stores/infrastructure/PostgresStoreRepository.js';
import {
    CreateReviewUseCase,
    DeleteReviewUseCase,
    GetProductReviewsUseCase,
    ListStoreReviewsUseCase,
    ModerateReviewUseCase,
    ReviewAlreadyApprovedError,
    ReviewAlreadyExistsError,
    ReviewNotFoundError,
    UpdateReviewUseCase,
} from '../domain/ReviewUseCases.js';
import { PostgresReviewRepository } from './PostgresReviewRepository.js';

const reviewRepo = new PostgresReviewRepository();
const roleRepo   = new PostgresUserStoreRoleRepository();

// ─── Schemas ──────────────────────────────────────────────────────────────────

const listFiltersSchema = z.object({
  page:  z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(50).default(20),
});

// ─── Error mapping ────────────────────────────────────────────────────────────

function mapReviewError(err: unknown): never {
  if (err instanceof ReviewNotFoundError)
    throw new TRPCError({ code: 'NOT_FOUND', message: err.message });
  if (err instanceof ForbiddenError)
    throw new TRPCError({ code: 'FORBIDDEN', message: err.message });
  if (err instanceof ReviewAlreadyExistsError)
    throw new TRPCError({ code: 'CONFLICT', message: err.message });
  if (err instanceof ReviewAlreadyApprovedError)
    throw new TRPCError({ code: 'BAD_REQUEST', message: err.message });
  throw err;
}

// ─── Router ───────────────────────────────────────────────────────────────────

export const reviewsRouter = router({
  /** GET — reseñas aprobadas de un producto (público) */
  listByProduct: tenantProcedure
    .input(z.object({
      productId: z.string().uuid(),
      ...listFiltersSchema.shape,
    }))
    .query(async ({ ctx, input }) => {
      const useCase = new GetProductReviewsUseCase(reviewRepo);
      return useCase.execute(input.productId, ctx.store.id, { page: input.page, limit: input.limit });
    }),

  /** POST — crear reseña (requiere autenticación) */
  create: protectedProcedure
    .input(z.object({
      productId: z.string().uuid(),
      orderId:   z.string().uuid().optional(),
      rating:    z.number().int().min(1).max(5),
      title:     z.string().max(255).optional(),
      body:      z.string().max(2000).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const useCase = new CreateReviewUseCase(reviewRepo);
      try {
        return await useCase.execute({
          storeId:   ctx.store.id,
          productId: input.productId,
          userId:    ctx.userId,
          orderId:   input.orderId,
          rating:    input.rating,
          title:     input.title,
          body:      input.body,
        });
      } catch (err) { mapReviewError(err); }
    }),

  /** PATCH — editar reseña propia no aprobada */
  update: protectedProcedure
    .input(z.object({
      reviewId: z.string().uuid(),
      rating:   z.number().int().min(1).max(5).optional(),
      title:    z.string().max(255).optional(),
      body:     z.string().max(2000).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const useCase = new UpdateReviewUseCase(reviewRepo);
      try {
        return await useCase.execute(input.reviewId, ctx.store.id, ctx.userId, {
          rating: input.rating,
          title:  input.title,
          body:   input.body,
        });
      } catch (err) { mapReviewError(err); }
    }),

  /** DELETE — borrar reseña propia */
  delete: protectedProcedure
    .input(z.object({ reviewId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const useCase = new DeleteReviewUseCase(reviewRepo);
      try {
        await useCase.execute(input.reviewId, ctx.store.id, ctx.userId);
        return { ok: true };
      } catch (err) { mapReviewError(err); }
    }),

  // ── Admin ─────────────────────────────────────────────────────────────────

  admin: router({
    /** GET — lista todas las reseñas de la tienda (OWNER/STAFF) */
    list: protectedProcedure
      .input(z.object({
        isApproved: z.boolean().optional(),
        productId:  z.string().uuid().optional(),
        ...listFiltersSchema.shape,
      }).optional())
      .query(async ({ ctx, input }) => {
        const useCase = new ListStoreReviewsUseCase(reviewRepo, roleRepo);
        try {
          return await useCase.execute(ctx.userId, ctx.store.id, input ?? {});
        } catch (err) { mapReviewError(err); }
      }),

    /** PATCH — aprobar o rechazar reseña (OWNER/STAFF) */
    moderate: protectedProcedure
      .input(z.object({
        reviewId:   z.string().uuid(),
        isApproved: z.boolean(),
      }))
      .mutation(async ({ ctx, input }) => {
        const useCase = new ModerateReviewUseCase(reviewRepo, roleRepo);
        try {
          return await useCase.execute(ctx.userId, ctx.store.id, input.reviewId, input.isApproved);
        } catch (err) { mapReviewError(err); }
      }),
  }),
});
