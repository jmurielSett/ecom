import { ForbiddenError } from '../../../shared/errors.js';
import type { IUserStoreRoleRepository } from '../../stores/domain/IStoreRepository.js';
import type {
    CreateReviewInput,
    IReviewRepository,
    ReviewFilters,
    ReviewPage,
    ReviewRecord,
} from './IReviewRepository.js';

export class ReviewAlreadyExistsError extends Error {
  constructor() { super('Ya has reseñado este producto'); this.name = 'ReviewAlreadyExistsError'; }
}

export class ReviewNotFoundError extends Error {
  constructor() { super('Reseña no encontrada'); this.name = 'ReviewNotFoundError'; }
}

export class ReviewAlreadyApprovedError extends Error {
  constructor() { super('No se puede editar una reseña ya aprobada'); this.name = 'ReviewAlreadyApprovedError'; }
}

const MANAGE_ROLES = ['OWNER', 'STAFF'] as const;

// ─── Use Cases ────────────────────────────────────────────────────────────────

export class CreateReviewUseCase {
  constructor(private readonly reviewRepo: IReviewRepository) {}

  async execute(input: CreateReviewInput): Promise<ReviewRecord> {
    const isVerified = await this.reviewRepo.hasUserPurchasedProduct(
      input.userId, input.productId, input.storeId,
    );
    return this.reviewRepo.create({ ...input, isVerified } as CreateReviewInput & { isVerified?: boolean });
  }
}

export class GetProductReviewsUseCase {
  constructor(private readonly reviewRepo: IReviewRepository) {}

  async execute(productId: string, storeId: string, filters: ReviewFilters): Promise<ReviewPage> {
    return this.reviewRepo.listByProduct(productId, storeId, {
      ...filters,
      isApproved: true,  // público: solo reseñas aprobadas
      limit: Math.min(filters.limit ?? 20, 50),
    });
  }
}

export class UpdateReviewUseCase {
  constructor(private readonly reviewRepo: IReviewRepository) {}

  async execute(
    reviewId: string,
    storeId: string,
    userId: string,
    input: { rating?: number; title?: string; body?: string },
  ): Promise<ReviewRecord> {
    const review = await this.reviewRepo.findById(reviewId, storeId);
    if (!review) throw new ReviewNotFoundError();
    if (review.userId !== userId) throw new ForbiddenError();
    if (review.isApproved) throw new ReviewAlreadyApprovedError();

    return this.reviewRepo.update(reviewId, storeId, userId, input);
  }
}

export class DeleteReviewUseCase {
  constructor(private readonly reviewRepo: IReviewRepository) {}

  async execute(reviewId: string, storeId: string, userId: string): Promise<void> {
    const review = await this.reviewRepo.findById(reviewId, storeId);
    if (!review) throw new ReviewNotFoundError();
    if (review.userId !== userId) throw new ForbiddenError();

    return this.reviewRepo.delete(reviewId, storeId, userId);
  }
}

export class ModerateReviewUseCase {
  constructor(
    private readonly reviewRepo: IReviewRepository,
    private readonly roleRepo: IUserStoreRoleRepository,
  ) {}

  async execute(
    actorId: string,
    storeId: string,
    reviewId: string,
    isApproved: boolean,
  ): Promise<ReviewRecord> {
    const role = await this.roleRepo.getRole(actorId, storeId);
    if (!role || !MANAGE_ROLES.includes(role as typeof MANAGE_ROLES[number])) {
      throw new ForbiddenError();
    }

    const review = await this.reviewRepo.findById(reviewId, storeId);
    if (!review) throw new ReviewNotFoundError();

    return this.reviewRepo.setApproved(reviewId, storeId, isApproved);
  }
}

export class ListStoreReviewsUseCase {
  constructor(
    private readonly reviewRepo: IReviewRepository,
    private readonly roleRepo: IUserStoreRoleRepository,
  ) {}

  async execute(actorId: string, storeId: string, filters: ReviewFilters): Promise<ReviewPage> {
    const role = await this.roleRepo.getRole(actorId, storeId);
    if (!role || !MANAGE_ROLES.includes(role as typeof MANAGE_ROLES[number])) {
      throw new ForbiddenError();
    }
    return this.reviewRepo.listByStore(storeId, {
      ...filters,
      limit: Math.min(filters.limit ?? 20, 100),
    });
  }
}
