import { query } from '../../../shared/db/index.js';
import type {
    CreateReviewInput,
    IReviewRepository,
    ReviewFilters,
    ReviewPage,
    ReviewRecord,
} from '../domain/IReviewRepository.js';

type RawRow = Record<string, unknown>;

function rowToReview(r: RawRow): ReviewRecord {
  return {
    id:         r.id          as string,
    storeId:    r.store_id    as string,
    productId:  r.product_id  as string,
    userId:     r.user_id     as string,
    orderId:    (r.order_id   as string | null) ?? null,
    rating:     r.rating      as number,
    title:      (r.title      as string | null) ?? null,
    body:       (r.body       as string | null) ?? null,
    isVerified: r.is_verified as boolean,
    isApproved: r.is_approved as boolean,
    createdAt:  new Date(r.created_at as string),
    updatedAt:  new Date(r.updated_at as string),
  };
}

export class PostgresReviewRepository implements IReviewRepository {
  async create(input: CreateReviewInput & { isVerified?: boolean }): Promise<ReviewRecord> {
    const result = await query<RawRow>(
      `INSERT INTO reviews (store_id, product_id, user_id, order_id, rating, title, body, is_verified)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        input.storeId,
        input.productId,
        input.userId,
        input.orderId ?? null,
        input.rating,
        input.title ?? null,
        input.body ?? null,
        input.isVerified ?? false,
      ],
    );
    return rowToReview(result.rows[0]);
  }

  async findById(id: string, storeId: string): Promise<ReviewRecord | null> {
    const result = await query<RawRow>(
      `SELECT * FROM reviews WHERE id = $1 AND store_id = $2`,
      [id, storeId],
    );
    return result.rows[0] ? rowToReview(result.rows[0]) : null;
  }

  async listByProduct(productId: string, storeId: string, filters: ReviewFilters): Promise<ReviewPage> {
    const limit  = Math.min(filters.limit ?? 20, 50);
    const page   = Math.max(filters.page  ?? 1, 1);
    const offset = (page - 1) * limit;

    const params: unknown[] = [productId, storeId, limit, offset];
    const conditions = ['product_id = $1', 'store_id = $2'];

    if (filters.isApproved !== undefined) {
      params.push(filters.isApproved);
      conditions.push(`is_approved = $${params.length}`);
    }

    const where = `WHERE ${conditions.join(' AND ')}`;

    const [data, count] = await Promise.all([
      query<RawRow>(`SELECT * FROM reviews ${where} ORDER BY created_at DESC LIMIT $3 OFFSET $4`, params),
      query<{ count: string }>(`SELECT COUNT(*) AS count FROM reviews ${where}`, params.slice(0, params.length)),
    ]);

    return { items: data.rows.map(rowToReview), total: parseInt(count.rows[0].count), page, limit };
  }

  async listByStore(storeId: string, filters: ReviewFilters): Promise<ReviewPage> {
    const limit  = Math.min(filters.limit ?? 20, 100);
    const page   = Math.max(filters.page  ?? 1, 1);
    const offset = (page - 1) * limit;

    const params: unknown[] = [storeId, limit, offset];
    const conditions = ['store_id = $1'];

    if (filters.isApproved !== undefined) {
      params.push(filters.isApproved);
      conditions.push(`is_approved = $${params.length}`);
    }
    if (filters.productId) {
      params.push(filters.productId);
      conditions.push(`product_id = $${params.length}`);
    }

    const where = `WHERE ${conditions.join(' AND ')}`;

    const [data, count] = await Promise.all([
      query<RawRow>(`SELECT * FROM reviews ${where} ORDER BY created_at DESC LIMIT $2 OFFSET $3`, params),
      query<{ count: string }>(`SELECT COUNT(*) AS count FROM reviews ${where}`, params.slice(0, params.length)),
    ]);

    return { items: data.rows.map(rowToReview), total: parseInt(count.rows[0].count), page, limit };
  }

  async update(
    id: string,
    storeId: string,
    userId: string,
    input: { rating?: number; title?: string; body?: string },
  ): Promise<ReviewRecord> {
    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (input.rating !== undefined) { fields.push(`rating = $${idx++}`); values.push(input.rating); }
    if (input.title  !== undefined) { fields.push(`title  = $${idx++}`); values.push(input.title); }
    if (input.body   !== undefined) { fields.push(`body   = $${idx++}`); values.push(input.body); }

    fields.push(`updated_at = NOW()`);
    values.push(id, storeId, userId);

    const result = await query<RawRow>(
      `UPDATE reviews SET ${fields.join(', ')}
       WHERE id = $${idx} AND store_id = $${idx + 1} AND user_id = $${idx + 2}
       RETURNING *`,
      values,
    );
    return rowToReview(result.rows[0]);
  }

  async setApproved(id: string, storeId: string, isApproved: boolean): Promise<ReviewRecord> {
    const result = await query<RawRow>(
      `UPDATE reviews SET is_approved = $1, updated_at = NOW()
       WHERE id = $2 AND store_id = $3
       RETURNING *`,
      [isApproved, id, storeId],
    );
    return rowToReview(result.rows[0]);
  }

  async delete(id: string, storeId: string, userId: string): Promise<void> {
    await query(
      `DELETE FROM reviews WHERE id = $1 AND store_id = $2 AND user_id = $3`,
      [id, storeId, userId],
    );
  }

  /** Comprueba si el usuario tiene algún pedido DELIVERED que contenga este producto */
  async hasUserPurchasedProduct(userId: string, productId: string, storeId: string): Promise<boolean> {
    const result = await query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         JOIN product_variants pv ON pv.id = oi.product_variant_id
         WHERE o.user_id   = $1
           AND o.store_id  = $3
           AND o.status    = 'DELIVERED'
           AND pv.product_id = $2
       ) AS exists`,
      [userId, productId, storeId],
    );
    return result.rows[0]?.exists === true;
  }
}
