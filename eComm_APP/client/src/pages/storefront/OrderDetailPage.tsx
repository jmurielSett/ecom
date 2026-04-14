import { Link, useParams } from 'react-router-dom';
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

function formatPrice(cents: number) {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

export default function OrderDetailPage() {
  const slug = useStoreSlug();
  const { orderId } = useParams<{ orderId: string }>();
  const { user, isLoading: authLoading } = useAuth();

  const orderQuery = trpc.orders.getMyOrder.useQuery(
    { orderId: orderId! },
    { enabled: !!user && !!orderId },
  );

  if (authLoading) return <div className="flex justify-center py-32"><Spinner /></div>;

  if (!user) {
    return (
      <div className="py-20 text-center">
        <p className="text-gray-500">Debes iniciar sesión para ver este pedido.</p>
        <Link to={`/${slug}/login`} className="mt-4 inline-block text-primary-600 hover:underline">Iniciar sesión</Link>
      </div>
    );
  }

  if (orderQuery.isLoading) return <div className="flex justify-center py-32"><Spinner /></div>;
  if (orderQuery.isError || !orderQuery.data) {
    return (
      <div className="py-32 text-center">
        <p className="text-gray-500">Pedido no encontrado.</p>
        <Link to={`/${slug}/mis-pedidos`} className="mt-4 inline-block text-primary-600 hover:underline">← Mis pedidos</Link>
      </div>
    );
  }

  const order = orderQuery.data;
  const addr = order.shippingAddress;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Breadcrumb */}
      <nav className="mb-6 flex items-center gap-2 text-sm text-gray-400">
        <Link to={`/${slug}/mis-pedidos`} className="hover:text-gray-600">← Mis pedidos</Link>
        <span>/</span>
        <span className="text-gray-700">{order.orderNumber}</span>
      </nav>

      <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
        {/* Cabecera */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-gray-900">{order.orderNumber}</h1>
            <p className="mt-1 text-sm text-gray-500">
              {new Date(order.createdAt).toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric' })}
            </p>
          </div>
          <span className="rounded-full bg-green-50 px-3 py-1 text-sm font-medium text-green-700">
            {STATUS_LABELS[order.status] ?? order.status}
          </span>
        </div>

        {/* Items */}
        <div className="mt-6 divide-y divide-gray-50">
          {order.items.map((item) => (
            <div key={item.id} className="flex justify-between py-3">
              <div>
                <p className="text-sm font-medium text-gray-900">{item.productName}</p>
                {item.variantName && <p className="text-xs text-gray-500">{item.variantName}</p>}
                <p className="text-xs text-gray-400">x{item.quantity} × {formatPrice(item.unitPrice)}</p>
              </div>
              <span className="text-sm font-semibold text-gray-900">{formatPrice(item.totalPrice)}</span>
            </div>
          ))}
        </div>

        {/* Resumen de costes */}
        <div className="mt-4 space-y-1.5 border-t border-gray-100 pt-4 text-sm">
          <div className="flex justify-between text-gray-600">
            <span>Subtotal</span><span>{formatPrice(order.subtotal)}</span>
          </div>
          {order.shippingAmount > 0 && (
            <div className="flex justify-between text-gray-600">
              <span>Envío</span><span>{formatPrice(order.shippingAmount)}</span>
            </div>
          )}
          {order.discountAmount > 0 && (
            <div className="flex justify-between text-green-600">
              <span>Descuento</span><span>-{formatPrice(order.discountAmount)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-gray-100 pt-2 font-bold text-gray-900">
            <span>Total</span><span>{formatPrice(order.total)}</span>
          </div>
        </div>

        {/* Dirección de envío */}
        {addr && (
          <div className="mt-6 rounded-xl bg-gray-50 p-4 text-sm text-gray-600">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Dirección de envío</p>
            <p className="font-medium text-gray-800">{addr.firstName} {addr.lastName}</p>
            <p>{addr.addressLine1}{addr.addressLine2 ? `, ${addr.addressLine2}` : ''}</p>
            <p>{addr.postalCode} {addr.city}{addr.province ? `, ${addr.province}` : ''}</p>
            <p>{addr.country}</p>
            {addr.phone && <p>{addr.phone}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
