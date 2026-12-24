import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircleIcon, ClipboardDocumentIcon } from '@heroicons/react/24/outline';
import LoginPrompt from '../components/LoginPrompt';
import Spinner from '../components/Spinner';
import { formatAmount, getPaymentMethods, PaymentMethodId } from '../config/payments';
import { useUser } from '../contexts/UserContext';
import { brandForOrder, SON_CADEAU } from '../config/brands';
import { usePageBrand } from '../contexts/BrandContext';
import { useCurrency } from '../contexts/CurrencyContext';
import { fetchOrder, invalidate, Order, watch } from '../lib/data';
import { canPayOnline } from '../lib/orders';
import { callFunction } from '../lib/paymentApi';

const env = import.meta.env;

interface InteracDetails {
  reference: string;
  amount: number;
  currency: string;
  email: string;
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Une erreur est survenue.');

// ---------- Notch Pay ----------
const NotchPayPanel = ({ orderId, returning }: { orderId: string; returning: boolean }) => {
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(returning);
  const [message, setMessage] = useState('');

  // Au retour de la page Notch Pay : on demande la confirmation au serveur,
  // plusieurs fois si l'opérateur met un peu de temps à valider.
  useEffect(() => {
    if (!returning) return;
    let stopped = false;
    let attempts = 0;
    const check = async () => {
      attempts += 1;
      try {
        const result = await callFunction('payment-verify', { orderId });
        if (result.status === 'paid') invalidate('orders');
        if (stopped || result.status === 'paid') return;
        if (result.status === 'failed') {
          setMessage(result.message || "Le paiement n'a pas abouti.");
          setChecking(false);
          return;
        }
      } catch (error) {
        if (stopped) return;
        setMessage(errorText(error));
      }
      if (attempts >= 24) {
        setChecking(false);
        setMessage('Le paiement n’est pas encore confirmé. S’il a bien été débité, votre commande sera validée automatiquement.');
      } else {
        timer = window.setTimeout(check, 5000);
      }
    };
    let timer = window.setTimeout(check, 0);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [orderId, returning]);

  const start = async () => {
    setBusy(true);
    setMessage('');
    try {
      const result = await callFunction('payment-create', { orderId, method: 'notchpay' });
      if (result.redirectUrl) window.location.assign(result.redirectUrl);
      else setBusy(false);
    } catch (error) {
      setMessage(errorText(error));
      setBusy(false);
    }
  };

  if (checking) return <Spinner label="Vérification de votre paiement…" />;

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">
        Vous allez être redirigé vers la page sécurisée de Notch Pay pour payer par Mobile Money ou par carte, puis
        ramené ici.
      </p>
      {message && <p className="alert alert-warning">{message}</p>}
      <button type="button" className="btn btn-primary w-full py-3" onClick={start} disabled={busy}>
        {busy ? 'Redirection…' : 'Payer maintenant'}
      </button>
    </div>
  );
};

// ---------- PayPal ----------
const loadPayPal = (clientId: string, currency: string, namespace: string): Promise<any> =>
  new Promise((resolve, reject) => {
    const existing = (window as any)[namespace];
    if (existing) return resolve(existing);
    const script = document.createElement('script');
    script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=${currency}&intent=capture`;
    script.dataset.namespace = namespace;
    script.onload = () => resolve((window as any)[namespace]);
    // PayPal répond par une erreur quand le Client ID ou la devise sont refusés : le
    // navigateur ne distingue pas ce cas d'un blocage, d'où les deux pistes du message
    script.onerror = () => {
      script.remove();
      reject(
        new Error(
          'PayPal n’a pas pu se charger : il est bloqué par le navigateur (bloqueur de publicités, connexion) ou il a refusé l’identifiant du compte marchand. Réessayez ou contactez-nous.',
        ),
      );
    };
    document.head.appendChild(script);
  });

const PayPalPanel = ({ orderId, method }: { orderId: string; method: 'paypal_eu' | 'paypal_us' }) => {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState('');
  const rawClientId = (method === 'paypal_eu' ? env.VITE_PAYPAL_CLIENT_ID_EU : env.VITE_PAYPAL_CLIENT_ID_US) as string | undefined;
  // Espaces et guillemets recopiés par erreur dans la variable
  const clientId = rawClientId?.trim().replace(/^["']|["']$/g, '');
  // Un Client ID PayPal est une longue suite de lettres, chiffres, tirets : ni courriel ni secret tronqué
  const invalidClientId = Boolean(clientId) && !/^[A-Za-z0-9_-]{40,}$/.test(clientId as string);
  const currency = method === 'paypal_eu' ? 'EUR' : 'USD';

  useEffect(() => {
    if (!clientId || invalidClientId) return;
    let cancelled = false;
    let buttons: any;
    loadPayPal(clientId, currency, `paypal_${currency}`)
      .then((paypal) => {
        if (cancelled || !container.current) return;
        buttons = paypal.Buttons({
          style: { layout: 'vertical', label: 'pay' },
          createOrder: async () => {
            setMessage('');
            const result = await callFunction('payment-create', { orderId, method });
            if (!result.paypalOrderId) throw new Error('Paiement déjà enregistré.');
            return result.paypalOrderId;
          },
          onApprove: async (data: { orderID: string }) => {
            const result = await callFunction('payment-verify', { orderId, paypalOrderId: data.orderID });
            invalidate('orders');
            if (result.status !== 'paid') setMessage(result.message || 'Le paiement est en cours de vérification par PayPal.');
          },
          onError: (error: unknown) => setMessage(errorText(error)),
        });
        buttons.render(container.current);
        setReady(true);
      })
      .catch((error) => !cancelled && setMessage(errorText(error)));
    return () => {
      cancelled = true;
      buttons?.close?.();
    };
  }, [clientId, currency, method, orderId]);

  if (!clientId) return <p className="alert alert-error">Le paiement PayPal n’est pas encore configuré pour cette région.</p>;
  if (invalidClientId) {
    return (
      <p className="alert alert-error">
        Le paiement PayPal est mal configuré pour cette région : l’identifiant enregistré n’est pas un Client ID PayPal.
        Contactez-nous pour finaliser votre commande.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">Payez avec votre compte PayPal ou par carte bancaire.</p>
      {message && <p className="alert alert-warning">{message}</p>}
      {!ready && !message && <Spinner label="Chargement de PayPal…" />}
      <div ref={container} />
    </div>
  );
};

// ---------- Interac ----------
const CopyRow = ({ label, value, display }: { label: string; value: string; display?: string }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* presse-papiers indisponible : la valeur reste sélectionnable */
    }
  };
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-gray-50 px-4 py-3">
      <div className="min-w-0">
        <p className="text-xs text-gray-500">{label}</p>
        <p className="select-all break-all text-base font-bold text-gray-900">{display ?? value}</p>
      </div>
      <button type="button" onClick={copy} className="btn btn-outline btn-xs shrink-0">
        <ClipboardDocumentIcon className="h-4 w-4" />
        {copied ? 'Copié' : 'Copier'}
      </button>
    </div>
  );
};

const InteracPanel = ({ orderId }: { orderId: string }) => {
  const [details, setDetails] = useState<InteracDetails | null>(null);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setMessage('');
    try {
      const result = await callFunction('payment-create', { orderId, method: 'interac' });
      if (result.interac) setDetails(result.interac);
    } catch (error) {
      setMessage(errorText(error));
    }
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);

  if (message) {
    return (
      <div className="space-y-3">
        <p className="alert alert-error">{message}</p>
        <button type="button" className="btn btn-outline" onClick={load}>
          Réessayer
        </button>
      </div>
    );
  }
  if (!details) return <Spinner label="Préparation de votre virement…" />;

  return (
    <div className="space-y-4">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-gray-700">
        <li>Dans votre application bancaire, envoyez un <strong>Virement Interac</strong> au courriel ci-dessous.</li>
        <li>Saisissez le <strong>montant exact</strong>.</li>
        <li>
          Inscrivez le <strong>code de référence</strong> dans le champ « Message » du virement : c’est lui qui relie
          le virement à votre commande.
        </li>
      </ol>
      <div className="space-y-2">
        <CopyRow label="Destinataire (courriel)" value={details.email} />
        <CopyRow
          label="Montant exact"
          value={details.amount.toFixed(2)}
          display={formatAmount(details.amount, details.currency)}
        />
        <CopyRow label="Code à mettre dans le message" value={details.reference} />
      </div>
      <p className="alert alert-info">
        Le dépôt est automatique : aucune question de sécurité ne vous sera demandée. Cette page se met à jour toute
        seule dès que le virement est reçu, en général en quelques minutes (parfois jusqu’à 30 minutes selon votre
        banque). Vous pouvez la fermer : votre commande sera validée de la même façon.
      </p>
      <p className="flex items-center gap-2 text-sm text-gray-500">
        <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
        En attente de votre virement…
      </p>
      <p className="text-xs text-gray-500">
        Une capture d’écran ou un courriel transféré ne valide pas une commande : seul le dépôt reçu par notre banque
        compte.
      </p>
    </div>
  );
};

// ---------- Page ----------
const PaymentPage = () => {
  const { id = '' } = useParams();
  const [searchParams] = useSearchParams();
  const { currentUser, loading: userLoading } = useUser();
  const { formatPrice } = useCurrency();
  const [order, setOrder] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [method, setMethod] = useState<PaymentMethodId | ''>('');

  // La commande est relue toutes les 4 secondes : la page change d'elle-même
  // dès que le serveur a validé le paiement.
  useEffect(() => {
    if (!currentUser || !id) return;
    const done = (data: Order | null) => {
      setOrder(data);
      setLoading(false);
    };
    return watch('orders', () => fetchOrder(id), done, { onError: () => setLoading(false), poll: 4000 });
  }, [currentUser, id]);

  // Commande passée du Canada pour le Canada : enseigne GMT Elite
  usePageBrand(order ? brandForOrder(order) : SON_CADEAU);

  const methods = order ? getPaymentMethods(order.payment_country_code) : [];
  const methodIds = methods.map((item) => item.id).join(',');

  useEffect(() => {
    if (!order || method) return;
    const ids = methodIds.split(',') as PaymentMethodId[];
    setMethod(ids.includes(order.payment_method) ? order.payment_method : ids[0] || '');
  }, [order, method, methodIds]);

  if (userLoading) return <Spinner />;
  if (!currentUser) return <LoginPrompt title="Paiement" message="Veuillez vous connecter pour payer votre commande." />;
  if (loading) return <Spinner />;

  if (!order) {
    return (
      <div className="container py-16 text-center">
        <h1 className="page-title mb-4">Commande introuvable</h1>
        <Link to="/orders" className="btn btn-primary">
          Mes commandes
        </Link>
      </div>
    );
  }

  const number = order.orderNumber ?? id;

  if (order.payment_status === 'Payé') {
    return (
      <div className="container flex justify-center py-12">
        <div className="card w-full max-w-lg p-8 text-center">
          <CheckCircleIcon className="mx-auto mb-4 h-16 w-16 text-green-500" />
          <h1 className="mb-3 text-2xl font-bold sm:text-3xl">Paiement reçu, merci !</h1>
          <p className="mb-6 text-gray-600">
            Votre commande n° <strong>{number}</strong> est confirmée et part en préparation.
          </p>
          <div className="space-y-3">
            <Link to={`/orders/${id}`} className="btn btn-primary w-full">
              Voir ma commande
            </Link>
            <Link to="/products" className="btn btn-ghost w-full">
              Continuer mes achats
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!canPayOnline(order)) {
    return (
      <div className="container py-16 text-center">
        <h1 className="page-title mb-3">Commande n° {number}</h1>
        <p className="mb-6 text-gray-600">Cette commande ne peut pas être payée en ligne.</p>
        <Link to={`/orders/${id}`} className="btn btn-primary">
          Voir la commande
        </Link>
      </div>
    );
  }

  return (
    <div className="container flex justify-center py-8">
      <div className="w-full max-w-xl space-y-6">
        <div>
          <h1 className="page-title">Paiement</h1>
          <p className="mt-1 text-sm text-gray-600">
            Commande n° <strong>{number}</strong> — total <strong>{formatPrice(order.total)}</strong>
          </p>
        </div>

        <section className="card space-y-5 p-6">
          {methods.length > 1 && (
            <div className="flex gap-2" role="tablist" aria-label="Moyen de paiement">
              {methods.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={method === item.id}
                  onClick={() => setMethod(item.id)}
                  className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                    method === item.id ? 'border-primary bg-pink-50 text-primary' : 'border-gray-200 text-gray-600 hover:border-gray-300'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}

          <div key={method} className="fade-in">
          {method === 'notchpay' && <NotchPayPanel orderId={id} returning={searchParams.get('retour') === 'notchpay'} />}
          {(method === 'paypal_eu' || method === 'paypal_us') && <PayPalPanel key={method} orderId={id} method={method} />}
          {method === 'interac' && <InteracPanel orderId={id} />}
          </div>
        </section>

        <p className="text-center text-sm text-gray-500">
          Votre commande n’est prise en charge qu’une fois le paiement confirmé.
        </p>
      </div>
    </div>
  );
};

export default PaymentPage;
