import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { onValue, ref } from 'firebase/database';
import { countryLabel } from '../config/countries';
import { SITE } from '../config/site';
import { database } from '../firebase/firebaseConfig';
import { toList } from '../lib/orders';
import { FacebookIcon, InstagramIcon } from './icons';

const linkClass = 'text-pink-50 hover:text-white hover:underline';

const Footer = () => {
  const [categories, setCategories] = useState<any[]>([]);
  const [countries, setCountries] = useState<any[]>([]);

  useEffect(() => {
    const offCategories = onValue(ref(database, 'Category'), (snapshot) =>
      setCategories(toList(snapshot.val())),
    );
    const offCountries = onValue(ref(database, 'Country'), (snapshot) =>
      setCountries(toList(snapshot.val())),
    );
    return () => {
      offCategories();
      offCountries();
    };
  }, []);

  return (
    <footer className="bg-primary text-white">
      <div className="container py-12">
        <div className="grid grid-cols-2 gap-8 lg:grid-cols-4">
          <div className="col-span-2 lg:col-span-1">
            <h3 className="mb-4 text-lg font-bold">Son Cadeau</h3>
            <p className="text-sm leading-relaxed text-pink-50">
              Votre destination privilégiée pour des cadeaux attentionnés et des expériences mémorables.
              Nous vous aidons à exprimer votre amour et votre reconnaissance avec notre sélection soignée.
            </p>
          </div>

          <div>
            <h3 className="mb-4 text-lg font-bold">Liens rapides</h3>
            <ul className="space-y-2 text-sm">
              <li><Link to="/" className={linkClass}>Accueil</Link></li>
              <li><Link to="/products" className={linkClass}>Produits</Link></li>
              <li><Link to="/about" className={linkClass}>À propos</Link></li>
              <li><Link to="/contact" className={linkClass}>Contact</Link></li>
              <li><Link to="/faq" className={linkClass}>FAQ</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="mb-4 text-lg font-bold">Catégories</h3>
            <ul className="space-y-2 text-sm">
              {categories.slice(0, 6).map((category) => (
                <li key={category.id}>
                  <Link
                    to={`/products?category=${encodeURIComponent(category.category)}`}
                    className={linkClass}
                  >
                    {category.title}
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/products" className="font-semibold text-white hover:underline">
                  Toutes les catégories →
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-4 text-lg font-bold">Pays de livraison</h3>
            <ul className="space-y-2 text-sm">
              {countries.slice(0, 6).map((country) => (
                <li key={country.id}>
                  <Link
                    to={`/products?country=${encodeURIComponent(country.country)}`}
                    className={linkClass}
                  >
                    {countryLabel(country.country)}
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/products" className="font-semibold text-white hover:underline">
                  Tous les pays →
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-white/25 pt-6 sm:flex-row">
          <p className="text-sm text-pink-50">
            &copy; {new Date().getFullYear()} Son Cadeau. Tous droits réservés.
          </p>
          <div className="flex gap-4">
            <a href={SITE.facebook} target="_blank" rel="noopener noreferrer" className="text-white/90 hover:text-white" aria-label="Facebook">
              <FacebookIcon className="h-6 w-6" />
            </a>
            <a href={SITE.instagram} target="_blank" rel="noopener noreferrer" className="text-white/90 hover:text-white" aria-label="Instagram">
              <InstagramIcon className="h-6 w-6" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
