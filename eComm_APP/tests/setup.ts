import { afterAll, beforeEach } from 'vitest';
import { pool } from '../src/shared/db/index';

// Tablas a limpiar entre tests (orden inverso a dependencias FK)
const TABLES_TO_TRUNCATE = [
  'email_notifications',
  'newsletter_subscribers',
  'shipping_rates',
  'shipping_configs',
  'payment_configs',
  'reviews',
  'shipments',
  'order_items',
  'orders',
  'cart_items',
  'carts',
  'addresses',
  'product_variants',
  'product_images',
  'products',
  'categories',
  'refresh_tokens',
  'user_store_roles',
  'users',
  'stores',
  'platforms',
];

beforeEach(async () => {
  // Truncar en una sola sentencia desactivando FK temporalmente
  await pool.query(
    `TRUNCATE TABLE ${TABLES_TO_TRUNCATE.join(', ')} RESTART IDENTITY CASCADE`,
  );
});

afterAll(async () => {
  await pool.end();
});
