import { describe, expect, it, vi } from 'vitest';
import type { IReviewRepository, ReviewPage, ReviewRecord } from '../../../../src/modules/reviews/domain/IReviewRepository';
import {
    CreateReviewUseCase,
    DeleteReviewUseCase,
    GetProductReviewsUseCase,
    ListStoreReviewsUseCase,
    ModerateReviewUseCase,
    ReviewAlreadyApprovedError,
    ReviewNotFoundError,
    UpdateReviewUseCase,
} from '../../../../src/modules/reviews/domain/ReviewUseCases';
import type { IUserStoreRoleRepository } from '../../../../src/modules/stores/domain/IStoreRepository';
import { ForbiddenError } from '../../../../src/shared/errors';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const STORE_ID   = 'store-id';
const PRODUCT_ID = 'product-id';
const USER_ID    = 'user-id';
const OTHER_ID   = 'other-user-id';
const REVIEW_ID  = 'review-id';

const pendingReview: ReviewRecord = {
  id:         REVIEW_ID,
  storeId:    STORE_ID,
  productId:  PRODUCT_ID,
  userId:     USER_ID,
  orderId:    null,
  rating:     4,
  title:      'Buenísimo',
  body:       'Me ha encantado',
  isVerified: false,
  isApproved: false,
  createdAt:  new Date(),
  updatedAt:  new Date(),
};

const approvedReview: ReviewRecord = { ...pendingReview, isApproved: true };
const verifiedReview: ReviewRecord = { ...pendingReview, isVerified: true };

const reviewPage: ReviewPage = { items: [approvedReview], total: 1, page: 1, limit: 20 };

// ─── Mocks ────────────────────────────────────────────────────────────────────

function makeReviewRepo(opts: {
  review?: ReviewRecord | null;
  hasPurchased?: boolean;
  page?: ReviewPage;
} = {}): IReviewRepository {
  const review = 'review' in opts ? opts.review : pendingReview;
  return {
    create:                   vi.fn(async () => pendingReview),
    findById:                 vi.fn(async (): Promise<ReviewRecord | null> => review ?? null),
    listByProduct:            vi.fn(async () => opts.page ?? reviewPage),
    listByStore:              vi.fn(async () => opts.page ?? reviewPage),
    update:                   vi.fn(async () => pendingReview),
    setApproved:              vi.fn(async () => approvedReview),
    delete:                   vi.fn(async () => undefined),
    hasUserPurchasedProduct:  vi.fn(async () => opts.hasPurchased ?? false),
  };
}

function makeRoleRepo(role: 'OWNER' | 'STAFF' | 'CUSTOMER' | null): IUserStoreRoleRepository {
  return {
    getRole:    vi.fn(async () => role),
    assignRole: vi.fn(async () => undefined),
  };
}

// ─── CreateReviewUseCase ──────────────────────────────────────────────────────

describe('CreateReviewUseCase', () => {
  it('crea una reseña sin verificar si el usuario no ha comprado', async () => {
    const repo    = makeReviewRepo({ hasPurchased: false });
    const useCase = new CreateReviewUseCase(repo);

    await useCase.execute({ storeId: STORE_ID, productId: PRODUCT_ID, userId: USER_ID, rating: 4 });

    expect(repo.create).toHaveBeenCalledOnce();
  });

  it('marca is_verified=true si el usuario ha comprado el producto', async () => {
    const repo    = makeReviewRepo({ hasPurchased: true });
    const useCase = new CreateReviewUseCase(repo);

    await useCase.execute({ storeId: STORE_ID, productId: PRODUCT_ID, userId: USER_ID, rating: 5 });

    expect(repo.hasUserPurchasedProduct).toHaveBeenCalledWith(USER_ID, PRODUCT_ID, STORE_ID);
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({ isVerified: true }));
  });
});

// ─── GetProductReviewsUseCase ─────────────────────────────────────────────────

describe('GetProductReviewsUseCase', () => {
  it('lista solo reseñas aprobadas', async () => {
    const repo    = makeReviewRepo();
    const useCase = new GetProductReviewsUseCase(repo);

    await useCase.execute(PRODUCT_ID, STORE_ID, {});

    expect(repo.listByProduct).toHaveBeenCalledWith(
      PRODUCT_ID, STORE_ID, expect.objectContaining({ isApproved: true }),
    );
  });

  it('limita a 50 resultados máximo', async () => {
    const repo    = makeReviewRepo();
    const useCase = new GetProductReviewsUseCase(repo);

    await useCase.execute(PRODUCT_ID, STORE_ID, { limit: 999 });

    expect(repo.listByProduct).toHaveBeenCalledWith(
      PRODUCT_ID, STORE_ID, expect.objectContaining({ limit: 50 }),
    );
  });
});

// ─── UpdateReviewUseCase ──────────────────────────────────────────────────────

describe('UpdateReviewUseCase', () => {
  it('el autor puede editar su reseña no aprobada', async () => {
    const repo    = makeReviewRepo();
    const useCase = new UpdateReviewUseCase(repo);

    await useCase.execute(REVIEW_ID, STORE_ID, USER_ID, { rating: 3 });

    expect(repo.update).toHaveBeenCalledOnce();
  });

  it('un tercero no puede editar la reseña', async () => {
    const repo    = makeReviewRepo();
    const useCase = new UpdateReviewUseCase(repo);

    await expect(
      useCase.execute(REVIEW_ID, STORE_ID, OTHER_ID, { rating: 1 }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('no se puede editar una reseña ya aprobada', async () => {
    const repo    = makeReviewRepo({ review: approvedReview });
    const useCase = new UpdateReviewUseCase(repo);

    await expect(
      useCase.execute(REVIEW_ID, STORE_ID, USER_ID, { rating: 2 }),
    ).rejects.toBeInstanceOf(ReviewAlreadyApprovedError);
  });

  it('lanza ReviewNotFoundError si no existe', async () => {
    const repo    = makeReviewRepo({ review: null });
    const useCase = new UpdateReviewUseCase(repo);

    await expect(
      useCase.execute(REVIEW_ID, STORE_ID, USER_ID, { rating: 3 }),
    ).rejects.toBeInstanceOf(ReviewNotFoundError);
  });
});

// ─── DeleteReviewUseCase ──────────────────────────────────────────────────────

describe('DeleteReviewUseCase', () => {
  it('el autor puede borrar su reseña', async () => {
    const repo    = makeReviewRepo();
    const useCase = new DeleteReviewUseCase(repo);

    await useCase.execute(REVIEW_ID, STORE_ID, USER_ID);

    expect(repo.delete).toHaveBeenCalledWith(REVIEW_ID, STORE_ID, USER_ID);
  });

  it('un tercero no puede borrar la reseña', async () => {
    const repo    = makeReviewRepo();
    const useCase = new DeleteReviewUseCase(repo);

    await expect(useCase.execute(REVIEW_ID, STORE_ID, OTHER_ID)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('lanza ReviewNotFoundError si no existe', async () => {
    const repo    = makeReviewRepo({ review: null });
    const useCase = new DeleteReviewUseCase(repo);

    await expect(useCase.execute(REVIEW_ID, STORE_ID, USER_ID)).rejects.toBeInstanceOf(ReviewNotFoundError);
  });
});

// ─── ModerateReviewUseCase ────────────────────────────────────────────────────

describe('ModerateReviewUseCase', () => {
  it('OWNER puede aprobar una reseña', async () => {
    const repo     = makeReviewRepo();
    const roleRepo = makeRoleRepo('OWNER');
    const useCase  = new ModerateReviewUseCase(repo, roleRepo);

    const result = await useCase.execute('owner-id', STORE_ID, REVIEW_ID, true);

    expect(result.isApproved).toBe(true);
    expect(repo.setApproved).toHaveBeenCalledWith(REVIEW_ID, STORE_ID, true);
  });

  it('STAFF puede rechazar una reseña', async () => {
    const repo     = makeReviewRepo();
    const roleRepo = makeRoleRepo('STAFF');
    const useCase  = new ModerateReviewUseCase(repo, roleRepo);

    await useCase.execute('staff-id', STORE_ID, REVIEW_ID, false);

    expect(repo.setApproved).toHaveBeenCalledWith(REVIEW_ID, STORE_ID, false);
  });

  it('CUSTOMER no puede moderar', async () => {
    const useCase = new ModerateReviewUseCase(makeReviewRepo(), makeRoleRepo('CUSTOMER'));

    await expect(useCase.execute(USER_ID, STORE_ID, REVIEW_ID, true)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('sin rol no puede moderar', async () => {
    const useCase = new ModerateReviewUseCase(makeReviewRepo(), makeRoleRepo(null));

    await expect(useCase.execute(USER_ID, STORE_ID, REVIEW_ID, true)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('lanza ReviewNotFoundError si la reseña no existe', async () => {
    const useCase = new ModerateReviewUseCase(makeReviewRepo({ review: null }), makeRoleRepo('OWNER'));

    await expect(useCase.execute('owner-id', STORE_ID, REVIEW_ID, true)).rejects.toBeInstanceOf(ReviewNotFoundError);
  });
});

// ─── ListStoreReviewsUseCase ──────────────────────────────────────────────────

describe('ListStoreReviewsUseCase', () => {
  it('OWNER puede listar todas las reseñas de la tienda', async () => {
    const repo     = makeReviewRepo();
    const roleRepo = makeRoleRepo('OWNER');
    const useCase  = new ListStoreReviewsUseCase(repo, roleRepo);

    const result = await useCase.execute('owner-id', STORE_ID, {});

    expect(result.items).toHaveLength(1);
    expect(repo.listByStore).toHaveBeenCalledOnce();
  });

  it('limita a 100 resultados máximo', async () => {
    const repo     = makeReviewRepo();
    const roleRepo = makeRoleRepo('OWNER');
    const useCase  = new ListStoreReviewsUseCase(repo, roleRepo);

    await useCase.execute('owner-id', STORE_ID, { limit: 999 });

    expect(repo.listByStore).toHaveBeenCalledWith(STORE_ID, expect.objectContaining({ limit: 100 }));
  });

  it('CUSTOMER no puede listar reseñas de la tienda', async () => {
    const useCase = new ListStoreReviewsUseCase(makeReviewRepo(), makeRoleRepo('CUSTOMER'));

    await expect(useCase.execute(USER_ID, STORE_ID, {})).rejects.toBeInstanceOf(ForbiddenError);
  });
});
