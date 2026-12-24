import { Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useUser } from '../contexts/UserContext';
import Spinner from './Spinner';

const tabs = [
  { to: '/admin', label: 'Tableau de bord', end: true },
  { to: '/admin/products', label: 'Produits' },
  { to: '/admin/orders', label: 'Commandes' },
  { to: '/admin/payments', label: 'Paiements' },
  { to: '/admin/customers', label: 'Clients' },
  { to: '/admin/reviews', label: 'Avis' },
  { to: '/admin/game', label: 'Jeu' },
];

const AdminLayout = () => {
  const { isAdmin, loading } = useUser();
  const { pathname } = useLocation();

  // Tant que le profil n'est pas chargé, on ne sait pas encore si c'est un admin.
  if (loading) return <Spinner label="Vérification des droits…" />;
  if (!isAdmin) return <Navigate to="/" replace />;

  return (
    <div className="container py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="page-title">Administration</h1>
      </div>
      {/* Mobile : pastilles qui passent à la ligne, toutes visibles. Écran large : onglets soulignés. */}
      <nav className="mb-6 flex flex-wrap gap-2 md:flex-nowrap md:gap-1 md:border-b md:border-gray-200" aria-label="Administration">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors md:-mb-px md:rounded-none md:border-0 md:border-b-2 md:bg-transparent md:px-4 md:py-2 ${
                isActive
                  ? 'border-primary bg-primary text-white md:text-primary'
                  : 'border-gray-200 bg-white text-gray-600 hover:text-gray-900 md:border-transparent md:text-gray-500'
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
      {/* Chaque onglet arrive en fondu */}
      <div key={pathname} className="page-enter">
        <Outlet />
      </div>
    </div>
  );
};

export default AdminLayout;
