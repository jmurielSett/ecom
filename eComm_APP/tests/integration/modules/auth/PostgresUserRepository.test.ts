import { beforeEach, describe, expect, it } from 'vitest';
import { PostgresUserRepository } from '../../../../src/modules/auth/infrastructure/PostgresUserRepository';
import { pool } from '../../../../src/shared/db/index';

const repo = new PostgresUserRepository();

beforeEach(async () => {
  await pool.query('TRUNCATE users, refresh_tokens CASCADE');
});

describe('PostgresUserRepository', () => {
  describe('create + findByEmail', () => {
    it('guarda un usuario y lo recupera por email', async () => {
      const user = await repo.create({
        email: 'juan@test.com',
        passwordHash: 'hash_bcrypt_fake',
        firstName: 'Juan',
        lastName: 'García',
        emailVerified: false,
        isPlatformAdmin: false,
      });

      expect(user.id).toBeTruthy();
      expect(user.email).toBe('juan@test.com');
      expect(user.emailVerified).toBe(false);

      const found = await repo.findByEmail('juan@test.com');
      expect(found?.id).toBe(user.id);
    });

    it('normaliza el email a minúsculas al guardar', async () => {
      await repo.create({
        email: 'MAYUSCULAS@TEST.COM',
        passwordHash: 'hash',
        firstName: null,
        lastName: null,
        emailVerified: false,
        isPlatformAdmin: false,
      });

      const found = await repo.findByEmail('mayusculas@test.com');
      expect(found).not.toBeNull();
    });
  });

  describe('findById', () => {
    it('devuelve null si el id no existe', async () => {
      const found = await repo.findById('00000000-0000-0000-0000-000000000000');
      expect(found).toBeNull();
    });

    it('devuelve el usuario correcto por id', async () => {
      const created = await repo.create({
        email: 'por-id@test.com',
        passwordHash: 'hash',
        firstName: 'Ana',
        lastName: 'López',
        emailVerified: true,
        isPlatformAdmin: false,
      });

      const found = await repo.findById(created.id);
      expect(found?.email).toBe('por-id@test.com');
    });
  });

  describe('existsByEmail', () => {
    it('devuelve false cuando el email no existe', async () => {
      expect(await repo.existsByEmail('noexiste@test.com')).toBe(false);
    });

    it('devuelve true cuando el email ya está registrado', async () => {
      await repo.create({
        email: 'existe@test.com',
        passwordHash: 'hash',
        firstName: null,
        lastName: null,
        emailVerified: false,
        isPlatformAdmin: false,
      });

      expect(await repo.existsByEmail('existe@test.com')).toBe(true);
    });
  });

  describe('updateEmailVerified', () => {
    it('marca el email como verificado', async () => {
      const user = await repo.create({
        email: 'verificar@test.com',
        passwordHash: 'hash',
        firstName: null,
        lastName: null,
        emailVerified: false,
        isPlatformAdmin: false,
      });

      await repo.updateEmailVerified(user.id, true);

      const updated = await repo.findById(user.id);
      expect(updated?.emailVerified).toBe(true);
    });
  });
});
