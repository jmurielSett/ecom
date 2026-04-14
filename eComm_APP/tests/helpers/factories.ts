import { pool } from '../../src/shared/db/index';
import { hashPassword } from '../../src/shared/security/hashing';

// ─── Platform ─────────────────────────────────────────────────────────────────

export async function createPlatform(overrides: Record<string, unknown> = {}) {
  const data = {
    name: 'Test Platform',
    default_commission_pct: 0,
    ...overrides,
  };
  const result = await pool.query(
    `INSERT INTO platforms (name, default_commission_pct)
     VALUES ($1, $2) RETURNING *`,
    [data.name, data.default_commission_pct],
  );
  return result.rows[0];
}

// ─── Store ────────────────────────────────────────────────────────────────────

export async function createStore(
  platformId: string,
  overrides: Record<string, unknown> = {},
) {
  const slug = `test-store-${Date.now()}`;
  const data = {
    slug,
    name: 'Test Store',
    currency: 'EUR',
    locale: 'es-ES',
    status: 'ACTIVE',
    plan: 'FREE',
    ...overrides,
  };
  const result = await pool.query(
    `INSERT INTO stores (platform_id, slug, name, currency, locale, status, plan)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [
      platformId,
      data.slug,
      data.name,
      data.currency,
      data.locale,
      data.status,
      data.plan,
    ],
  );
  return result.rows[0];
}

// ─── User ─────────────────────────────────────────────────────────────────────

export async function createUser(overrides: Record<string, unknown> = {}) {
  const email = `user-${Date.now()}@test.com`;
  const passwordHash = await hashPassword('Password123!');
  const data = {
    email,
    password_hash: passwordHash,
    first_name: 'Test',
    last_name: 'User',
    email_verified: true,
    is_platform_admin: false,
    ...overrides,
  };
  const result = await pool.query(
    `INSERT INTO users (email, password_hash, first_name, last_name, email_verified, is_platform_admin)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [
      data.email,
      data.password_hash,
      data.first_name,
      data.last_name,
      data.email_verified,
      data.is_platform_admin,
    ],
  );
  return result.rows[0];
}

export async function createUserWithRole(
  storeId: string,
  role: 'OWNER' | 'STAFF' | 'CUSTOMER',
  overrides: Record<string, unknown> = {},
) {
  const user = await createUser(overrides);
  await pool.query(
    `INSERT INTO user_store_roles (user_id, store_id, role) VALUES ($1, $2, $3)`,
    [user.id, storeId, role],
  );
  return user;
}
