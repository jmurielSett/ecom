import { InsufficientStockError } from '../../../shared/errors';
import type { CartRecord, ICartRepository } from './ICartRepository';

export class CartItemNotFoundError extends Error {
  constructor() { super('Item no encontrado en el carrito'); this.name = 'CartItemNotFoundError'; }
}

export class VariantNotAvailableError extends Error {
  constructor() { super('Esta variante no está disponible'); this.name = 'VariantNotAvailableError'; }
}

export class EmptyCartError extends Error {
  constructor() { super('El carrito está vacío'); this.name = 'EmptyCartError'; }
}

/** Límite de seguridad: nunca más de 99 unidades de un mismo producto */
const MAX_QUANTITY = 99;

export class GetCartUseCase {
  constructor(private readonly cartRepo: ICartRepository) {}

  async execute(
    storeId: string,
    userId: string | null,
    sessionKey: string | null,
  ): Promise<CartRecord> {
    return this.cartRepo.getOrCreate(storeId, userId, sessionKey);
  }
}

export class AddToCartUseCase {
  constructor(private readonly cartRepo: ICartRepository) {}

  async execute(
    storeId: string,
    userId: string | null,
    sessionKey: string | null,
    variantId: string,
    quantity: number,
  ): Promise<CartRecord> {
    if (quantity < 1 || quantity > MAX_QUANTITY) {
      throw new RangeError(`La cantidad debe estar entre 1 y ${MAX_QUANTITY}`);
    }

    // La variante se busca siempre filtrada por storeId — previene acceso cross-store
    const variant = await this.cartRepo.findVariant(variantId, storeId);
    if (!variant || !variant.isActive) {
      throw new VariantNotAvailableError();
    }

    const cart = await this.cartRepo.getOrCreate(storeId, userId, sessionKey);

    // Calcular cantidad total (existente + nueva)
    const existing = cart.items.find((i) => i.productVariantId === variantId);
    const totalQty = (existing?.quantity ?? 0) + quantity;

    if (variant.stock < totalQty) {
      throw new InsufficientStockError(variant.stock, totalQty);
    }

    return this.cartRepo.addOrUpdateItem(cart.id, {
      productVariantId: variantId,
      quantity: totalQty,
      unitPrice: variant.price,
      productName: variant.productName,
      variantName: variant.variantName,
      productSlug: variant.productSlug,
      imageUrl: variant.imageUrl,
    });
  }
}

export class UpdateCartItemUseCase {
  constructor(private readonly cartRepo: ICartRepository) {}

  async execute(
    storeId: string,
    userId: string | null,
    sessionKey: string | null,
    variantId: string,
    quantity: number,
  ): Promise<CartRecord> {
    if (quantity < 1 || quantity > MAX_QUANTITY) {
      throw new RangeError(`La cantidad debe estar entre 1 y ${MAX_QUANTITY}`);
    }

    const cart = await this.cartRepo.getOrCreate(storeId, userId, sessionKey);
    const item = cart.items.find((i) => i.productVariantId === variantId);
    if (!item) throw new CartItemNotFoundError();

    const variant = await this.cartRepo.findVariant(variantId, storeId);
    if (!variant || !variant.isActive) throw new VariantNotAvailableError();
    if (variant.stock < quantity) throw new InsufficientStockError(variant.stock, quantity);

    return this.cartRepo.updateItemQuantity(cart.id, variantId, quantity);
  }
}

export class RemoveFromCartUseCase {
  constructor(private readonly cartRepo: ICartRepository) {}

  async execute(
    storeId: string,
    userId: string | null,
    sessionKey: string | null,
    variantId: string,
  ): Promise<CartRecord> {
    const cart = await this.cartRepo.getOrCreate(storeId, userId, sessionKey);
    return this.cartRepo.removeItem(cart.id, variantId);
  }
}

export class ClearCartUseCase {
  constructor(private readonly cartRepo: ICartRepository) {}

  async execute(
    storeId: string,
    userId: string | null,
    sessionKey: string | null,
  ): Promise<void> {
    const cart = await this.cartRepo.getOrCreate(storeId, userId, sessionKey);
    await this.cartRepo.clear(cart.id);
  }
}
