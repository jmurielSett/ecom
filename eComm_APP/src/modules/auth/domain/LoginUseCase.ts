import {
    EmailNotVerifiedError,
    InvalidCredentialsError,
} from '../../../shared/errors';
import type { IUserRepository, UserRecord } from './IUserRepository';

export interface IHasherCompare {
  compare(plaintext: string, hash: string): Promise<boolean>;
}

export interface LoginInput {
  email: string;
  password: string;
}

export class LoginUseCase {
  constructor(
    private readonly userRepo: IUserRepository,
    private readonly hasher: IHasherCompare,
  ) {}

  async execute(input: LoginInput): Promise<UserRecord> {
    const user = await this.userRepo.findByEmail(input.email);

    // Siempre comparar aunque no exista el usuario (prevenir timing attack)
    const dummyHash = '$2b$12$dummyhashfortimingnnnnnnnnnnnnnnnnnnnnnnn';
    const passwordMatch = await this.hasher.compare(
      input.password,
      user?.passwordHash ?? dummyHash,
    );

    if (!user || !passwordMatch) {
      throw new InvalidCredentialsError();
    }

    if (!user.emailVerified) {
      throw new EmailNotVerifiedError();
    }

    return user;
  }
}
