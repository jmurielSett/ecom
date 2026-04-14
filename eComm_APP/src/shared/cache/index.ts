import Redis from 'ioredis';
import { env } from '../../config/env';

export const redis = new Redis({
  host: env.REDIS_HOST,
  port: env.REDIS_PORT,
  password: env.REDIS_PASSWORD,
  tls: undefined,
  lazyConnect: true,
  keyPrefix: `ecomm:${env.NODE_ENV}:`,
  maxRetriesPerRequest: 3,
});

redis.on('error', (err) => {
  console.error('Redis connection error', err);
});
