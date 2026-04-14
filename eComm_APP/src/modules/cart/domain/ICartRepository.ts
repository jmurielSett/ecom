export interface CartItemRecord {
  id: string;
  cartId: string;
  productVariantId: string;
  quantity: number;
  unitPrice: number;
  // Datos desnormalizados para mostrar al cliente sin joins extra
  productName: string;
  variantName: string;
  productSlug: string;
  imageUrl: string | null;
}

export interface CartRecord {
  id: string;
  storeId: string;
  userId: string | null;
  sessionKey: string | null;
  items: CartItemRecord[];
  subtotal: number;
  updatedAt: Date;
}

export interface AddToCartInput {
  storeId: string;
  userId: string | null;
  sessionKey: string | null;
  productVariantId: string;
  quantity: number;
}

export interface VariantInfo {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  variantName: string;
  price: number;
  stock: number;
  isActive: boolean;
  imageUrl: string | null;
}

export interface ICartRepository {
  /** Obtiene el carrito existente o crea uno nuevo */
  getOrCreate(storeId: string, userId: string | null, sessionKey: string | null): Promise<CartRecord>;
  getById(cartId: string, storeId: string): Promise<CartRecord | null>;
  addOrUpdateItem(cartId: string, input: Omit<AddToCartInput, 'storeId' | 'userId' | 'sessionKey'> & { unitPrice: number; productName: string; variantName: string; productSlug: string; imageUrl: string | null }): Promise<CartRecord>;
  updateItemQuantity(cartId: string, variantId: string, quantity: number): Promise<CartRecord>;
  removeItem(cartId: string, variantId: string): Promise<CartRecord>;
  clear(cartId: string): Promise<void>;
  findVariant(variantId: string, storeId: string): Promise<VariantInfo | null>;
  /** Transfiere el carrito de sesión al usuario tras login */
  mergeGuestCart(guestSessionKey: string, userId: string, storeId: string): Promise<void>;
}
