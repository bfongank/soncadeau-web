import { Link, Navigate, useLocation } from 'react-router-dom';
import { CheckCircleIcon } from '@heroicons/react/24/outline';
import PaymentInstructions from '../components/PaymentInstructions';
import { paymentMethodLabel } from '../config/payments';
import { formatXAF } from '../lib/format';

const ThankYouPage = () => {
  const { state } = useLocation();

  if (!state?.orderNumber) return <Navigate to="/" replace />;

  return (
    <div className="container flex justify-center py-12">
      <div className="card w-full max-w-lg p-8 text-center">
        <CheckCircleIcon className="mx-auto mb-4 h-16 w-16 text-green-500" />
        <h1 className="mb-3 text-2xl font-bold sm:text-3xl">Merci pour votre commande !</h1>
        <p className="mb-6 text-gray-600">
          Votre commande n° <strong>{state.orderNumber}</strong> a bien été enregistrée.
        </p>

        <dl className="mb-6 space-y-2 rounded-lg bg-gray-50 p-4 text-left text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-gray-600">Total</dt>
            <dd className="font-semibold">{formatXAF(state.total)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-gray-600">Mode de paiement</dt>
            <dd className="font-semibold">{paymentMethodLabel(state.paymentMethod)}</dd>
          </div>
        </dl>

        <PaymentInstructions methodId={state.paymentMethod} total={state.total} orderNumber={state.orderNumber} />

        <div className="mt-6 space-y-3">
          <Link to={state.orderId ? `/orders/${state.orderId}` : '/orders'} className="btn btn-primary w-full">
            Voir ma commande
          </Link>
          <Link to="/products" className="btn btn-ghost w-full">
            Continuer mes achats
          </Link>
        </div>
      </div>
    </div>
  );
};

export default ThankYouPage;
