import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IUserRepository } from '../../../../src/modules/auth/domain/IUserRepository';
import { RegisterUseCase } from '../../../../src/modules/auth/domain/RegisterUseCase';
import { EmailAlreadyExistsError } from '../../../../src/shared/errors';

const mockUserRepo: IUserRepository = {
  findByEmail: vi.fn(),
  findById: vi.fn(),
  create: vi.fn(),
  updateEmailVerified: vi.fn(),
  existsByEmail: vi.fn(),
};

const mockHasher = {
  hash: vi.fn(),
  compare: vi.fn(),
};

describe('RegisterUseCase', () => {
  let useCase: RegisterUseCase;

  beforeEach(() => {
    vi.clearAllMocks();
    useCase = new RegisterUseCase(mockUserRepo, mockHasher);
  });

  it('crea un usuario nuevo con email sin verificar', async () => {
    vi.mocked(mockUserRepo.existsByEmail).mockResolvedValue(false);
    vi.mocked(mockHasher.hash).mockResolvedValue('$2b$12$hashed');
    vi.mocked(mockUserRepo.create).mockResolvedValue({
      id: 'new-uuid',
      email: 'nuevo@test.com',
      passwordHash: '$2b$12$hashed',
      firstName: 'Luis',
      lastName: 'Pérez',
      emailVerified: false,
      isPlatformAdmin: false,
      createdAt: new Date(),
    });

    const result = await useCase.execute({
      email: 'nuevo@test.com',
      password: 'SecurePass1!',
      firstName: 'Luis',
      lastName: 'Pérez',
    });

    expect(result.id).toBe('new-uuid');
    expect(result.emailVerified).toBe(false);
    expect(mockHasher.hash).toHaveBeenCalledWith('SecurePass1!');
    expect(mockUserRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'nuevo@test.com',
        emailVerified: false,
      }),
    );
  });

  it('lanza EmailAlreadyExistsError si el email ya está registrado', async () => {
    vi.mocked(mockUserRepo.existsByEmail).mockResolvedValue(true);

    await expect(
      useCase.execute({
        email: 'existente@test.com',
        password: 'SecurePass1!',
        firstName: 'Ana',
        lastName: 'García',
      }),
    ).rejects.toThrow(EmailAlreadyExistsError);

    expect(mockUserRepo.create).not.toHaveBeenCalled();
  });

  it('no guarda la contraseña en texto plano', async () => {
    vi.mocked(mockUserRepo.existsByEmail).mockResolvedValue(false);
    vi.mocked(mockHasher.hash).mockResolvedValue('$2b$12$hashed_value');
    vi.mocked(mockUserRepo.create).mockResolvedValue({
      id: 'uuid',
      email: 'test@test.com',
      passwordHash: '$2b$12$hashed_value',
      firstName: 'A',
      lastName: 'B',
      emailVerified: false,
      isPlatformAdmin: false,
      createdAt: new Date(),
    });

    await useCase.execute({
      email: 'test@test.com',
      password: 'PlainPassword1!',
      firstName: 'A',
      lastName: 'B',
    });

    const createCall = vi.mocked(mockUserRepo.create).mock.calls[0][0];
    expect(createCall.passwordHash).not.toBe('PlainPassword1!');
    expect(createCall.passwordHash).toBe('$2b$12$hashed_value');
  });
});
