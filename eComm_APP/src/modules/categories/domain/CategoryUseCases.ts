import { ForbiddenError } from '../../../shared/errors';
import type { IUserStoreRoleRepository } from '../../stores/domain/IStoreRepository';
import type { CategoryRecord, CreateCategoryInput, ICategoryRepository, UpdateCategoryInput } from './ICategoryRepository';

export class CategorySlugConflictError extends Error {
  constructor(slug: string) {
    super(`Ya existe una categoría con el slug "${slug}" en esta tienda`);
    this.name = 'CategorySlugConflictError';
  }
}

export class CategoryNotFoundError extends Error {
  constructor() {
    super('Categoría no encontrada');
    this.name = 'CategoryNotFoundError';
  }
}

const MANAGE_ROLES = ['OWNER', 'STAFF'] as const;

export class CreateCategoryUseCase {
  constructor(
    private readonly categoryRepo: ICategoryRepository,
    private readonly roleRepo: IUserStoreRoleRepository,
  ) {}

  async execute(actorId: string, input: CreateCategoryInput): Promise<CategoryRecord> {
    const role = await this.roleRepo.getRole(actorId, input.storeId);
    if (!role || !MANAGE_ROLES.includes(role as typeof MANAGE_ROLES[number])) {
      throw new ForbiddenError();
    }

    const slugExists = await this.categoryRepo.existsBySlug(input.slug, input.storeId);
    if (slugExists) throw new CategorySlugConflictError(input.slug);

    return this.categoryRepo.create(input);
  }
}

export class UpdateCategoryUseCase {
  constructor(
    private readonly categoryRepo: ICategoryRepository,
    private readonly roleRepo: IUserStoreRoleRepository,
  ) {}

  async execute(
    actorId: string,
    storeId: string,
    categoryId: string,
    input: UpdateCategoryInput,
  ): Promise<CategoryRecord> {
    const role = await this.roleRepo.getRole(actorId, storeId);
    if (!role || !MANAGE_ROLES.includes(role as typeof MANAGE_ROLES[number])) {
      throw new ForbiddenError();
    }

    const existing = await this.categoryRepo.findById(categoryId, storeId);
    if (!existing) throw new CategoryNotFoundError();

    if (input.slug && input.slug !== existing.slug) {
      const conflict = await this.categoryRepo.existsBySlug(input.slug, storeId, categoryId);
      if (conflict) throw new CategorySlugConflictError(input.slug);
    }

    return this.categoryRepo.update(categoryId, storeId, input);
  }
}

export class DeleteCategoryUseCase {
  constructor(
    private readonly categoryRepo: ICategoryRepository,
    private readonly roleRepo: IUserStoreRoleRepository,
  ) {}

  async execute(actorId: string, storeId: string, categoryId: string): Promise<void> {
    const role = await this.roleRepo.getRole(actorId, storeId);
    if (!role || !MANAGE_ROLES.includes(role as typeof MANAGE_ROLES[number])) {
      throw new ForbiddenError();
    }

    const existing = await this.categoryRepo.findById(categoryId, storeId);
    if (!existing) throw new CategoryNotFoundError();

    await this.categoryRepo.delete(categoryId, storeId);
  }
}
