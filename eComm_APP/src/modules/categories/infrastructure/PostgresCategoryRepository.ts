import { query } from '../../../shared/db';
import type {
    CategoryRecord,
    CreateCategoryInput,
    ICategoryRepository,
    UpdateCategoryInput,
} from '../domain/ICategoryRepository';

function rowToCategory(row: Record<string, unknown>): CategoryRecord {
  return {
    id: row.id as string,
    storeId: row.store_id as string,
    parentId: (row.parent_id as string | null) ?? null,
    name: row.name as string,
    slug: row.slug as string,
    description: (row.description as string | null) ?? null,
    imageUrl: (row.image_url as string | null) ?? null,
    sortOrder: row.sort_order as number,
    isActive: row.is_active as boolean,
    createdAt: new Date(row.created_at as string),
    updatedAt: new Date(row.updated_at as string),
  };
}

export class PostgresCategoryRepository implements ICategoryRepository {
  async findByStore(storeId: string): Promise<CategoryRecord[]> {
    const result = await query<Record<string, unknown>>(
      `SELECT * FROM categories
       WHERE store_id = $1 AND is_active = TRUE
       ORDER BY sort_order ASC, name ASC`,
      [storeId],
    );
    return result.rows.map(rowToCategory);
  }

  async findById(id: string, storeId: string): Promise<CategoryRecord | null> {
    const result = await query<Record<string, unknown>>(
      `SELECT * FROM categories WHERE id = $1 AND store_id = $2 LIMIT 1`,
      [id, storeId],
    );
    return result.rows[0] ? rowToCategory(result.rows[0]) : null;
  }

  async create(input: CreateCategoryInput): Promise<CategoryRecord> {
    const result = await query<Record<string, unknown>>(
      `INSERT INTO categories (store_id, parent_id, name, slug, description, image_url, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        input.storeId,
        input.parentId ?? null,
        input.name,
        input.slug,
        input.description ?? null,
        input.imageUrl ?? null,
        input.sortOrder ?? 0,
      ],
    );
    return rowToCategory(result.rows[0]);
  }

  async update(id: string, storeId: string, input: UpdateCategoryInput): Promise<CategoryRecord> {
    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (input.name !== undefined)      { fields.push(`name = $${idx++}`);       values.push(input.name); }
    if (input.slug !== undefined)      { fields.push(`slug = $${idx++}`);       values.push(input.slug); }
    if (input.description !== undefined){ fields.push(`description = $${idx++}`); values.push(input.description); }
    if (input.imageUrl !== undefined)  { fields.push(`image_url = $${idx++}`);  values.push(input.imageUrl); }
    if (input.sortOrder !== undefined) { fields.push(`sort_order = $${idx++}`); values.push(input.sortOrder); }
    if (input.isActive !== undefined)  { fields.push(`is_active = $${idx++}`);  values.push(input.isActive); }
    if (input.parentId !== undefined)  { fields.push(`parent_id = $${idx++}`);  values.push(input.parentId); }

    fields.push(`updated_at = NOW()`);
    values.push(id, storeId);

    const result = await query<Record<string, unknown>>(
      `UPDATE categories SET ${fields.join(', ')}
       WHERE id = $${idx++} AND store_id = $${idx}
       RETURNING *`,
      values,
    );
    return rowToCategory(result.rows[0]);
  }

  async delete(id: string, storeId: string): Promise<void> {
    await query(
      `UPDATE categories SET is_active = FALSE, updated_at = NOW()
       WHERE id = $1 AND store_id = $2`,
      [id, storeId],
    );
  }

  async existsBySlug(slug: string, storeId: string, excludeId?: string): Promise<boolean> {
    const result = await query<{ exists: boolean }>(
      `SELECT EXISTS(
         SELECT 1 FROM categories
         WHERE slug = $1 AND store_id = $2
           AND ($3::uuid IS NULL OR id != $3)
       ) AS exists`,
      [slug, storeId, excludeId ?? null],
    );
    return result.rows[0].exists;
  }
}
