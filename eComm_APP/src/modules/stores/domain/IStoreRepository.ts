export type StoreRole = 'OWNER' | 'STAFF' | 'CUSTOMER';

export interface StoreRecord {
  id: string;
  platformId: string;
  slug: string;
  name: string;
  description: string | null;
  logoUrl: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  currency: string;
  locale: string;
  customDomain: string | null;
  plan: 'FREE' | 'PRO' | 'ENTERPRISE';
  status: 'ACTIVE' | 'SUSPENDED' | 'DELETED';
  createdAt: Date;
  updatedAt: Date;
}

export interface UpdateStoreInput {
  name?: string;
  description?: string | null;
  logoUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  currency?: string;
  locale?: string;
  customDomain?: string | null;
}

export interface IStoreRepository {
  findById(storeId: string): Promise<StoreRecord | null>;
  findBySlug(slug: string): Promise<StoreRecord | null>;
  update(storeId: string, input: UpdateStoreInput): Promise<StoreRecord>;
}

export interface IUserStoreRoleRepository {
  getRole(userId: string, storeId: string): Promise<StoreRole | null>;
  assignRole(userId: string, storeId: string, role: StoreRole): Promise<void>;
}
