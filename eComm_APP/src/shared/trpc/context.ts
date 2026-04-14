import type { CreateExpressContextOptions } from '@trpc/server/adapters/express';
import type { Request, Response } from 'express';

export interface TenantStore {
  id: string;
  slug: string;
  name: string;
  platformId: string;
}

export interface Context {
  req: Request;
  res: Response;
  store: TenantStore | null;
  userId: string | null;
}

export function createContext({ req, res }: CreateExpressContextOptions): Context {
  return {
    req,
    res,
    store: (req as Request & { store?: TenantStore }).store ?? null,
    userId: (req as Request & { userId?: string }).userId ?? null,
  };
}
