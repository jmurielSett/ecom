import { Link, useParams } from 'react-router-dom';
import { Spinner } from '../../components/ui/Spinner';
import { useStoreSlug } from '../../hooks/useStore';
import { trpc } from '../../lib/trpc';

function formatPrice(cents: number) {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

export default function OrderConfirmPage() {
  const slug = useStoreSlug();
  const { orderId } = useParams<{ orderId: string }>();

  const orderQuery = trpc.orders.getMyOrder.useQuery(
    { orderId: orderId! },
    { enabled: !!orderId, retry: 3, retryDelay: 1500 },
  );

  if (orderQuery.isLoading) {
    return <div className="flex justify-center py-32"><Spinner /></div>;
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6 lg:px-8">
      {/* Icono de éxito */}
      <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-green-100">
        <svg className="h-10 w-10 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
      </div>

      <h1 className="text-3xl font-extrabold text-gray-900">¡Pedido confirmado!</h1>

      {orderQuery.data && (
        <>
          <p className="mt-3 text-lg text-gray-600">
            Tu pedido <span className="font-bold text-gray-900">{orderQuery.data.orderNumber}</span> ha sido recibido.
          </p>
          <p className="mt-2 text-sm text-gray-500">
            En breve recibirás un email de confirmación con los detalles.
          </p>

          {/* Resumen de items */}
          <div className="mt-8 rounded-xl border border-gray-100 bg-white p-6 text-left shadow-sm">
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-gray-500">Artículos</h2>
            <div className="divide-y divide-gray-50">
              {orderQuery.data.items.map((item) => (
                <div key={item.id} className="flex justify-between py-3 text-sm">
                  <div>
                    <p className="font-medium text-gray-900">{item.productName}</p>
                    {item.variantName && <p className="text-gray-500">{item.variantName}</p>}
                    <p className="text-gray-400">×{item.quantity}</p>
                  </div>
                  <span className="font-semibold text-gray-900">{formatPrice(item.totalPrice)}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 flex justify-between border-t border-gray-100 pt-4 font-bold text-gray-900">
              <span>Total</span>
              <span>{formatPrice(orderQuery.data.total)}</span>
            </div>
          </div>
        </>
      )}

      {orderQuery.isError && (
        <p className="mt-6 text-sm text-gray-500">
          Tu pago se procesó correctamente, pero no pudimos cargar los detalles ahora mismo. Revisa tu email de confirmación.
        </p>
      )}

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Link
          to={`/${slug}/mis-pedidos`}
          className="rounded-xl border border-gray-200 px-6 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50"
        >
          Ver mis pedidos
        </Link>
        <Link
          to={`/${slug}/productos`}
          className="rounded-xl bg-primary-600 px-6 py-3 text-sm font-semibold text-white hover:bg-primary-700"
        >
          Seguir comprando
        </Link>
      </div>
    </div>
  );
}

