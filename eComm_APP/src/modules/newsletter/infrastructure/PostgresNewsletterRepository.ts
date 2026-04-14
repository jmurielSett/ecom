import { query } from '../../../shared/db/index.js';
import type {
    INewsletterRepository,
    SubscribeInput,
    SubscriberFilters,
    SubscriberPage,
    SubscriberRecord,
} from '../domain/INewsletterRepository.js';

type RawRow = Record<string, unknown>;

function rowToSubscriber(r: RawRow): SubscriberRecord {
  return {
    id:             r.id          as string,
    storeId:        r.store_id    as string,
    email:          r.email       as string,
    firstName:      (r.first_name as string | null) ?? null,
    isActive:       r.is_active   as boolean,
    subscribedAt:   new Date(r.subscribed_at   as string),
    unsubscribedAt: r.unsubscribed_at ? new Date(r.unsubscribed_at as string) : null,
  };
}

export class PostgresNewsletterRepository implements INewsletterRepository {
  async subscribe(input: SubscribeInput): Promise<SubscriberRecord> {
    const result = await query<RawRow>(
      `INSERT INTO newsletter_subscribers (store_id, email, first_name)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [input.storeId, input.email.toLowerCase(), input.firstName ?? null],
    );
    return rowToSubscriber(result.rows[0]);
  }

  async unsubscribe(storeId: string, email: string): Promise<void> {
    await query(
      `UPDATE newsletter_subscribers
       SET is_active = FALSE, unsubscribed_at = NOW()
       WHERE store_id = $1 AND email = $2`,
      [storeId, email.toLowerCase()],
    );
  }

  async findByEmail(storeId: string, email: string): Promise<SubscriberRecord | null> {
    const result = await query<RawRow>(
      `SELECT * FROM newsletter_subscribers WHERE store_id = $1 AND email = $2 LIMIT 1`,
      [storeId, email.toLowerCase()],
    );
    return result.rows[0] ? rowToSubscriber(result.rows[0]) : null;
  }

  async listByStore(storeId: string, filters: SubscriberFilters): Promise<SubscriberPage> {
    const limit  = Math.min(filters.limit ?? 20, 100);
    const page   = Math.max(filters.page  ?? 1, 1);
    const offset = (page - 1) * limit;

    const params: unknown[] = [storeId, limit, offset];
    const conditions = ['store_id = $1'];

    if (filters.isActive !== undefined) {
      params.push(filters.isActive);
      conditions.push(`is_active = $${params.length}`);
    }
    if (filters.search) {
      params.push(`%${filters.search.toLowerCase()}%`);
      conditions.push(`(email ILIKE $${params.length} OR first_name ILIKE $${params.length})`);
    }

    const where = `WHERE ${conditions.join(' AND ')}`;

    const [data, count] = await Promise.all([
      query<RawRow>(
        `SELECT * FROM newsletter_subscribers ${where} ORDER BY subscribed_at DESC LIMIT $2 OFFSET $3`,
        params,
      ),
      query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM newsletter_subscribers ${where}`,
        params.slice(0, params.length),
      ),
    ]);

    return {
      items: data.rows.map(rowToSubscriber),
      total: parseInt(count.rows[0].count),
      page,
      limit,
    };
  }

  async reactivate(storeId: string, email: string): Promise<SubscriberRecord> {
    const result = await query<RawRow>(
      `UPDATE newsletter_subscribers
       SET is_active = TRUE, unsubscribed_at = NULL, subscribed_at = NOW()
       WHERE store_id = $1 AND email = $2
       RETURNING *`,
      [storeId, email.toLowerCase()],
    );
    return rowToSubscriber(result.rows[0]);
  }
}
