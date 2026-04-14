import dotenv from 'dotenv';
import { Pool } from 'pg';

dotenv.config();

const isTest = process.env.NODE_ENV === 'test';

const pool = new Pool({
  host: process.env.PG_HOST ?? 'localhost',
  port: Number(process.env.PG_PORT ?? 5433),
  user: process.env.PG_USER ?? 'ecomm_user',
  password: process.env.PG_PASSWORD,
  database: isTest
    ? (process.env.PG_DATABASE_TEST ?? 'ecomm_test_db')
    : (process.env.PG_DATABASE ?? 'ecomm_db'),
});

async function reset() {
  const client = await pool.connect();
  try {
    await client.query('DROP SCHEMA public CASCADE');
    await client.query('CREATE SCHEMA public');
    await client.query('GRANT ALL ON SCHEMA public TO PUBLIC');
    console.log('✅ Database reset complete. Run npm run db:migrate to apply migrations.');
  } finally {
    client.release();
    await pool.end();
  }
}

reset().catch((err) => {
  console.error('❌ Reset error:', err);
  process.exit(1);
});
