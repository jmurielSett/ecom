import { describe, expect, it, vi } from 'vitest';
import {
    CategoryNotFoundError,
    CategorySlugConflictError,
    CreateCategoryUseCase,
    DeleteCategoryUseCase,
    UpdateCategoryUseCase,
} from '../../../../src/modules/categories/domain/CategoryUseCases';
import type { CategoryRecord, ICategoryRepository } from '../../../../src/modules/categories/domain/ICategoryRepository';
import type { IUserStoreRoleRepository } from '../../../../src/modules/stores/domain/IStoreRepository';
import { ForbiddenError } from '../../../../src/shared/errors';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const STORE_ID = 'store-id';
const STORE_B_ID = 'store-b-id';

const baseCategory: CategoryRecord = {
  id: 'cat-1',
  storeId: STORE_ID,
  parentId: null,
  name: 'Jamones',
  slug: 'jamones',
  description: null,
  imageUrl: null,
  sortOrder: 0,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeRepos(role: string | null = 'OWNER') {
  const categoryRepo: ICategoryRepository = {
    findByStore: vi.fn(async () => [baseCategory]),
    findById: vi.fn(async (_id, storeId) =>
      storeId === STORE_ID ? baseCategory : null,
    ),
    create: vi.fn(async (input) => ({ ...baseCategory, ...input, id: 'new-cat' })),
    update: vi.fn(async (_id, _storeId, input) => ({ ...baseCategory, ...input })),
    delete: vi.fn(async () => {}),
    existsBySlug: vi.fn(async () => false),
  };

  const roleRepo: IUserStoreRoleRepository = {
    getRole: vi.fn(async (_userId, storeId) =>
      storeId === STORE_ID ? role : null,
    ) as IUserStoreRoleRepository['getRole'],
    assignRole: vi.fn(async () => {}),
  };

  return { categoryRepo, roleRepo };
}

// ─── CreateCategoryUseCase ────────────────────────────────────────────────────

describe('CreateCategoryUseCase', () => {
  it('OWNER puede crear una categoría', async () => {
    const { categoryRepo, roleRepo } = makeRepos('OWNER');
    const useCase = new CreateCategoryUseCase(categoryRepo, roleRepo);

    const result = await useCase.execute('owner-id', {
      storeId: STORE_ID,
      name: 'Embutidos',
      slug: 'embutidos',
    });

    expect(result.id).toBeTruthy();
    expect(categoryRepo.create).toHaveBeenCalledOnce();
  });

  it('STAFF puede crear una categoría', async () => {
    const { categoryRepo, roleRepo } = makeRepos('STAFF');
    const useCase = new CreateCategoryUseCase(categoryRepo, roleRepo);

    await expect(
      useCase.execute('staff-id', { storeId: STORE_ID, name: 'Test', slug: 'test' }),
    ).resolves.toBeDefined();
  });

  it('CUSTOMER no puede crear categorías (ForbiddenError)', async () => {
    const { categoryRepo, roleRepo } = makeRepos('CUSTOMER');
    const useCase = new CreateCategoryUseCase(categoryRepo, roleRepo);

    await expect(
      useCase.execute('customer-id', { storeId: STORE_ID, name: 'Test', slug: 'test' }),
    ).rejects.toThrow(ForbiddenError);
  });

  it('IDOR: usuario con rol en tienda B no puede crear en tienda A', async () => {
    // roleRepo devuelve OWNER solo para STORE_B_ID
    const roleRepo: IUserStoreRoleRepository = {
      getRole: vi.fn(async (_userId, storeId) =>
        storeId === STORE_B_ID ? 'OWNER' : null,
      ) as IUserStoreRoleRepository['getRole'],
      assignRole: vi.fn(async () => {}),
    };
    const { categoryRepo } = makeRepos();
    const useCase = new CreateCategoryUseCase(categoryRepo, roleRepo);

    await expect(
      useCase.execute('owner-b', { storeId: STORE_ID, name: 'Hack', slug: 'hack' }),
    ).rejects.toThrow(ForbiddenError);
  });

  it('slug duplicado en la misma tienda lanza CategorySlugConflictError', async () => {
    const { categoryRepo, roleRepo } = makeRepos('OWNER');
    vi.mocked(categoryRepo.existsBySlug).mockResolvedValueOnce(true);
    const useCase = new CreateCategoryUseCase(categoryRepo, roleRepo);

    await expect(
      useCase.execute('owner-id', { storeId: STORE_ID, name: 'Jamones', slug: 'jamones' }),
    ).rejects.toThrow(CategorySlugConflictError);
  });
});

// ─── UpdateCategoryUseCase ────────────────────────────────────────────────────

describe('UpdateCategoryUseCase', () => {
  it('actualiza correctamente con rol OWNER', async () => {
    const { categoryRepo, roleRepo } = makeRepos('OWNER');
    const useCase = new UpdateCategoryUseCase(categoryRepo, roleRepo);

    const result = await useCase.execute('owner-id', STORE_ID, 'cat-1', { name: 'Nuevo nombre' });

    expect(result.name).toBe('Nuevo nombre');
  });

  it('categoría de otra tienda lanza CategoryNotFoundError', async () => {
    const { categoryRepo, roleRepo } = makeRepos('OWNER');
    // findById devuelve null cuando storeId no coincide
    vi.mocked(categoryRepo.findById).mockResolvedValueOnce(null);
    const useCase = new UpdateCategoryUseCase(categoryRepo, roleRepo);

    await expect(
      useCase.execute('owner-id', STORE_ID, 'cat-de-otra-tienda', { name: 'Hack' }),
    ).rejects.toThrow(CategoryNotFoundError);
  });

  it('ForbiddenError si no tiene rol', async () => {
    const { categoryRepo, roleRepo } = makeRepos(null);
    const useCase = new UpdateCategoryUseCase(categoryRepo, roleRepo);

    await expect(
      useCase.execute('nadie', STORE_ID, 'cat-1', { name: 'Hack' }),
    ).rejects.toThrow(ForbiddenError);
  });
});

// ─── DeleteCategoryUseCase ────────────────────────────────────────────────────

describe('DeleteCategoryUseCase', () => {
  it('OWNER puede eliminar categoría de su tienda', async () => {
    const { categoryRepo, roleRepo } = makeRepos('OWNER');
    const useCase = new DeleteCategoryUseCase(categoryRepo, roleRepo);

    await expect(
      useCase.execute('owner-id', STORE_ID, 'cat-1'),
    ).resolves.toBeUndefined();

    expect(categoryRepo.delete).toHaveBeenCalledWith('cat-1', STORE_ID);
  });

  it('ForbiddenError si CUSTOMER intenta borrar', async () => {
    const { categoryRepo, roleRepo } = makeRepos('CUSTOMER');
    const useCase = new DeleteCategoryUseCase(categoryRepo, roleRepo);

    await expect(
      useCase.execute('customer-id', STORE_ID, 'cat-1'),
    ).rejects.toThrow(ForbiddenError);
  });

  it('CategoryNotFoundError si la categoría no pertenece a esta tienda', async () => {
    const { categoryRepo, roleRepo } = makeRepos('OWNER');
    vi.mocked(categoryRepo.findById).mockResolvedValueOnce(null);
    const useCase = new DeleteCategoryUseCase(categoryRepo, roleRepo);

    await expect(
      useCase.execute('owner-id', STORE_ID, 'cat-ajena'),
    ).rejects.toThrow(CategoryNotFoundError);
  });
});
