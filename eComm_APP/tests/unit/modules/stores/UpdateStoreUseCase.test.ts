import { describe, expect, it, vi } from 'vitest';
import type { IStoreRepository, IUserStoreRoleRepository, StoreRecord } from '../../../../src/modules/stores/domain/IStoreRepository';
import { UpdateStoreUseCase } from '../../../../src/modules/stores/domain/UpdateStoreUseCase';
import { ForbiddenError, StoreNotFoundError } from '../../../../src/shared/errors';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const storeA: StoreRecord = {
  id: 'store-a-id',
  platformId: 'platform-id',
  slug: 'tienda-a',
  name: 'Tienda A',
  description: null,
  logoUrl: null,
  primaryColor: null,
  secondaryColor: null,
  currency: 'EUR',
  locale: 'es-ES',
  customDomain: null,
  plan: 'FREE',
  status: 'ACTIVE',
  createdAt: new Date(),
  updatedAt: new Date(),
};

const storeB: StoreRecord = { ...storeA, id: 'store-b-id', slug: 'tienda-b', name: 'Tienda B' };

// ─── Mocks ────────────────────────────────────────────────────────────────────

function makeRepos(overrides?: {
  findById?: (id: string) => Promise<StoreRecord | null>;
  getRole?: (userId: string, storeId: string) => ReturnType<IUserStoreRoleRepository['getRole']>;
}) {
  const storeRepo: IStoreRepository = {
    findById: vi.fn(overrides?.findById ?? (async (id) => (id === 'store-a-id' ? storeA : null))),
    findBySlug: vi.fn(async () => storeA),
    update: vi.fn(async (_id, input) => ({ ...storeA, ...input, updatedAt: new Date() })),
  };

  const roleRepo: IUserStoreRoleRepository = {
    getRole: vi.fn(overrides?.getRole ?? (async () => null)),
    assignRole: vi.fn(async () => {}),
  };

  return { storeRepo, roleRepo };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('UpdateStoreUseCase — seguridad multi-tenant', () => {
  let useCase: UpdateStoreUseCase;

  describe('acceso autorizado', () => {
    it('OWNER puede actualizar su propia tienda', async () => {
      const { storeRepo, roleRepo } = makeRepos({ getRole: async () => 'OWNER' });
      useCase = new UpdateStoreUseCase(storeRepo, roleRepo);

      const result = await useCase.execute('owner-user', 'store-a-id', { name: 'Nuevo nombre' });

      expect(result.name).toBe('Nuevo nombre');
      expect(storeRepo.update).toHaveBeenCalledWith('store-a-id', { name: 'Nuevo nombre' });
    });

    it('STAFF puede actualizar la tienda donde trabaja', async () => {
      const { storeRepo, roleRepo } = makeRepos({ getRole: async () => 'STAFF' });
      useCase = new UpdateStoreUseCase(storeRepo, roleRepo);

      await expect(
        useCase.execute('staff-user', 'store-a-id', { name: 'Cambio staff' }),
      ).resolves.toBeDefined();
    });
  });

  describe('OWASP A01 — Broken Access Control', () => {
    it('usuario sin rol en la tienda recibe ForbiddenError', async () => {
      const { storeRepo, roleRepo } = makeRepos({ getRole: async () => null });
      useCase = new UpdateStoreUseCase(storeRepo, roleRepo);

      await expect(
        useCase.execute('atacante-sin-rol', 'store-a-id', { name: 'Hackeado' }),
      ).rejects.toThrow(ForbiddenError);
    });

    it('CUSTOMER no puede administrar la tienda (solo comprar)', async () => {
      const { storeRepo, roleRepo } = makeRepos({ getRole: async () => 'CUSTOMER' });
      useCase = new UpdateStoreUseCase(storeRepo, roleRepo);

      await expect(
        useCase.execute('customer-user', 'store-a-id', { name: 'Intento cliente' }),
      ).rejects.toThrow(ForbiddenError);
    });

    it('IDOR: usuario OWNER de tienda B no puede modificar tienda A', async () => {
      // getRole devuelve OWNER solo para store-b-id
      const { storeRepo, roleRepo } = makeRepos({
        getRole: async (_userId, storeId) => (storeId === 'store-b-id' ? 'OWNER' : null),
      });
      useCase = new UpdateStoreUseCase(storeRepo, roleRepo);

      // El atacante conoce el ID de tienda A e intenta modificarla
      await expect(
        useCase.execute('owner-of-store-b', 'store-a-id', { name: 'Modificando ajena' }),
      ).rejects.toThrow(ForbiddenError);
    });

    it('tienda inexistente lanza StoreNotFoundError (no filtra por actor)', async () => {
      const { storeRepo, roleRepo } = makeRepos({ findById: async () => null });
      useCase = new UpdateStoreUseCase(storeRepo, roleRepo);

      await expect(
        useCase.execute('cualquier-user', 'id-inexistente', { name: 'Ghost' }),
      ).rejects.toThrow(StoreNotFoundError);
    });

    it('el role check usa el storeId del servidor, nunca del cliente', async () => {
      // Verifica que getRole se llama con el storeId real (store-a-id)
      // no con algún valor inyectado por el cliente
      const { storeRepo, roleRepo } = makeRepos({ getRole: async () => 'OWNER' });
      useCase = new UpdateStoreUseCase(storeRepo, roleRepo);

      await useCase.execute('owner-user', 'store-a-id', {});

      expect(roleRepo.getRole).toHaveBeenCalledWith('owner-user', 'store-a-id');
    });
  });
});
