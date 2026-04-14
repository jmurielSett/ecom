import { query } from '../../../shared/db';
import type {
    IStoreRepository,
    IUserStoreRoleRepository,
    StoreRecord,
    StoreRole,
    UpdateStoreInput,
} from '../domain/IStoreRepository';

function rowToStore(row: Record<string, unknown>): StoreRecord {
  return {
    id: row.id as string,
    platformId: row.platform_id as string,
    slug: row.slug as string,
    name: row.name as string,
    description: (row.description as string | null) ?? null,
    logoUrl: (row.logo_url as string | null) ?? null,
    primaryColor: (row.primary_color as string | null) ?? null,
    secondaryColor: (row.secondary_color as string | null) ?? null,
    currency: row.currency as string,
    locale: row.locale as string,
    customDomain: (row.custom_domain as string | null) ?? null,
    plan: row.plan as StoreRecord['plan'],
    status: row.status as StoreRecord['status'],
    createdAt: new Date(row.created_at as string),
    updatedAt: new Date(row.updated_at as string),
  };
}

export class PostgresStoreRepository implements IStoreRepository {
  async findById(storeId: string): Promise<StoreRecord | null> {
    const result = await query<Record<string, unknown>>(
      `SELECT * FROM stores WHERE id = $1 AND status != 'DELETED' LIMIT 1`,
      [storeId],
    );
    return result.rows[0] ? rowToStore(result.rows[0]) : null;
  }

  async findBySlug(slug: string): Promise<StoreRecord | null> {
    const result = await query<Record<string, unknown>>(
      `SELECT * FROM stores WHERE slug = $1 AND status != 'DELETED' LIMIT 1`,
      [slug],
    );
    return result.rows[0] ? rowToStore(result.rows[0]) : null;
  }

  async update(storeId: string, input: UpdateStoreInput): Promise<StoreRecord> {
    // Construir SET dinámicamente solo con los campos proporcionados
    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (input.name !== undefined)          { fields.push(`name = $${idx++}`);            values.push(input.name); }
    if (input.description !== undefined)   { fields.push(`description = $${idx++}`);     values.push(input.description); }
    if (input.logoUrl !== undefined)       { fields.push(`logo_url = $${idx++}`);        values.push(input.logoUrl); }
    if (input.primaryColor !== undefined)  { fields.push(`primary_color = $${idx++}`);   values.push(input.primaryColor); }
    if (input.secondaryColor !== undefined){ fields.push(`secondary_color = $${idx++}`); values.push(input.secondaryColor); }
    if (input.currency !== undefined)      { fields.push(`currency = $${idx++}`);        values.push(input.currency); }
    if (input.locale !== undefined)        { fields.push(`locale = $${idx++}`);          values.push(input.locale); }
    if (input.customDomain !== undefined)  { fields.push(`custom_domain = $${idx++}`);   values.push(input.customDomain); }

    fields.push(`updated_at = NOW()`);
    values.push(storeId);

    const result = await query<Record<string, unknown>>(
      `UPDATE stores SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
      values,
    );
    return rowToStore(result.rows[0]);
  }
}

export class PostgresUserStoreRoleRepository implements IUserStoreRoleRepository {
  async getRole(userId: string, storeId: string): Promise<StoreRole | null> {
    const result = await query<{ role: StoreRole }>(
      `SELECT role FROM user_store_roles
       WHERE user_id = $1 AND store_id = $2
       LIMIT 1`,
      [userId, storeId],
    );
    return result.rows[0]?.role ?? null;
  }

  async assignRole(userId: string, storeId: string, role: StoreRole): Promise<void> {
    await query(
      `INSERT INTO user_store_roles (user_id, store_id, role)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, store_id, role) DO NOTHING`,
      [userId, storeId, role],
    );
  }
}
