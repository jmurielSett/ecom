import type { NextFunction, Request, Response } from 'express';
import { env } from '../../config/env';
import { query } from '../db';
import type { TenantStore } from '../trpc/context';

/**
 * Resuelve la tienda activa a partir del hostname o la cabecera X-Store-Slug.
 *
 * Orden de resolución:
 *  1. Cabecera `X-Store-Slug` — para desarrollo local y tests de integración.
 *  2. Subdominio de APP_URL — p. ej. "mitienda.ecomm.app" → slug "mitienda".
 *  3. Dominio personalizado — p. ej. "www.mitienda.com".
 *
 * Si no se encuentra tienda, `req.store` queda como `null` (rutas públicas
 * como /api/health, /api/webhooks/stripe o el panel de plataforma siguen
 * funcionando sin contexto de tienda).
 */
export async function tenantResolver(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const host = req.hostname;

    let slug: string | null = null;
    let customDomain: string | null = null;

    const headerSlug = req.headers['x-store-slug'];
    if (typeof headerSlug === 'string' && headerSlug.trim()) {
      slug = headerSlug.trim().toLowerCase();
    } else {
      let appHost: string;
      try {
        appHost = new URL(env.APP_URL).hostname;
      } catch {
        appHost = 'localhost';
      }

      if (host !== appHost && host !== 'localhost' && !host.match(/^\d/)) {
        if (host.endsWith(`.${appHost}`)) {
          slug = host.slice(0, -(`.${appHost}`.length));
        } else {
          customDomain = host;
        }
      }
    }

    if (!slug && !customDomain) {
      (req as Request & { store: TenantStore | null }).store = null;
      return next();
    }

    const result = await query<{
      id: string;
      slug: string;
      name: string;
      platform_id: string;
    }>(
      `SELECT id, slug, name, platform_id
       FROM stores
       WHERE ($1::text IS NOT NULL AND slug = $1)
          OR ($2::text IS NOT NULL AND custom_domain = $2)
       LIMIT 1`,
      [slug, customDomain],
    );

    const row = result.rows[0] ?? null;
    (req as Request & { store: TenantStore | null }).store = row
      ? { id: row.id, slug: row.slug, name: row.name, platformId: row.platform_id }
      : null;

    next();
  } catch (err) {
    next(err);
  }
}
