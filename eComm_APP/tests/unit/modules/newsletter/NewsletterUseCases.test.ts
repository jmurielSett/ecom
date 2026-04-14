import { describe, expect, it, vi } from 'vitest';
import type { INewsletterRepository, SubscriberPage, SubscriberRecord } from '../../../../src/modules/newsletter/domain/INewsletterRepository';
import {
    AlreadySubscribedError,
    ListSubscribersUseCase,
    SubscribeUseCase,
    SubscriberNotFoundError,
    UnsubscribeUseCase,
} from '../../../../src/modules/newsletter/domain/NewsletterUseCases';
import type { IUserStoreRoleRepository } from '../../../../src/modules/stores/domain/IStoreRepository';
import { ForbiddenError } from '../../../../src/shared/errors';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const STORE_ID = 'store-id';
const EMAIL    = 'cliente@example.com';

const activeSubscriber: SubscriberRecord = {
  id:              'sub-id',
  storeId:         STORE_ID,
  email:           EMAIL,
  firstName:       'Ana',
  isActive:        true,
  subscribedAt:    new Date(),
  unsubscribedAt:  null,
};

const inactiveSubscriber: SubscriberRecord = {
  ...activeSubscriber,
  isActive:       false,
  unsubscribedAt: new Date(),
};

const page: SubscriberPage = { items: [activeSubscriber], total: 1, page: 1, limit: 20 };

// ─── Mocks ────────────────────────────────────────────────────────────────────

function makeRepo(opts: { subscriber?: SubscriberRecord | null } = {}): INewsletterRepository {
  const subscriber = 'subscriber' in opts ? opts.subscriber : null;
  return {
    subscribe:    vi.fn(async () => activeSubscriber),
    unsubscribe:  vi.fn(async () => undefined),
    findByEmail:  vi.fn(async (): Promise<SubscriberRecord | null> => subscriber ?? null),
    listByStore:  vi.fn(async () => page),
    reactivate:   vi.fn(async () => activeSubscriber),
  };
}

function makeRoleRepo(role: 'OWNER' | 'STAFF' | 'CUSTOMER' | null): IUserStoreRoleRepository {
  return {
    getRole:    vi.fn(async () => role),
    assignRole: vi.fn(async () => undefined),
  };
}

// ─── SubscribeUseCase ─────────────────────────────────────────────────────────

describe('SubscribeUseCase', () => {
  it('crea una suscripción nueva cuando el email no existe', async () => {
    const repo    = makeRepo({ subscriber: null });
    const useCase = new SubscribeUseCase(repo);

    await useCase.execute({ storeId: STORE_ID, email: EMAIL, firstName: 'Ana' });

    expect(repo.subscribe).toHaveBeenCalledOnce();
    expect(repo.reactivate).not.toHaveBeenCalled();
  });

  it('reactiva una suscripción inactiva en lugar de crear una nueva', async () => {
    const repo    = makeRepo({ subscriber: inactiveSubscriber });
    const useCase = new SubscribeUseCase(repo);

    await useCase.execute({ storeId: STORE_ID, email: EMAIL });

    expect(repo.reactivate).toHaveBeenCalledWith(STORE_ID, EMAIL);
    expect(repo.subscribe).not.toHaveBeenCalled();
  });

  it('lanza AlreadySubscribedError si el email ya está activo', async () => {
    const repo    = makeRepo({ subscriber: activeSubscriber });
    const useCase = new SubscribeUseCase(repo);

    await expect(
      useCase.execute({ storeId: STORE_ID, email: EMAIL }),
    ).rejects.toBeInstanceOf(AlreadySubscribedError);
  });
});

// ─── UnsubscribeUseCase ───────────────────────────────────────────────────────

describe('UnsubscribeUseCase', () => {
  it('da de baja un suscriptor activo', async () => {
    const repo    = makeRepo({ subscriber: activeSubscriber });
    const useCase = new UnsubscribeUseCase(repo);

    await useCase.execute(STORE_ID, EMAIL);

    expect(repo.unsubscribe).toHaveBeenCalledWith(STORE_ID, EMAIL);
  });

  it('lanza SubscriberNotFoundError si el email no existe', async () => {
    const repo    = makeRepo({ subscriber: null });
    const useCase = new UnsubscribeUseCase(repo);

    await expect(useCase.execute(STORE_ID, EMAIL)).rejects.toBeInstanceOf(SubscriberNotFoundError);
  });

  it('lanza SubscriberNotFoundError si el suscriptor ya estaba inactivo', async () => {
    const repo    = makeRepo({ subscriber: inactiveSubscriber });
    const useCase = new UnsubscribeUseCase(repo);

    await expect(useCase.execute(STORE_ID, EMAIL)).rejects.toBeInstanceOf(SubscriberNotFoundError);
  });
});

// ─── ListSubscribersUseCase ───────────────────────────────────────────────────

describe('ListSubscribersUseCase', () => {
  it('OWNER puede listar los suscriptores', async () => {
    const repo     = makeRepo();
    const roleRepo = makeRoleRepo('OWNER');
    const useCase  = new ListSubscribersUseCase(repo, roleRepo);

    const result = await useCase.execute('owner-id', STORE_ID, {});

    expect(result.items).toHaveLength(1);
    expect(repo.listByStore).toHaveBeenCalledOnce();
  });

  it('STAFF puede listar los suscriptores', async () => {
    const repo     = makeRepo();
    const roleRepo = makeRoleRepo('STAFF');
    const useCase  = new ListSubscribersUseCase(repo, roleRepo);

    await useCase.execute('staff-id', STORE_ID, {});

    expect(repo.listByStore).toHaveBeenCalledOnce();
  });

  it('limita a 100 resultados máximo', async () => {
    const repo     = makeRepo();
    const roleRepo = makeRoleRepo('OWNER');
    const useCase  = new ListSubscribersUseCase(repo, roleRepo);

    await useCase.execute('owner-id', STORE_ID, { limit: 999 });

    expect(repo.listByStore).toHaveBeenCalledWith(STORE_ID, expect.objectContaining({ limit: 100 }));
  });

  it('CUSTOMER no puede listar suscriptores', async () => {
    const useCase = new ListSubscribersUseCase(makeRepo(), makeRoleRepo('CUSTOMER'));

    await expect(useCase.execute('user-id', STORE_ID, {})).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('sin rol no puede listar suscriptores', async () => {
    const useCase = new ListSubscribersUseCase(makeRepo(), makeRoleRepo(null));

    await expect(useCase.execute('user-id', STORE_ID, {})).rejects.toBeInstanceOf(ForbiddenError);
  });
});
