import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: '.env.test' });
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  APP_PORT: z.coerce.number().default(3000),
  APP_URL: z.string().default('http://localhost:3000'),
  CLIENT_URL: z.string().default('http://localhost:5173'),

  // PostgreSQL
  PG_HOST: z.string().min(1).default('localhost'),
  PG_PORT: z.coerce.number().default(5433),
  PG_USER: z.string().min(1).default('ecomm_user'),
  PG_PASSWORD: z.string().min(1),
  PG_DATABASE: z.string().min(1).default('ecomm_db'),
  PG_DATABASE_TEST: z.string().min(1).default('ecomm_test_db'),
  PG_SSL: z
    .string()
    .default('false')
    .transform((v) => v === 'true' || v === '1'),

  // Redis
  REDIS_HOST: z.string().min(1).default('localhost'),
  REDIS_PORT: z.coerce.number().default(6380),
  REDIS_PASSWORD: z.string().optional(),

  // Auth
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

  // Encryption
  ENCRYPTION_KEY: z.string().min(64),

  // Stripe (opcional en test)
  STRIPE_SECRET_KEY: z.string().startsWith('sk_').optional(),
  STRIPE_PUBLISHABLE_KEY: z.string().startsWith('pk_').optional(),
  STRIPE_WEBHOOK_SECRET: z.string().startsWith('whsec_').optional(),

  // Email
  SMTP_HOST: z.string().min(1).default('localhost'),
  SMTP_PORT: z.coerce.number().default(1025),
  SMTP_SECURE: z.coerce.boolean().default(false),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  EMAIL_FROM_NAME: z.string().default('eComm'),
  EMAIL_FROM_ADDRESS: z.string().email().default('noreply@ecomm.app'),

  // Storage
  STORAGE_TYPE: z.enum(['local', 's3']).default('local'),
  STORAGE_LOCAL_PATH: z.string().default('./uploads'),
  STORAGE_LOCAL_URL: z.string().default('http://localhost:3000/uploads'),

  // Logging
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error']).default('debug'),
  LOG_FORMAT: z.enum(['pretty', 'json']).default('pretty'),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  const formatted = result.error.issues
    .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
  throw new Error(`❌ Environment validation failed:\n${formatted}`);
}

export const env = result.data;
export type Env = typeof env;
