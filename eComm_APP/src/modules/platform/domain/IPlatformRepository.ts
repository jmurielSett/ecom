// ─── Platform ─────────────────────────────────────────────────────────────────

export interface PlatformRecord {
  id: string;
  name: string;
  stripePlatformAccountId: string | null;
  defaultCommissionPct: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpdatePlatformInput {
  name?: string;
  stripePlatformAccountId?: string | null;
  defaultCommissionPct?: number;
}

// ─── Stores (admin view) ──────────────────────────────────────────────────────

export type StorePlan   = 'FREE' | 'PRO' | 'ENTERPRISE';
export type StoreStatus = 'ACTIVE' | 'SUSPENDED' | 'DELETED';

export interface PlatformStoreRecord {
  id: string;
  platformId: string;
  slug: string;
  name: string;
  plan: StorePlan;
  status: StoreStatus;
  currency: string;
  locale: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateStoreInput {
  platformId: string;
  slug: string;
  name: string;
  plan?: StorePlan;
  currency?: string;
  locale?: string;
  ownerEmail: string;
  ownerFirstName: string;
  ownerLastName: string;
  ownerPasswordHash: string;
}

export interface StoreListFilters {
  status?: StoreStatus;
  plan?: StorePlan;
  search?: string;
  page?: number;
  limit?: number;
}

export interface StorePage {
  items: PlatformStoreRecord[];
  total: number;
  page: number;
  limit: number;
}

// ─── Metrics ──────────────────────────────────────────────────────────────────

export interface PlatformMetrics {
  totalStores: number;
  activeStores: number;
  suspendedStores: number;
  totalUsers: number;
  totalOrders: number;
  totalRevenue: number;
}

// ─── Repository ───────────────────────────────────────────────────────────────

export interface IPlatformRepository {
  /** Devuelve la plataforma (registro único) */
  find(): Promise<PlatformRecord | null>;
  /** Actualiza la configuración global de la plataforma */
  update(input: UpdatePlatformInput): Promise<PlatformRecord>;
  /** Lista tiendas con filtros y paginación */
  listStores(filters: StoreListFilters): Promise<StorePage>;
  /** Crea una tienda nueva junto con su usuario OWNER */
  createStore(input: CreateStoreInput): Promise<PlatformStoreRecord>;
  /** Cambia el status de una tienda (ACTIVE | SUSPENDED | DELETED) */
  updateStoreStatus(storeId: string, status: StoreStatus): Promise<PlatformStoreRecord>;
  /** Métricas globales de la plataforma */
  getMetrics(): Promise<PlatformMetrics>;
}

/** Repositorio de usuarios necesario para verificar is_platform_admin */
export interface IPlatformUserRepository {
  isPlatformAdmin(userId: string): Promise<boolean>;
}
