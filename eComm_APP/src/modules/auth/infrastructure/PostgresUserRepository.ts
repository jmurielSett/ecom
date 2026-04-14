import type { PoolClient } from 'pg';
import { pool, query } from '../../../shared/db';
import type { CreateUserInput, IUserRepository, UserRecord } from '../domain/IUserRepository';

function rowToUserRecord(row: Record<string, unknown>): UserRecord {
  return {
    id: row.id as string,
    email: row.email as string,
    passwordHash: row.password_hash as string,
    firstName: (row.first_name as string | null) ?? null,
    lastName: (row.last_name as string | null) ?? null,
    emailVerified: row.email_verified as boolean,
    isPlatformAdmin: row.is_platform_admin as boolean,
    createdAt: new Date(row.created_at as string),
  };
}

export class PostgresUserRepository implements IUserRepository {
  async findByEmail(email: string): Promise<UserRecord | null> {
    const result = await query<Record<string, unknown>>(
      `SELECT id, email, password_hash, first_name, last_name,
              email_verified, is_platform_admin, created_at
       FROM users
       WHERE email = $1
       LIMIT 1`,
      [email.toLowerCase().trim()],
    );
    return result.rows[0] ? rowToUserRecord(result.rows[0]) : null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    const result = await query<Record<string, unknown>>(
      `SELECT id, email, password_hash, first_name, last_name,
              email_verified, is_platform_admin, created_at
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [id],
    );
    return result.rows[0] ? rowToUserRecord(result.rows[0]) : null;
  }

  async create(input: CreateUserInput): Promise<UserRecord> {
    const result = await query<Record<string, unknown>>(
      `INSERT INTO users (email, password_hash, first_name, last_name, email_verified, is_platform_admin)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, email, password_hash, first_name, last_name,
                 email_verified, is_platform_admin, created_at`,
      [
        input.email.toLowerCase().trim(),
        input.passwordHash,
        input.firstName,
        input.lastName,
        input.emailVerified,
        input.isPlatformAdmin,
      ],
    );
    return rowToUserRecord(result.rows[0]);
  }

  async existsByEmail(email: string): Promise<boolean> {
    const result = await query<{ exists: boolean }>(
      `SELECT EXISTS(SELECT 1 FROM users WHERE email = $1) AS exists`,
      [email.toLowerCase().trim()],
    );
    return result.rows[0].exists;
  }

  async updateEmailVerified(userId: string, verified: boolean): Promise<void> {
    await query(
      `UPDATE users SET email_verified = $1, updated_at = NOW() WHERE id = $2`,
      [verified, userId],
    );
  }

  // ─── Refresh tokens ──────────────────────────────────────────────────────

  async saveRefreshToken(
    client: PoolClient,
    userId: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void> {
    await client.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [userId, tokenHash, expiresAt],
    );
  }

  async findRefreshToken(
    tokenHash: string,
  ): Promise<{ userId: string; expiresAt: Date } | null> {
    const result = await query<{ user_id: string; expires_at: Date }>(
      `SELECT user_id, expires_at
       FROM refresh_tokens
       WHERE token_hash = $1 AND revoked_at IS NULL
       LIMIT 1`,
      [tokenHash],
    );
    const row = result.rows[0];
    return row ? { userId: row.user_id, expiresAt: row.expires_at } : null;
  }

  async revokeRefreshToken(tokenHash: string): Promise<void> {
    await query(
      `UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1`,
      [tokenHash],
    );
  }

  async revokeAllUserRefreshTokens(userId: string): Promise<void> {
    await pool.query(
      `UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
      [userId],
    );
  }
}
