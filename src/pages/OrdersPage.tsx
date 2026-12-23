import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { onValue, ref } from 'firebase/database';
import { ChevronDownIcon } from '@heroicons/react/24/outline';
import LoginPrompt from '../components/LoginPrompt';
import MediaImage from '../components/MediaImage';
import Spinner from '../components/Spinner';
import { countryLabel } from '../config/countries';
import { paymentStatusColor } from '../config/payments';
import { useUser } from '../contexts/UserContext';
import { database } from '../firebase/firebaseConfig';
import { formatDate, formatXAF } from '../lib/format';
import { canPayOnline, getLineItems, normalizeStatus, orderRecipient, statusColor, toList } from '../lib/orders';

const OrdersPage = () => {
  const { currentUser, loading: userLoading } = useUser();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!currentUser) return;
    return onValue(ref(database, `users/${currentUser.uid}/orders`), (snapshot) => {
      const list = toList(snapshot.val());
      // Les plus récentes d'abord
      list.sort((a: any, b: any) => String(b.order_date || '').localeCompare(String(a.order_date || '')));
      setOrders(list);
      setLoading(false);
    });
  }, [currentUser]);

  if (userLoading) return <Spinner />;
  if (!currentUser) {
    return <LoginPrompt title="Vos commandes" message="Veuillez vous connecter pour voir vos commandes." />;
  }
  if (loading) return <Spinner label="Chargement des commandes…" />;

  if (orders.length === 0) {
    return (
      <div className="container py-16 text-center">
        <h1 className="page-title mb-3">Vos commandes</h1>
        <p className="mb-6 text-gray-600">Vous n'avez pas encore passé de commande.</p>
        <Link to="/products" className="btn btn-primary">
          Commencer vos achats
        </Link>
      </div>
    );
  }

  return (
    <div className="container py-8">
      <h1 className="page-title mb-6">Vos commandes</h1>

      <div className="space-y-4">
        {orders.map((order) => {
          const items = getLineItems(order);
          const isExpanded = Boolean(expanded[order.id]);
          return (
            <article key={order.id} className="card overflow-hidden">
              <button
                type="button"
                className="block w-full p-5 text-left transition-colors hover:bg-gray-50"
                onClick={() => setExpanded((prev) => ({ ...prev, [order.id]: !prev[order.id] }))}
                aria-expanded={isExpanded}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold">Commande n° {order.orderNumber ?? order.id}</h2>
                    <p className="mt-1 text-sm text-gray-500">{formatDate(order.order_date)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`badge ${statusColor(order.status)}`}>{normalizeStatus(order.status)}</span>
                    {order.payment_status && (
                      <span className={`badge ${paymentStatusColor(order.payment_status)}`}>
                        Paiement : {order.payment_status}
                      </span>
                    )}
                    <ChevronDownIcon
                      className={`h-5 w-5 text-gray-500 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                    />
                  </div>
                </div>
                <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="font-semibold text-gray-500">Destinataire</dt>
                    <dd>{orderRecipient(order) || 'Non précisé'}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-gray-500">Pays de livraison</dt>
                    <dd>{countryLabel(order.delivery_country) || 'Non précisé'}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-gray-500">Total</dt>
                    <dd className="font-bold">{formatXAF(order.total)}</dd>
                  </div>
                </dl>
              </button>

              {canPayOnline(order) && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 bg-amber-50 px-5 py-3">
                  <p className="text-sm text-amber-900">En attente de votre paiement pour être lancée.</p>
                  <Link to={`/orders/${order.id}/pay`} className="btn btn-primary btn-sm">
                    Payer maintenant
                  </Link>
                </div>
              )}

              {isExpanded && (
                <div className="border-t border-gray-100 px-5 py-4">
                  <h3 className="mb-3 font-semibold">Articles ({items.length})</h3>
                  <ul className="space-y-3">
                    {items.map((item) => (
                      <li key={item.key} className="flex items-center justify-between gap-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <MediaImage
                            src={item.image}
                            alt={item.name}
                            width={96}
                            height={96}
                            className="h-12 w-12 shrink-0 rounded object-cover"
                          />
                          <div className="min-w-0">
                            <p className="font-medium">{item.name}</p>
                            <p className="text-sm text-gray-500">Quantité : {item.quantity}</p>
                          </div>
                        </div>
                        <p className="shrink-0 font-medium">{formatXAF(item.price * item.quantity)}</p>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4 text-right">
                    <Link to={`/orders/${order.id}`} className="text-sm font-medium text-primary hover:underline">
                      Voir les détails complets →
                    </Link>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
};

export default OrdersPage;
