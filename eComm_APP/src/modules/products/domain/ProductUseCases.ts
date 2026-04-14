import { ForbiddenError } from '../../../shared/errors';
import type { IUserStoreRoleRepository } from '../../stores/domain/IStoreRepository';
import type {
    CreateProductInput,
    IProductRepository,
    ProductListFilters,
    ProductPage,
    ProductRecord,
    UpdateProductInput,
} from './IProductRepository';

export class ProductSlugConflictError extends Error {
  constructor(slug: string) {
    super(`Ya existe un producto con el slug "${slug}" en esta tienda`);
    this.name = 'ProductSlugConflictError';
  }
}

export class ProductNotFoundError extends Error {
  constructor() {
    super('Producto no encontrado');
    this.name = 'ProductNotFoundError';
  }
}

export class NegativePriceError extends Error {
  constructor() {
    super('El precio no puede ser negativo');
    this.name = 'NegativePriceError';
  }
}

const MANAGE_ROLES = ['OWNER', 'STAFF'] as const;

export class ListProductsUseCase {
  constructor(private readonly productRepo: IProductRepository) {}

  /** Listado público — no requiere rol, pero storeId viene del servidor */
  async execute(storeId: string, filters: ProductListFilters): Promise<ProductPage> {
    return this.productRepo.findByStore(storeId, {
      ...filters,
      isActive: true, // visitantes solo ven productos activos
    });
  }
}

export class CreateProductUseCase {
  constructor(
    private readonly productRepo: IProductRepository,
    private readonly roleRepo: IUserStoreRoleRepository,
  ) {}

  async execute(actorId: string, input: CreateProductInput): Promise<ProductRecord> {
    const role = await this.roleRepo.getRole(actorId, input.storeId);
    if (!role || !MANAGE_ROLES.includes(role as typeof MANAGE_ROLES[number])) {
      throw new ForbiddenError();
    }

    if (input.basePrice < 0) throw new NegativePriceError();
    if (input.comparePrice !== undefined && input.comparePrice !== null && input.comparePrice < 0) {
      throw new NegativePriceError();
    }

    const slugExists = await this.productRepo.existsBySlug(input.slug, input.storeId);
    if (slugExists) throw new ProductSlugConflictError(input.slug);

    return this.productRepo.create(input);
  }
}

export class UpdateProductUseCase {
  constructor(
    private readonly productRepo: IProductRepository,
    private readonly roleRepo: IUserStoreRoleRepository,
  ) {}

  async execute(
    actorId: string,
    storeId: string,
    productId: string,
    input: UpdateProductInput,
  ): Promise<ProductRecord> {
    const role = await this.roleRepo.getRole(actorId, storeId);
    if (!role || !MANAGE_ROLES.includes(role as typeof MANAGE_ROLES[number])) {
      throw new ForbiddenError();
    }

    const existing = await this.productRepo.findById(productId, storeId);
    if (!existing) throw new ProductNotFoundError();

    if (input.basePrice !== undefined && input.basePrice < 0) throw new NegativePriceError();
    if (input.comparePrice !== undefined && input.comparePrice !== null && input.comparePrice < 0) {
      throw new NegativePriceError();
    }

    if (input.slug && input.slug !== existing.slug) {
      const conflict = await this.productRepo.existsBySlug(input.slug, storeId, productId);
      if (conflict) throw new ProductSlugConflictError(input.slug);
    }

    return this.productRepo.update(productId, storeId, input);
  }
}

export class DeleteProductUseCase {
  constructor(
    private readonly productRepo: IProductRepository,
    private readonly roleRepo: IUserStoreRoleRepository,
  ) {}

  async execute(actorId: string, storeId: string, productId: string): Promise<void> {
    const role = await this.roleRepo.getRole(actorId, storeId);
    if (!role || !MANAGE_ROLES.includes(role as typeof MANAGE_ROLES[number])) {
      throw new ForbiddenError();
    }

    const existing = await this.productRepo.findById(productId, storeId);
    if (!existing) throw new ProductNotFoundError();

    await this.productRepo.softDelete(productId, storeId);
  }
}
