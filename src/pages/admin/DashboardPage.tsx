import { useEffect, useState } from 'react';
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { Link } from 'react-router-dom';
import { onValue, ref } from 'firebase/database';
import Spinner from '../../components/Spinner';
import { paymentStatusColor } from '../../config/payments';
import { database } from '../../firebase/firebaseConfig';
import { formatDate, formatXAF } from '../../lib/format';
import { AWAITING_PAYMENT, normalizeStatus, statusColor, toList } from '../../lib/orders';

const DashboardPage = () => {
  const [orders, setOrders] = useState<any[] | null>(null);
  const [productCount, setProductCount] = useState<number | null>(null);
  const [customerCount, setCustomerCount] = useState<number | null>(null);
  const [toReview, setToReview] = useState(0);
  const [mailboxError, setMailboxError] = useState('');

  useEffect(() => {
    const offOrders = onValue(ref(database, 'orders'), (snapshot) => setOrders(toList(snapshot.val())));
    const offProducts = onValue(ref(database, 'products'), (snapshot) =>
      setProductCount(toList(snapshot.val()).length),
    );
    const offUsers = onValue(ref(database, 'users'), (snapshot) => setCustomerCount(toList(snapshot.val()).length));
    // Virements Interac à valider à la main et état de la relève de la boîte courriel
    const offInbox = onValue(
      ref(database, 'interacInbox'),
      (snapshot) => setToReview(toList<{ status?: string }>(snapshot.val()).filter((entry) => entry.status === 'review').length),
      () => setToReview(0),
    );
    const offState = onValue(
      ref(database, 'interacState/lastError'),
      (snapshot) => setMailboxError(snapshot.val() || ''),
      () => setMailboxError(''),
    );
    return () => {
      offInbox();
      offState();
      offOrders();
      offProducts();
      offUsers();
    };
  }, []);

  if (orders === null || productCount === null || customerCount === null) return <Spinner />;

  const active = orders.filter((order) => !['Annulé', 'Remboursé'].includes(normalizeStatus(order.status)));
  const inProgress = active.filter((order) => normalizeStatus(order.status) === 'En traitement');
  const awaitingPayment = active.filter(
    (order) =>
      normalizeStatus(order.status) === AWAITING_PAYMENT ||
      (normalizeStatus(order.status) === 'En traitement' && (order.payment_status || 'En attente') === 'En attente'),
  );
  const paidRevenue = active
    .filter((order) => order.payment_status === 'Payé')
    .reduce((sum, order) => sum + (Number(order.total) || 0), 0);
  const recent = [...orders]
    .sort((a, b) => String(b.order_date || '').localeCompare(String(a.order_date || '')))
    .slice(0, 6);

  const stats = [
    { label: 'Commandes à traiter', value: inProgress.length, to: '/admin/orders?status=En traitement' },
    { label: 'Paiements en attente', value: awaitingPayment.length, to: '/admin/orders?payment=En attente' },
    { label: 'Encaissé (commandes payées)', value: formatXAF(paidRevenue), to: '/admin/orders?payment=Payé' },
    { label: 'Produits', value: productCount, to: '/admin/products' },
    { label: 'Clients', value: customerCount, to: '/admin/customers' },
    { label: 'Commandes au total', value: orders.length, to: '/admin/orders' },
  ];

  return (
    <div className="space-y-8">
      {(toReview > 0 || mailboxError) && (
        <Link to="/admin/payments" className="alert alert-warning items-center hover:bg-amber-100">
          <ExclamationTriangleIcon className="h-5 w-5 shrink-0" />
          <span>
            {toReview > 0 && (
              <strong>
                {toReview} courriel{toReview > 1 ? 's' : ''} Interac à vérifier.{' '}
              </strong>
            )}
            {mailboxError && <>La boîte courriel des virements Interac n’a pas pu être relevée. </>}
            Ouvrir la page Paiements →
          </span>
        </Link>
      )}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {stats.map((stat) => (
          <Link key={stat.label} to={stat.to} className="card p-5 transition-shadow hover:shadow-md">
            <p className="text-sm text-gray-500">{stat.label}</p>
            <p className="mt-1 text-2xl font-bold text-gray-900">{stat.value}</p>
          </Link>
        ))}
      </div>

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between p-5">
          <h2 className="text-lg font-bold">Dernières commandes</h2>
          <Link to="/admin/orders" className="text-sm font-medium text-primary hover:underline">
            Tout voir →
          </Link>
        </div>
        {recent.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-gray-500">Aucune commande pour le moment.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>N°</th>
                  <th>Date</th>
                  <th>Client</th>
                  <th>Total</th>
                  <th>Paiement</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <Link to={`/admin/orders/${order.id}`} className="font-medium text-primary hover:underline">
                        {order.orderNumber ?? order.id}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap">{formatDate(order.order_date)}</td>
                    <td>{order.billing_name || '—'}</td>
                    <td className="whitespace-nowrap font-medium">{formatXAF(order.total)}</td>
                    <td>
                      <span className={`badge ${paymentStatusColor(order.payment_status)}`}>
                        {order.payment_status || 'En attente'}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${statusColor(order.status)}`}>{normalizeStatus(order.status)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export default DashboardPage;
