import { ForbiddenError } from '../../../shared/errors.js';
import type {
    CreateStoreInput,
    IPlatformRepository,
    IPlatformUserRepository,
    PlatformMetrics,
    PlatformRecord,
    PlatformStoreRecord,
    StoreListFilters,
    StorePage,
    StoreStatus,
    UpdatePlatformInput,
} from './IPlatformRepository.js';

// ─── Guard helper ─────────────────────────────────────────────────────────────

async function requirePlatformAdmin(
  userId: string,
  userRepo: IPlatformUserRepository,
): Promise<void> {
  const isAdmin = await userRepo.isPlatformAdmin(userId);
  if (!isAdmin) throw new ForbiddenError();
}

// ─── Use Cases ────────────────────────────────────────────────────────────────

export class GetPlatformUseCase {
  constructor(
    private readonly platformRepo: IPlatformRepository,
    private readonly userRepo: IPlatformUserRepository,
  ) {}

  async execute(actorId: string): Promise<PlatformRecord | null> {
    await requirePlatformAdmin(actorId, this.userRepo);
    return this.platformRepo.find();
  }
}

export class UpdatePlatformUseCase {
  constructor(
    private readonly platformRepo: IPlatformRepository,
    private readonly userRepo: IPlatformUserRepository,
  ) {}

  async execute(actorId: string, input: UpdatePlatformInput): Promise<PlatformRecord> {
    await requirePlatformAdmin(actorId, this.userRepo);
    return this.platformRepo.update(input);
  }
}

export class ListStoresUseCase {
  constructor(
    private readonly platformRepo: IPlatformRepository,
    private readonly userRepo: IPlatformUserRepository,
  ) {}

  async execute(actorId: string, filters: StoreListFilters): Promise<StorePage> {
    await requirePlatformAdmin(actorId, this.userRepo);
    return this.platformRepo.listStores({
      ...filters,
      limit: Math.min(filters.limit ?? 20, 100),
    });
  }
}

export class CreateStoreUseCase {
  constructor(
    private readonly platformRepo: IPlatformRepository,
    private readonly userRepo: IPlatformUserRepository,
  ) {}

  async execute(actorId: string, input: CreateStoreInput): Promise<PlatformStoreRecord> {
    await requirePlatformAdmin(actorId, this.userRepo);
    return this.platformRepo.createStore(input);
  }
}

export class UpdateStoreStatusUseCase {
  constructor(
    private readonly platformRepo: IPlatformRepository,
    private readonly userRepo: IPlatformUserRepository,
  ) {}

  async execute(
    actorId: string,
    storeId: string,
    status: StoreStatus,
  ): Promise<PlatformStoreRecord> {
    await requirePlatformAdmin(actorId, this.userRepo);
    return this.platformRepo.updateStoreStatus(storeId, status);
  }
}

export class GetMetricsUseCase {
  constructor(
    private readonly platformRepo: IPlatformRepository,
    private readonly userRepo: IPlatformUserRepository,
  ) {}

  async execute(actorId: string): Promise<PlatformMetrics> {
    await requirePlatformAdmin(actorId, this.userRepo);
    return this.platformRepo.getMetrics();
  }
}
