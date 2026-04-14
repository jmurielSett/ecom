export interface CategoryRecord {
  id: string;
  storeId: string;
  parentId: string | null;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateCategoryInput {
  storeId: string;
  parentId?: string | null;
  name: string;
  slug: string;
  description?: string | null;
  imageUrl?: string | null;
  sortOrder?: number;
}

export interface UpdateCategoryInput {
  name?: string;
  slug?: string;
  description?: string | null;
  imageUrl?: string | null;
  sortOrder?: number;
  isActive?: boolean;
  parentId?: string | null;
}

export interface ICategoryRepository {
  /** Todas las categorías activas de una tienda (árbol plano, ordenado) */
  findByStore(storeId: string): Promise<CategoryRecord[]>;
  findById(id: string, storeId: string): Promise<CategoryRecord | null>;
  create(input: CreateCategoryInput): Promise<CategoryRecord>;
  update(id: string, storeId: string, input: UpdateCategoryInput): Promise<CategoryRecord>;
  delete(id: string, storeId: string): Promise<void>;
  existsBySlug(slug: string, storeId: string, excludeId?: string): Promise<boolean>;
}
