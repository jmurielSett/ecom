export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  firstName: string | null;
  lastName: string | null;
  emailVerified: boolean;
  isPlatformAdmin: boolean;
  createdAt: Date;
}

export interface CreateUserInput {
  email: string;
  passwordHash: string;
  firstName: string | null;
  lastName: string | null;
  emailVerified: boolean;
  isPlatformAdmin: boolean;
}

export interface IUserRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  create(input: CreateUserInput): Promise<UserRecord>;
  existsByEmail(email: string): Promise<boolean>;
  updateEmailVerified(userId: string, verified: boolean): Promise<void>;
}
