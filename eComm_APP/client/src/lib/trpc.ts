import { httpBatchLink } from '@trpc/client';
import { createTRPCReact } from '@trpc/react-query';
import type { AppRouter } from '../../../src/shared/trpc/router';
import { resolveStoreSlug } from '../hooks/useStore';

export const trpc = createTRPCReact<AppRouter>();

export const trpcClient = trpc.createClient({
  links: [
    httpBatchLink({
      url: '/api/trpc',
      // Envía cookies en cada petición (auth)
      fetch(url, options) {
        return fetch(url, { ...options, credentials: 'include' });
      },
      // Pasa el slug de la tienda activa al backend (tenantResolver)
      headers() {
        const slug = resolveStoreSlug();
        return slug ? { 'x-store-slug': slug } : {};
      },
    }),
  ],
});
