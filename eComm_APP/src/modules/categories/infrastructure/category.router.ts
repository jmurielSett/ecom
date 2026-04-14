import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { ForbiddenError } from '../../../shared/errors';
import { protectedProcedure, router, tenantProcedure } from '../../../shared/trpc/trpc';
import { PostgresUserStoreRoleRepository } from '../../stores/infrastructure/PostgresStoreRepository';
import {
    CategoryNotFoundError,
    CategorySlugConflictError,
    CreateCategoryUseCase,
    DeleteCategoryUseCase,
    UpdateCategoryUseCase,
} from '../domain/CategoryUseCases';
import { PostgresCategoryRepository } from './PostgresCategoryRepository';
import { createCategorySchema, updateCategorySchema } from './category.schema';

const categoryRepo = new PostgresCategoryRepository();
const roleRepo = new PostgresUserStoreRoleRepository();

const z_id = z.object({ id: z.string().uuid() });
const z_updateCategory = updateCategorySchema.extend({ id: z.string().uuid() });

function mapError(err: unknown): never {
  if (err instanceof ForbiddenError)
    throw new TRPCError({ code: 'FORBIDDEN', message: err.message });
  if (err instanceof CategoryNotFoundError)
    throw new TRPCError({ code: 'NOT_FOUND', message: err.message });
  if (err instanceof CategorySlugConflictError)
    throw new TRPCError({ code: 'CONFLICT', message: err.message });
  throw err;
}

export const categoriesRouter = router({
  /** GET — lista pública de categorías activas de la tienda actual */
  list: tenantProcedure.query(({ ctx }) =>
    categoryRepo.findByStore(ctx.store.id),
  ),

  /** POST — crear categoría (OWNER / STAFF) */
  create: protectedProcedure
    .input(createCategorySchema)
    .mutation(async ({ ctx, input }) => {
      const useCase = new CreateCategoryUseCase(categoryRepo, roleRepo);
      try {
        return await useCase.execute(ctx.userId, { ...input, storeId: ctx.store.id });
      } catch (err) { mapError(err); }
    }),

  /** PATCH — actualizar categoría (OWNER / STAFF) */
  update: protectedProcedure
    .input(z_updateCategory)
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;
      const useCase = new UpdateCategoryUseCase(categoryRepo, roleRepo);
      try {
        return await useCase.execute(ctx.userId, ctx.store.id, id, data);
      } catch (err) { mapError(err); }
    }),

  /** DELETE — eliminar (soft) categoría (OWNER / STAFF) */
  delete: protectedProcedure
    .input(z_id)
    .mutation(async ({ ctx, input }) => {
      const useCase = new DeleteCategoryUseCase(categoryRepo, roleRepo);
      try {
        await useCase.execute(ctx.userId, ctx.store.id, input.id);
        return { ok: true };
      } catch (err) { mapError(err); }
    }),
});
