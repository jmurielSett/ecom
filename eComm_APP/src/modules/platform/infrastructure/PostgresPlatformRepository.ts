import { query, withTransaction } from '../../../shared/db/index.js';
import type {
    CreateStoreInput,
    IPlatformRepository,
    IPlatformUserRepository,
    PlatformMetrics,
    PlatformRecord,
    PlatformStoreRecord,
    StoreListFilters,
    StorePage,
    StoreStatus,
    UpdatePlatformInput,
} from '../domain/IPlatformRepository.js';

// ─── Row helpers ──────────────────────────────────────────────────────────────

type RawRow = Record<string, unknown>;

function rowToPlatform(r: RawRow): PlatformRecord {
  return {
    id:                      r.id                       as string,
    name:                    r.name                     as string,
    stripePlatformAccountId: (r.stripe_platform_account_id as string | null) ?? null,
    defaultCommissionPct:    parseFloat(r.default_commission_pct as string),
    createdAt:               new Date(r.created_at as string),
    updatedAt:               new Date(r.updated_at as string),
  };
}

function rowToStore(r: RawRow): PlatformStoreRecord {
  return {
    id:         r.id          as string,
    platformId: r.platform_id as string,
    slug:       r.slug        as string,
    name:       r.name        as string,
    plan:       r.plan        as PlatformStoreRecord['plan'],
    status:     r.status      as PlatformStoreRecord['status'],
    currency:   r.currency    as string,
    locale:     r.locale      as string,
    createdAt:  new Date(r.created_at as string),
    updatedAt:  new Date(r.updated_at as string),
  };
}

// ─── PostgresPlatformRepository ───────────────────────────────────────────────

export class PostgresPlatformRepository implements IPlatformRepository {
  async find(): Promise<PlatformRecord | null> {
    const result = await query<RawRow>(`SELECT * FROM platforms ORDER BY created_at ASC LIMIT 1`);
    return result.rows[0] ? rowToPlatform(result.rows[0]) : null;
  }

  async update(input: UpdatePlatformInput): Promise<PlatformRecord> {
    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (input.name !== undefined) {
      fields.push(`name = $${idx++}`); values.push(input.name);
    }
    if (input.stripePlatformAccountId !== undefined) {
      fields.push(`stripe_platform_account_id = $${idx++}`); values.push(input.stripePlatformAccountId);
    }
    if (input.defaultCommissionPct !== undefined) {
      fields.push(`default_commission_pct = $${idx++}`); values.push(input.defaultCommissionPct);
    }

    if (!fields.length) {
      const current = await this.find();
      return current!;
    }

    fields.push(`updated_at = NOW()`);
    const result = await query<RawRow>(
      `UPDATE platforms SET ${fields.join(', ')} WHERE id = (SELECT id FROM platforms LIMIT 1) RETURNING *`,
      values,
    );
    return rowToPlatform(result.rows[0]);
  }

  async listStores(filters: StoreListFilters): Promise<StorePage> {
    const limit  = Math.min(filters.limit ?? 20, 100);
    const page   = Math.max(filters.page  ?? 1, 1);
    const offset = (page - 1) * limit;

    const params: unknown[] = [limit, offset];
    const conditions: string[] = [];

    if (filters.status) {
      params.push(filters.status);
      conditions.push(`status = $${params.length}`);
    }
    if (filters.plan) {
      params.push(filters.plan);
      conditions.push(`plan = $${params.length}`);
    }
    if (filters.search) {
      params.push(`%${filters.search}%`);
      conditions.push(`(name ILIKE $${params.length} OR slug ILIKE $${params.length})`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [dataResult, countResult] = await Promise.all([
      query<RawRow>(
        `SELECT * FROM stores ${where} ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
        params,
      ),
      query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM stores ${where}`,
        params.slice(2),
      ),
    ]);

    return {
      items: dataResult.rows.map(rowToStore),
      total: parseInt(countResult.rows[0].count),
      page,
      limit,
    };
  }

  /** Crea tienda + usuario OWNER en una transacción atómica */
  async createStore(input: CreateStoreInput): Promise<PlatformStoreRecord> {
    return withTransaction(async (client) => {
      // 1. Crear la tienda
      const storeResult = await client.query<RawRow>(
        `INSERT INTO stores (platform_id, slug, name, plan, currency, locale)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [
          input.platformId,
          input.slug,
          input.name,
          input.plan ?? 'FREE',
          input.currency ?? 'EUR',
          input.locale ?? 'es-ES',
        ],
      );
      const store = storeResult.rows[0];

      // 2. Crear el usuario OWNER (o buscar uno existente por email)
      const existingUser = await client.query<RawRow>(
        `SELECT id FROM users WHERE email = $1 LIMIT 1`,
        [input.ownerEmail],
      );

      let ownerId: string;
      if (existingUser.rows.length) {
        ownerId = existingUser.rows[0].id as string;
      } else {
        const userResult = await client.query<RawRow>(
          `INSERT INTO users (email, password_hash, first_name, last_name)
           VALUES ($1, $2, $3, $4)
           RETURNING id`,
          [input.ownerEmail, input.ownerPasswordHash, input.ownerFirstName, input.ownerLastName],
        );
        ownerId = userResult.rows[0].id as string;
      }

      // 3. Asignar rol OWNER
      await client.query(
        `INSERT INTO user_store_roles (user_id, store_id, role)
         VALUES ($1, $2, 'OWNER')
         ON CONFLICT (user_id, store_id, role) DO NOTHING`,
        [ownerId, store.id],
      );

      return rowToStore(store);
    });
  }

  async updateStoreStatus(storeId: string, status: StoreStatus): Promise<PlatformStoreRecord> {
    const deletedAt = status === 'DELETED' ? 'deleted_at = NOW(),' : '';
    const result = await query<RawRow>(
      `UPDATE stores SET status = $1, ${deletedAt} updated_at = NOW() WHERE id = $2 RETURNING *`,
      [status, storeId],
    );
    return rowToStore(result.rows[0]);
  }

  async getMetrics(): Promise<PlatformMetrics> {
    const [storeStats, userCount, orderStats] = await Promise.all([
      query<Record<string, string>>(
        `SELECT
           COUNT(*) FILTER (WHERE status != 'DELETED')                     AS total_stores,
           COUNT(*) FILTER (WHERE status = 'ACTIVE')                       AS active_stores,
           COUNT(*) FILTER (WHERE status = 'SUSPENDED')                    AS suspended_stores
         FROM stores`,
      ),
      query<{ count: string }>(`SELECT COUNT(*) AS count FROM users WHERE deleted_at IS NULL`),
      query<Record<string, string>>(
        `SELECT COUNT(*) AS total_orders, COALESCE(SUM(total), 0) AS total_revenue FROM orders`,
      ),
    ]);

    const s = storeStats.rows[0];
    const o = orderStats.rows[0];

    return {
      totalStores:     parseInt(s.total_stores),
      activeStores:    parseInt(s.active_stores),
      suspendedStores: parseInt(s.suspended_stores),
      totalUsers:      parseInt(userCount.rows[0].count),
      totalOrders:     parseInt(o.total_orders),
      totalRevenue:    parseFloat(o.total_revenue),
    };
  }
}

// ─── PostgresPlatformUserRepository ──────────────────────────────────────────

export class PostgresPlatformUserRepository implements IPlatformUserRepository {
  async isPlatformAdmin(userId: string): Promise<boolean> {
    const result = await query<{ is_platform_admin: boolean }>(
      `SELECT is_platform_admin FROM users WHERE id = $1 AND deleted_at IS NULL LIMIT 1`,
      [userId],
    );
    return result.rows[0]?.is_platform_admin === true;
  }
}
