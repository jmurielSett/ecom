export interface ProductImage {
  id: string;
  url: string;
  altText: string | null;
  sortOrder: number;
  isCover: boolean;
}

export interface ProductVariant {
  id: string;
  name: string;
  sku: string | null;
  price: number;
  comparePrice: number | null;
  stock: number;
  isActive: boolean;
  sortOrder: number;
}

export interface ProductRecord {
  id: string;
  storeId: string;
  categoryId: string | null;
  name: string;
  slug: string;
  description: string | null;
  shortDescription: string | null;
  basePrice: number;
  comparePrice: number | null;
  sku: string | null;
  weightGrams: number | null;
  isActive: boolean;
  isFeatured: boolean;
  allowReviews: boolean;
  createdAt: Date;
  updatedAt: Date;
  images: ProductImage[];
  variants: ProductVariant[];
}

export interface CreateProductInput {
  storeId: string;
  categoryId?: string | null;
  name: string;
  slug: string;
  description?: string | null;
  shortDescription?: string | null;
  basePrice: number;
  comparePrice?: number | null;
  sku?: string | null;
  weightGrams?: number | null;
}

export interface UpdateProductInput {
  categoryId?: string | null;
  name?: string;
  slug?: string;
  description?: string | null;
  shortDescription?: string | null;
  basePrice?: number;
  comparePrice?: number | null;
  sku?: string | null;
  weightGrams?: number | null;
  isActive?: boolean;
  isFeatured?: boolean;
  allowReviews?: boolean;
}

export interface ProductListFilters {
  categoryId?: string;
  isActive?: boolean;
  isFeatured?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}

export interface ProductPage {
  items: ProductRecord[];
  total: number;
  page: number;
  limit: number;
}

export interface IProductRepository {
  findByStore(storeId: string, filters: ProductListFilters): Promise<ProductPage>;
  findById(id: string, storeId: string): Promise<ProductRecord | null>;
  findBySlug(slug: string, storeId: string): Promise<ProductRecord | null>;
  create(input: CreateProductInput): Promise<ProductRecord>;
  update(id: string, storeId: string, input: UpdateProductInput): Promise<ProductRecord>;
  softDelete(id: string, storeId: string): Promise<void>;
  existsBySlug(slug: string, storeId: string, excludeId?: string): Promise<boolean>;
  /** Reduce el stock de la variante. No lanza si el resultado es negativo (gestión externa). */
  reduceStock(variantId: string, quantity: number): Promise<void>;
}
