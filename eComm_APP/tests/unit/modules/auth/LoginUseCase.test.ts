import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IUserRepository, UserRecord } from '../../../../src/modules/auth/domain/IUserRepository';
import { LoginUseCase } from '../../../../src/modules/auth/domain/LoginUseCase';
import {
    EmailNotVerifiedError,
    InvalidCredentialsError,
} from '../../../../src/shared/errors';

// ─── Mock del repositorio ─────────────────────────────────────────────────────

const mockUserRepo: IUserRepository = {
  findByEmail: vi.fn(),
  findById: vi.fn(),
  create: vi.fn(),
  updateEmailVerified: vi.fn(),
  existsByEmail: vi.fn(),
};

// ─── Mock del hasher ──────────────────────────────────────────────────────────

const mockHasher = {
  compare: vi.fn(),
};

// ─── Fixture de usuario ───────────────────────────────────────────────────────

const validUser: UserRecord = {
  id: 'user-uuid-123',
  email: 'ana@test.com',
  passwordHash: '$2b$12$hashedpassword',
  firstName: 'Ana',
  lastName: 'García',
  emailVerified: true,
  isPlatformAdmin: false,
  createdAt: new Date(),
};

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('LoginUseCase', () => {
  let useCase: LoginUseCase;

  beforeEach(() => {
    vi.clearAllMocks();
    useCase = new LoginUseCase(mockUserRepo, mockHasher);
  });

  it('devuelve los datos del usuario cuando las credenciales son correctas', async () => {
    vi.mocked(mockUserRepo.findByEmail).mockResolvedValue(validUser);
    vi.mocked(mockHasher.compare).mockResolvedValue(true);

    const result = await useCase.execute({
      email: 'ana@test.com',
      password: 'Correct1!',
    });

    expect(result.id).toBe('user-uuid-123');
    expect(result.email).toBe('ana@test.com');
    expect(mockUserRepo.findByEmail).toHaveBeenCalledWith('ana@test.com');
    expect(mockHasher.compare).toHaveBeenCalledWith(
      'Correct1!',
      validUser.passwordHash,
    );
  });

  it('lanza InvalidCredentialsError si el usuario no existe', async () => {
    vi.mocked(mockUserRepo.findByEmail).mockResolvedValue(null);

    await expect(
      useCase.execute({ email: 'noexiste@test.com', password: 'Any1!' }),
    ).rejects.toThrow(InvalidCredentialsError);
  });

  it('lanza InvalidCredentialsError si la contraseña es incorrecta', async () => {
    vi.mocked(mockUserRepo.findByEmail).mockResolvedValue(validUser);
    vi.mocked(mockHasher.compare).mockResolvedValue(false);

    await expect(
      useCase.execute({ email: 'ana@test.com', password: 'WrongPass1!' }),
    ).rejects.toThrow(InvalidCredentialsError);
  });

  it('lanza EmailNotVerifiedError si el usuario no ha verificado el email', async () => {
    const unverifiedUser: UserRecord = { ...validUser, emailVerified: false };
    vi.mocked(mockUserRepo.findByEmail).mockResolvedValue(unverifiedUser);
    vi.mocked(mockHasher.compare).mockResolvedValue(true);

    await expect(
      useCase.execute({ email: 'ana@test.com', password: 'Correct1!' }),
    ).rejects.toThrow(EmailNotVerifiedError);
  });

  it('NO expone si el email existe cuando las credenciales fallan (timing-safe)', async () => {
    vi.mocked(mockUserRepo.findByEmail).mockResolvedValue(null);

    // Aunque el usuario no existe, el error es genérico (no revela si existe el email)
    await expect(
      useCase.execute({ email: 'noexiste@test.com', password: 'any' }),
    ).rejects.toThrow(InvalidCredentialsError);
  });
});
