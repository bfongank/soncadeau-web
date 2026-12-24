import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { EnvelopeIcon, MagnifyingGlassIcon, PhoneIcon, TrashIcon } from '@heroicons/react/24/outline';
import Spinner from '../../components/Spinner';
import { countryLabel } from '../../config/countries';
import { useUser } from '../../contexts/UserContext';
import { fetchAllOrders, fetchProfiles, fetchWishlistCounts, invalidate, setProfileRole, watch } from '../../lib/data';
import { formatInCountry } from '../../lib/currency';
import { formatDate } from '../../lib/format';
import { getLineItems, normalizeStatus, orderRecipient, statusColor } from '../../lib/orders';
import { callFunction } from '../../lib/paymentApi';

const AllCustomersPage = () => {
  const { currentUser } = useUser();
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedUser, setExpandedUser] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  useEffect(
    () =>
      watch(
        ['profiles', 'orders'],
        async () => {
          const [profiles, orders, wished] = await Promise.all([fetchProfiles(), fetchAllOrders(), fetchWishlistCounts()]);
          return profiles
            .map((profile) => ({
              ...profile,
              orderList: orders.filter((order) => order.userId === profile.id),
              wishedCount: wished[profile.id] || 0,
            }))
            .sort((a, b) => `${a.name} ${a.surname}`.localeCompare(`${b.name} ${b.surname}`));
        },
        (list) => {
          setUsers(list);
          setLoading(false);
        },
        { onError: () => setLoading(false) },
      ),
    [],
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return users;
    return users.filter((user) =>
      [user.name, user.surname, user.email, user.mobileNumber, user.country].join(' ').toLowerCase().includes(query),
    );
  }, [users, search]);

  const changeRole = async (user: any, role: string) => {
    const fullName = `${user.name || ''} ${user.surname || ''}`.trim() || user.email;
    const question =
      role === 'admin'
        ? `Donner les droits d'administration à ${fullName} ?`
        : `Retirer les droits d'administration de ${fullName} ?`;
    if (!window.confirm(question)) return;
    setError('');
    try {
      await setProfileRole(user.id, role);
    } catch (err) {
      console.error('Erreur lors du changement de rôle :', err);
      setError("Le rôle n'a pas pu être modifié.");
    }
  };

  const deleteUser = async (user: any) => {
    const fullName = `${user.name || ''} ${user.surname || ''}`.trim() || user.email;
    if (
      !window.confirm(
        `Supprimer le compte de ${fullName} ?\n\nSon profil, son panier, sa liste de souhaits et son identifiant de connexion sont supprimés. Ses commandes sont conservées.`,
      )
    ) {
      return;
    }
    setError('');
    try {
      await callFunction('admin-users', { action: 'delete', userId: user.id });
      invalidate('profiles');
    } catch (err) {
      console.error("Erreur lors de la suppression de l'utilisateur :", err);
      setError(err instanceof Error ? err.message : "Le compte n'a pas pu être supprimé.");
    }
  };

  if (loading) return <Spinner />;

  return (
    <div>
      <div className="relative mb-4 max-w-md">
        <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
        <input
          type="search"
          className="field pl-10"
          placeholder="Nom, e-mail, téléphone, pays…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Rechercher un client"
        />
      </div>

      {error && <p className="alert alert-error mb-4">{error}</p>}
      <p className="mb-3 text-sm text-gray-500">
        {filtered.length} client{filtered.length > 1 ? 's' : ''}
      </p>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table data-table-stack">
            <thead>
              <tr>
                <th>Client</th>
                <th>Coordonnées</th>
                <th>Commandes</th>
                <th>Souhaits</th>
                <th>Rôle</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((user) => {
                const isSelf = user.id === currentUser?.uid;
                const expanded = expandedUser === user.id;
                const initials = `${(user.name || '?').charAt(0)}${(user.surname || '').charAt(0)}`.toUpperCase();
                return (
                  <Fragment key={user.id}>
                    <tr className="hover:bg-gray-50">
                      <td className="stack-head">
                        <div className="flex items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pink-100 text-sm font-semibold text-primary">
                            {initials}
                          </span>
                          <div>
                            <div className="font-medium text-gray-900">
                              {`${user.name || ''} ${user.surname || ''}`.trim() || 'Sans nom'}
                              {isSelf && <span className="ml-2 text-xs font-normal text-gray-400">(vous)</span>}
                            </div>
                            <div className="text-xs text-gray-500">
                              {[user.town, countryLabel(user.country)].filter(Boolean).join(', ') || '—'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td data-label="Coordonnées">
                        <div>
                        {user.email && (
                          <a href={`mailto:${user.email}`} className="flex items-center gap-1.5 text-gray-700 hover:text-primary">
                            <EnvelopeIcon className="h-4 w-4 shrink-0" />
                            {user.email}
                          </a>
                        )}
                        {user.mobileNumber && (
                          <a href={`tel:${user.mobileNumber}`} className="mt-1 flex items-center gap-1.5 text-gray-500 hover:text-primary">
                            <PhoneIcon className="h-4 w-4 shrink-0" />
                            {user.mobileNumber}
                          </a>
                        )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap" data-label="Commandes">
                        <span>
                        {user.orderList.length}
                        {user.orderList.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setExpandedUser(expanded ? null : user.id)}
                            className="ml-2 text-xs font-medium text-primary hover:underline"
                            aria-expanded={expanded}
                          >
                            {expanded ? 'Masquer' : 'Voir'}
                          </button>
                        )}
                        </span>
                      </td>
                      <td data-label="Souhaits">{user.wishedCount}</td>
                      <td data-label="Rôle">
                        <select
                          className="field w-auto py-1"
                          value={user.role === 'admin' ? 'admin' : 'client'}
                          onChange={(e) => changeRole(user, e.target.value)}
                          disabled={isSelf}
                          title={isSelf ? 'Vous ne pouvez pas modifier votre propre rôle' : undefined}
                          aria-label={`Rôle de ${user.name || user.email}`}
                        >
                          <option value="client">Client</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td data-label="Supprimer">
                        <button
                          type="button"
                          onClick={() => deleteUser(user)}
                          disabled={isSelf}
                          className="rounded p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30"
                          title={isSelf ? 'Vous ne pouvez pas supprimer votre propre fiche' : 'Supprimer la fiche'}
                          aria-label={`Supprimer la fiche de ${user.name || user.email}`}
                        >
                          <TrashIcon className="h-5 w-5" />
                        </button>
                      </td>
                    </tr>

                    {expanded && (
                      <tr>
                        <td colSpan={6} className="stack-full bg-gray-50">
                          <ul className="grid gap-3 py-2 md:grid-cols-2">
                            {user.orderList.map((order: any) => {
                              const items = getLineItems(order);
                              return (
                                <li key={order.id} className="rounded-lg border border-gray-200 bg-white p-4">
                                  <div className="flex items-start justify-between gap-3">
                                    <div>
                                      <p className="font-medium">Commande n° {order.orderNumber ?? order.id}</p>
                                      <p className="text-xs text-gray-500">{formatDate(order.order_date)}</p>
                                    </div>
                                    <div className="text-right">
                                      <p className="font-semibold">{formatInCountry(order.total, order.delivery_country)}</p>
                                      <span className={`badge ${statusColor(order.status)}`}>
                                        {normalizeStatus(order.status)}
                                      </span>
                                    </div>
                                  </div>
                                  <p className="mt-2 text-xs text-gray-600">
                                    Pour {orderRecipient(order) || '—'}
                                    {order.delivery_country && ` · ${countryLabel(order.delivery_country)}`}
                                    {order.delivery_date && ` · ${formatDate(order.delivery_date)}`}
                                  </p>
                                  <p className="mt-1 text-xs text-gray-500">
                                    {items.map((item) => `${item.name} × ${item.quantity}`).join(', ') || 'Aucun article'}
                                  </p>
                                  <Link
                                    to={`/admin/orders/${order.id}`}
                                    className="mt-2 inline-block text-xs font-medium text-primary hover:underline"
                                  >
                                    Ouvrir la commande →
                                  </Link>
                                </li>
                              );
                            })}
                          </ul>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="stack-full py-8 text-center text-gray-500">
                    Aucun client ne correspond.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AllCustomersPage;
