import { describe, expect, it, vi } from 'vitest';
import type {
    IPlatformRepository,
    IPlatformUserRepository,
    PlatformMetrics,
    PlatformRecord,
    PlatformStoreRecord,
    StorePage,
} from '../../../../src/modules/platform/domain/IPlatformRepository';
import {
    CreateStoreUseCase,
    GetMetricsUseCase,
    GetPlatformUseCase,
    ListStoresUseCase,
    UpdatePlatformUseCase,
    UpdateStoreStatusUseCase,
} from '../../../../src/modules/platform/domain/PlatformUseCases';
import { ForbiddenError } from '../../../../src/shared/errors';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const ADMIN_ID  = 'admin-id';
const STAFF_ID  = 'staff-id';
const STORE_ID  = 'store-id';
const PLATFORM_ID = 'platform-id';

const platformRecord: PlatformRecord = {
  id: PLATFORM_ID,
  name: 'eComm Platform',
  stripePlatformAccountId: null,
  defaultCommissionPct: 2.5,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const storeRecord: PlatformStoreRecord = {
  id: STORE_ID,
  platformId: PLATFORM_ID,
  slug: 'tienda-paco',
  name: 'Tienda Paco',
  plan: 'FREE',
  status: 'ACTIVE',
  currency: 'EUR',
  locale: 'es-ES',
  createdAt: new Date(),
  updatedAt: new Date(),
};

const metricsRecord: PlatformMetrics = {
  totalStores: 5,
  activeStores: 4,
  suspendedStores: 1,
  totalUsers: 120,
  totalOrders: 350,
  totalRevenue: 18400,
};

const storePage: StorePage = {
  items: [storeRecord],
  total: 1,
  page: 1,
  limit: 20,
};

// ─── Mocks ────────────────────────────────────────────────────────────────────

function makeUserRepo(isAdmin: boolean): IPlatformUserRepository {
  return {
    isPlatformAdmin: vi.fn(async () => isAdmin),
  };
}

function makePlatformRepo(): IPlatformRepository {
  return {
    find:              vi.fn(async () => platformRecord),
    update:            vi.fn(async () => platformRecord),
    listStores:        vi.fn(async () => storePage),
    createStore:       vi.fn(async () => storeRecord),
    updateStoreStatus: vi.fn(async () => storeRecord),
    getMetrics:        vi.fn(async () => metricsRecord),
  };
}

// ─── GetPlatformUseCase ───────────────────────────────────────────────────────

describe('GetPlatformUseCase', () => {
  it('devuelve la plataforma si el usuario es platform admin', async () => {
    const repo     = makePlatformRepo();
    const userRepo = makeUserRepo(true);
    const useCase  = new GetPlatformUseCase(repo, userRepo);

    const result = await useCase.execute(ADMIN_ID);

    expect(result).toEqual(platformRecord);
    expect(repo.find).toHaveBeenCalledOnce();
  });

  it('lanza ForbiddenError si el usuario NO es platform admin', async () => {
    const repo     = makePlatformRepo();
    const userRepo = makeUserRepo(false);
    const useCase  = new GetPlatformUseCase(repo, userRepo);

    await expect(useCase.execute(STAFF_ID)).rejects.toBeInstanceOf(ForbiddenError);
    expect(repo.find).not.toHaveBeenCalled();
  });
});

// ─── UpdatePlatformUseCase ────────────────────────────────────────────────────

describe('UpdatePlatformUseCase', () => {
  it('actualiza la plataforma si el usuario es admin', async () => {
    const repo     = makePlatformRepo();
    const userRepo = makeUserRepo(true);
    const useCase  = new UpdatePlatformUseCase(repo, userRepo);

    const result = await useCase.execute(ADMIN_ID, { name: 'Nueva Plataforma' });

    expect(result).toEqual(platformRecord);
    expect(repo.update).toHaveBeenCalledWith({ name: 'Nueva Plataforma' });
  });

  it('lanza ForbiddenError si el usuario NO es admin', async () => {
    const useCase = new UpdatePlatformUseCase(makePlatformRepo(), makeUserRepo(false));
    await expect(useCase.execute(STAFF_ID, { name: 'X' })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

// ─── ListStoresUseCase ────────────────────────────────────────────────────────

describe('ListStoresUseCase', () => {
  it('devuelve la página de tiendas al admin', async () => {
    const repo     = makePlatformRepo();
    const userRepo = makeUserRepo(true);
    const useCase  = new ListStoresUseCase(repo, userRepo);

    const result = await useCase.execute(ADMIN_ID, { page: 1, limit: 20 });

    expect(result.items).toHaveLength(1);
    expect(result.total).toBe(1);
    expect(repo.listStores).toHaveBeenCalledWith({ page: 1, limit: 20 });
  });

  it('limita el máximo de resultados a 100', async () => {
    const repo     = makePlatformRepo();
    const userRepo = makeUserRepo(true);
    const useCase  = new ListStoresUseCase(repo, userRepo);

    await useCase.execute(ADMIN_ID, { limit: 999 });

    expect(repo.listStores).toHaveBeenCalledWith(expect.objectContaining({ limit: 100 }));
  });

  it('lanza ForbiddenError si no es admin', async () => {
    const useCase = new ListStoresUseCase(makePlatformRepo(), makeUserRepo(false));
    await expect(useCase.execute(STAFF_ID, {})).rejects.toBeInstanceOf(ForbiddenError);
  });
});

// ─── CreateStoreUseCase ───────────────────────────────────────────────────────

describe('CreateStoreUseCase', () => {
  it('crea una tienda y devuelve el registro', async () => {
    const repo     = makePlatformRepo();
    const userRepo = makeUserRepo(true);
    const useCase  = new CreateStoreUseCase(repo, userRepo);

    const result = await useCase.execute(ADMIN_ID, {
      platformId:        PLATFORM_ID,
      slug:              'tienda-paco',
      name:              'Tienda Paco',
      ownerEmail:        'paco@example.com',
      ownerFirstName:    'Paco',
      ownerLastName:     'García',
      ownerPasswordHash: '$2b$12$hash',
    });

    expect(result).toEqual(storeRecord);
    expect(repo.createStore).toHaveBeenCalledOnce();
  });

  it('lanza ForbiddenError si no es admin', async () => {
    const useCase = new CreateStoreUseCase(makePlatformRepo(), makeUserRepo(false));
    await expect(
      useCase.execute(STAFF_ID, {
        platformId: PLATFORM_ID, slug: 'x', name: 'X',
        ownerEmail: 'x@x.com', ownerFirstName: 'X', ownerLastName: 'X', ownerPasswordHash: 'h',
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

// ─── UpdateStoreStatusUseCase ─────────────────────────────────────────────────

describe('UpdateStoreStatusUseCase', () => {
  it('suspende una tienda', async () => {
    const repo     = makePlatformRepo();
    const userRepo = makeUserRepo(true);
    const useCase  = new UpdateStoreStatusUseCase(repo, userRepo);

    await useCase.execute(ADMIN_ID, STORE_ID, 'SUSPENDED');

    expect(repo.updateStoreStatus).toHaveBeenCalledWith(STORE_ID, 'SUSPENDED');
  });

  it('activa una tienda suspendida', async () => {
    const repo     = makePlatformRepo();
    const userRepo = makeUserRepo(true);
    const useCase  = new UpdateStoreStatusUseCase(repo, userRepo);

    await useCase.execute(ADMIN_ID, STORE_ID, 'ACTIVE');

    expect(repo.updateStoreStatus).toHaveBeenCalledWith(STORE_ID, 'ACTIVE');
  });

  it('marca una tienda como eliminada', async () => {
    const repo     = makePlatformRepo();
    const userRepo = makeUserRepo(true);
    const useCase  = new UpdateStoreStatusUseCase(repo, userRepo);

    await useCase.execute(ADMIN_ID, STORE_ID, 'DELETED');

    expect(repo.updateStoreStatus).toHaveBeenCalledWith(STORE_ID, 'DELETED');
  });

  it('lanza ForbiddenError si no es admin', async () => {
    const useCase = new UpdateStoreStatusUseCase(makePlatformRepo(), makeUserRepo(false));
    await expect(useCase.execute(STAFF_ID, STORE_ID, 'SUSPENDED')).rejects.toBeInstanceOf(ForbiddenError);
  });
});

// ─── GetMetricsUseCase ────────────────────────────────────────────────────────

describe('GetMetricsUseCase', () => {
  it('devuelve las métricas globales al admin', async () => {
    const repo     = makePlatformRepo();
    const userRepo = makeUserRepo(true);
    const useCase  = new GetMetricsUseCase(repo, userRepo);

    const result = await useCase.execute(ADMIN_ID);

    expect(result.totalStores).toBe(5);
    expect(result.activeStores).toBe(4);
    expect(result.totalRevenue).toBe(18400);
    expect(repo.getMetrics).toHaveBeenCalledOnce();
  });

  it('lanza ForbiddenError si no es admin', async () => {
    const useCase = new GetMetricsUseCase(makePlatformRepo(), makeUserRepo(false));
    await expect(useCase.execute(STAFF_ID)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
