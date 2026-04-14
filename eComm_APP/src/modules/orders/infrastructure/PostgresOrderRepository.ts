import { query, withTransaction } from '../../../shared/db/index.js';
import type {
    CreateOrderInput,
    IOrderRepository,
    OrderFilters,
    OrderItemRecord,
    OrderPage,
    OrderRecord,
    OrderStatus,
    ShippingAddress,
} from '../domain/IOrderRepository.js';

// ─── Row helpers ──────────────────────────────────────────────────────────────

type RawOrder = Record<string, unknown>;
type RawItem  = Record<string, unknown>;

function rowToShippingAddress(r: RawOrder): ShippingAddress | null {
  if (!r.shipping_address_line1) return null;
  return {
    firstName:    r.shipping_first_name    as string,
    lastName:     r.shipping_last_name     as string,
    addressLine1: r.shipping_address_line1 as string,
    addressLine2: (r.shipping_address_line2 as string | null) ?? null,
    city:         r.shipping_city          as string,
    province:     (r.shipping_province as string | null) ?? null,
    postalCode:   r.shipping_postal_code   as string,
    country:      r.shipping_country       as string,
    phone:        (r.shipping_phone as string | null) ?? null,
  };
}

function rowToItem(r: RawItem): OrderItemRecord {
  return {
    id:               r.id               as string,
    productVariantId: (r.product_variant_id as string | null) ?? null,
    productName:      r.product_name      as string,
    variantName:      (r.variant_name as string | null) ?? null,
    quantity:         r.quantity          as number,
    unitPrice:        parseFloat(r.unit_price  as string),
    totalPrice:       parseFloat(r.total_price as string),
  };
}

function rowToOrder(r: RawOrder, items: OrderItemRecord[]): OrderRecord {
  return {
    id:                     r.id                      as string,
    storeId:                r.store_id                as string,
    userId:                 (r.user_id as string | null) ?? null,
    orderNumber:            r.order_number            as string,
    status:                 r.status                  as OrderStatus,
    subtotal:               parseFloat(r.subtotal          as string),
    shippingAmount:         parseFloat(r.shipping_amount   as string),
    taxAmount:              parseFloat(r.tax_amount        as string),
    discountAmount:         parseFloat(r.discount_amount   as string),
    total:                  parseFloat(r.total             as string),
    currency:               r.currency                as string,
    shippingAddress:        rowToShippingAddress(r),
    stripePaymentIntentId:  (r.stripe_payment_intent_id as string | null) ?? null,
    notes:                  (r.notes as string | null) ?? null,
    cancelledAt:            r.cancelled_at ? new Date(r.cancelled_at as string) : null,
    cancelledReason:        (r.cancelled_reason as string | null) ?? null,
    items,
    createdAt:              new Date(r.created_at as string),
    updatedAt:              new Date(r.updated_at as string),
  };
}

async function loadItems(orderId: string): Promise<OrderItemRecord[]> {
  const result = await query<RawItem>(
    `SELECT id, product_variant_id, product_name, variant_name,
            quantity, unit_price, total_price
     FROM order_items
     WHERE order_id = $1
     ORDER BY created_at ASC`,
    [orderId],
  );
  return result.rows.map(rowToItem);
}

// ─── Repository ───────────────────────────────────────────────────────────────

export class PostgresOrderRepository implements IOrderRepository {
  /** Genera un número de pedido único por tienda: ORD-00001, ORD-00002, … */
  async generateOrderNumber(storeId: string): Promise<string> {
    const result = await query<{ count: string }>(
      `SELECT COUNT(*) AS count FROM orders WHERE store_id = $1`,
      [storeId],
    );
    const n = parseInt(result.rows[0]?.count ?? '0') + 1;
    return `ORD-${String(n).padStart(5, '0')}`;
  }

  async create(input: CreateOrderInput): Promise<OrderRecord> {
    return withTransaction(async (client) => {
      const orderNumber    = await this.generateOrderNumber(input.storeId);
      const shippingAmount = input.shippingAmount  ?? 0;
      const taxAmount      = input.taxAmount       ?? 0;
      const discountAmount = input.discountAmount  ?? 0;
      const subtotal       = input.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
      const total          = subtotal + shippingAmount + taxAmount - discountAmount;

      const addr = input.shippingAddress;

      const orderResult = await client.query<RawOrder>(
        `INSERT INTO orders (
           store_id, user_id, order_number, status,
           subtotal, shipping_amount, tax_amount, discount_amount, total, currency,
           shipping_first_name, shipping_last_name,
           shipping_address_line1, shipping_address_line2,
           shipping_city, shipping_province, shipping_postal_code, shipping_country, shipping_phone,
           notes
         ) VALUES (
           $1,  $2,  $3,  'PENDING_PAYMENT',
           $4,  $5,  $6,  $7,  $8,  $9,
           $10, $11, $12, $13, $14, $15, $16, $17, $18,
           $19
         )
         RETURNING *`,
        [
          input.storeId, input.userId, orderNumber,
          subtotal, shippingAmount, taxAmount, discountAmount, total, input.currency,
          addr.firstName, addr.lastName,
          addr.addressLine1, addr.addressLine2 ?? null,
          addr.city, addr.province ?? null, addr.postalCode, addr.country, addr.phone ?? null,
          input.notes ?? null,
        ],
      );

      const orderRow = orderResult.rows[0];
      const orderId  = orderRow.id as string;

      // Insert order items
      const items: OrderItemRecord[] = [];
      for (const item of input.items) {
        const itemResult = await client.query<RawItem>(
          `INSERT INTO order_items
             (order_id, product_variant_id, product_name, variant_name, quantity, unit_price, total_price)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING *`,
          [
            orderId,
            item.productVariantId,
            item.productName,
            item.variantName ?? null,
            item.quantity,
            item.unitPrice,
            item.unitPrice * item.quantity,
          ],
        );
        items.push(rowToItem(itemResult.rows[0]));
      }

      return rowToOrder(orderRow, items);
    });
  }

  async findById(id: string, storeId: string): Promise<OrderRecord | null> {
    const result = await query<RawOrder>(
      `SELECT * FROM orders WHERE id = $1 AND store_id = $2`,
      [id, storeId],
    );
    if (!result.rows.length) return null;
    const items = await loadItems(id);
    return rowToOrder(result.rows[0], items);
  }

  /** Solo devuelve el pedido si pertenece al usuario — previene IDOR */
  async findByIdForUser(id: string, storeId: string, userId: string): Promise<OrderRecord | null> {
    const result = await query<RawOrder>(
      `SELECT * FROM orders WHERE id = $1 AND store_id = $2 AND user_id = $3`,
      [id, storeId, userId],
    );
    if (!result.rows.length) return null;
    const items = await loadItems(id);
    return rowToOrder(result.rows[0], items);
  }

  async listByUser(storeId: string, userId: string, filters: OrderFilters): Promise<OrderPage> {
    const limit  = Math.min(filters.limit ?? 20, 50);
    const page   = Math.max(filters.page  ?? 1, 1);
    const offset = (page - 1) * limit;

    const params: unknown[] = [storeId, userId, limit, offset];
    let where = 'WHERE store_id = $1 AND user_id = $2';

    if (filters.status) {
      params.push(filters.status);
      where += ` AND status = $${params.length}`;
    }

    const [dataResult, countResult] = await Promise.all([
      query<RawOrder>(
        `SELECT * FROM orders ${where} ORDER BY created_at DESC LIMIT $3 OFFSET $4`,
        params,
      ),
      query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM orders ${where.replace('LIMIT $3 OFFSET $4', '')}`,
        params.slice(0, params.length - (filters.status ? 0 : 0)),
      ),
    ]);

    const orders = await Promise.all(
      dataResult.rows.map(async (r) => rowToOrder(r, await loadItems(r.id as string))),
    );

    return { items: orders, total: parseInt(countResult.rows[0].count), page, limit };
  }

  async listByStore(storeId: string, filters: OrderFilters): Promise<OrderPage> {
    const limit  = Math.min(filters.limit ?? 20, 100);
    const page   = Math.max(filters.page  ?? 1, 1);
    const offset = (page - 1) * limit;

    const params: unknown[] = [storeId, limit, offset];
    let where = 'WHERE store_id = $1';

    if (filters.status) {
      params.push(filters.status);
      where += ` AND status = $${params.length}`;
    }

    const [dataResult, countResult] = await Promise.all([
      query<RawOrder>(
        `SELECT * FROM orders ${where} ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
        params,
      ),
      query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM orders ${where}`,
        params.slice(0, filters.status ? params.length : 1),
      ),
    ]);

    const orders = await Promise.all(
      dataResult.rows.map(async (r) => rowToOrder(r, await loadItems(r.id as string))),
    );

    return { items: orders, total: parseInt(countResult.rows[0].count), page, limit };
  }

  async updateStatus(
    id: string,
    storeId: string,
    status: OrderStatus,
    reason?: string,
  ): Promise<OrderRecord> {
    const cancelledFields =
      status === 'CANCELLED'
        ? `, cancelled_at = NOW(), cancelled_reason = $4`
        : '';

    const params: unknown[] =
      status === 'CANCELLED'
        ? [status, id, storeId, reason ?? null]
        : [status, id, storeId];

    const result = await query<RawOrder>(
      `UPDATE orders
       SET status = $1, updated_at = NOW()${cancelledFields}
       WHERE id = $2 AND store_id = $3
       RETURNING *`,
      params,
    );

    const items = await loadItems(id);
    return rowToOrder(result.rows[0], items);
  }

  async linkPaymentIntent(orderId: string, paymentIntentId: string): Promise<void> {
    await query(
      `UPDATE orders SET stripe_payment_intent_id = $1, updated_at = NOW() WHERE id = $2`,
      [paymentIntentId, orderId],
    );
  }

  async findByPaymentIntentId(paymentIntentId: string): Promise<OrderRecord | null> {
    const result = await query<RawOrder>(
      `SELECT * FROM orders WHERE stripe_payment_intent_id = $1 LIMIT 1`,
      [paymentIntentId],
    );
    if (!result.rows.length) return null;
    const row   = result.rows[0];
    const items = await loadItems(row.id as string);
    return rowToOrder(row, items);
  }
}
