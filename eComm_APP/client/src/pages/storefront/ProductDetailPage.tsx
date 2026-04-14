import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Spinner } from '../../components/ui/Spinner';
import { useCart } from '../../hooks/useCart';
import { useStoreSlug } from '../../hooks/useStore';
import { trpc } from '../../lib/trpc';

function formatPrice(cents: number) {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

export default function ProductDetailPage() {
  const slug = useStoreSlug();
  const { productSlug } = useParams<{ productSlug: string }>();
  const navigate = useNavigate();
  const { addItem, isAdding } = useCart();

  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [activeImg, setActiveImg] = useState(0);
  const [addedMsg, setAddedMsg] = useState(false);

  const query = trpc.products.getBySlug.useQuery(
    { slug: productSlug! },
    { enabled: !!productSlug },
  );

  if (query.isLoading) {
    return <div className="flex justify-center py-32"><Spinner /></div>;
  }
  if (query.isError || !query.data) {
    return (
      <div className="py-32 text-center">
        <p className="text-gray-500">Producto no encontrado.</p>
        <Link to={`/${slug}/productos`} className="mt-4 inline-block text-primary-600 hover:underline">← Volver al catálogo</Link>
      </div>
    );
  }

  const product = query.data;
  const activeVariants = product.variants.filter((v) => v.isActive);
  const variantId = selectedVariantId ?? activeVariants[0]?.id ?? null;
  const variant = activeVariants.find((v) => v.id === variantId) ?? activeVariants[0];
  const price = variant?.price ?? product.basePrice;
  const compare = variant ? (product.comparePrice ?? null) : (product.comparePrice ?? null);
  const inStock = (variant?.stock ?? 0) > 0;
  const coverIdx = product.images.findIndex((i) => i.isCover);
  const orderedImages = [
    ...product.images.filter((i) => i.isCover),
    ...product.images.filter((i) => !i.isCover),
  ];

  const handleAddToCart = async () => {
    if (!variant) return;
    await addItem(variant.id, qty);
    setAddedMsg(true);
    setTimeout(() => setAddedMsg(false), 2500);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Breadcrumb */}
      <nav className="mb-6 flex items-center gap-2 text-sm text-gray-400">
        <Link to={`/${slug}`} className="hover:text-gray-600">Inicio</Link>
        <span>/</span>
        <Link to={`/${slug}/productos`} className="hover:text-gray-600">Productos</Link>
        <span>/</span>
        <span className="text-gray-700">{product.name}</span>
      </nav>

      <div className="grid grid-cols-1 gap-12 lg:grid-cols-2">
        {/* Galería */}
        <div>
          <div className="aspect-square overflow-hidden rounded-2xl bg-gray-50">
            {orderedImages[activeImg] ? (
              <img
                src={orderedImages[activeImg].url}
                alt={orderedImages[activeImg].altText ?? product.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-gray-300">
                <svg className="h-24 w-24" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
              </div>
            )}
          </div>
          {orderedImages.length > 1 && (
            <div className="mt-4 flex gap-2 overflow-x-auto">
              {orderedImages.map((img, i) => (
                <button
                  key={img.id}
                  onClick={() => setActiveImg(i)}
                  className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 transition ${i === activeImg ? 'border-primary-500' : 'border-transparent hover:border-gray-300'}`}
                >
                  <img src={img.url} alt={img.altText ?? ''} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info */}
        <div className="flex flex-col">
          <h1 className="text-3xl font-extrabold text-gray-900">{product.name}</h1>

          <div className="mt-3 flex items-baseline gap-3">
            <span className="text-2xl font-bold text-gray-900">{formatPrice(price)}</span>
            {compare && compare > price && (
              <span className="text-lg text-gray-400 line-through">{formatPrice(compare)}</span>
            )}
            {compare && compare > price && (
              <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-600">
                -{Math.round(((compare - price) / compare) * 100)}%
              </span>
            )}
          </div>

          {product.shortDescription && (
            <p className="mt-4 text-sm leading-relaxed text-gray-600">{product.shortDescription}</p>
          )}

          {/* Selector de variante */}
          {activeVariants.length > 1 && (
            <div className="mt-6">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Variante</p>
              <div className="flex flex-wrap gap-2">
                {activeVariants.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => setSelectedVariantId(v.id)}
                    disabled={v.stock === 0}
                    className={`rounded-lg border px-4 py-2 text-sm font-medium transition ${v.id === variantId ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-700 hover:border-gray-400'} ${v.stock === 0 ? 'cursor-not-allowed opacity-40 line-through' : ''}`}
                  >
                    {v.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Stock */}
          <div className="mt-4">
            {inStock ? (
              <span className="inline-flex items-center gap-1.5 text-sm text-green-600">
                <span className="h-2 w-2 rounded-full bg-green-500" />
                {(variant?.stock ?? 0) <= 5 ? `Solo ${variant?.stock} en stock` : 'En stock'}
              </span>
            ) : (
              <span className="text-sm text-red-500">Agotado</span>
            )}
          </div>

          {/* Cantidad + añadir */}
          {inStock && (
            <div className="mt-6 flex items-center gap-3">
              <div className="flex items-center rounded-lg border border-gray-200">
                <button onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-3 py-2 text-gray-600 hover:bg-gray-100">-</button>
                <span className="w-10 text-center text-sm font-semibold">{qty}</span>
                <button onClick={() => setQty((q) => Math.min(variant?.stock ?? 99, q + 1))} className="px-3 py-2 text-gray-600 hover:bg-gray-100">+</button>
              </div>
              <button
                onClick={handleAddToCart}
                disabled={isAdding}
                className="flex-1 rounded-xl bg-primary-600 py-3 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-60"
              >
                {isAdding ? 'Añadiendo…' : 'Añadir al carrito'}
              </button>
            </div>
          )}

          {addedMsg && (
            <div className="mt-3 flex items-center justify-between rounded-xl bg-green-50 px-4 py-3 text-sm text-green-700">
              <span>¡Añadido al carrito!</span>
              <Link to={`/${slug}/carrito`} className="font-semibold underline">Ver carrito →</Link>
            </div>
          )}

          {/* Descripción completa */}
          {product.description && (
            <div className="mt-8 border-t border-gray-100 pt-6">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Descripción</h2>
              <div className="prose prose-sm max-w-none text-gray-600">{product.description}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

