import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { ForbiddenError } from '../../../shared/errors';
import { protectedProcedure, router, tenantProcedure } from '../../../shared/trpc/trpc';
import { PostgresUserStoreRoleRepository } from '../../stores/infrastructure/PostgresStoreRepository';
import {
    CreateProductUseCase,
    DeleteProductUseCase,
    ListProductsUseCase,
    NegativePriceError,
    ProductNotFoundError,
    ProductSlugConflictError,
    UpdateProductUseCase,
} from '../domain/ProductUseCases';
import { PostgresProductRepository } from './PostgresProductRepository';
import { createProductSchema, productListSchema, updateProductSchema } from './product.schema';

const productRepo = new PostgresProductRepository();
const roleRepo = new PostgresUserStoreRoleRepository();

function mapError(err: unknown): never {
  if (err instanceof ForbiddenError)
    throw new TRPCError({ code: 'FORBIDDEN', message: err.message });
  if (err instanceof ProductNotFoundError)
    throw new TRPCError({ code: 'NOT_FOUND', message: err.message });
  if (err instanceof ProductSlugConflictError)
    throw new TRPCError({ code: 'CONFLICT', message: err.message });
  if (err instanceof NegativePriceError)
    throw new TRPCError({ code: 'BAD_REQUEST', message: err.message });
  throw err;
}

export const productsRouter = router({
  /** GET — catálogo público (solo activos, storeId del servidor) */
  list: tenantProcedure
    .input(productListSchema)
    .query(({ ctx, input }) => {
      const useCase = new ListProductsUseCase(productRepo);
      return useCase.execute(ctx.store.id, input);
    }),

  /** GET — detalle público de un producto por slug */
  getBySlug: tenantProcedure
    .input(z.object({ slug: z.string() }))
    .query(async ({ ctx, input }) => {
      const product = await productRepo.findBySlug(input.slug, ctx.store.id);
      if (!product) throw new TRPCError({ code: 'NOT_FOUND' });
      return product;
    }),

  /** POST — crear producto (OWNER / STAFF) */
  create: protectedProcedure
    .input(createProductSchema)
    .mutation(async ({ ctx, input }) => {
      const useCase = new CreateProductUseCase(productRepo, roleRepo);
      try {
        return await useCase.execute(ctx.userId, { ...input, storeId: ctx.store.id });
      } catch (err) { mapError(err); }
    }),

  /** PATCH — actualizar producto (OWNER / STAFF) */
  update: protectedProcedure
    .input(updateProductSchema.extend({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;
      const useCase = new UpdateProductUseCase(productRepo, roleRepo);
      try {
        return await useCase.execute(ctx.userId, ctx.store.id, id, data);
      } catch (err) { mapError(err); }
    }),

  /** DELETE — soft delete (OWNER / STAFF) */
  delete: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const useCase = new DeleteProductUseCase(productRepo, roleRepo);
      try {
        await useCase.execute(ctx.userId, ctx.store.id, input.id);
        return { ok: true };
      } catch (err) { mapError(err); }
    }),
});
