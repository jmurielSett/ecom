import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { ForbiddenError } from '../../../shared/errors.js';
import { protectedProcedure, router, tenantProcedure } from '../../../shared/trpc/trpc.js';
import { PostgresUserStoreRoleRepository } from '../../stores/infrastructure/PostgresStoreRepository.js';
import {
    CreateShipmentUseCase,
    CreateShippingRateUseCase,
    DeleteShippingRateUseCase,
    GetShippingRatesUseCase,
    GetTrackingUseCase,
    ListShippingConfigsUseCase,
    ShippingConfigNotFoundError,
    UpdateShippingRateUseCase,
    UpsertShippingConfigUseCase,
} from '../domain/ShippingUseCases.js';
import { PostgresShippingRepository } from './PostgresShippingRepository.js';
import { ShippingProviderFactory } from './providers/ShippingProviderFactory.js';

const shippingRepo = new PostgresShippingRepository();
const roleRepo     = new PostgresUserStoreRoleRepository();
const providerFactory = ShippingProviderFactory.create.bind(ShippingProviderFactory);

function mapError(err: unknown): never {
  if (err instanceof ShippingConfigNotFoundError)
    throw new TRPCError({ code: 'NOT_FOUND', message: err.message });
  if (err instanceof ForbiddenError)
    throw new TRPCError({ code: 'FORBIDDEN', message: err.message });
  throw err;
}

const carrierSchema = z.enum(['MANUAL', 'CORREOS', 'MRW', 'SEUR', 'DHL', 'GLS', 'NACEX']);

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

const weightRuleSchema = z.object({
  upToGrams: z.number().int().positive(),
  price:     z.number().min(0),
});

export const shippingRouter = router({
  /** GET — tarifas aplicables (público, para el checkout) */
  rates: router({
    list: tenantProcedure
      .input(z.object({
        cartTotal:   z.number().min(0),
        weightGrams: z.number().int().min(0),
      }))
      .query(async ({ ctx, input }) => {
        const useCase = new GetShippingRatesUseCase(shippingRepo);
        return useCase.execute(ctx.store.id, input.cartTotal, input.weightGrams);
      }),
  }),

  /** GET — tracking de un envío (público, para el cliente) */
  tracking: router({
    get: tenantProcedure
      .input(z.object({
        carrier:        carrierSchema,
        trackingNumber: z.string().min(1).max(100),
      }))
      .query(async ({ ctx, input }) => {
        const useCase = new GetTrackingUseCase(shippingRepo, providerFactory);
        try {
          return await useCase.execute(ctx.store.id, input.carrier, input.trackingNumber);
        } catch (err) { mapError(err); }
      }),
  }),

  // ── Admin ──────────────────────────────────────────────────────────────────

  admin: router({
    /** GET — lista de configuraciones de transportistas (OWNER/STAFF) */
    listConfigs: protectedProcedure
      .query(async ({ ctx }) => {
        const useCase = new ListShippingConfigsUseCase(shippingRepo, roleRepo);
        try {
          return await useCase.execute(ctx.userId, ctx.store.id);
        } catch (err) { mapError(err); }
      }),

    /** POST/PUT — guardar configuración de un transportista (OWNER/STAFF) */
    upsertConfig: protectedProcedure
      .input(z.object({
        carrier:       carrierSchema,
        apiKey:        z.string().max(500).nullable().optional(),
        apiSecret:     z.string().max(500).nullable().optional(),
        apiEndpoint:   z.string().url().max(500).nullable().optional(),
        accountNumber: z.string().max(100).nullable().optional(),
        isActive:      z.boolean().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const useCase = new UpsertShippingConfigUseCase(shippingRepo, roleRepo);
        try {
          return await useCase.execute(ctx.userId, ctx.store.id, input);
        } catch (err) { mapError(err); }
      }),

    /** POST — crear tarifa de envío (OWNER/STAFF) */
    createRate: protectedProcedure
      .input(z.object({
        shippingConfigId: z.string().uuid().optional(),
        name:             z.string().min(1).max(150),
        rateType:         z.enum(['FLAT', 'BY_WEIGHT', 'FREE_ABOVE']),
        flatAmount:       z.number().min(0).optional(),
        freeAboveAmount:  z.number().min(0).optional(),
        weightRules:      z.array(weightRuleSchema).optional(),
        minDays:          z.number().int().min(0).optional(),
        maxDays:          z.number().int().min(0).optional(),
        sortOrder:        z.number().int().min(0).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const useCase = new CreateShippingRateUseCase(shippingRepo, roleRepo);
        try {
          return await useCase.execute(ctx.userId, ctx.store.id, input);
        } catch (err) { mapError(err); }
      }),

    /** PUT — actualizar tarifa de envío (OWNER/STAFF) */
    updateRate: protectedProcedure
      .input(z.object({
        rateId:           z.string().uuid(),
        name:             z.string().min(1).max(150).optional(),
        shippingConfigId: z.string().uuid().nullable().optional(),
        rateType:         z.enum(['FLAT', 'BY_WEIGHT', 'FREE_ABOVE']).optional(),
        flatAmount:       z.number().min(0).nullable().optional(),
        freeAboveAmount:  z.number().min(0).nullable().optional(),
        weightRules:      z.array(weightRuleSchema).nullable().optional(),
        minDays:          z.number().int().min(0).nullable().optional(),
        maxDays:          z.number().int().min(0).nullable().optional(),
        sortOrder:        z.number().int().min(0).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const { rateId, ...rest } = input;
        const useCase = new UpdateShippingRateUseCase(shippingRepo, roleRepo);
        try {
          return await useCase.execute(ctx.userId, ctx.store.id, rateId, rest);
        } catch (err) { mapError(err); }
      }),

    /** DELETE — eliminar tarifa de envío (OWNER/STAFF) */
    deleteRate: protectedProcedure
      .input(z.object({ rateId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) => {
        const useCase = new DeleteShippingRateUseCase(shippingRepo, roleRepo);
        try {
          await useCase.execute(ctx.userId, ctx.store.id, input.rateId);
          return { ok: true };
        } catch (err) { mapError(err); }
      }),

    /** POST — crear envío con el provider del transportista (OWNER/STAFF) */
    createShipment: protectedProcedure
      .input(z.object({
        carrier:          carrierSchema,
        orderNumber:      z.string().min(1).max(100),
        senderName:       z.string().min(1).max(200),
        senderAddress:    addressSchema,
        recipientName:    z.string().min(1).max(200),
        recipientAddress: addressSchema,
        recipientPhone:   z.string().max(30),
        recipientEmail:   z.string().email().max(255),
        weightGrams:      z.number().int().positive(),
        description:      z.string().max(500),
        declaredValueEur: z.number().min(0),
      }))
      .mutation(async ({ ctx, input }) => {
        const { carrier, ...request } = input;
        const useCase = new CreateShipmentUseCase(shippingRepo, roleRepo, providerFactory);
        try {
          return await useCase.execute(ctx.userId, ctx.store.id, carrier, request);
        } catch (err) { mapError(err); }
      }),
  }),
});
