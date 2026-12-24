import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckIcon, DocumentArrowDownIcon, PencilIcon, XMarkIcon } from '@heroicons/react/24/outline';
import LoginPrompt from '../components/LoginPrompt';
import MediaImage from '../components/MediaImage';
import Spinner from '../components/Spinner';
import { countryLabel } from '../config/countries';
import { formatAmount, paymentMethodLabel, paymentStatusColor } from '../config/payments';
import { useUser } from '../contexts/UserContext';
import { fetchOrder, Order, updateOrder, watch } from '../lib/data';
import { useCurrency } from '../contexts/CurrencyContext';
import { formatInCountry } from '../lib/currency';
import { formatDate, minDeliveryISO, todayISO } from '../lib/format';
import { printInvoice } from '../lib/invoice';
import { canPayOnline, getLineItems, normalizeStatus, orderRecipient, statusColor } from '../lib/orders';
import { ItemOptions } from './CartPage';

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex items-start justify-between gap-4 py-1.5">
    <dt className="text-gray-600">{label}</dt>
    <dd className="text-right font-medium">{children}</dd>
  </div>
);

/**
 * Détail d'une commande, côté client ou côté administration (`admin`).
 */
const OrderDetailsPage = ({ admin = false }: { admin?: boolean }) => {
  const { id } = useParams();
  const { currentUser, loading: userLoading } = useUser();
  // Le client voit sa commande dans la devise de son pays ; l'administration,
  // dans celle du pays de livraison (pays d'origine des produits)
  const { formatPrice } = useCurrency();
  const [order, setOrder] = useState<any>(null);
  const money = admin ? (amount: unknown) => formatInCountry(amount, order?.delivery_country) : formatPrice;
  const [loading, setLoading] = useState(true);
  const [editingDate, setEditingDate] = useState(false);
  const [dateValue, setDateValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // La base ne renvoie la commande qu'à son client ou à un administrateur
  useEffect(() => {
    if (!id || !currentUser) return;
    setLoading(true);
    const done = (data: Order | null) => {
      setOrder(data);
      setLoading(false);
    };
    return watch('orders', () => fetchOrder(id), done, { onError: () => done(null) });
  }, [id, currentUser]);

  const backTo = admin ? '/admin/orders' : '/orders';

  if (userLoading) return <Spinner />;
  if (!currentUser) {
    return <LoginPrompt title="Votre commande" message="Veuillez vous connecter pour voir cette commande." />;
  }
  if (loading) return <Spinner />;

  if (!order) {
    return (
      <div className="container py-16 text-center">
        <h1 className="page-title mb-4">Commande introuvable</h1>
        <Link to={backTo} className="btn btn-primary">
          Retour aux commandes
        </Link>
      </div>
    );
  }

  const items = getLineItems(order);
  const status = normalizeStatus(order.status);
  const canEditDate = status === 'En traitement' || canPayOnline(order);

  const saveDate = async () => {
    if (!dateValue) return;
    // Le client ne peut pas rapprocher la livraison à moins de 3 jours
    if (!admin && dateValue < minDeliveryISO()) {
      setError('La livraison doit être prévue au moins 3 jours à l’avance.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await updateOrder(order.id, { delivery_date: dateValue });
      setEditingDate(false);
    } catch (err) {
      console.error('Erreur lors de la mise à jour de la commande :', err);
      setError("La date n'a pas pu être modifiée.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={admin ? '' : 'container py-8'}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className={admin ? 'text-xl font-bold' : 'page-title'}>
            Commande n° {order.orderNumber ?? order.id}
          </h1>
          <p className="mt-1 text-sm text-gray-500">Passée le {formatDate(order.order_date)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              if (!printInvoice(order)) setError('Autorisez les fenêtres pop-up pour afficher la facture.');
            }}
          >
            <DocumentArrowDownIcon className="h-4 w-4" />
            Facture
          </button>
          <Link to={backTo} className="btn btn-ghost btn-sm">
            ← Retour
          </Link>
        </div>
      </div>

      {error && <p className="alert alert-error mb-4">{error}</p>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <section className="card p-6">
            <h2 className="mb-3 text-lg font-bold">Résumé</h2>
            <dl className="text-sm">
              <Row label="Statut">
                <span className={`badge ${statusColor(order.status)}`}>{status}</span>
              </Row>
              <Row label="Mode de paiement">{paymentMethodLabel(order.payment_method)}</Row>
              <Row label="Paiement">
                <span className={`badge ${paymentStatusColor(order.payment_status)}`}>
                  {order.payment_status || 'En attente'}
                </span>
              </Row>
              {order.payment_country && <Row label="Payé depuis">{countryLabel(order.payment_country)}</Row>}
              {order.paid_at && <Row label="Payé le">{formatDate(order.paid_at)}</Row>}
              {order.payment_amount != null && order.payment_currency && (
                <Row label="Montant encaissé">{formatAmount(Number(order.payment_amount), order.payment_currency)}</Row>
              )}
              {admin && order.payment_transaction && <Row label="Transaction">{order.payment_transaction}</Row>}
              {admin && order.payment_note && <Row label="Note">{order.payment_note}</Row>}
              {admin && order.payment_phone && <Row label="Compte Mobile Money">{order.payment_phone}</Row>}
              <Row label="Frais de livraison">{money(order.deliveryFee ?? 0)}</Row>
              <Row label="Total">
                <span className="text-base font-bold">{money(order.total)}</span>
              </Row>
            </dl>
            {!admin && canPayOnline(order) && (
              <div className="mt-4 space-y-3">
                <p className="alert alert-warning">
                  Cette commande n’est pas encore payée : elle sera lancée dès la confirmation du paiement.
                </p>
                <Link to={`/orders/${order.id}/pay`} className="btn btn-primary w-full">
                  Payer maintenant
                </Link>
              </div>
            )}
          </section>

          <section className="card p-6">
            <h2 className="mb-3 text-lg font-bold">Livraison</h2>
            <dl className="text-sm">
              <Row label="Destinataire">{orderRecipient(order) || 'Non précisé'}</Row>
              {order.delivery_phone && <Row label="Téléphone">{order.delivery_phone}</Row>}
              <Row label="Adresse">
                {[order.delivery_street, order.delivery_zip_Town, countryLabel(order.delivery_country)]
                  .filter(Boolean)
                  .join(', ') || 'Non précisée'}
              </Row>
              <Row label="Type">{order.delivery_type || 'Non précisé'}</Row>
              <Row label="Date prévue">
                {editingDate ? (
                  <span className="flex items-center gap-2">
                    <input
                      type="date"
                      value={dateValue}
                      min={admin ? todayISO() : minDeliveryISO()}
                      onChange={(e) => setDateValue(e.target.value)}
                      className="field w-auto py-1"
                      aria-label="Nouvelle date de livraison"
                    />
                    <button type="button" onClick={saveDate} className="btn btn-success btn-xs" disabled={saving || !dateValue} aria-label="Enregistrer">
                      <CheckIcon className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => setEditingDate(false)} className="btn btn-ghost btn-xs" aria-label="Annuler">
                      <XMarkIcon className="h-4 w-4" />
                    </button>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-2">
                    {formatDate(order.delivery_date)}
                    {canEditDate && (
                      <button
                        type="button"
                        onClick={() => {
                          setDateValue(/^\d{4}-\d{2}-\d{2}$/.test(order.delivery_date || '') ? order.delivery_date : '');
                          setEditingDate(true);
                        }}
                        className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                        aria-label="Modifier la date de livraison"
                      >
                        <PencilIcon className="h-4 w-4" />
                      </button>
                    )}
                  </span>
                )}
              </Row>
            </dl>
          </section>

          {admin && (
            <section className="card p-6">
              <h2 className="mb-3 text-lg font-bold">Client</h2>
              <dl className="text-sm">
                <Row label="Nom">{order.billing_name || 'Non précisé'}</Row>
                {order.customer_email && <Row label="E-mail">{order.customer_email}</Row>}
                {order.billing_phone && <Row label="Téléphone">{order.billing_phone}</Row>}
                <Row label="Adresse">
                  {[order.billing_street, order.billing_zip_Town ?? order.billing_zip_town, countryLabel(order.billing_country)]
                    .filter(Boolean)
                    .join(', ') || 'Non précisée'}
                </Row>
              </dl>
            </section>
          )}
        </div>

        <section className="card h-fit p-6">
          <h2 className="mb-3 text-lg font-bold">Articles ({items.length})</h2>
          <ul className="divide-y divide-gray-100">
            {items.map((item) => (
              <li key={item.key} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                <MediaImage
                  src={item.image}
                  alt={item.name}
                  width={128}
                  height={128}
                  className="h-16 w-16 shrink-0 rounded object-cover"
                />
                <div className="min-w-0 flex-1">
                  <h3 className="font-medium">{item.name}</h3>
                  <p className="text-sm text-gray-500">Quantité : {item.quantity}</p>
                  <ItemOptions item={item} />
                </div>
                <p className="shrink-0 font-medium">{money(item.price * item.quantity)}</p>
              </li>
            ))}
          </ul>
          {items.length === 0 && <p className="text-sm text-gray-500">Aucun article enregistré pour cette commande.</p>}
        </section>
      </div>
    </div>
  );
};

export default OrderDetailsPage;
