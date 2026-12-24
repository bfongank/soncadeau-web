import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Bars3Icon, ChevronDownIcon, ShoppingCartIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { useBrand } from '../contexts/BrandContext';
import { useUser } from '../contexts/UserContext';
import { signOut } from '../lib/auth';
import { fetchCart, watch } from '../lib/data';
import { itemsCount } from '../lib/orders';

const ADMIN_LINKS = [
  { path: '/admin', label: 'Tableau de bord' },
  { path: '/admin/products', label: 'Produits' },
  { path: '/admin/orders', label: 'Commandes' },
  { path: '/admin/payments', label: 'Paiements' },
  { path: '/admin/customers', label: 'Clients' },
  { path: '/admin/reviews', label: 'Avis' },
  { path: '/admin/game', label: 'Scores du jeu' },
];

const Navbar = () => {
  const { currentUser, userData, isAdmin } = useUser();
  const brand = useBrand();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const adminRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();

  // Nombre d'articles dans le panier
  useEffect(() => {
    if (!currentUser) {
      setCartCount(0);
      return;
    }
    return watch('cart', fetchCart, (items) => setCartCount(itemsCount(items)));
  }, [currentUser]);

  // Les menus se referment à chaque changement de page
  useEffect(() => {
    setMobileMenuOpen(false);
    setAdminOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!adminOpen) return;
    const close = (event: MouseEvent) => {
      if (adminRef.current && !adminRef.current.contains(event.target as Node)) setAdminOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [adminOpen]);

  const handleLogout = async () => {
    try {
      await signOut();
      navigate('/');
    } catch (error) {
      console.error('Erreur lors de la déconnexion :', error);
    }
  };

  const links = [
    { path: '/', label: 'Accueil' },
    { path: '/products', label: 'Produits' },
    ...(currentUser
      ? [
          { path: '/wishlist', label: 'Liste de souhaits' },
          { path: '/orders', label: 'Commandes' },
          { path: '/account', label: userData?.name || 'Mon compte' },
        ]
      : [
          { path: '/login', label: 'Connexion' },
          { path: '/register', label: 'Inscription' },
        ]),
  ];

  const desktopLink = ({ isActive }: { isActive: boolean }) =>
    `border-b-2 px-1 py-1 text-sm font-medium transition-colors ${
      isActive ? 'border-primary text-primary' : 'border-transparent text-gray-700 hover:text-primary'
    }`;

  const mobileLink = ({ isActive }: { isActive: boolean }) =>
    `block rounded-md px-3 py-2 text-base font-medium ${
      isActive ? 'bg-pink-50 text-primary' : 'text-gray-700 hover:bg-gray-50 hover:text-primary'
    }`;

  const cartBadge = cartCount > 0 && (
    <span className="absolute -right-1 -top-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-primary px-1 text-xs font-semibold text-white">
      {cartCount}
    </span>
  );

  return (
    <nav className="sticky top-0 z-40 bg-white shadow-sm">
      <div className="container">
        <div className="flex h-16 items-center justify-between gap-4">
          <Link to="/" className="flex shrink-0 items-center" aria-label={`${brand.name} — accueil`}>
            <img src={brand.logo} alt={brand.name} className="h-12 w-auto" />
          </Link>

          {/* Navigation — ordinateur */}
          <div className="hidden items-center gap-6 lg:flex">
            {links.map((link) => (
              <NavLink key={link.path} to={link.path} end={link.path === '/'} className={desktopLink}>
                {link.label}
              </NavLink>
            ))}

            {isAdmin && (
              <div className="relative" ref={adminRef}>
                <button
                  type="button"
                  className={`flex items-center gap-1 border-b-2 px-1 py-1 text-sm font-medium transition-colors ${
                    location.pathname.startsWith('/admin')
                      ? 'border-primary text-primary'
                      : 'border-transparent text-gray-700 hover:text-primary'
                  }`}
                  onClick={() => setAdminOpen((open) => !open)}
                  aria-expanded={adminOpen}
                >
                  Admin
                  <ChevronDownIcon className={`h-4 w-4 transition-transform ${adminOpen ? 'rotate-180' : ''}`} />
                </button>
                {adminOpen && (
                  <div className="menu-pop absolute right-0 top-full mt-2 w-52 rounded-lg border border-gray-100 bg-white py-1 shadow-lg">
                    {ADMIN_LINKS.map((link) => (
                      <Link
                        key={link.path}
                        to={link.path}
                        className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 hover:text-primary"
                      >
                        {link.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}

            {currentUser && (
              <button
                type="button"
                onClick={handleLogout}
                className="px-1 py-1 text-sm font-medium text-gray-700 hover:text-primary"
              >
                Déconnexion
              </button>
            )}

            <Link to="/cart" className="relative p-2 text-gray-700 hover:text-primary" aria-label="Panier">
              <ShoppingCartIcon className="h-6 w-6" />
              {cartBadge}
            </Link>
          </div>

          {/* Navigation — mobile */}
          <div className="flex items-center gap-2 lg:hidden">
            <Link to="/cart" className="relative p-2 text-gray-700 hover:text-primary" aria-label="Panier">
              <ShoppingCartIcon className="h-6 w-6" />
              {cartBadge}
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="p-2 text-gray-700 hover:text-primary"
              aria-label={mobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <XMarkIcon className="h-6 w-6" /> : <Bars3Icon className="h-6 w-6" />}
            </button>
          </div>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="menu-slide border-t border-gray-100 bg-white shadow-md lg:hidden">
          <div className="container space-y-1 py-3">
            {links.map((link) => (
              <NavLink key={link.path} to={link.path} end={link.path === '/'} className={mobileLink}>
                {link.label}
              </NavLink>
            ))}
            {isAdmin && (
              <div className="border-t border-gray-100 pt-2">
                <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-gray-400">
                  Administration
                </p>
                {ADMIN_LINKS.map((link) => (
                  <NavLink key={link.path} to={link.path} end className={mobileLink}>
                    {link.label}
                  </NavLink>
                ))}
              </div>
            )}
            {currentUser && (
              <button
                type="button"
                onClick={handleLogout}
                className="block w-full rounded-md px-3 py-2 text-left text-base font-medium text-gray-700 hover:bg-gray-50 hover:text-primary"
              >
                Déconnexion
              </button>
            )}
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navbar;
