export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'PAYMENT_FAILED'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REFUNDED';

export interface ShippingAddress {
  firstName: string;
  lastName: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  province: string | null;
  postalCode: string;
  country: string;
  phone: string | null;
}

export interface OrderItemRecord {
  id: string;
  productVariantId: string | null;
  productName: string;
  variantName: string | null;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface OrderRecord {
  id: string;
  storeId: string;
  userId: string | null;
  orderNumber: string;
  status: OrderStatus;
  subtotal: number;
  shippingAmount: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
  currency: string;
  shippingAddress: ShippingAddress | null;
  stripePaymentIntentId: string | null;
  notes: string | null;
  cancelledAt: Date | null;
  cancelledReason: string | null;
  items: OrderItemRecord[];
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateOrderInput {
  storeId: string;
  userId: string | null;
  shippingAddress: ShippingAddress;
  currency: string;
  shippingAmount?: number;
  taxAmount?: number;
  discountAmount?: number;
  notes?: string;
  items: Array<{
    productVariantId: string;
    productName: string;
    variantName: string | null;
    quantity: number;
    unitPrice: number;
  }>;
}

export interface OrderFilters {
  status?: OrderStatus;
  page?: number;
  limit?: number;
}

export interface OrderPage {
  items: OrderRecord[];
  total: number;
  page: number;
  limit: number;
}

export interface IOrderRepository {
  create(input: CreateOrderInput): Promise<OrderRecord>;
  findById(id: string, storeId: string): Promise<OrderRecord | null>;
  findByIdForUser(id: string, storeId: string, userId: string): Promise<OrderRecord | null>;
  findByPaymentIntentId(paymentIntentId: string): Promise<OrderRecord | null>;
  listByUser(storeId: string, userId: string, filters: OrderFilters): Promise<OrderPage>;
  listByStore(storeId: string, filters: OrderFilters): Promise<OrderPage>;
  updateStatus(id: string, storeId: string, status: OrderStatus, reason?: string): Promise<OrderRecord>;
  linkPaymentIntent(orderId: string, paymentIntentId: string): Promise<void>;
  generateOrderNumber(storeId: string): Promise<string>;
}
