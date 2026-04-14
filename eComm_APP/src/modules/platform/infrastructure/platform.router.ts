import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { ForbiddenError } from '../../../shared/errors.js';
import { protectedProcedure, router } from '../../../shared/trpc/trpc.js';
import {
    CreateStoreUseCase,
    GetMetricsUseCase,
    GetPlatformUseCase,
    ListStoresUseCase,
    UpdatePlatformUseCase,
    UpdateStoreStatusUseCase,
} from '../domain/PlatformUseCases.js';
import {
    PostgresPlatformRepository,
    PostgresPlatformUserRepository,
} from './PostgresPlatformRepository.js';

const platformRepo = new PostgresPlatformRepository();
const userRepo     = new PostgresPlatformUserRepository();

// ─── Schemas ──────────────────────────────────────────────────────────────────

const storeStatusSchema = z.enum(['ACTIVE', 'SUSPENDED', 'DELETED']);
const storePlanSchema   = z.enum(['FREE', 'PRO', 'ENTERPRISE']);

const listFiltersSchema = z.object({
  status: storeStatusSchema.optional(),
  plan:   storePlanSchema.optional(),
  search: z.string().max(100).optional(),
  page:   z.number().int().min(1).default(1),
  limit:  z.number().int().min(1).max(100).default(20),
});

// ─── Error mapping ────────────────────────────────────────────────────────────

function mapPlatformError(err: unknown): never {
  if (err instanceof ForbiddenError)
    throw new TRPCError({ code: 'FORBIDDEN', message: err.message });
  throw err;
}

// ─── Router ───────────────────────────────────────────────────────────────────

/**
 * Todas las rutas requieren `is_platform_admin = true`.
 * No requieren contexto de tienda — son rutas de gestión global.
 * Usamos `protectedProcedure` (requiere userId) + verificación interna via userRepo.
 */
export const platformRouter = router({
  /** GET — configuración de la plataforma */
  getConfig: protectedProcedure.query(async ({ ctx }) => {
    const useCase = new GetPlatformUseCase(platformRepo, userRepo);
    try {
      return await useCase.execute(ctx.userId);
    } catch (err) { mapPlatformError(err); }
  }),

  /** PATCH — actualizar configuración de la plataforma */
  updateConfig: protectedProcedure
    .input(z.object({
      name:                    z.string().min(1).max(100).optional(),
      stripePlatformAccountId: z.string().nullable().optional(),
      defaultCommissionPct:    z.number().min(0).max(100).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const useCase = new UpdatePlatformUseCase(platformRepo, userRepo);
      try {
        return await useCase.execute(ctx.userId, input);
      } catch (err) { mapPlatformError(err); }
    }),

  /** GET — lista paginada de todas las tiendas */
  listStores: protectedProcedure
    .input(listFiltersSchema.optional())
    .query(async ({ ctx, input }) => {
      const useCase = new ListStoresUseCase(platformRepo, userRepo);
      try {
        return await useCase.execute(ctx.userId, input ?? {});
      } catch (err) { mapPlatformError(err); }
    }),

  /** POST — crear una tienda nueva con su usuario OWNER */
  createStore: protectedProcedure
    .input(z.object({
      slug:           z.string().min(2).max(100).regex(/^[a-z0-9-]+$/),
      name:           z.string().min(1).max(255),
      plan:           storePlanSchema.optional(),
      currency:       z.string().length(3).optional(),
      locale:         z.string().max(10).optional(),
      ownerEmail:     z.string().email(),
      ownerFirstName: z.string().min(1).max(100),
      ownerLastName:  z.string().min(1).max(100),
      ownerPassword:  z.string().min(8).max(100),
    }))
    .mutation(async ({ ctx, input }) => {
      // El hash de la contraseña se hace aquí en la capa de infraestructura
      const { hashPassword } = await import('../../../shared/security/hashing.js');
      const passwordHash = await hashPassword(input.ownerPassword);

      const useCase = new CreateStoreUseCase(platformRepo, userRepo);
      try {
        const platform = await platformRepo.find();
        if (!platform) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Plataforma no configurada' });

        return await useCase.execute(ctx.userId, {
          platformId:        platform.id,
          slug:              input.slug,
          name:              input.name,
          plan:              input.plan,
          currency:          input.currency,
          locale:            input.locale,
          ownerEmail:        input.ownerEmail,
          ownerFirstName:    input.ownerFirstName,
          ownerLastName:     input.ownerLastName,
          ownerPasswordHash: passwordHash,
        });
      } catch (err) { mapPlatformError(err); }
    }),

  /** PATCH — suspender/activar/eliminar una tienda */
  updateStoreStatus: protectedProcedure
    .input(z.object({
      storeId: z.string().uuid(),
      status:  storeStatusSchema,
    }))
    .mutation(async ({ ctx, input }) => {
      const useCase = new UpdateStoreStatusUseCase(platformRepo, userRepo);
      try {
        return await useCase.execute(ctx.userId, input.storeId, input.status);
      } catch (err) { mapPlatformError(err); }
    }),

  /** GET — métricas globales de la plataforma */
  getMetrics: protectedProcedure.query(async ({ ctx }) => {
    const useCase = new GetMetricsUseCase(platformRepo, userRepo);
    try {
      return await useCase.execute(ctx.userId);
    } catch (err) { mapPlatformError(err); }
  }),
});
