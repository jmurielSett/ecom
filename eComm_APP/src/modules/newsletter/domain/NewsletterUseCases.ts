import { ForbiddenError } from '../../../shared/errors.js';
import type { IUserStoreRoleRepository } from '../../stores/domain/IStoreRepository.js';
import type {
    INewsletterRepository,
    SubscribeInput,
    SubscriberFilters,
    SubscriberPage,
    SubscriberRecord,
} from './INewsletterRepository.js';

export class AlreadySubscribedError extends Error {
  constructor() { super('Este email ya está suscrito'); this.name = 'AlreadySubscribedError'; }
}

export class SubscriberNotFoundError extends Error {
  constructor() { super('Suscriptor no encontrado'); this.name = 'SubscriberNotFoundError'; }
}

const MANAGE_ROLES = ['OWNER', 'STAFF'] as const;

// ─── Use Cases ────────────────────────────────────────────────────────────────

export class SubscribeUseCase {
  constructor(private readonly repo: INewsletterRepository) {}

  async execute(input: SubscribeInput): Promise<SubscriberRecord> {
    const existing = await this.repo.findByEmail(input.storeId, input.email);

    if (existing) {
      if (existing.isActive) throw new AlreadySubscribedError();
      // Reactivar suscripción anterior
      return this.repo.reactivate(input.storeId, input.email);
    }

    return this.repo.subscribe(input);
  }
}

export class UnsubscribeUseCase {
  constructor(private readonly repo: INewsletterRepository) {}

  async execute(storeId: string, email: string): Promise<void> {
    const existing = await this.repo.findByEmail(storeId, email);
    if (!existing || !existing.isActive) throw new SubscriberNotFoundError();
    return this.repo.unsubscribe(storeId, email);
  }
}

export class ListSubscribersUseCase {
  constructor(
    private readonly repo: INewsletterRepository,
    private readonly roleRepo: IUserStoreRoleRepository,
  ) {}

  async execute(actorId: string, storeId: string, filters: SubscriberFilters): Promise<SubscriberPage> {
    const role = await this.roleRepo.getRole(actorId, storeId);
    if (!role || !MANAGE_ROLES.includes(role as typeof MANAGE_ROLES[number])) {
      throw new ForbiddenError();
    }
    return this.repo.listByStore(storeId, {
      ...filters,
      limit: Math.min(filters.limit ?? 20, 100),
    });
  }
}
