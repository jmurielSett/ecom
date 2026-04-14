import { EmailAlreadyExistsError } from '../../../shared/errors';
import type { CreateUserInput, IUserRepository, UserRecord } from './IUserRepository';

export interface IHasher {
  hash(plaintext: string): Promise<string>;
  compare(plaintext: string, hash: string): Promise<boolean>;
}

export interface RegisterInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

export class RegisterUseCase {
  constructor(
    private readonly userRepo: IUserRepository,
    private readonly hasher: IHasher,
  ) {}

  async execute(input: RegisterInput): Promise<UserRecord> {
    const alreadyExists = await this.userRepo.existsByEmail(input.email);
    if (alreadyExists) {
      throw new EmailAlreadyExistsError(input.email);
    }

    const passwordHash = await this.hasher.hash(input.password);

    const createInput: CreateUserInput = {
      email: input.email.toLowerCase().trim(),
      passwordHash,
      firstName: input.firstName,
      lastName: input.lastName,
      emailVerified: false,
      isPlatformAdmin: false,
    };

    return this.userRepo.create(createInput);
  }
}
