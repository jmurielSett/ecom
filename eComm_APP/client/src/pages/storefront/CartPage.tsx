import { Link } from 'react-router-dom';
import { Spinner } from '../../components/ui/Spinner';
import { useCart } from '../../hooks/useCart';
import { useStoreSlug } from '../../hooks/useStore';

function formatPrice(cents: number) {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

export default function CartPage() {
  const slug = useStoreSlug();
  const { cart, isLoading, updateItem, removeItem, clearCart, isUpdating, isRemoving } = useCart();

  if (isLoading) {
    return <div className="flex justify-center py-32"><Spinner /></div>;
  }

  const isEmpty = !cart || cart.items.length === 0;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="mb-8 text-2xl font-bold text-gray-900">Tu carrito</h1>

      {isEmpty ? (
        <div className="py-20 text-center">
          <svg className="mx-auto mb-4 h-16 w-16 text-gray-200" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z" />
          </svg>
          <p className="text-lg text-gray-500">Tu carrito está vacío.</p>
          <Link to={`/${slug}/productos`} className="mt-4 inline-block rounded-xl bg-primary-600 px-8 py-3 text-sm font-semibold text-white hover:bg-primary-700">
            Ir al catálogo
          </Link>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-3">
          {/* Lista de items */}
          <div className="lg:col-span-2 space-y-4">
            {cart.items.map((item) => (
              <div key={item.id} className="flex gap-4 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                {/* Imagen */}
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-gray-50">
                  {item.imageUrl ? (
                    <img src={item.imageUrl} alt={item.productName} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-gray-300">
                      <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-6-6h.01" /></svg>
                    </div>
                  )}
                </div>

                {/* Info */}
                <div className="flex flex-1 flex-col justify-between">
                  <div>
                    <Link
                      to={`/${slug}/productos/${item.productSlug}`}
                      className="font-medium text-gray-900 hover:text-primary-600 line-clamp-1"
                    >
                      {item.productName}
                    </Link>
                    {item.variantName && item.variantName !== item.productName && (
                      <p className="text-sm text-gray-500">{item.variantName}</p>
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    {/* Selector cantidad */}
                    <div className="flex items-center rounded-lg border border-gray-200">
                      <button
                        onClick={() => updateItem(item.productVariantId, Math.max(1, item.quantity - 1))}
                        disabled={isUpdating}
                        className="px-2.5 py-1 text-gray-600 hover:bg-gray-100 disabled:opacity-50"
                      >−</button>
                      <span className="w-8 text-center text-sm">{item.quantity}</span>
                      <button
                        onClick={() => updateItem(item.productVariantId, item.quantity + 1)}
                        disabled={isUpdating}
                        className="px-2.5 py-1 text-gray-600 hover:bg-gray-100 disabled:opacity-50"
                      >+</button>
                    </div>
                    <span className="font-semibold text-gray-900">{formatPrice(item.quantity * item.unitPrice)}</span>
                  </div>
                </div>

                {/* Eliminar */}
                <button
                  onClick={() => removeItem(item.productVariantId)}
                  disabled={isRemoving}
                  className="shrink-0 self-start rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-red-500 disabled:opacity-50"
                  aria-label="Eliminar"
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ))}

            <button
              onClick={() => clearCart()}
              className="mt-2 text-sm text-gray-400 hover:text-red-500"
            >
              Vaciar carrito
            </button>
          </div>

          {/* Resumen */}
          <div className="sticky top-24 h-fit rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-lg font-semibold text-gray-900">Resumen del pedido</h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal</span>
                <span>{formatPrice(cart.subtotal)}</span>
              </div>
              <div className="flex justify-between text-gray-400">
                <span>Envío</span>
                <span>Calculado al pagar</span>
              </div>
              <div className="my-3 border-t border-gray-100" />
              <div className="flex justify-between font-bold text-gray-900">
                <span>Total</span>
                <span>{formatPrice(cart.subtotal)}</span>
              </div>
            </div>
            <Link
              to={`/${slug}/checkout`}
              className="mt-6 block w-full rounded-xl bg-primary-600 py-3 text-center text-sm font-semibold text-white hover:bg-primary-700"
            >
              Tramitar pedido →
            </Link>
            <Link
              to={`/${slug}/productos`}
              className="mt-3 block text-center text-sm text-gray-500 hover:text-gray-700"
            >
              Seguir comprando
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

