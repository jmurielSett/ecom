import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Spinner } from '../../components/ui/Spinner';
import { useCart } from '../../hooks/useCart';
import { useStoreSlug } from '../../hooks/useStore';
import { trpc } from '../../lib/trpc';

function formatPrice(cents: number) {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

function coverImage(images: { url: string; isCover: boolean }[]) {
  return (images.find((i) => i.isCover) ?? images[0])?.url ?? null;
}

const SORT_OPTIONS = [
  { label: 'Más recientes', value: 'newest' },
  { label: 'Precio: menor a mayor', value: 'price_asc' },
  { label: 'Precio: mayor a menor', value: 'price_desc' },
];

export default function ProductListPage() {
  const slug = useStoreSlug();
  const [searchParams, setSearchParams] = useSearchParams();
  const { addItem, isAdding } = useCart();

  const categoryId = searchParams.get('categoriaId') ?? undefined;
  const page = Number(searchParams.get('page') ?? '1');
  const [search, setSearch] = useState(searchParams.get('q') ?? '');

  const categoriesQuery = trpc.categories.list.useQuery();
  const productsQuery = trpc.products.list.useQuery({
    categoryId,
    search: searchParams.get('q') ?? undefined,
    page,
    limit: 16,
  });

  const totalPages = productsQuery.data
    ? Math.ceil(productsQuery.data.total / 16)
    : 0;

  const setParam = (key: string, value: string | undefined) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(key, value);
      else next.delete(key);
      next.delete('page');
      return next;
    });
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setParam('q', search || undefined);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="mb-6 text-2xl font-bold text-gray-900">Productos</h1>

      <div className="flex flex-col gap-8 lg:flex-row">
        {/* Sidebar filtros */}
        <aside className="w-full shrink-0 lg:w-56">
          {/* Búsqueda */}
          <form onSubmit={handleSearch} className="mb-6 flex gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar…"
              className="flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
            <button type="submit" className="rounded-lg bg-primary-600 px-3 py-2 text-white hover:bg-primary-700">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0Z" />
              </svg>
            </button>
          </form>

          {/* Categorías */}
          {categoriesQuery.data && categoriesQuery.data.length > 0 && (
            <div>
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500">Categorías</p>
              <ul className="space-y-1">
                <li>
                  <button
                    onClick={() => setParam('categoriaId', undefined)}
                    className={`w-full rounded-lg px-3 py-2 text-left text-sm ${!categoryId ? 'bg-primary-50 font-semibold text-primary-700' : 'text-gray-700 hover:bg-gray-100'}`}
                  >
                    Todas
                  </button>
                </li>
                {categoriesQuery.data.map((cat) => (
                  <li key={cat.id}>
                    <button
                      onClick={() => setParam('categoriaId', cat.id)}
                      className={`w-full rounded-lg px-3 py-2 text-left text-sm ${categoryId === cat.id ? 'bg-primary-50 font-semibold text-primary-700' : 'text-gray-700 hover:bg-gray-100'}`}
                    >
                      {cat.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>

        {/* Grid productos */}
        <div className="flex-1">
          {productsQuery.isLoading && (
            <div className="flex justify-center py-20"><Spinner /></div>
          )}
          {productsQuery.isError && (
            <p className="text-center text-red-500">Error al cargar los productos.</p>
          )}
          {productsQuery.data && (
            <>
              <p className="mb-4 text-sm text-gray-500">
                {productsQuery.data.total} productos
              </p>
              {productsQuery.data.items.length === 0 ? (
                <p className="py-16 text-center text-gray-400">No se encontraron productos.</p>
              ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                  {productsQuery.data.items.map((product) => {
                    const img = coverImage(product.images);
                    const defaultVariant = product.variants.find((v) => v.isActive && v.stock > 0) ?? product.variants[0];
                    const price = defaultVariant?.price ?? product.basePrice;
                    const inStock = (defaultVariant?.stock ?? 0) > 0;

                    return (
                      <div key={product.id} className="group flex flex-col overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm transition hover:shadow-md">
                        <Link to={`/${slug}/productos/${product.slug}`} className="relative aspect-square overflow-hidden bg-gray-50">
                          {img ? (
                            <img src={img} alt={product.name} className="h-full w-full object-cover transition group-hover:scale-105" />
                          ) : (
                            <div className="flex h-full items-center justify-center text-gray-300">
                              <svg className="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                            </div>
                          )}
                        </Link>
                        <div className="flex flex-1 flex-col p-3">
                          <Link to={`/${slug}/productos/${product.slug}`} className="mb-1 text-sm font-medium text-gray-900 hover:text-primary-600 line-clamp-2">
                            {product.name}
                          </Link>
                          <div className="mt-auto flex items-center justify-between pt-2">
                            <div>
                              <span className="text-sm font-bold text-gray-900">{formatPrice(price)}</span>
                              {product.comparePrice && product.comparePrice > price && (
                                <span className="ml-1 text-xs text-gray-400 line-through">{formatPrice(product.comparePrice)}</span>
                              )}
                            </div>
                            {inStock && defaultVariant ? (
                              <button
                                onClick={() => addItem(defaultVariant.id)}
                                disabled={isAdding}
                                className="rounded-lg bg-primary-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
                              >
                                {isAdding ? '...' : '+'}
                              </button>
                            ) : (
                              <span className="text-xs text-gray-400">Agotado</span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Paginación */}
              {totalPages > 1 && (
                <div className="mt-10 flex justify-center gap-2">
                  {page > 1 && (
                    <button
                      onClick={() => setSearchParams((p) => { const n = new URLSearchParams(p); n.set('page', String(page - 1)); return n; })}
                      className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-100"
                    >
                      ← Anterior
                    </button>
                  )}
                  <span className="rounded-lg bg-primary-600 px-4 py-2 text-sm text-white">
                    {page} / {totalPages}
                  </span>
                  {page < totalPages && (
                    <button
                      onClick={() => setSearchParams((p) => { const n = new URLSearchParams(p); n.set('page', String(page + 1)); return n; })}
                      className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-100"
                    >
                      Siguiente →
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

