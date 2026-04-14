import {
    CardElement,
    Elements,
    useElements,
    useStripe,
} from '@stripe/react-stripe-js';
import { loadStripe } from '@stripe/stripe-js';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Spinner } from '../../components/ui/Spinner';
import { useCart } from '../../hooks/useCart';
import { useStoreSlug } from '../../hooks/useStore';
import { trpc } from '../../lib/trpc';

// ── Stripe instance (cargado una sola vez) ────────────────────────────────

const stripePromise = loadStripe(
  import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY ?? '',
);

// ── Tipos ─────────────────────────────────────────────────────────────────

interface AddressForm {
  firstName: string;
  lastName: string;
  email: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  province: string;
  postalCode: string;
  country: string;
  phone: string;
}

const EMPTY_ADDRESS: AddressForm = {
  firstName: '', lastName: '', email: '',
  addressLine1: '', addressLine2: '',
  city: '', province: '', postalCode: '',
  country: 'ES', phone: '',
};

function formatPrice(cents: number) {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

// ── Paso 1: Formulario de dirección ───────────────────────────────────────

function AddressStep({
  address,
  onChange,
  onNext,
}: {
  address: AddressForm;
  onChange: (addr: AddressForm) => void;
  onNext: () => void;
}) {
  const set = (key: keyof AddressForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    onChange({ ...address, [key]: e.target.value });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onNext();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Nombre</label>
          <input type="text" required value={address.firstName} onChange={set('firstName')} className="input" />
        </div>
        <div>
          <label className="label">Apellidos</label>
          <input type="text" required value={address.lastName} onChange={set('lastName')} className="input" />
        </div>
      </div>
      <div>
        <label className="label">Email</label>
        <input type="email" required value={address.email} onChange={set('email')} className="input" />
      </div>
      <div>
        <label className="label">Dirección</label>
        <input type="text" required value={address.addressLine1} onChange={set('addressLine1')} className="input" />
      </div>
      <div>
        <label className="label">Dirección (línea 2, opcional)</label>
        <input type="text" value={address.addressLine2} onChange={set('addressLine2')} className="input" />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Ciudad</label>
          <input type="text" required value={address.city} onChange={set('city')} className="input" />
        </div>
        <div>
          <label className="label">Código postal</label>
          <input type="text" required value={address.postalCode} onChange={set('postalCode')} className="input" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Provincia</label>
          <input type="text" value={address.province} onChange={set('province')} className="input" />
        </div>
        <div>
          <label className="label">País</label>
          <select value={address.country} onChange={set('country')} className="input">
            <option value="ES">España</option>
            <option value="FR">Francia</option>
            <option value="DE">Alemania</option>
            <option value="IT">Italia</option>
            <option value="PT">Portugal</option>
            <option value="GB">Reino Unido</option>
            <option value="US">Estados Unidos</option>
          </select>
        </div>
      </div>
      <div>
        <label className="label">Teléfono (opcional)</label>
        <input type="tel" value={address.phone} onChange={set('phone')} className="input" />
      </div>
      <button type="submit" className="w-full rounded-xl bg-primary-600 py-3 text-sm font-semibold text-white hover:bg-primary-700">
        Continuar al pago →
      </button>
    </form>
  );
}

// ── Paso 2: Pago Stripe ────────────────────────────────────────────────────

function PaymentStep({
  clientSecret,
  orderId,
  cart,
  address,
  onBack,
}: {
  clientSecret: string;
  orderId: string;
  cart: NonNullable<ReturnType<typeof useCart>['cart']>;
  address: AddressForm;
  onBack: () => void;
}) {
  const slug = useStoreSlug();
  const navigate = useNavigate();
  const stripe = useStripe();
  const elements = useElements();
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;

    setIsProcessing(true);
    setError(null);

    const card = elements.getElement(CardElement);
    if (!card) { setIsProcessing(false); return; }

    const { error: stripeError, paymentIntent } = await stripe.confirmCardPayment(clientSecret, {
      payment_method: {
        card,
        billing_details: {
          name: `${address.firstName} ${address.lastName}`,
          email: address.email,
        },
      },
    });

    if (stripeError) {
      setError(stripeError.message ?? 'Error al procesar el pago');
      setIsProcessing(false);
      return;
    }

    if (paymentIntent?.status === 'succeeded') {
      navigate(`/${slug}/confirmacion/${orderId}`);
    } else {
      setError('El pago no se pudo completar. Inténtalo de nuevo.');
      setIsProcessing(false);
    }
  };

  return (
    <form onSubmit={handlePay} className="space-y-6">
      <div>
        <label className="mb-2 block text-sm font-medium text-gray-700">Datos de tarjeta</label>
        <div className="rounded-xl border border-gray-200 bg-white px-4 py-3">
          <CardElement options={{ style: { base: { fontSize: '14px', color: '#1f2937' } } }} />
        </div>
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-600">{error}</p>
      )}

      <div className="rounded-xl bg-gray-50 p-4 text-sm text-gray-600">
        <div className="flex justify-between font-bold text-gray-900">
          <span>Total a pagar</span>
          <span>{formatPrice(cart.subtotal)}</span>
        </div>
      </div>

      <div className="flex gap-3">
        <button type="button" onClick={onBack} className="rounded-xl border border-gray-200 px-5 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50">
          ← Atrás
        </button>
        <button
          type="submit"
          disabled={isProcessing || !stripe}
          className="flex-1 rounded-xl bg-primary-600 py-3 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-60"
        >
          {isProcessing ? 'Procesando…' : `Pagar ${formatPrice(cart.subtotal)}`}
        </button>
      </div>

      <div className="flex items-center justify-center gap-2 text-xs text-gray-400">
        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
        </svg>
        Pago seguro cifrado con SSL
      </div>
    </form>
  );
}

// ── CheckoutInner (necesita Stripe Context) ────────────────────────────────

function CheckoutInner() {
  const slug = useStoreSlug();
  const { cart, isLoading: cartLoading } = useCart();
  const [step, setStep] = useState<'address' | 'payment'>('address');
  const [address, setAddress] = useState<AddressForm>(EMPTY_ADDRESS);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);

  const createIntent = trpc.checkout.createIntent.useMutation({
    onSuccess: (data) => {
      if (data) {
        setClientSecret(data.clientSecret);
        setOrderId(data.orderId);
        setStep('payment');
      }
    },
  });

  if (cartLoading) return <div className="flex justify-center py-32"><Spinner /></div>;

  if (!cart || cart.items.length === 0) {
    return (
      <div className="py-20 text-center">
        <p className="text-gray-500">Tu carrito está vacío.</p>
        <Link to={`/${slug}/productos`} className="mt-4 inline-block text-primary-600 hover:underline">Ir al catálogo</Link>
      </div>
    );
  }

  const handleAddressNext = () => {
    createIntent.mutate({
      currency: 'EUR',
      shippingAddress: {
        firstName:    address.firstName,
        lastName:     address.lastName,
        addressLine1: address.addressLine1,
        addressLine2: address.addressLine2 || null,
        city:         address.city,
        province:     address.province || null,
        postalCode:   address.postalCode,
        country:      address.country,
        phone:        address.phone || null,
      },
      items: cart.items.map((item) => ({
        productVariantId: item.productVariantId,
        productName:      item.productName,
        variantName:      item.variantName,
        quantity:         item.quantity,
        unitPrice:        item.unitPrice,
      })),
    });
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="mb-8 text-2xl font-bold text-gray-900">Pagar</h1>

      <div className="grid gap-8 lg:grid-cols-3">
        {/* Formulario */}
        <div className="lg:col-span-2">
          {/* Indicador de paso */}
          <div className="mb-6 flex gap-2 text-sm">
            <span className={`font-semibold ${step === 'address' ? 'text-primary-600' : 'text-gray-400'}`}>
              1. Dirección
            </span>
            <span className="text-gray-300">/</span>
            <span className={`font-semibold ${step === 'payment' ? 'text-primary-600' : 'text-gray-400'}`}>
              2. Pago
            </span>
          </div>

          {step === 'address' && (
            <>
              <AddressStep address={address} onChange={setAddress} onNext={handleAddressNext} />
              {createIntent.isPending && <div className="mt-4 flex justify-center"><Spinner /></div>}
              {createIntent.isError && (
                <p className="mt-3 rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-600">
                  {createIntent.error.message}
                </p>
              )}
            </>
          )}

          {step === 'payment' && clientSecret && orderId && (
            <Elements stripe={stripePromise} options={{ clientSecret }}>
              <PaymentStep
                clientSecret={clientSecret}
                orderId={orderId}
                cart={cart}
                address={address}
                onBack={() => setStep('address')}
              />
            </Elements>
          )}
        </div>

        {/* Resumen del pedido */}
        <div className="sticky top-24 h-fit rounded-xl border border-gray-100 bg-white p-5 shadow-sm text-sm">
          <h2 className="mb-4 font-semibold text-gray-900">Resumen</h2>
          <div className="space-y-2">
            {cart.items.map((item) => (
              <div key={item.id} className="flex justify-between text-gray-600">
                <span className="line-clamp-1 flex-1 pr-2">{item.productName} ×{item.quantity}</span>
                <span className="shrink-0">{formatPrice(item.quantity * item.unitPrice)}</span>
              </div>
            ))}
            <div className="my-2 border-t border-gray-100" />
            <div className="flex justify-between font-bold text-gray-900">
              <span>Total</span>
              <span>{formatPrice(cart.subtotal)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── CheckoutPage ──────────────────────────────────────────────────────────

export default function CheckoutPage() {
  return (
    <Elements stripe={stripePromise}>
      <CheckoutInner />
    </Elements>
  );
}

