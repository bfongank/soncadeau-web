import { Navigate, NavLink, Outlet } from 'react-router-dom';
import { useUser } from '../contexts/UserContext';
import Spinner from './Spinner';

const tabs = [
  { to: '/admin', label: 'Tableau de bord', end: true },
  { to: '/admin/products', label: 'Produits' },
  { to: '/admin/orders', label: 'Commandes' },
  { to: '/admin/payments', label: 'Paiements' },
  { to: '/admin/customers', label: 'Clients' },
];

const AdminLayout = () => {
  const { isAdmin, loading } = useUser();

  // Tant que le profil n'est pas chargé, on ne sait pas encore si c'est un admin.
  if (loading) return <Spinner label="Vérification des droits…" />;
  if (!isAdmin) return <Navigate to="/" replace />;

  return (
    <div className="container py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="page-title">Administration</h1>
      </div>
      <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-gray-200">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? 'border-primary text-primary'
                  : 'border-transparent text-gray-500 hover:text-gray-800'
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  );
};

export default AdminLayout;
