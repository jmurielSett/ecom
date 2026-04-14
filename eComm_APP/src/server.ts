import { createApp } from './app';
import { env } from './config/env';
import { pool } from './shared/db/index';

async function bootstrap() {
  // Verificar conexión a PostgreSQL antes de arrancar
  try {
    await pool.query('SELECT 1');
    console.log('✅ PostgreSQL connected');
  } catch (err) {
    console.error('❌ PostgreSQL connection failed:', err);
    process.exit(1);
  }

  const app = createApp();

  const server = app.listen(env.APP_PORT, () => {
    console.log(`🚀 Server running at ${env.APP_URL}`);
    console.log(`   Environment: ${env.NODE_ENV}`);
  });

  // Graceful shutdown
  const shutdown = async (signal: string) => {
    console.log(`\n${signal} received. Shutting down gracefully...`);
    server.close(async () => {
      await pool.end();
      console.log('✅ PostgreSQL pool closed');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap();
