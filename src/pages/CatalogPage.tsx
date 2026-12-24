import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import ProductCard, { Product } from '../components/ProductCard';
import Spinner from '../components/Spinner';
import { brandFor } from '../config/brands';
import { countryLabel, sameCountry } from '../config/countries';
import { usePageBrand } from '../contexts/BrandContext';
import { useCurrency } from '../contexts/CurrencyContext';
import { cartCountry, fetchCart, fetchCategories, fetchCountries, fetchProducts, watch } from '../lib/data';

interface Category {
  id: string;
  category: string;
  title: string;
}

interface Country {
  id: string;
  country: string;
  url?: string;
}

const chip = (active: boolean) =>
  `flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
    active ? 'bg-primary text-white' : 'bg-white text-gray-700 ring-1 ring-gray-200 hover:bg-gray-100'
  }`;

const sameText = (a?: string, b?: string) => (a || '').toLowerCase() === (b || '').toLowerCase();

/** Catalogue : tous les produits, filtrables par pays, catégorie et recherche (via l'URL). */
/** Nombre de produits affichés d'un coup */
const PAGE_SIZE = 24;

const CatalogPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [countries, setCountries] = useState<Country[]>([]);
  const [loading, setLoading] = useState(true);

  // Panier déjà commencé : seuls les produits du même pays restent proposés
  const [lockedCountry, setLockedCountry] = useState('');
  useEffect(() => watch('cart', fetchCart, (items) => setLockedCountry(cartCountry(items)), { onError: () => setLockedCountry('') }), []);
  const selectedCountry = lockedCountry || searchParams.get('country') || '';
  // Client au Canada qui choisit des cadeaux livrés au Canada : enseigne GMT Elite
  const { country: visitorCountry } = useCurrency();
  usePageBrand(brandFor(visitorCountry?.code, selectedCountry));
  const selectedCategory = searchParams.get('category') || '';
  const search = searchParams.get('q') || '';

  useEffect(() => {
    const done = (list: Product[]) => {
      setProducts(list);
      setLoading(false);
    };
    const offProducts = watch('products', fetchProducts, done, { onError: () => setLoading(false) });
    const offCategories = watch('categories', fetchCategories, setCategories);
    const offCountries = watch('countries', fetchCountries, setCountries);
    return () => {
      offProducts();
      offCategories();
      offCountries();
    };
  }, []);

  const setFilter = (key: 'country' | 'category' | 'q', value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  const activeCategory = categories.find(
    (category) => sameText(category.category, selectedCategory) || sameText(category.title, selectedCategory),
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const categoryKey = activeCategory?.category || selectedCategory;
    return products.filter((product) => {
      if (selectedCountry && !sameCountry(product.country, selectedCountry)) return false;
      if (categoryKey && !sameText(product.category, categoryKey)) return false;
      if (query) {
        const text = `${product.name || ''} ${product.description || ''}`.toLowerCase();
        if (!text.includes(query)) return false;
      }
      return true;
    });
  }, [products, selectedCountry, selectedCategory, activeCategory, search]);

  // Affichage par tranches : on repart du début à chaque changement de filtre
  const [shown, setShown] = useState(PAGE_SIZE);
  useEffect(() => setShown(PAGE_SIZE), [selectedCountry, selectedCategory, search]);

  const hasFilters = Boolean(selectedCountry || selectedCategory || search);
  const title =
    [activeCategory?.title || selectedCategory, selectedCountry && countryLabel(selectedCountry)]
      .filter(Boolean)
      .join(' · ') || 'Tous nos produits';

  return (
    <div className="container py-8">
      <h1 className="page-title mb-6 text-center capitalize">{title}</h1>

      <div className="relative mx-auto mb-6 max-w-md">
        <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
        <input
          type="search"
          placeholder="Rechercher un produit…"
          className="field pl-10"
          value={search}
          onChange={(e) => setFilter('q', e.target.value)}
          aria-label="Rechercher un produit"
        />
      </div>

      {lockedCountry && (
        <p className="alert alert-info mb-4">
          Votre panier contient des cadeaux pour {countryLabel(lockedCountry)} : seuls les produits de ce pays sont proposés.{' '}
          <Link to="/cart" className="font-semibold underline">Voir le panier</Link> pour le terminer ou le vider.
        </p>
      )}

      {countries.length > 0 && (
        <div className="mb-4">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-gray-500">Pays de livraison</h2>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2">
            <button type="button" className={chip(!selectedCountry)} onClick={() => setFilter('country', '')} disabled={Boolean(lockedCountry)}>
              🌍 Tous
            </button>
            {countries.map((country) => (
              <button
                key={country.id}
                type="button"
                className={`${chip(sameCountry(country.country, selectedCountry))} disabled:cursor-not-allowed disabled:opacity-40`}
                onClick={() => setFilter('country', country.country)}
                disabled={Boolean(lockedCountry) && !sameCountry(country.country, lockedCountry)}
              >
                {country.url && (
                  <img src={country.url} alt="" className="h-5 w-5 rounded-full object-cover" />
                )}
                {countryLabel(country.country)}
              </button>
            ))}
          </div>
        </div>
      )}

      {categories.length > 0 && (
        <div className="mb-8">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-gray-500">Catégories</h2>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2">
            <button type="button" className={chip(!selectedCategory)} onClick={() => setFilter('category', '')}>
              Toutes
            </button>
            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                className={chip(activeCategory?.id === category.id)}
                onClick={() => setFilter('category', category.category)}
              >
                {category.title}
              </button>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <Spinner label="Chargement des produits…" />
      ) : filtered.length > 0 ? (
        <>
          <p className="mb-4 text-sm text-gray-500">
            {filtered.length} produit{filtered.length > 1 ? 's' : ''}
          </p>
          <div className="stagger grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
            {filtered.slice(0, shown).map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
          {filtered.length > shown && (
            <div className="mt-8 text-center">
              <button type="button" className="btn btn-outline" onClick={() => setShown((count) => count + PAGE_SIZE)}>
                Afficher plus de produits ({filtered.length - shown} restants)
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="py-16 text-center">
          <p className="text-lg text-gray-600">
            {hasFilters ? 'Aucun produit ne correspond à votre recherche.' : 'Aucun produit disponible pour le moment.'}
          </p>
          {hasFilters && (
            <button type="button" onClick={() => setSearchParams({}, { replace: true })} className="btn btn-primary mt-4">
              Réinitialiser les filtres
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default CatalogPage;
