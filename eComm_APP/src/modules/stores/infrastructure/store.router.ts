import { TRPCError } from '@trpc/server';
import { ForbiddenError, StoreNotFoundError } from '../../../shared/errors';
import { protectedProcedure, router, tenantProcedure } from '../../../shared/trpc/trpc';
import { UpdateStoreUseCase } from '../domain/UpdateStoreUseCase';
import { PostgresStoreRepository, PostgresUserStoreRoleRepository } from './PostgresStoreRepository';
import { updateStoreSchema } from './store.schema';

const storeRepo = new PostgresStoreRepository();
const roleRepo = new PostgresUserStoreRoleRepository();

export const storesRouter = router({
  /**
   * GET /api/trpc/stores.getCurrent
   * Devuelve la info pública de la tienda actual (resuelta por tenantResolver).
   * No requiere autenticación — cualquier visitante puede verla.
   */
  getCurrent: tenantProcedure.query(({ ctx }) => {
    return {
      id: ctx.store.id,
      slug: ctx.store.slug,
      name: ctx.store.name,
    };
  }),

  /**
   * GET /api/trpc/stores.getDetail
   * Devuelve la info completa de la tienda para el panel de administración.
   * Requiere autenticación.
   */
  getDetail: protectedProcedure.query(async ({ ctx }) => {
    const store = await storeRepo.findById(ctx.store.id);
    if (!store) throw new TRPCError({ code: 'NOT_FOUND' });

    // Verificar que el usuario tiene al menos algún rol en esta tienda
    const role = await roleRepo.getRole(ctx.userId, ctx.store.id);
    if (!role) throw new TRPCError({ code: 'FORBIDDEN' });

    return store;
  }),

  /**
   * PATCH /api/trpc/stores.update
   * Actualiza la configuración de la tienda.
   * Requiere rol OWNER o STAFF en ESA tienda.
   */
  update: protectedProcedure
    .input(updateStoreSchema)
    .mutation(async ({ ctx, input }) => {
      const useCase = new UpdateStoreUseCase(storeRepo, roleRepo);
      try {
        return await useCase.execute(ctx.userId, ctx.store.id, input);
      } catch (err) {
        if (err instanceof ForbiddenError)
          throw new TRPCError({ code: 'FORBIDDEN', message: err.message });
        if (err instanceof StoreNotFoundError)
          throw new TRPCError({ code: 'NOT_FOUND', message: err.message });
        throw err;
      }
    }),
});
