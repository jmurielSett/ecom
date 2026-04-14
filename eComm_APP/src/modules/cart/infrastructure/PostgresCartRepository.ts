import { query, withTransaction } from '../../../shared/db';
import type { CartItemRecord, CartRecord, ICartRepository, VariantInfo } from '../domain/ICartRepository';

type AddItemInput = Parameters<ICartRepository['addOrUpdateItem']>[1];

function rowToCart(cartRow: Record<string, unknown>, items: CartItemRecord[]): CartRecord {
  const subtotal = items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  return {
    id: cartRow.id as string,
    storeId: cartRow.store_id as string,
    userId: (cartRow.user_id as string | null) ?? null,
    sessionKey: (cartRow.session_key as string | null) ?? null,
    items,
    subtotal,
    updatedAt: new Date(cartRow.updated_at as string),
  };
}

async function loadCart(cartRow: Record<string, unknown>): Promise<CartRecord> {
  const itemsResult = await query<Record<string, unknown>>(
    `SELECT ci.id, ci.cart_id, ci.product_variant_id, ci.quantity, ci.unit_price,
            p.name  AS product_name,
            p.slug  AS product_slug,
            pv.name AS variant_name,
            (SELECT url FROM product_images WHERE product_id = p.id AND is_cover = TRUE LIMIT 1) AS image_url
     FROM cart_items ci
     JOIN product_variants pv ON pv.id = ci.product_variant_id
     JOIN products p ON p.id = pv.product_id
     WHERE ci.cart_id = $1
     ORDER BY ci.created_at ASC`,
    [cartRow.id],
  );

  const items: CartItemRecord[] = itemsResult.rows.map((r) => ({
    id: r.id as string,
    cartId: r.cart_id as string,
    productVariantId: r.product_variant_id as string,
    quantity: r.quantity as number,
    unitPrice: parseFloat(r.unit_price as string),
    productName: r.product_name as string,
    variantName: r.variant_name as string,
    productSlug: r.product_slug as string,
    imageUrl: (r.image_url as string | null) ?? null,
  }));

  return rowToCart(cartRow, items);
}

export class PostgresCartRepository implements ICartRepository {
  async getOrCreate(
    storeId: string,
    userId: string | null,
    sessionKey: string | null,
  ): Promise<CartRecord> {
    let result: { rows: Record<string, unknown>[] };

    if (userId) {
      result = await query<Record<string, unknown>>(
        `SELECT * FROM carts WHERE store_id = $1 AND user_id = $2 ORDER BY created_at DESC LIMIT 1`,
        [storeId, userId],
      );
    } else if (sessionKey) {
      result = await query<Record<string, unknown>>(
        `SELECT * FROM carts WHERE store_id = $1 AND session_key = $2 ORDER BY created_at DESC LIMIT 1`,
        [storeId, sessionKey],
      );
    } else {
      // Sin userId ni sessionKey: crear carrito temporal
      const newCart = await query<Record<string, unknown>>(
        `INSERT INTO carts (store_id) VALUES ($1) RETURNING *`,
        [storeId],
      );
      return loadCart(newCart.rows[0]);
    }

    if (result.rows[0]) return loadCart(result.rows[0]);

    // Crear nuevo carrito
    const newCart = await query<Record<string, unknown>>(
      `INSERT INTO carts (store_id, user_id, session_key)
       VALUES ($1, $2, $3) RETURNING *`,
      [storeId, userId, sessionKey],
    );
    return loadCart(newCart.rows[0]);
  }

  async getById(cartId: string, storeId: string): Promise<CartRecord | null> {
    const result = await query<Record<string, unknown>>(
      `SELECT * FROM carts WHERE id = $1 AND store_id = $2 LIMIT 1`,
      [cartId, storeId],
    );
    return result.rows[0] ? loadCart(result.rows[0]) : null;
  }

  async addOrUpdateItem(cartId: string, input: AddItemInput): Promise<CartRecord> {
    await query(
      `INSERT INTO cart_items (cart_id, product_variant_id, quantity, unit_price)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (cart_id, product_variant_id)
       DO UPDATE SET quantity = $3, unit_price = $4, updated_at = NOW()`,
      [cartId, input.productVariantId, input.quantity, input.unitPrice],
    );
    await query(`UPDATE carts SET updated_at = NOW() WHERE id = $1`, [cartId]);

    const cartRow = await query<Record<string, unknown>>(
      `SELECT * FROM carts WHERE id = $1`, [cartId],
    );
    return loadCart(cartRow.rows[0]);
  }

  async updateItemQuantity(cartId: string, variantId: string, quantity: number): Promise<CartRecord> {
    await query(
      `UPDATE cart_items SET quantity = $1, updated_at = NOW()
       WHERE cart_id = $2 AND product_variant_id = $3`,
      [quantity, cartId, variantId],
    );
    const cartRow = await query<Record<string, unknown>>(
      `SELECT * FROM carts WHERE id = $1`, [cartId],
    );
    return loadCart(cartRow.rows[0]);
  }

  async removeItem(cartId: string, variantId: string): Promise<CartRecord> {
    await query(
      `DELETE FROM cart_items WHERE cart_id = $1 AND product_variant_id = $2`,
      [cartId, variantId],
    );
    const cartRow = await query<Record<string, unknown>>(
      `SELECT * FROM carts WHERE id = $1`, [cartId],
    );
    return loadCart(cartRow.rows[0]);
  }

  async clear(cartId: string): Promise<void> {
    await query(`DELETE FROM cart_items WHERE cart_id = $1`, [cartId]);
  }

  async findVariant(variantId: string, storeId: string): Promise<VariantInfo | null> {
    const result = await query<Record<string, unknown>>(
      `SELECT pv.id, pv.product_id, pv.name AS variant_name, pv.price, pv.stock, pv.is_active,
              p.name AS product_name, p.slug AS product_slug,
              (SELECT url FROM product_images WHERE product_id = p.id AND is_cover = TRUE LIMIT 1) AS image_url
       FROM product_variants pv
       JOIN products p ON p.id = pv.product_id
       WHERE pv.id = $1 AND p.store_id = $2 AND p.deleted_at IS NULL
       LIMIT 1`,
      [variantId, storeId],
    );
    const r = result.rows[0];
    if (!r) return null;
    return {
      id: r.id as string,
      productId: r.product_id as string,
      productName: r.product_name as string,
      productSlug: r.product_slug as string,
      variantName: r.variant_name as string,
      price: parseFloat(r.price as string),
      stock: r.stock as number,
      isActive: r.is_active as boolean,
      imageUrl: (r.image_url as string | null) ?? null,
    };
  }

  async mergeGuestCart(guestSessionKey: string, userId: string, storeId: string): Promise<void> {
    await withTransaction(async (client) => {
      // Buscar carrito de invitado
      const guestResult = await client.query(
        `SELECT id FROM carts WHERE store_id = $1 AND session_key = $2 LIMIT 1`,
        [storeId, guestSessionKey],
      );
      if (!guestResult.rows[0]) return;
      const guestCartId = guestResult.rows[0].id as string;

      // Buscar o crear carrito del usuario
      const userResult = await client.query(
        `SELECT id FROM carts WHERE store_id = $1 AND user_id = $2 LIMIT 1`,
        [storeId, userId],
      );
      let userCartId: string;

      if (userResult.rows[0]) {
        userCartId = userResult.rows[0].id as string;
        // Mover items del carrito invitado al del usuario (sin sobrescribir si ya existe)
        await client.query(
          `INSERT INTO cart_items (cart_id, product_variant_id, quantity, unit_price)
           SELECT $1, product_variant_id, quantity, unit_price FROM cart_items WHERE cart_id = $2
           ON CONFLICT (cart_id, product_variant_id) DO NOTHING`,
          [userCartId, guestCartId],
        );
      } else {
        // Reasignar carrito al usuario
        await client.query(
          `UPDATE carts SET user_id = $1, session_key = NULL WHERE id = $2`,
          [userId, guestCartId],
        );
      }

      // Eliminar carrito de invitado si no se reasignó
      if (userResult.rows[0]) {
        await client.query(`DELETE FROM carts WHERE id = $1`, [guestCartId]);
      }
    });
  }
}
