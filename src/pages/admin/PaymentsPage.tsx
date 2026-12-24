import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowPathIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import Spinner from '../../components/Spinner';
import { formatAmount } from '../../config/payments';
import { formatInCountry } from '../../lib/currency';
import { fetchAllOrders, fetchInteracInbox, fetchInteracPending, fetchInteracState, watch } from '../../lib/data';
import { callFunction } from '../../lib/paymentApi';

interface InboxEntry {
  id: string;
  status: 'processing' | 'review' | 'matched' | 'ignored' | 'dismissed';
  kind?: 'suspect' | 'unrecognized' | 'payment';
  receivedAt?: string;
  from?: string;
  subject?: string;
  excerpt?: string;
  reason?: string;
  amount?: number;
  senderName?: string;
  message?: string;
  interacRef?: string;
  orderId?: string;
  match?: string;
  suggestions?: string[];
  auth?: { ok: boolean; dkim: string; spf: string; dmarc: string };
}

const dateTime = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—';

const KIND_LABELS: Record<string, { label: string; color: string }> = {
  suspect: { label: 'Suspect — non authentifié', color: 'bg-red-100 text-red-800' },
  unrecognized: { label: 'Format non reconnu', color: 'bg-purple-100 text-purple-800' },
  payment: { label: 'Virement à rattacher', color: 'bg-amber-100 text-amber-800' },
};

/**
 * Suivi des virements Interac : courriels à valider à la main (référence
 * oubliée, montant différent, courriel suspect ou illisible) et historique.
 */
const PaymentsPage = () => {
  const [inbox, setInbox] = useState<InboxEntry[] | null>(null);
  const [pending, setPending] = useState<{ code: string; orderId: string; amount: number }[]>([]);
  const [orders, setOrders] = useState<Record<string, any>>({});
  const [state, setState] = useState<Record<string, any>>({});
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const [reloads, setReloads] = useState(0);

  useEffect(
    () =>
      watch(
        ['payments', 'orders'],
        async () => {
          const [entries, waitingFor, mailbox, orderList] = await Promise.all([
            fetchInteracInbox(),
            fetchInteracPending(),
            fetchInteracState(),
            fetchAllOrders(),
          ]);
          return { entries, waitingFor, mailbox, orderList };
        },
        ({ entries, waitingFor, mailbox, orderList }) => {
          setInbox(entries as InboxEntry[]);
          setPending(waitingFor);
          setState(mailbox);
          setOrders(Object.fromEntries(orderList.map((order) => [order.id, order])));
        },
        { onError: () => setInbox((previous) => previous ?? []), poll: 20_000 },
      ),
    [reloads],
  );

  // Commandes qui attendent un virement Interac, avec leur code de référence
  const waiting = useMemo(
    () =>
      pending
        .map((entry) => ({ ...entry, order: orders[entry.orderId] }))
        .filter((entry) => entry.order && entry.order.payment_status !== 'Payé'),
    [pending, orders],
  );

  const sorted = useMemo(
    () => [...(inbox || [])].sort((a, b) => String(b.receivedAt || '').localeCompare(String(a.receivedAt || ''))),
    [inbox],
  );
  const review = sorted.filter((entry) => entry.status === 'review');
  const history = sorted.filter((entry) => entry.status !== 'review' && entry.status !== 'processing').slice(0, 30);

  const run = async (key: string, body: Record<string, unknown>, success: (result: Record<string, any>) => string) => {
    setBusy(key);
    setNotice(null);
    try {
      setNotice({ type: 'success', text: success(await callFunction('payment-admin', body)) });
    } catch (error) {
      setNotice({ type: 'error', text: error instanceof Error ? error.message : 'Action impossible.' });
    } finally {
      setBusy('');
      setReloads((count) => count + 1);
    }
  };

  const sync = () =>
    run('sync', { action: 'sync' }, (result) =>
      result.configured === false
        ? 'La boîte courriel Interac n’est pas configurée sur le serveur (variables INTERAC_IMAP_*).'
        : result.error
          ? 'La boîte n’a pas pu être relevée (détail ci-dessous).'
          : `Relève terminée : ${result.read} courriel(s) lu(s), ${result.matched} commande(s) validée(s), ${result.review} à vérifier.`,
    );

  const resolve = (entry: InboxEntry) => {
    const orderId = choice[entry.id] ?? entry.suggestions?.[0] ?? '';
    const order = orders[orderId];
    if (!order) return;
    const warning =
      entry.kind === 'suspect'
        ? 'ATTENTION : ce courriel n’est PAS authentifié. Avez-vous vu ce dépôt sur le relevé du compte bancaire ?\n\n'
        : '';
    if (!window.confirm(`${warning}Marquer la commande n° ${order.orderNumber ?? orderId} comme payée par ce virement ?`)) return;
    run(entry.id, { action: 'resolve', inboxId: entry.id, orderId }, () => 'Commande marquée payée.');
  };

  const dismiss = (entry: InboxEntry) => {
    if (!window.confirm('Classer ce courriel sans valider de commande ?')) return;
    run(entry.id, { action: 'dismiss', inboxId: entry.id }, () => 'Courriel classé.');
  };

  if (inbox === null) return <Spinner />;

  return (
    <div className="space-y-8">
      <section className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold">Virements Interac</h2>
            <p className="mt-1 text-sm text-gray-500">
              Dernière relève de la boîte courriel : {dateTime(state.lastRunAt)}. La boîte est relevée toutes les
              2 minutes pendant l’heure qui suit l’ouverture d’un paiement Interac par un client, et une fois par jour sinon.
            </p>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={sync} disabled={busy === 'sync'}>
            <ArrowPathIcon className={`h-4 w-4 ${busy === 'sync' ? 'animate-spin' : ''}`} />
            Relever maintenant
          </button>
        </div>
        {state.lastError && (
          <p className="alert alert-error mt-4">
            Relève impossible ({dateTime(state.lastErrorAt)}) : {state.lastError}
          </p>
        )}
        {notice && <p className={`alert mt-4 ${notice.type === 'error' ? 'alert-error' : 'alert-success'}`}>{notice.text}</p>}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold">À vérifier ({review.length})</h2>
        {review.length === 0 ? (
          <p className="card p-5 text-sm text-gray-500">Aucun courriel en attente de validation.</p>
        ) : (
          <div className="space-y-4">
            {review.map((entry) => {
              const kind = KIND_LABELS[entry.kind || 'payment'];
              const selected = choice[entry.id] ?? entry.suggestions?.[0] ?? '';
              return (
                <article key={entry.id} className="card space-y-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className={`badge ${kind.color}`}>{kind.label}</span>
                      <p className="mt-2 font-semibold">{entry.subject || '(sans objet)'}</p>
                      <p className="text-sm text-gray-500">
                        {entry.from} — reçu le {dateTime(entry.receivedAt)}
                      </p>
                    </div>
                    {entry.amount != null && <p className="text-xl font-bold">{formatAmount(entry.amount, 'CAD')}</p>}
                  </div>

                  <p className={`alert ${entry.kind === 'suspect' ? 'alert-error' : 'alert-warning'}`}>
                    {entry.kind === 'suspect' && <ExclamationTriangleIcon className="h-5 w-5 shrink-0" />}
                    <span>{entry.reason}</span>
                  </p>

                  <dl className="grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                    <div><dt className="inline text-gray-500">Expéditeur du virement : </dt><dd className="inline font-medium">{entry.senderName || '—'}</dd></div>
                    <div><dt className="inline text-gray-500">Message : </dt><dd className="inline font-medium">{entry.message || '—'}</dd></div>
                    <div><dt className="inline text-gray-500">N° Interac : </dt><dd className="inline font-medium">{entry.interacRef || '—'}</dd></div>
                    <div>
                      <dt className="inline text-gray-500">Authentification : </dt>
                      <dd className="inline font-medium">
                        DKIM {entry.auth?.dkim ?? '—'}, SPF {entry.auth?.spf ?? '—'}, DMARC {entry.auth?.dmarc ?? '—'}
                      </dd>
                    </div>
                  </dl>
                  {entry.excerpt && (
                    <details className="text-sm text-gray-600">
                      <summary className="cursor-pointer text-gray-500">Voir le début du courriel</summary>
                      <p className="mt-2 whitespace-pre-wrap break-words rounded bg-gray-50 p-3">{entry.excerpt}</p>
                    </details>
                  )}

                  <div className="flex flex-wrap items-center gap-3 border-t border-gray-100 pt-3">
                    <select
                      className="field w-auto min-w-0 flex-1"
                      value={selected}
                      onChange={(e) => setChoice((prev) => ({ ...prev, [entry.id]: e.target.value }))}
                      aria-label="Commande à rattacher"
                    >
                      <option value="">Choisir la commande…</option>
                      {waiting.map((item) => (
                        <option key={item.code} value={item.orderId}>
                          N° {item.order.orderNumber ?? item.orderId} — {item.order.billing_name || 'client'} —{' '}
                          {formatAmount(item.amount, 'CAD')} — {item.code}
                          {entry.suggestions?.includes(item.orderId) ? ' (même montant)' : ''}
                        </option>
                      ))}
                    </select>
                    <button type="button" className="btn btn-success btn-sm" onClick={() => resolve(entry)} disabled={!selected || busy === entry.id}>
                      Valider ce paiement
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => dismiss(entry)} disabled={busy === entry.id}>
                      Classer
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="card overflow-hidden">
        <h2 className="p-5 text-lg font-bold">Commandes en attente d’un virement ({waiting.length})</h2>
        {waiting.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-gray-500">Aucune.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table data-table-stack">
              <thead>
                <tr><th>Commande</th><th>Client</th><th>Montant attendu</th><th>Total</th><th>Code</th></tr>
              </thead>
              <tbody>
                {waiting.map((item) => (
                  <tr key={item.code}>
                    <td className="stack-head">
                      <Link to={`/admin/orders/${item.orderId}`} className="font-medium text-primary hover:underline">
                        <span className="md:hidden">Commande n° </span>
                        {item.order.orderNumber ?? item.orderId}
                      </Link>
                    </td>
                    <td data-label="Client">{item.order.billing_name || '—'}</td>
                    <td className="whitespace-nowrap font-medium" data-label="Attendu">{formatAmount(item.amount, 'CAD')}</td>
                    <td className="whitespace-nowrap" data-label="Total">{formatInCountry(item.order.total, item.order.delivery_country)}</td>
                    <td className="font-mono" data-label="Code">{item.code}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card overflow-hidden">
        <h2 className="p-5 text-lg font-bold">Derniers courriels traités</h2>
        {history.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-gray-500">Aucun courriel traité pour le moment.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table data-table-stack">
              <thead>
                <tr><th>Reçu le</th><th>Expéditeur</th><th>Montant</th><th>Résultat</th><th>Commande</th></tr>
              </thead>
              <tbody>
                {history.map((entry) => (
                  <tr key={entry.id}>
                    <td className="whitespace-nowrap" data-label="Reçu le">{dateTime(entry.receivedAt)}</td>
                    <td data-label="Expéditeur">{entry.senderName || entry.from || '—'}</td>
                    <td className="whitespace-nowrap" data-label="Montant">{entry.amount != null ? formatAmount(entry.amount, 'CAD') : '—'}</td>
                    <td data-label="Résultat">
                      <div>
                      {entry.status === 'matched' ? (
                        <span className="badge bg-green-100 text-green-800">Payé — {entry.match}</span>
                      ) : (
                        <span className="badge bg-gray-100 text-gray-700" title={entry.reason}>
                          {entry.status === 'dismissed' ? 'Classé' : 'Ignoré (doublon)'}
                        </span>
                      )}
                      </div>
                    </td>
                    <td data-label="Commande">
                      {entry.orderId ? (
                        <Link to={`/admin/orders/${entry.orderId}`} className="font-medium text-primary hover:underline">
                          {orders[entry.orderId]?.orderNumber ?? entry.orderId}
                        </Link>
                      ) : (
                        '—'
                      )}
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

export default PaymentsPage;
