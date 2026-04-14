import { describe, expect, it, vi } from 'vitest';
import {
    AddToCartUseCase,
    CartItemNotFoundError,
    ClearCartUseCase,
    GetCartUseCase,
    RemoveFromCartUseCase,
    UpdateCartItemUseCase,
    VariantNotAvailableError,
} from '../../../../src/modules/cart/domain/CartUseCases';
import type { CartRecord, ICartRepository, VariantInfo } from '../../../../src/modules/cart/domain/ICartRepository';
import { InsufficientStockError } from '../../../../src/shared/errors';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const STORE_ID = 'store-id';
const USER_ID = 'user-id';
const VARIANT_ID = 'variant-id';

const activeVariant: VariantInfo = {
  id: VARIANT_ID,
  productId: 'prod-id',
  productName: 'Jamón Ibérico',
  productSlug: 'jamon-iberico',
  variantName: '7kg entero',
  price: 120,
  stock: 10,
  isActive: true,
  imageUrl: null,
};

const emptyCart: CartRecord = {
  id: 'cart-id',
  storeId: STORE_ID,
  userId: USER_ID,
  sessionKey: null,
  items: [],
  subtotal: 0,
  updatedAt: new Date(),
};

const cartWithItem: CartRecord = {
  ...emptyCart,
  items: [{
    id: 'item-id',
    cartId: 'cart-id',
    productVariantId: VARIANT_ID,
    quantity: 2,
    unitPrice: 120,
    productName: 'Jamón Ibérico',
    variantName: '7kg entero',
    productSlug: 'jamon-iberico',
    imageUrl: null,
  }],
  subtotal: 240,
};

// ─── Helper ───────────────────────────────────────────────────────────────────

function makeRepo(opts: {
  cart?: CartRecord;
  variant?: VariantInfo | null;
} = {}): ICartRepository {
  const cart = opts.cart ?? emptyCart;
  return {
    getOrCreate: vi.fn(async () => cart),
    getById: vi.fn(async () => cart),
    addOrUpdateItem: vi.fn(async () => cartWithItem),
    updateItemQuantity: vi.fn(async (_cartId, _varId, qty) => ({
      ...cartWithItem,
      items: [{ ...cartWithItem.items[0], quantity: qty }],
    })),
    removeItem: vi.fn(async () => emptyCart),
    clear: vi.fn(async () => {}),
    findVariant: vi.fn(async (): Promise<VariantInfo | null> => 'variant' in opts ? opts.variant ?? null : activeVariant),
    mergeGuestCart: vi.fn(async () => {}),
  };
}

// ─── GetCartUseCase ───────────────────────────────────────────────────────────

describe('GetCartUseCase', () => {
  it('devuelve el carrito de la tienda actual', async () => {
    const repo = makeRepo();
    const useCase = new GetCartUseCase(repo);

    const cart = await useCase.execute(STORE_ID, USER_ID, null);

    expect(cart.storeId).toBe(STORE_ID);
    expect(repo.getOrCreate).toHaveBeenCalledWith(STORE_ID, USER_ID, null);
  });

  it('crea carrito de invitado con sessionKey', async () => {
    const repo = makeRepo({ cart: { ...emptyCart, userId: null, sessionKey: 'sess-abc' } });
    const useCase = new GetCartUseCase(repo);

    const cart = await useCase.execute(STORE_ID, null, 'sess-abc');

    expect(repo.getOrCreate).toHaveBeenCalledWith(STORE_ID, null, 'sess-abc');
    expect(cart.userId).toBeNull();
  });
});

// ─── AddToCartUseCase ─────────────────────────────────────────────────────────

describe('AddToCartUseCase', () => {
  it('añade un item al carrito', async () => {
    const repo = makeRepo();
    const useCase = new AddToCartUseCase(repo);

    const cart = await useCase.execute(STORE_ID, USER_ID, null, VARIANT_ID, 2);

    expect(repo.addOrUpdateItem).toHaveBeenCalledOnce();
    expect(cart.items[0].quantity).toBe(2);
  });

  it('el precio se toma del servidor, nunca del cliente', async () => {
    const repo = makeRepo();
    const useCase = new AddToCartUseCase(repo);

    await useCase.execute(STORE_ID, USER_ID, null, VARIANT_ID, 1);

    expect(repo.addOrUpdateItem).toHaveBeenCalledWith(
      'cart-id',
      expect.objectContaining({ unitPrice: 120 }), // precio del servidor
    );
  });

  it('variante inactiva lanza VariantNotAvailableError', async () => {
    const repo = makeRepo({ variant: { ...activeVariant, isActive: false } });
    const useCase = new AddToCartUseCase(repo);

    await expect(
      useCase.execute(STORE_ID, USER_ID, null, VARIANT_ID, 1),
    ).rejects.toThrow(VariantNotAvailableError);
  });

  it('variante de otra tienda no encontrada → VariantNotAvailableError', async () => {
    // findVariant devuelve null cuando storeId no coincide (seguridad cross-store)
    const repo = makeRepo({ variant: null });
    const useCase = new AddToCartUseCase(repo);

    await expect(
      useCase.execute(STORE_ID, USER_ID, null, 'variant-otra-tienda', 1),
    ).rejects.toThrow(VariantNotAvailableError);
  });

  it('stock insuficiente lanza InsufficientStockError', async () => {
    const repo = makeRepo({ variant: { ...activeVariant, stock: 1 } });
    const useCase = new AddToCartUseCase(repo);

    await expect(
      useCase.execute(STORE_ID, USER_ID, null, VARIANT_ID, 5),
    ).rejects.toThrow(InsufficientStockError);
  });

  it('cantidad 0 lanza RangeError', async () => {
    const repo = makeRepo();
    const useCase = new AddToCartUseCase(repo);

    await expect(
      useCase.execute(STORE_ID, USER_ID, null, VARIANT_ID, 0),
    ).rejects.toThrow(RangeError);
  });

  it('cantidad > 99 lanza RangeError (límite de seguridad)', async () => {
    const repo = makeRepo();
    const useCase = new AddToCartUseCase(repo);

    await expect(
      useCase.execute(STORE_ID, USER_ID, null, VARIANT_ID, 100),
    ).rejects.toThrow(RangeError);
  });
});

// ─── UpdateCartItemUseCase ────────────────────────────────────────────────────

describe('UpdateCartItemUseCase', () => {
  it('actualiza la cantidad de un item', async () => {
    const repo = makeRepo({ cart: cartWithItem });
    const useCase = new UpdateCartItemUseCase(repo);

    const updated = await useCase.execute(STORE_ID, USER_ID, null, VARIANT_ID, 3);

    expect(updated.items[0].quantity).toBe(3);
  });

  it('item no existente en el carrito lanza CartItemNotFoundError', async () => {
    const repo = makeRepo({ cart: emptyCart });
    const useCase = new UpdateCartItemUseCase(repo);

    await expect(
      useCase.execute(STORE_ID, USER_ID, null, VARIANT_ID, 1),
    ).rejects.toThrow(CartItemNotFoundError);
  });

  it('stock insuficiente al actualizar lanza InsufficientStockError', async () => {
    const repo = makeRepo({ cart: cartWithItem, variant: { ...activeVariant, stock: 2 } });
    const useCase = new UpdateCartItemUseCase(repo);

    await expect(
      useCase.execute(STORE_ID, USER_ID, null, VARIANT_ID, 5),
    ).rejects.toThrow(InsufficientStockError);
  });
});

// ─── RemoveFromCartUseCase ────────────────────────────────────────────────────

describe('RemoveFromCartUseCase', () => {
  it('elimina un item del carrito', async () => {
    const repo = makeRepo({ cart: cartWithItem });
    const useCase = new RemoveFromCartUseCase(repo);

    const result = await useCase.execute(STORE_ID, USER_ID, null, VARIANT_ID);

    expect(result.items).toHaveLength(0);
    expect(repo.removeItem).toHaveBeenCalledWith('cart-id', VARIANT_ID);
  });
});

// ─── ClearCartUseCase ─────────────────────────────────────────────────────────

describe('ClearCartUseCase', () => {
  it('vacía el carrito', async () => {
    const repo = makeRepo({ cart: cartWithItem });
    const useCase = new ClearCartUseCase(repo);

    await useCase.execute(STORE_ID, USER_ID, null);

    expect(repo.clear).toHaveBeenCalledWith('cart-id');
  });
});
