import { describe, expect, it, vi } from 'vitest';
import type { IOrderRepository, OrderRecord, OrderStatus } from '../../../../src/modules/orders/domain/IOrderRepository';
import {
    GetOrderUseCase,
    ListMyOrdersUseCase,
    ListStoreOrdersUseCase,
    UpdateOrderStatusUseCase,
} from '../../../../src/modules/orders/domain/OrderUseCases';
import type { IUserStoreRoleRepository } from '../../../../src/modules/stores/domain/IStoreRepository';
import {
    ForbiddenError,
    InvalidOrderTransitionError,
    OrderNotFoundError,
} from '../../../../src/shared/errors';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const STORE_ID = 'store-id';
const STORE_B_ID = 'store-b-id';
const USER_ID = 'user-id';
const OTHER_USER_ID = 'other-user-id';

function makeOrder(overrides: Partial<OrderRecord> = {}): OrderRecord {
  return {
    id: 'order-1',
    storeId: STORE_ID,
    userId: USER_ID,
    orderNumber: 'ORD-0001',
    status: 'CONFIRMED',
    subtotal: 120,
    shippingAmount: 5,
    taxAmount: 0,
    discountAmount: 0,
    total: 125,
    currency: 'EUR',
    shippingAddress: null,
    stripePaymentIntentId: null,
    notes: null,
    cancelledAt: null,
    cancelledReason: null,
    items: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeOrderRepo(order: OrderRecord | null = makeOrder()): IOrderRepository {
  return {
    create: vi.fn(async () => makeOrder()),
    findById: vi.fn(async (_id, storeId) =>
      order && storeId === STORE_ID ? order : null,
    ),
    findByIdForUser: vi.fn(async (_id, storeId, userId) =>
      order && storeId === STORE_ID && userId === USER_ID ? order : null,
    ),
    findByPaymentIntentId: vi.fn(async () => order),
    listByUser: vi.fn(async () => ({ items: [makeOrder()], total: 1, page: 1, limit: 20 })),
    listByStore: vi.fn(async () => ({ items: [makeOrder()], total: 1, page: 1, limit: 20 })),
    updateStatus: vi.fn(async (_id, _storeId, status) => makeOrder({ status })),
    linkPaymentIntent: vi.fn(async () => {}),
    generateOrderNumber: vi.fn(async () => 'ORD-0002'),
  };
}

function makeRoleRepo(role: string | null, forStoreId = STORE_ID): IUserStoreRoleRepository {
  return {
    getRole: vi.fn(async (_userId, storeId) =>
      storeId === forStoreId ? role : null,
    ) as IUserStoreRoleRepository['getRole'],
    assignRole: vi.fn(async () => {}),
  };
}

// ─── GetOrderUseCase ──────────────────────────────────────────────────────────

describe('GetOrderUseCase — seguridad de acceso', () => {
  it('usuario puede ver su propio pedido', async () => {
    const orderRepo = makeOrderRepo();
    const useCase = new GetOrderUseCase(orderRepo);

    const order = await useCase.executeForUser(STORE_ID, 'order-1', USER_ID);

    expect(order.id).toBe('order-1');
  });

  it('IDOR: usuario NO puede ver el pedido de otro usuario', async () => {
    const orderRepo = makeOrderRepo(); // findByIdForUser devuelve null para OTHER_USER_ID
    const useCase = new GetOrderUseCase(orderRepo);

    await expect(
      useCase.executeForUser(STORE_ID, 'order-1', OTHER_USER_ID),
    ).rejects.toThrow(OrderNotFoundError);
  });

  it('IDOR: pedido de otra tienda no encontrado aunque se conozca el UUID', async () => {
    const orderRepo = makeOrderRepo(); // findById devuelve null para STORE_B_ID
    const roleRepo = makeRoleRepo('OWNER', STORE_B_ID);
    const useCase = new GetOrderUseCase(orderRepo);

    await expect(
      useCase.executeForStaff(STORE_B_ID, 'order-1', 'owner-b', roleRepo),
    ).rejects.toThrow(OrderNotFoundError);
  });

  it('OWNER de la tienda puede ver cualquier pedido de su tienda', async () => {
    const orderRepo = makeOrderRepo();
    const roleRepo = makeRoleRepo('OWNER');
    const useCase = new GetOrderUseCase(orderRepo);

    const order = await useCase.executeForStaff(STORE_ID, 'order-1', 'owner-id', roleRepo);

    expect(order.userId).toBe(USER_ID); // devuelve el pedido aunque sea de otro usuario
  });

  it('CUSTOMER no puede usar executeForStaff', async () => {
    const orderRepo = makeOrderRepo();
    const roleRepo = makeRoleRepo('CUSTOMER');
    const useCase = new GetOrderUseCase(orderRepo);

    await expect(
      useCase.executeForStaff(STORE_ID, 'order-1', 'customer-id', roleRepo),
    ).rejects.toThrow(ForbiddenError);
  });
});

// ─── ListMyOrdersUseCase ──────────────────────────────────────────────────────

describe('ListMyOrdersUseCase', () => {
  it('lista los pedidos del usuario autenticado', async () => {
    const orderRepo = makeOrderRepo();
    const useCase = new ListMyOrdersUseCase(orderRepo);

    const page = await useCase.execute(STORE_ID, USER_ID, {});

    expect(orderRepo.listByUser).toHaveBeenCalledWith(STORE_ID, USER_ID, expect.any(Object));
    expect(page.items).toHaveLength(1);
  });

  it('limite máximo de 50 elementos por página', async () => {
    const orderRepo = makeOrderRepo();
    const useCase = new ListMyOrdersUseCase(orderRepo);

    await useCase.execute(STORE_ID, USER_ID, { limit: 999 });

    expect(orderRepo.listByUser).toHaveBeenCalledWith(
      STORE_ID, USER_ID, expect.objectContaining({ limit: 50 }),
    );
  });
});

// ─── ListStoreOrdersUseCase ───────────────────────────────────────────────────

describe('ListStoreOrdersUseCase', () => {
  it('OWNER puede listar todos los pedidos de su tienda', async () => {
    const orderRepo = makeOrderRepo();
    const roleRepo = makeRoleRepo('OWNER');
    const useCase = new ListStoreOrdersUseCase(orderRepo, roleRepo);

    const page = await useCase.execute('owner-id', STORE_ID, {});

    expect(orderRepo.listByStore).toHaveBeenCalledWith(STORE_ID, expect.any(Object));
    expect(page.items).toHaveLength(1);
  });

  it('CUSTOMER no puede listar pedidos de la tienda', async () => {
    const orderRepo = makeOrderRepo();
    const roleRepo = makeRoleRepo('CUSTOMER');
    const useCase = new ListStoreOrdersUseCase(orderRepo, roleRepo);

    await expect(
      useCase.execute('customer-id', STORE_ID, {}),
    ).rejects.toThrow(ForbiddenError);
  });

  it('IDOR: OWNER de tienda B no puede listar pedidos de tienda A', async () => {
    const orderRepo = makeOrderRepo();
    const roleRepo = makeRoleRepo('OWNER', STORE_B_ID);
    const useCase = new ListStoreOrdersUseCase(orderRepo, roleRepo);

    await expect(
      useCase.execute('owner-b', STORE_ID, {}),
    ).rejects.toThrow(ForbiddenError);
  });
});

// ─── UpdateOrderStatusUseCase — máquina de estados ────────────────────────────

describe('UpdateOrderStatusUseCase — transiciones de estado', () => {
  const TRANSITIONS: Array<[OrderStatus, OrderStatus, boolean]> = [
    // Válidas
    ['PENDING_PAYMENT', 'CONFIRMED',      true],
    ['PENDING_PAYMENT', 'PAYMENT_FAILED', true],
    ['PENDING_PAYMENT', 'CANCELLED',      true],
    ['CONFIRMED',       'PROCESSING',     true],
    ['CONFIRMED',       'CANCELLED',      true],
    ['PROCESSING',      'SHIPPED',        true],
    ['SHIPPED',         'DELIVERED',      true],
    ['DELIVERED',       'REFUNDED',       true],
    // Inválidas
    ['DELIVERED',       'PENDING_PAYMENT', false],
    ['SHIPPED',         'CONFIRMED',       false],
    ['CANCELLED',       'CONFIRMED',       false],
    ['REFUNDED',        'CONFIRMED',       false],
    ['DELIVERED',       'CANCELLED',       false],
  ];

  for (const [from, to, valid] of TRANSITIONS) {
    it(`${from} → ${to} es ${valid ? 'válida' : 'inválida'}`, async () => {
      const orderRepo = makeOrderRepo(makeOrder({ status: from }));
      const roleRepo = makeRoleRepo('OWNER');
      const useCase = new UpdateOrderStatusUseCase(orderRepo, roleRepo);

      if (valid) {
        await expect(
          useCase.execute('owner-id', STORE_ID, 'order-1', to),
        ).resolves.toBeDefined();
      } else {
        await expect(
          useCase.execute('owner-id', STORE_ID, 'order-1', to),
        ).rejects.toThrow(InvalidOrderTransitionError);
      }
    });
  }

  it('CUSTOMER no puede cambiar estado de un pedido', async () => {
    const orderRepo = makeOrderRepo();
    const roleRepo = makeRoleRepo('CUSTOMER');
    const useCase = new UpdateOrderStatusUseCase(orderRepo, roleRepo);

    await expect(
      useCase.execute('customer-id', STORE_ID, 'order-1', 'CANCELLED'),
    ).rejects.toThrow(ForbiddenError);
  });

  it('pedido de otra tienda → OrderNotFoundError', async () => {
    const orderRepo = makeOrderRepo(); // findById devuelve null para STORE_B_ID
    const roleRepo = makeRoleRepo('OWNER', STORE_B_ID);
    const useCase = new UpdateOrderStatusUseCase(orderRepo, roleRepo);

    await expect(
      useCase.execute('owner-b', STORE_B_ID, 'order-1', 'CANCELLED'),
    ).rejects.toThrow(OrderNotFoundError);
  });
});
