import { query } from '../../../shared/db';
import type {
    CreateProductInput,
    IProductRepository,
    ProductImage,
    ProductListFilters,
    ProductPage,
    ProductRecord,
    ProductVariant,
    UpdateProductInput,
} from '../domain/IProductRepository';

function rowToProduct(
  row: Record<string, unknown>,
  images: ProductImage[] = [],
  variants: ProductVariant[] = [],
): ProductRecord {
  return {
    id: row.id as string,
    storeId: row.store_id as string,
    categoryId: (row.category_id as string | null) ?? null,
    name: row.name as string,
    slug: row.slug as string,
    description: (row.description as string | null) ?? null,
    shortDescription: (row.short_description as string | null) ?? null,
    basePrice: parseFloat(row.base_price as string),
    comparePrice: row.compare_price != null ? parseFloat(row.compare_price as string) : null,
    sku: (row.sku as string | null) ?? null,
    weightGrams: (row.weight_grams as number | null) ?? null,
    isActive: row.is_active as boolean,
    isFeatured: row.is_featured as boolean,
    allowReviews: row.allow_reviews as boolean,
    createdAt: new Date(row.created_at as string),
    updatedAt: new Date(row.updated_at as string),
    images,
    variants,
  };
}

export class PostgresProductRepository implements IProductRepository {
  async findByStore(storeId: string, filters: ProductListFilters): Promise<ProductPage> {
    const conditions: string[] = ['p.store_id = $1', 'p.deleted_at IS NULL'];
    const values: unknown[] = [storeId];
    let idx = 2;

    if (filters.isActive !== undefined) {
      conditions.push(`p.is_active = $${idx++}`);
      values.push(filters.isActive);
    }
    if (filters.isFeatured !== undefined) {
      conditions.push(`p.is_featured = $${idx++}`);
      values.push(filters.isFeatured);
    }
    if (filters.categoryId) {
      conditions.push(`p.category_id = $${idx++}`);
      values.push(filters.categoryId);
    }
    if (filters.search) {
      conditions.push(`(p.name ILIKE $${idx} OR p.description ILIKE $${idx})`);
      values.push(`%${filters.search}%`);
      idx++;
    }

    const where = conditions.join(' AND ');
    const page = filters.page ?? 1;
    const limit = Math.min(filters.limit ?? 20, 100);
    const offset = (page - 1) * limit;

    const countResult = await query<{ count: string }>(
      `SELECT COUNT(*) AS count FROM products p WHERE ${where}`,
      values,
    );
    const total = parseInt(countResult.rows[0].count, 10);

    const itemsResult = await query<Record<string, unknown>>(
      `SELECT p.* FROM products p
       WHERE ${where}
       ORDER BY p.created_at DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...values, limit, offset],
    );

    const items = await Promise.all(itemsResult.rows.map((row) => this.loadRelations(row)));
    return { items, total, page, limit };
  }

  async findById(id: string, storeId: string): Promise<ProductRecord | null> {
    const result = await query<Record<string, unknown>>(
      `SELECT * FROM products WHERE id = $1 AND store_id = $2 AND deleted_at IS NULL LIMIT 1`,
      [id, storeId],
    );
    if (!result.rows[0]) return null;
    return this.loadRelations(result.rows[0]);
  }

  async findBySlug(slug: string, storeId: string): Promise<ProductRecord | null> {
    const result = await query<Record<string, unknown>>(
      `SELECT * FROM products WHERE slug = $1 AND store_id = $2 AND deleted_at IS NULL AND is_active = TRUE LIMIT 1`,
      [slug, storeId],
    );
    if (!result.rows[0]) return null;
    return this.loadRelations(result.rows[0]);
  }

  async create(input: CreateProductInput): Promise<ProductRecord> {
    const result = await query<Record<string, unknown>>(
      `INSERT INTO products
         (store_id, category_id, name, slug, description, short_description,
          base_price, compare_price, sku, weight_grams)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING *`,
      [
        input.storeId,
        input.categoryId ?? null,
        input.name,
        input.slug,
        input.description ?? null,
        input.shortDescription ?? null,
        input.basePrice,
        input.comparePrice ?? null,
        input.sku ?? null,
        input.weightGrams ?? null,
      ],
    );
    return rowToProduct(result.rows[0]);
  }

  async update(id: string, storeId: string, input: UpdateProductInput): Promise<ProductRecord> {
    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    const map: Array<[keyof UpdateProductInput, string]> = [
      ['categoryId', 'category_id'], ['name', 'name'], ['slug', 'slug'],
      ['description', 'description'], ['shortDescription', 'short_description'],
      ['basePrice', 'base_price'], ['comparePrice', 'compare_price'],
      ['sku', 'sku'], ['weightGrams', 'weight_grams'],
      ['isActive', 'is_active'], ['isFeatured', 'is_featured'], ['allowReviews', 'allow_reviews'],
    ];

    for (const [key, col] of map) {
      if (key in input) {
        fields.push(`${col} = $${idx++}`);
        values.push(input[key] as unknown);
      }
    }

    fields.push(`updated_at = NOW()`);
    values.push(id, storeId);

    const result = await query<Record<string, unknown>>(
      `UPDATE products SET ${fields.join(', ')}
       WHERE id = $${idx++} AND store_id = $${idx} AND deleted_at IS NULL
       RETURNING *`,
      values,
    );
    return this.loadRelations(result.rows[0]);
  }

  async softDelete(id: string, storeId: string): Promise<void> {
    await query(
      `UPDATE products SET deleted_at = NOW(), is_active = FALSE WHERE id = $1 AND store_id = $2`,
      [id, storeId],
    );
  }

  async existsBySlug(slug: string, storeId: string, excludeId?: string): Promise<boolean> {
    const result = await query<{ exists: boolean }>(
      `SELECT EXISTS(
         SELECT 1 FROM products
         WHERE slug = $1 AND store_id = $2
           AND deleted_at IS NULL
           AND ($3::uuid IS NULL OR id != $3)
       ) AS exists`,
      [slug, storeId, excludeId ?? null],
    );
    return result.rows[0].exists;
  }

  // ─── Helpers ────────────────────────────────────────────────────────────────

  private async loadRelations(row: Record<string, unknown>): Promise<ProductRecord> {
    const [imagesResult, variantsResult] = await Promise.all([
      query<Record<string, unknown>>(
        `SELECT id, url, alt_text, sort_order, is_cover FROM product_images
         WHERE product_id = $1 ORDER BY sort_order ASC`,
        [row.id],
      ),
      query<Record<string, unknown>>(
        `SELECT id, name, sku, price, compare_price, stock, is_active, sort_order
         FROM product_variants
         WHERE product_id = $1 ORDER BY sort_order ASC`,
        [row.id],
      ),
    ]);

    const images: ProductImage[] = imagesResult.rows.map((r) => ({
      id: r.id as string,
      url: r.url as string,
      altText: (r.alt_text as string | null) ?? null,
      sortOrder: r.sort_order as number,
      isCover: r.is_cover as boolean,
    }));

    const variants: ProductVariant[] = variantsResult.rows.map((r) => ({
      id: r.id as string,
      name: r.name as string,
      sku: (r.sku as string | null) ?? null,
      price: parseFloat(r.price as string),
      comparePrice: r.compare_price != null ? parseFloat(r.compare_price as string) : null,
      stock: r.stock as number,
      isActive: r.is_active as boolean,
      sortOrder: r.sort_order as number,
    }));

    return rowToProduct(row, images, variants);
  }

  async reduceStock(variantId: string, quantity: number): Promise<void> {
    await query(
      `UPDATE product_variants
       SET stock = GREATEST(stock - $1, 0), updated_at = NOW()
       WHERE id = $2`,
      [quantity, variantId],
    );
  }
}
