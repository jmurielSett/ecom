import { Link } from 'react-router-dom';
import { Spinner } from '../../components/ui/Spinner';
import { useCart } from '../../hooks/useCart';
import { useStoreSlug } from '../../hooks/useStore';
import { trpc } from '../../lib/trpc';

// ── Helpers ─────────────────────────────────────────────────────────────────

function formatPrice(cents: number) {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

function coverImage(images: { url: string; isCover: boolean }[]) {
  return (images.find((i) => i.isCover) ?? images[0])?.url ?? null;
}

// ── ProductCard ─────────────────────────────────────────────────────────────

function ProductCard({
  product,
  slug: storeSlug,
}: {
  product: {
    id: string;
    name: string;
    slug: string;
    basePrice: number;
    comparePrice: number | null;
    images: { url: string; isCover: boolean; altText: string | null }[];
    variants: { id: string; price: number; stock: number; isActive: boolean }[];
  };
  slug: string;
}) {
  const { addItem, isAdding } = useCart();
  const img = coverImage(product.images);
  const defaultVariant = product.variants.find((v) => v.isActive && v.stock > 0) ?? product.variants[0];
  const price = defaultVariant?.price ?? product.basePrice;
  const compare = product.comparePrice;
  const inStock = (defaultVariant?.stock ?? 0) > 0;

  return (
    <div className="group flex flex-col overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm transition hover:shadow-md">
      <Link to={`/${storeSlug}/productos/${product.slug}`} className="relative aspect-square overflow-hidden bg-gray-50">
        {img ? (
          <img src={img} alt={product.name} className="h-full w-full object-cover transition group-hover:scale-105" />
        ) : (
          <div className="flex h-full items-center justify-center text-gray-300">
            <svg className="h-16 w-16" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
          </div>
        )}
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <Link to={`/${storeSlug}/productos/${product.slug}`} className="mb-1 text-sm font-medium text-gray-900 hover:text-primary-600 line-clamp-2">
          {product.name}
        </Link>
        <div className="mt-auto flex items-center justify-between pt-3">
          <div className="flex items-baseline gap-1.5">
            <span className="text-base font-bold text-gray-900">{formatPrice(price)}</span>
            {compare && compare > price && (
              <span className="text-xs text-gray-400 line-through">{formatPrice(compare)}</span>
            )}
          </div>
          {inStock && defaultVariant ? (
            <button
              onClick={() => addItem(defaultVariant.id)}
              disabled={isAdding}
              className="rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
            >
              {isAdding ? '...' : 'Añadir'}
            </button>
          ) : (
            <span className="text-xs text-gray-400">Agotado</span>
          )}
        </div>
      </div>
    </div>
  );
}

// ── NewsletterForm ───────────────────────────────────────────────────────────

function NewsletterForm() {
  const subscribe = trpc.newsletter.subscribe.useMutation();

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const email = (form.elements.namedItem('email') as HTMLInputElement).value.trim();
    if (email) subscribe.mutate({ email });
  };

  return (
    <section className="bg-primary-600 py-16">
      <div className="mx-auto max-w-2xl px-4 text-center">
        <h2 className="text-2xl font-bold text-white">Suscríbete a nuestra newsletter</h2>
        <p className="mt-2 text-primary-200">Recibe ofertas exclusivas y novedades directamente en tu bandeja de entrada.</p>
        {subscribe.isSuccess ? (
          <p className="mt-6 rounded-lg bg-white/10 px-6 py-3 text-white">¡Gracias! Te has suscrito correctamente.</p>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 flex gap-3">
            <input
              name="email"
              type="email"
              required
              placeholder="tu@email.com"
              className="flex-1 rounded-lg border-0 bg-white px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-white"
            />
            <button
              type="submit"
              disabled={subscribe.isPending}
              className="rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-primary-600 hover:bg-primary-50 disabled:opacity-60"
            >
              {subscribe.isPending ? '...' : 'Suscribirse'}
            </button>
          </form>
        )}
        {subscribe.isError && (
          <p className="mt-3 text-sm text-red-200">{subscribe.error.message}</p>
        )}
      </div>
    </section>
  );
}

// ── HomePage ─────────────────────────────────────────────────────────────────

export default function HomePage() {
  const slug = useStoreSlug();

  const categoriesQuery = trpc.categories.list.useQuery();
  const featuredQuery = trpc.products.list.useQuery({ isFeatured: true, limit: 8 });

  return (
    <div>
      {/* Hero */}
      <section className="bg-gradient-to-br from-primary-600 to-primary-800 py-20 text-center text-white">
        <div className="mx-auto max-w-3xl px-4">
          <h1 className="text-4xl font-extrabold sm:text-5xl">Bienvenido a la tienda</h1>
          <p className="mt-4 text-lg text-primary-200">Descubre productos de calidad, enviados directamente a tu puerta.</p>
          <Link
            to={`/${slug}/productos`}
            className="mt-8 inline-block rounded-xl bg-white px-8 py-3 text-base font-bold text-primary-600 shadow hover:bg-primary-50"
          >
            Ver catálogo
          </Link>
        </div>
      </section>

      {/* Categorías */}
      {categoriesQuery.data && categoriesQuery.data.length > 0 && (
        <section className="py-12">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 className="mb-6 text-2xl font-bold text-gray-900">Categorías</h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {categoriesQuery.data.map((cat) => (
                <Link
                  key={cat.id}
                  to={`/${slug}/productos?categoriaId=${cat.id}`}
                  className="flex flex-col items-center rounded-xl border border-gray-100 bg-white p-6 text-center shadow-sm transition hover:shadow-md hover:border-primary-300"
                >
                  {cat.imageUrl && (
                    <img src={cat.imageUrl} alt={cat.name} className="mb-3 h-12 w-12 rounded-full object-cover" />
                  )}
                  <span className="text-sm font-semibold text-gray-800">{cat.name}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Productos destacados */}
      <section className="bg-gray-50 py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-6 flex items-baseline justify-between">
            <h2 className="text-2xl font-bold text-gray-900">Productos destacados</h2>
            <Link to={`/${slug}/productos`} className="text-sm font-medium text-primary-600 hover:underline">
              Ver todos →
            </Link>
          </div>

          {featuredQuery.isLoading && (
            <div className="flex justify-center py-16"><Spinner /></div>
          )}
          {featuredQuery.isError && (
            <p className="text-center text-red-500">Error al cargar los productos.</p>
          )}
          {featuredQuery.data && (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {featuredQuery.data.items.map((p) => (
                <ProductCard key={p.id} product={p} slug={slug} />
              ))}
            </div>
          )}
          {featuredQuery.data?.items.length === 0 && (
            <p className="py-12 text-center text-gray-500">Aún no hay productos destacados.</p>
          )}
        </div>
      </section>

      {/* Newsletter */}
      <NewsletterForm />
    </div>
  );
}

