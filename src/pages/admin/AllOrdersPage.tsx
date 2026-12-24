import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DocumentArrowDownIcon, EyeIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import MediaImage from '../../components/MediaImage';
import Spinner from '../../components/Spinner';
import { countryLabel } from '../../config/countries';
import { PAYMENT_STATUSES, paymentMethodLabel, paymentStatusColor } from '../../config/payments';
import { fetchAllOrders, Order, updateOrder, watch } from '../../lib/data';
import { formatInCountry } from '../../lib/currency';
import { formatDate } from '../../lib/format';
import { printInvoice } from '../../lib/invoice';
import { AWAITING_PAYMENT, getLineItems, normalizeStatus, ORDER_STATUSES, orderRecipient, statusColor } from '../../lib/orders';

const AllOrdersPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const statusFilter = searchParams.get('status') || '';
  const paymentFilter = searchParams.get('payment') || '';

  useEffect(
    () =>
      watch(
        'orders',
        fetchAllOrders,
        (list: Order[]) => {
          setOrders(list);
          setLoading(false);
        },
        { onError: () => setLoading(false), poll: 30_000 },
      ),
    [],
  );

  const setFilter = (key: 'status' | 'payment', value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter && normalizeStatus(order.status) !== statusFilter) return false;
      if (paymentFilter && (order.payment_status || 'En attente') !== paymentFilter) return false;
      if (query) {
        const text = [order.orderNumber, order.id, order.billing_name, orderRecipient(order), order.customer_email]
          .join(' ')
          .toLowerCase();
        if (!text.includes(query)) return false;
      }
      return true;
    });
  }, [orders, statusFilter, paymentFilter, search]);

  const changeOrder = async (order: any, changes: Parameters<typeof updateOrder>[1]) => {
    setSavingId(order.id);
    setError('');
    try {
      await updateOrder(order.id, changes);
    } catch (err) {
      console.error('Erreur lors de la mise à jour de la commande :', err);
      setError(`La commande n° ${order.orderNumber ?? order.id} n'a pas pu être mise à jour.`);
    } finally {
      setSavingId(null);
    }
  };

  const handleInvoice = (order: any) => {
    if (!printInvoice(order)) setError('Autorisez les fenêtres pop-up pour afficher la facture.');
  };

  if (loading) return <Spinner />;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="relative min-w-[14rem] flex-1">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            className="field pl-10"
            placeholder="N° de commande, client, destinataire…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Rechercher une commande"
          />
        </div>
        <select className="field w-auto" value={statusFilter} onChange={(e) => setFilter('status', e.target.value)} aria-label="Filtrer par statut">
          <option value="">Tous les statuts</option>
          {ORDER_STATUSES.map((status) => (
            <option key={status}>{status}</option>
          ))}
        </select>
        <select className="field w-auto" value={paymentFilter} onChange={(e) => setFilter('payment', e.target.value)} aria-label="Filtrer par paiement">
          <option value="">Tous les paiements</option>
          {PAYMENT_STATUSES.map((status) => (
            <option key={status}>{status}</option>
          ))}
        </select>
      </div>

      {error && <p className="alert alert-error mb-4">{error}</p>}
      <p className="mb-3 text-sm text-gray-500">
        {filtered.length} commande{filtered.length > 1 ? 's' : ''}
      </p>

      <div className="card overflow-hidden">
        {filtered.length === 0 ? (
          <p className="p-6 text-center text-sm text-gray-500">Aucune commande ne correspond.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table data-table-stack">
              <thead>
                <tr>
                  <th>Commande</th>
                  <th>Client</th>
                  <th>Articles</th>
                  <th>Livraison</th>
                  <th>Total</th>
                  <th>Paiement</th>
                  <th>Statut</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((order) => {
                  const items = getLineItems(order);
                  const status = normalizeStatus(order.status);
                  const paymentStatus = order.payment_status || 'En attente';
                  const saving = savingId === order.id;
                  return (
                    <tr key={order.id} className="hover:bg-gray-50">
                      <td className="stack-head whitespace-nowrap">
                        <Link to={`/admin/orders/${order.id}`} className="font-semibold text-primary hover:underline">
                          n° {order.orderNumber ?? order.id}
                        </Link>
                        <div className="text-xs text-gray-500">{formatDate(order.order_date)}</div>
                      </td>
                      <td data-label="Client">
                        <div>
                          <div className="font-medium text-gray-900">{order.billing_name || '—'}</div>
                          <div className="text-xs text-gray-500">{countryLabel(order.billing_country)}</div>
                        </div>
                      </td>
                      <td data-label="Articles">
                        <div className="flex flex-wrap gap-1.5 md:max-w-xs">
                          {items.map((item) => (
                            <span key={item.key} className="flex items-center gap-1.5 rounded-full bg-gray-100 py-0.5 pl-0.5 pr-2.5 text-xs">
                              <MediaImage src={item.image} alt="" width={48} height={48} className="h-6 w-6 rounded-full object-cover" />
                              {item.name}
                              {item.quantity > 1 && <span className="text-gray-500">× {item.quantity}</span>}
                            </span>
                          ))}
                          {items.length === 0 && <span className="text-xs text-gray-400">—</span>}
                        </div>
                      </td>
                      <td data-label="Livraison">
                        <div>
                          <div className="text-gray-900">{orderRecipient(order) || '—'}</div>
                          <div className="text-xs text-gray-500">
                            {[countryLabel(order.delivery_country), formatDate(order.delivery_date)].filter(Boolean).join(' · ')}
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap font-semibold" data-label="Total">{formatInCountry(order.total, order.delivery_country)}</td>
                      <td data-label="Paiement">
                        <div>
                        <div className="mb-1 whitespace-nowrap text-xs text-gray-600">
                          {paymentMethodLabel(order.payment_method)}
                        </div>
                        <select
                          className={`badge cursor-pointer border-0 py-1 ${paymentStatusColor(paymentStatus)}`}
                          value={paymentStatus}
                          disabled={saving}
                          onChange={(e) =>
                            changeOrder(order, {
                              payment_status: e.target.value,
                              // Paiement confirmé à la main : la commande part en traitement
                              ...(e.target.value === 'Payé' && status === AWAITING_PAYMENT ? { status: 'En traitement' } : {}),
                            })
                          }
                          aria-label={`Paiement de la commande ${order.orderNumber ?? order.id}`}
                        >
                          {PAYMENT_STATUSES.map((option) => (
                            <option key={option}>{option}</option>
                          ))}
                        </select>
                        </div>
                      </td>
                      <td data-label="Statut">
                        <select
                          className={`badge cursor-pointer border-0 py-1 ${statusColor(status)}`}
                          value={status}
                          disabled={saving}
                          onChange={(e) => changeOrder(order, { status: e.target.value })}
                          aria-label={`Statut de la commande ${order.orderNumber ?? order.id}`}
                        >
                          {!ORDER_STATUSES.includes(status as any) && <option>{status}</option>}
                          {ORDER_STATUSES.map((option) => (
                            <option key={option}>{option}</option>
                          ))}
                        </select>
                      </td>
                      <td data-label="Actions">
                        <div className="flex gap-1">
                          <Link
                            to={`/admin/orders/${order.id}`}
                            className="rounded p-1.5 text-gray-500 hover:bg-gray-100 hover:text-primary"
                            title="Voir le détail"
                            aria-label="Voir le détail"
                          >
                            <EyeIcon className="h-5 w-5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleInvoice(order)}
                            className="rounded p-1.5 text-gray-500 hover:bg-gray-100 hover:text-primary"
                            title="Facture"
                            aria-label="Imprimer la facture"
                          >
                            <DocumentArrowDownIcon className="h-5 w-5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AllOrdersPage;
