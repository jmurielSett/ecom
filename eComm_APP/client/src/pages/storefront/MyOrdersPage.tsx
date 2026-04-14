import { Link } from 'react-router-dom';
import { Spinner } from '../../components/ui/Spinner';
import { useAuth } from '../../hooks/useAuth';
import { useStoreSlug } from '../../hooks/useStore';
import { trpc } from '../../lib/trpc';

const STATUS_LABELS: Record<string, string> = {
  PENDING_PAYMENT: 'Pendiente de pago',
  PAYMENT_FAILED:  'Pago fallido',
  CONFIRMED:       'Confirmado',
  PROCESSING:      'Procesando',
  SHIPPED:         'Enviado',
  DELIVERED:       'Entregado',
  CANCELLED:       'Cancelado',
  REFUNDED:        'Reembolsado',
};

const STATUS_COLORS: Record<string, string> = {
  PENDING_PAYMENT: 'bg-yellow-50 text-yellow-700',
  PAYMENT_FAILED:  'bg-red-50 text-red-700',
  CONFIRMED:       'bg-blue-50 text-blue-700',
  PROCESSING:      'bg-blue-50 text-blue-700',
  SHIPPED:         'bg-purple-50 text-purple-700',
  DELIVERED:       'bg-green-50 text-green-700',
  CANCELLED:       'bg-gray-50 text-gray-700',
  REFUNDED:        'bg-orange-50 text-orange-700',
};

function formatPrice(cents: number) {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

export default function MyOrdersPage() {
  const slug = useStoreSlug();
  const { user, isLoading: authLoading } = useAuth();

  const ordersQuery = trpc.orders.listMyOrders.useQuery(undefined, {
    enabled: !!user,
  });

  if (authLoading) return <div className="flex justify-center py-32"><Spinner /></div>;

  if (!user) {
    return (
      <div className="py-20 text-center">
        <p className="text-gray-500">Debes iniciar sesión para ver tus pedidos.</p>
        <Link to={`/${slug}/login`} className="mt-4 inline-block text-primary-600 hover:underline">Iniciar sesión</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="mb-8 text-2xl font-bold text-gray-900">Mis pedidos</h1>

      {ordersQuery.isLoading && <div className="flex justify-center py-16"><Spinner /></div>}
      {ordersQuery.isError && <p className="text-center text-red-500">Error al cargar los pedidos.</p>}

      {ordersQuery.data && (
        ordersQuery.data.items.length === 0
          ? <p className="py-16 text-center text-gray-400">Aún no tienes pedidos.</p>
          : <div className="space-y-4">
              {ordersQuery.data.items.map((order) => (
                <Link
                  key={order.id}
                  to={`/${slug}/mis-pedidos/${order.id}`}
                  className="flex items-center justify-between rounded-xl border border-gray-100 bg-white p-5 shadow-sm transition hover:shadow-md"
                >
                  <div>
                    <p className="font-semibold text-gray-900">{order.orderNumber}</p>
                    <p className="mt-0.5 text-sm text-gray-500">
                      {new Date(order.createdAt).toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric' })}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className={`rounded-full px-3 py-1 text-xs font-medium ${STATUS_COLORS[order.status] ?? 'bg-gray-50 text-gray-600'}`}>
                      {STATUS_LABELS[order.status] ?? order.status}
                    </span>
                    <span className="font-bold text-gray-900">{formatPrice(order.total)}</span>
                    <svg className="h-4 w-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </Link>
              ))}
            </div>
      )}
    </div>
  );
}
