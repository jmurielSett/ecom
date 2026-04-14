import { createExpressMiddleware } from '@trpc/server/adapters/express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { env } from './config/env';
import { stripeWebhookHandler } from './modules/checkout/infrastructure/stripe-webhook.handler';
import { authMiddleware } from './shared/middleware/authMiddleware';
import { tenantResolver } from './shared/middleware/tenantResolver';
import { createContext } from './shared/trpc/context';
import { appRouter } from './shared/trpc/router';

export function createApp() {
  const app = express();

  // ─── Seguridad básica ─────────────────────────────────────────────────
  app.set('trust proxy', 1);

  app.use(
    cors({
      origin: env.CLIENT_URL,
      credentials: true,       // necesario para cookies httpOnly
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    }),
  );

  // ─── Webhook Stripe (raw body, ANTES de express.json) ────────────────
  app.use(
    '/api/webhooks/stripe',
    express.raw({ type: 'application/json' }),
  );
  app.post('/api/webhooks/stripe', stripeWebhookHandler);
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());

  // ─── Archivos estáticos (imágenes subidas) ────────────────────────────
  if (env.STORAGE_TYPE === 'local') {
    app.use('/uploads', express.static(env.STORAGE_LOCAL_PATH));
  }

  // ─── Health check ─────────────────────────────────────────────────────
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // ─── Tenant + auth context ─────────────────────────────────────────────
  app.use(tenantResolver);
  app.use(authMiddleware);

  // ─── tRPC ─────────────────────────────────────────────────────────────
  app.use(
    '/api/trpc',
    createExpressMiddleware({
      router: appRouter,
      createContext,
    }),
  );

  return app;
}
