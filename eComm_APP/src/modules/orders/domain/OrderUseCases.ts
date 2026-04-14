import { ForbiddenError, InsufficientStockError, InvalidOrderTransitionError, OrderNotFoundError } from '../../../shared/errors';
import type { ICartRepository } from '../../cart/domain/ICartRepository';
import type { IUserStoreRoleRepository } from '../../stores/domain/IStoreRepository';
import type { IOrderRepository, OrderFilters, OrderPage, OrderRecord, OrderStatus, ShippingAddress } from './IOrderRepository';

// ─── Máquina de estados ────────────────────────────────────────────────────────
// Transiciones válidas explícitas — cualquier otra combinación es rechazada.

const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING_PAYMENT: ['CONFIRMED', 'PAYMENT_FAILED', 'CANCELLED'],
  PAYMENT_FAILED:  ['PENDING_PAYMENT', 'CANCELLED'],
  CONFIRMED:       ['PROCESSING', 'CANCELLED'],
  PROCESSING:      ['SHIPPED', 'CANCELLED'],
  SHIPPED:         ['DELIVERED'],
  DELIVERED:       ['REFUNDED'],
  CANCELLED:       [],
  REFUNDED:        [],
};

const MANAGE_ROLES = ['OWNER', 'STAFF'] as const;

export class CreateOrderFromCartUseCase {
  constructor(
    private readonly orderRepo: IOrderRepository,
    private readonly cartRepo: ICartRepository,
  ) {}

  async execute(
    storeId: string,
    userId: string,
    sessionKey: string | null,
    shippingAddress: ShippingAddress,
    currency: string,
    notes?: string,
  ): Promise<OrderRecord> {
    const cart = await this.cartRepo.getOrCreate(storeId, userId, sessionKey);

    if (cart.items.length === 0) {
      throw new Error('El carrito está vacío');
    }

    // Verificar stock para cada item antes de crear el pedido
    for (const item of cart.items) {
      const variant = await this.cartRepo.findVariant(item.productVariantId, storeId);
      if (!variant || !variant.isActive) {
        throw new Error(`La variante "${item.variantName}" ya no está disponible`);
      }
      if (variant.stock < item.quantity) {
        throw new InsufficientStockError(variant.stock, item.quantity);
      }
    }

    const subtotal = cart.items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
    const total = subtotal; // shipping y tax se calculan en el checkout completo

    const order = await this.orderRepo.create({
      storeId,
      userId,
      shippingAddress,
      currency,
      notes,
      items: cart.items.map((i) => ({
        productVariantId: i.productVariantId,
        productName: i.productName,
        variantName: i.variantName,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
      })),
    });

    await this.cartRepo.clear(cart.id);

    return order;
  }
}

export class GetOrderUseCase {
  constructor(private readonly orderRepo: IOrderRepository) {}

  /** Usuario normal: solo puede ver sus propios pedidos */
  async executeForUser(storeId: string, orderId: string, userId: string): Promise<OrderRecord> {
    const order = await this.orderRepo.findByIdForUser(orderId, storeId, userId);
    if (!order) throw new OrderNotFoundError();
    return order;
  }

  /** OWNER/STAFF: puede ver cualquier pedido de su tienda */
  async executeForStaff(
    storeId: string,
    orderId: string,
    actorId: string,
    roleRepo: IUserStoreRoleRepository,
  ): Promise<OrderRecord> {
    const role = await roleRepo.getRole(actorId, storeId);
    if (!role || !MANAGE_ROLES.includes(role as typeof MANAGE_ROLES[number])) {
      throw new ForbiddenError();
    }
    const order = await this.orderRepo.findById(orderId, storeId);
    if (!order) throw new OrderNotFoundError();
    return order;
  }
}

export class ListMyOrdersUseCase {
  constructor(private readonly orderRepo: IOrderRepository) {}

  async execute(storeId: string, userId: string, filters: OrderFilters): Promise<OrderPage> {
    return this.orderRepo.listByUser(storeId, userId, {
      ...filters,
      limit: Math.min(filters.limit ?? 20, 50),
    });
  }
}

export class ListStoreOrdersUseCase {
  constructor(
    private readonly orderRepo: IOrderRepository,
    private readonly roleRepo: IUserStoreRoleRepository,
  ) {}

  async execute(actorId: string, storeId: string, filters: OrderFilters): Promise<OrderPage> {
    const role = await this.roleRepo.getRole(actorId, storeId);
    if (!role || !MANAGE_ROLES.includes(role as typeof MANAGE_ROLES[number])) {
      throw new ForbiddenError();
    }
    return this.orderRepo.listByStore(storeId, {
      ...filters,
      limit: Math.min(filters.limit ?? 20, 100),
    });
  }
}

export class UpdateOrderStatusUseCase {
  constructor(
    private readonly orderRepo: IOrderRepository,
    private readonly roleRepo: IUserStoreRoleRepository,
  ) {}

  async execute(
    actorId: string,
    storeId: string,
    orderId: string,
    newStatus: OrderStatus,
    reason?: string,
  ): Promise<OrderRecord> {
    const role = await this.roleRepo.getRole(actorId, storeId);
    if (!role || !MANAGE_ROLES.includes(role as typeof MANAGE_ROLES[number])) {
      throw new ForbiddenError();
    }

    const order = await this.orderRepo.findById(orderId, storeId);
    if (!order) throw new OrderNotFoundError();

    const allowed = VALID_TRANSITIONS[order.status];
    if (!allowed.includes(newStatus)) {
      throw new InvalidOrderTransitionError(order.status, newStatus);
    }

    return this.orderRepo.updateStatus(orderId, storeId, newStatus, reason);
  }
}
