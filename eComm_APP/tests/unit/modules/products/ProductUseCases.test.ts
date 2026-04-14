import { describe, expect, it, vi } from 'vitest';
import type { IProductRepository, ProductPage, ProductRecord } from '../../../../src/modules/products/domain/IProductRepository';
import {
    CreateProductUseCase,
    DeleteProductUseCase,
    ListProductsUseCase,
    NegativePriceError,
    ProductNotFoundError,
    ProductSlugConflictError,
    UpdateProductUseCase,
} from '../../../../src/modules/products/domain/ProductUseCases';
import type { IUserStoreRoleRepository } from '../../../../src/modules/stores/domain/IStoreRepository';
import { ForbiddenError } from '../../../../src/shared/errors';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const STORE_ID = 'store-id';
const STORE_B_ID = 'store-b-id';

const baseProduct: ProductRecord = {
  id: 'prod-1',
  storeId: STORE_ID,
  categoryId: null,
  name: 'Jamón Ibérico',
  slug: 'jamon-iberico',
  description: null,
  shortDescription: null,
  basePrice: 120,
  comparePrice: null,
  sku: 'SKU-001',
  weightGrams: 7000,
  isActive: true,
  isFeatured: false,
  allowReviews: true,
  createdAt: new Date(),
  updatedAt: new Date(),
  images: [],
  variants: [],
};

const emptyPage: ProductPage = { items: [], total: 0, page: 1, limit: 20 };

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeRepos(role: string | null = 'OWNER') {
  const productRepo: IProductRepository = {
    findByStore: vi.fn(async () => ({ items: [baseProduct], total: 1, page: 1, limit: 20 })),
    findById: vi.fn(async (_id, storeId) => storeId === STORE_ID ? baseProduct : null),
    findBySlug: vi.fn(async () => baseProduct),
    create: vi.fn(async (input) => ({ ...baseProduct, ...input, id: 'new-prod' })),
    update: vi.fn(async (_id, _storeId, input) => ({ ...baseProduct, ...input })),
    softDelete: vi.fn(async () => {}),
    existsBySlug: vi.fn(async () => false),
  };

  const roleRepo: IUserStoreRoleRepository = {
    getRole: vi.fn(async (_userId, storeId) =>
      storeId === STORE_ID ? role : null,
    ) as IUserStoreRoleRepository['getRole'],
    assignRole: vi.fn(async () => {}),
  };

  return { productRepo, roleRepo };
}

// ─── ListProductsUseCase ──────────────────────────────────────────────────────

describe('ListProductsUseCase', () => {
  it('siempre fuerza isActive=true para visitantes', async () => {
    const { productRepo } = makeRepos();
    const useCase = new ListProductsUseCase(productRepo);

    await useCase.execute(STORE_ID, { isActive: false }); // intento ver inactivos

    expect(productRepo.findByStore).toHaveBeenCalledWith(STORE_ID, expect.objectContaining({
      isActive: true, // forzado por el use case
    }));
  });

  it('el storeId viene del servidor, nunca del cliente', async () => {
    const { productRepo } = makeRepos();
    const useCase = new ListProductsUseCase(productRepo);

    await useCase.execute(STORE_ID, {});

    expect(productRepo.findByStore).toHaveBeenCalledWith(STORE_ID, expect.any(Object));
  });
});

// ─── CreateProductUseCase ─────────────────────────────────────────────────────

describe('CreateProductUseCase', () => {
  it('OWNER crea un producto correctamente', async () => {
    const { productRepo, roleRepo } = makeRepos('OWNER');
    const useCase = new CreateProductUseCase(productRepo, roleRepo);

    const result = await useCase.execute('owner-id', {
      storeId: STORE_ID,
      name: 'Chorizo',
      slug: 'chorizo',
      basePrice: 15,
    });

    expect(result.id).toBeTruthy();
    expect(productRepo.create).toHaveBeenCalledOnce();
  });

  it('precio negativo lanza NegativePriceError', async () => {
    const { productRepo, roleRepo } = makeRepos('OWNER');
    const useCase = new CreateProductUseCase(productRepo, roleRepo);

    await expect(
      useCase.execute('owner-id', { storeId: STORE_ID, name: 'X', slug: 'x', basePrice: -1 }),
    ).rejects.toThrow(NegativePriceError);
  });

  it('comparePrice negativo lanza NegativePriceError', async () => {
    const { productRepo, roleRepo } = makeRepos('OWNER');
    const useCase = new CreateProductUseCase(productRepo, roleRepo);

    await expect(
      useCase.execute('owner-id', {
        storeId: STORE_ID, name: 'X', slug: 'x', basePrice: 10, comparePrice: -5,
      }),
    ).rejects.toThrow(NegativePriceError);
  });

  it('slug duplicado lanza ProductSlugConflictError', async () => {
    const { productRepo, roleRepo } = makeRepos('OWNER');
    vi.mocked(productRepo.existsBySlug).mockResolvedValueOnce(true);
    const useCase = new CreateProductUseCase(productRepo, roleRepo);

    await expect(
      useCase.execute('owner-id', { storeId: STORE_ID, name: 'X', slug: 'jamon-iberico', basePrice: 10 }),
    ).rejects.toThrow(ProductSlugConflictError);
  });

  it('CUSTOMER no puede crear productos (ForbiddenError)', async () => {
    const { productRepo, roleRepo } = makeRepos('CUSTOMER');
    const useCase = new CreateProductUseCase(productRepo, roleRepo);

    await expect(
      useCase.execute('customer-id', { storeId: STORE_ID, name: 'X', slug: 'x', basePrice: 10 }),
    ).rejects.toThrow(ForbiddenError);
  });

  it('IDOR: OWNER de tienda B no puede crear productos en tienda A', async () => {
    const roleRepo: IUserStoreRoleRepository = {
      getRole: vi.fn(async (_userId, storeId) =>
        storeId === STORE_B_ID ? 'OWNER' : null,
      ) as IUserStoreRoleRepository['getRole'],
      assignRole: vi.fn(async () => {}),
    };
    const { productRepo } = makeRepos();
    const useCase = new CreateProductUseCase(productRepo, roleRepo);

    await expect(
      useCase.execute('owner-b', { storeId: STORE_ID, name: 'Hack', slug: 'hack', basePrice: 0 }),
    ).rejects.toThrow(ForbiddenError);
  });
});

// ─── UpdateProductUseCase ──────────────────────────────────────────────────────

describe('UpdateProductUseCase', () => {
  it('OWNER actualiza nombre y precio', async () => {
    const { productRepo, roleRepo } = makeRepos('OWNER');
    const useCase = new UpdateProductUseCase(productRepo, roleRepo);

    const result = await useCase.execute('owner-id', STORE_ID, 'prod-1', {
      name: 'Jamón Pata Negra', basePrice: 250,
    });

    expect(result.name).toBe('Jamón Pata Negra');
    expect(result.basePrice).toBe(250);
  });

  it('producto de otra tienda lanza ProductNotFoundError', async () => {
    const { productRepo, roleRepo } = makeRepos('OWNER');
    vi.mocked(productRepo.findById).mockResolvedValueOnce(null);
    const useCase = new UpdateProductUseCase(productRepo, roleRepo);

    await expect(
      useCase.execute('owner-id', STORE_ID, 'prod-ajena', { name: 'Hack' }),
    ).rejects.toThrow(ProductNotFoundError);
  });

  it('precio negativo al actualizar lanza NegativePriceError', async () => {
    const { productRepo, roleRepo } = makeRepos('OWNER');
    const useCase = new UpdateProductUseCase(productRepo, roleRepo);

    await expect(
      useCase.execute('owner-id', STORE_ID, 'prod-1', { basePrice: -10 }),
    ).rejects.toThrow(NegativePriceError);
  });

  it('ForbiddenError si no tiene rol en la tienda', async () => {
    const { productRepo, roleRepo } = makeRepos(null);
    const useCase = new UpdateProductUseCase(productRepo, roleRepo);

    await expect(
      useCase.execute('nadie', STORE_ID, 'prod-1', { name: 'Hack' }),
    ).rejects.toThrow(ForbiddenError);
  });
});

// ─── DeleteProductUseCase ─────────────────────────────────────────────────────

describe('DeleteProductUseCase', () => {
  it('OWNER puede borrar (soft) un producto de su tienda', async () => {
    const { productRepo, roleRepo } = makeRepos('OWNER');
    const useCase = new DeleteProductUseCase(productRepo, roleRepo);

    await expect(
      useCase.execute('owner-id', STORE_ID, 'prod-1'),
    ).resolves.toBeUndefined();

    expect(productRepo.softDelete).toHaveBeenCalledWith('prod-1', STORE_ID);
  });

  it('es un soft delete — no elimina físicamente', async () => {
    const { productRepo, roleRepo } = makeRepos('OWNER');
    const useCase = new DeleteProductUseCase(productRepo, roleRepo);

    await useCase.execute('owner-id', STORE_ID, 'prod-1');

    // softDelete llamado, no algún método de delete físico
    expect(productRepo.softDelete).toHaveBeenCalledOnce();
  });

  it('CUSTOMER no puede borrar productos', async () => {
    const { productRepo, roleRepo } = makeRepos('CUSTOMER');
    const useCase = new DeleteProductUseCase(productRepo, roleRepo);

    await expect(
      useCase.execute('customer-id', STORE_ID, 'prod-1'),
    ).rejects.toThrow(ForbiddenError);
  });
});
