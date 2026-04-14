/**
 * Resuelve el slug de la tienda desde la URL.
 * Estrategia: primer segmento de pathname.
 * Ej: /mi-tienda/productos → 'mi-tienda'
 */
export function resolveStoreSlug(): string | null {
  // Variable de entorno (deploy dedicado por tienda)
  const envSlug = import.meta.env.VITE_STORE_SLUG as string | undefined;
  if (envSlug) return envSlug;

  // Primer segmento de la ruta
  const segments = window.location.pathname.split('/').filter(Boolean);
  return segments[0] ?? null;
}

export function useStoreSlug(): string {
  const slug = resolveStoreSlug();
  if (!slug) throw new Error('No se pudo determinar el slug de la tienda');
  return slug;
}
