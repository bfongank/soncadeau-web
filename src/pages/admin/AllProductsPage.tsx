import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpTrayIcon,
  MagnifyingGlassIcon,
  PencilIcon,
  PlusIcon,
  StarIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import MediaImage from '../../components/MediaImage';
import { Product } from '../../components/ProductCard';
import Spinner from '../../components/Spinner';
import { countryLabel } from '../../config/countries';
import { convertXAF, currencyForCountry, formatInCountry, toXAF } from '../../lib/currency';
import {
  deleteProduct,
  fetchCategories,
  fetchCountries,
  fetchProducts,
  patchCategoryPicture,
  patchCountryPicture,
  patchProduct,
  saveProduct,
  watch,
} from '../../lib/data';
import {
  IMAGEKIT_FOLDERS,
  isFirebaseStorageUrl,
  isImageKitConfigured,
  isVideoUrl,
  uploadToImageKit,
} from '../../lib/imagekit';

interface ProductForm {
  name: string;
  description: string;
  /** Prix saisi dans la devise du pays du produit */
  price: string;
  category: string;
  country: string;
  /** Images, la première étant l'image principale */
  images: string[];
  video: string;
  favorite: boolean;
  starred: boolean;
  hasDate: boolean;
  hasPhoto: boolean;
  hasSize: boolean;
  hasText: boolean;
}

const emptyForm = (category = '', country = ''): ProductForm => ({
  name: '',
  description: '',
  price: '',
  category,
  country,
  images: [],
  video: '',
  favorite: false,
  starred: false,
  hasDate: false,
  hasPhoto: false,
  hasSize: false,
  hasText: false,
});

const toForm = (product: Product): ProductForm => {
  const images = (Array.isArray(product.images) ? product.images : []).filter(Boolean);
  if (product.image) {
    const index = images.indexOf(product.image);
    if (index > 0) images.splice(index, 1);
    if (index !== 0) images.unshift(product.image);
  }
  return {
    name: product.name || '',
    description: product.description || '',
    price: String(convertXAF(Number(product.price) || 0, currencyForCountry(product.country))),
    category: product.category || '',
    country: product.country || '',
    images,
    video: product.video || '',
    favorite: Boolean(product.favorite),
    starred: Boolean(product.starred),
    hasDate: Boolean(product.hasDate),
    hasPhoto: Boolean(product.hasPhoto),
    hasSize: Boolean(product.hasSize),
    hasText: Boolean(product.hasText),
  };
};

const OPTIONS: { key: keyof ProductForm; label: string; hint: string }[] = [
  { key: 'starred', label: 'Produit vedette', hint: "Affiché sur la page d'accueil" },
  { key: 'favorite', label: 'Coup de cœur', hint: 'Mis en avant dans l’application' },
  { key: 'hasText', label: 'Texte personnalisé', hint: 'Le client saisit un texte' },
  { key: 'hasPhoto', label: 'Photo personnalisée', hint: 'Le client envoie une photo' },
  { key: 'hasSize', label: 'Choix de la taille', hint: 'S, M, L, XL' },
  { key: 'hasDate', label: 'Choix d’une date', hint: 'Le client indique une date' },
];

const AllProductsPage = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [countries, setCountries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  // Le tableau s'affiche par tranches de 50 lignes
  const [shown, setShown] = useState(50);
  useEffect(() => setShown(50), [search]);

  // null = liste ; 'new' = création ; sinon identifiant du produit modifié
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductForm>(emptyForm());
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [manualUrl, setManualUrl] = useState('');
  const [migration, setMigration] = useState<{ done: number; total: number } | null>(null);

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

  // Catégories et pays proposés : ceux de la base, complétés par ceux déjà utilisés
  const categoryOptions = useMemo(() => {
    const options = new Map<string, string>();
    categories.forEach((category) => category.category && options.set(category.category, category.title || category.category));
    products.forEach((product) => product.category && !options.has(product.category) && options.set(product.category, product.category));
    return [...options.entries()];
  }, [categories, products]);

  const countryOptions = useMemo(() => {
    const options = new Set<string>();
    countries.forEach((country) => country.country && options.add(country.country));
    products.forEach((product) => product.country && options.add(product.country));
    return [...options];
  }, [countries, products]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return products;
    return products.filter((product) =>
      [product.name, product.category, product.country].join(' ').toLowerCase().includes(query),
    );
  }, [products, search]);

  // Médias encore hébergés sur Firebase Storage : { chemin en base → adresse }
  const legacyMedia = useMemo(() => {
    const found: Record<string, string> = {};
    products.forEach((product) => {
      if (isFirebaseStorageUrl(product.image)) found[`products/${product.id}/image`] = product.image!;
      if (isFirebaseStorageUrl(product.video)) found[`products/${product.id}/video`] = product.video!;
      (product.images || []).forEach((url, index) => {
        if (isFirebaseStorageUrl(url)) found[`products/${product.id}/images/${index}`] = url;
      });
    });
    categories.forEach((category) => {
      if (isFirebaseStorageUrl(category.picUrl)) found[`Category/${category.id}/picUrl`] = category.picUrl;
    });
    countries.forEach((country) => {
      if (isFirebaseStorageUrl(country.url)) found[`Country/${country.id}/url`] = country.url;
    });
    return found;
  }, [products, categories, countries]);
  const legacyCount = new Set(Object.values(legacyMedia)).size;

  const openForm = (product?: Product) => {
    setError('');
    setNotice('');
    setManualUrl('');
    if (product) {
      setForm(toForm(product));
      setEditingId(product.id);
    } else {
      setForm(emptyForm(categoryOptions[0]?.[0] || '', countryOptions[0] || ''));
      setEditingId('new');
    }
    window.scrollTo(0, 0);
  };

  const closeForm = () => {
    setEditingId(null);
    setError('');
  };

  const setField = <K extends keyof ProductForm>(key: K, value: ProductForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (files.length === 0) return;
    setUploading(true);
    setError('');
    try {
      for (const file of files) {
        const uploaded = await uploadToImageKit(file, { folder: IMAGEKIT_FOLDERS.products });
        if (file.type.startsWith('video/')) {
          setForm((prev) => ({ ...prev, video: uploaded.url }));
        } else {
          setForm((prev) => ({ ...prev, images: [...prev.images, uploaded.url] }));
        }
      }
    } catch (err: any) {
      console.error("Erreur lors de l'envoi du média :", err);
      setError(err?.message || "L'envoi du fichier a échoué.");
    } finally {
      setUploading(false);
    }
  };

  const addManualUrl = () => {
    const url = manualUrl.trim();
    if (!/^https:\/\/\S+$/.test(url)) {
      setError("Saisissez l'adresse complète du média (https://…).");
      return;
    }
    setError('');
    if (isVideoUrl(url)) setField('video', url);
    else if (!form.images.includes(url)) setField('images', [...form.images, url]);
    setManualUrl('');
  };

  const makeMain = (url: string) => setField('images', [url, ...form.images.filter((image) => image !== url)]);
  const removeImage = (url: string) => setField('images', form.images.filter((image) => image !== url));

  const editing = editingId ? products.find((product) => product.id === editingId) : undefined;
  const priceCurrency = currencyForCountry(form.country);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    // Le prix est saisi dans la devise du pays du produit et enregistré en francs CFA.
    // Un prix non modifié garde sa valeur exacte (pas d'arrondi de conversion).
    const currency = currencyForCountry(form.country);
    const typed = Number(form.price);
    const unchanged =
      editing && editing.country === form.country && typed === convertXAF(Number(editing.price) || 0, currency);
    const price = unchanged ? Number(editing.price) : toXAF(typed, currency);
    if (!Number.isFinite(typed) || typed < 0) {
      setError('Indiquez un prix valide.');
      return;
    }
    if (form.images.length === 0) {
      setError('Ajoutez au moins une image du produit.');
      return;
    }

    const data = {
      name: form.name.trim(),
      description: form.description.trim(),
      price,
      category: form.category,
      country: form.country,
      image: form.images[0],
      images: form.images,
      video: form.video || '',
      favorite: form.favorite,
      starred: form.starred,
      hasDate: form.hasDate,
      hasPhoto: form.hasPhoto,
      hasSize: form.hasSize,
      hasText: form.hasText,
    };

    setSaving(true);
    try {
      if (editingId === 'new') {
        await saveProduct(data);
        setNotice(`« ${data.name} » a été ajouté.`);
      } else {
        await saveProduct(data, editingId as string);
        setNotice(`« ${data.name} » a été mis à jour.`);
      }
      setEditingId(null);
    } catch (err) {
      console.error("Erreur lors de l'enregistrement du produit :", err);
      setError("Le produit n'a pas pu être enregistré.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (product: Product) => {
    if (!window.confirm(`Supprimer définitivement « ${product.name} » ?`)) return;
    setNotice('');
    try {
      await deleteProduct(product.id);
      setNotice(`« ${product.name} » a été supprimé.`);
    } catch (err) {
      console.error('Erreur lors de la suppression du produit :', err);
      setError("Le produit n'a pas pu être supprimé.");
    }
  };

  // ImageKit récupère lui-même chaque fichier Firebase, puis la base pointe vers la nouvelle adresse.
  const migrateLegacyMedia = async () => {
    const urls = [...new Set(Object.values(legacyMedia))];
    if (
      !window.confirm(
        `Copier ${urls.length} média(s) de Firebase Storage vers ImageKit et mettre à jour la base ?\n\nLes fichiers d'origine ne sont pas supprimés de Firebase.`,
      )
    ) {
      return;
    }
    setError('');
    setNotice('');
    setMigration({ done: 0, total: urls.length });
    const moved = new Map<string, string>();
    let failed = 0;
    for (const url of urls) {
      try {
        const path = Object.keys(legacyMedia).find((key) => legacyMedia[key] === url) || '';
        const folder = path.startsWith('Category')
          ? IMAGEKIT_FOLDERS.categories
          : path.startsWith('Country')
            ? IMAGEKIT_FOLDERS.countries
            : IMAGEKIT_FOLDERS.products;
        moved.set(url, (await uploadToImageKit(url, { folder })).url);
      } catch (err) {
        console.error('Migration impossible pour', url, err);
        failed += 1;
      }
      setMigration((prev) => prev && { ...prev, done: prev.done + 1 });
    }
    try {
      const swap = (url?: string) => (url && moved.get(url)) || url || '';
      for (const product of products) {
        const images = (product.images || []).map(swap);
        const changed =
          swap(product.image) !== (product.image || '') ||
          swap(product.video) !== (product.video || '') ||
          images.some((url, index) => url !== product.images?.[index]);
        if (changed) {
          await patchProduct(product.id, { image: swap(product.image), video: swap(product.video), images });
        }
      }
      for (const category of categories) {
        if (moved.has(category.picUrl)) await patchCategoryPicture(category.id, swap(category.picUrl));
      }
      for (const country of countries) {
        if (moved.has(country.url)) await patchCountryPicture(country.id, swap(country.url));
      }
      setNotice(
        `${moved.size} média(s) migré(s) vers ImageKit.` + (failed ? ` ${failed} n'ont pas pu être copiés.` : ''),
      );
    } catch (err) {
      console.error('Mise à jour de la base impossible après migration :', err);
      setError("Les fichiers ont été copiés mais la base n'a pas pu être mise à jour.");
    } finally {
      setMigration(null);
    }
  };

  if (loading) return <Spinner />;

  /* ---------- Formulaire ---------- */
  if (editingId) {
    return (
      <form onSubmit={handleSubmit} className="card p-6">
        <div className="mb-6 flex items-center justify-between gap-4">
          <h2 className="text-lg font-bold">{editingId === 'new' ? 'Nouveau produit' : 'Modifier le produit'}</h2>
          <button type="button" onClick={closeForm} className="btn btn-ghost btn-sm">
            ← Retour à la liste
          </button>
        </div>

        {error && <p className="alert alert-error mb-4">{error}</p>}

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label htmlFor="product-name" className="field-label">Nom du produit</label>
            <input id="product-name" type="text" className="field" value={form.name} onChange={(e) => setField('name', e.target.value)} required />
          </div>
          <div>
            <label htmlFor="product-price" className="field-label">
              Prix ({priceCurrency.rate === 1 ? 'FCFA' : priceCurrency.code}, devise du pays du produit)
            </label>
            <input id="product-price" type="number" min="0" step={priceCurrency.rate === 1 ? '1' : '0.01'} inputMode="decimal" className="field" value={form.price} onChange={(e) => setField('price', e.target.value)} required />
          </div>
          <div>
            <label htmlFor="product-category" className="field-label">Catégorie</label>
            <select id="product-category" className="field" value={form.category} onChange={(e) => setField('category', e.target.value)} required>
              <option value="" disabled>Sélectionnez une catégorie</option>
              {categoryOptions.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="product-country" className="field-label">Pays de livraison</label>
            <select id="product-country" className="field" value={form.country} onChange={(e) => setField('country', e.target.value)} required>
              <option value="" disabled>Sélectionnez un pays</option>
              {countryOptions.map((value) => (
                <option key={value} value={value}>{countryLabel(value)}</option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label htmlFor="product-description" className="field-label">Description</label>
            <textarea id="product-description" className="field" rows={4} value={form.description} onChange={(e) => setField('description', e.target.value)} required />
          </div>

          {/* Médias */}
          <div className="md:col-span-2">
            <span className="field-label">Photos et vidéo</span>
            {!isImageKitConfigured && (
              <p className="alert alert-warning mb-3">
                ImageKit n'est pas encore configuré (variables VITE_IMAGEKIT_…) : l'envoi de fichiers est désactivé.
                Vous pouvez en attendant coller l'adresse d'un média déjà en ligne.
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              {form.images.map((url, index) => (
                <div key={url} className={`relative h-28 w-28 overflow-hidden rounded-lg ring-2 ${index === 0 ? 'ring-primary' : 'ring-gray-200'}`}>
                  <MediaImage src={url} alt="" width={224} height={224} className="h-full w-full object-cover" />
                  {index === 0 ? (
                    <span className="absolute bottom-0 left-0 right-0 bg-primary py-0.5 text-center text-[11px] font-semibold text-white">
                      Principale
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => makeMain(url)}
                      className="absolute bottom-1 left-1 rounded bg-white/90 p-1 text-gray-700 shadow hover:text-primary"
                      title="Définir comme image principale"
                      aria-label="Définir comme image principale"
                    >
                      <StarIcon className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => removeImage(url)}
                    className="absolute right-1 top-1 rounded-full bg-white/90 p-1 text-gray-700 shadow hover:text-red-600"
                    title="Retirer cette image"
                    aria-label="Retirer cette image"
                  >
                    <XMarkIcon className="h-4 w-4" />
                  </button>
                </div>
              ))}

              {form.video && (
                <div className="relative h-28 w-44 overflow-hidden rounded-lg bg-black ring-2 ring-gray-200">
                  <video src={form.video} className="h-full w-full object-cover" muted playsInline controls />
                  <button
                    type="button"
                    onClick={() => setField('video', '')}
                    className="absolute right-1 top-1 rounded-full bg-white/90 p-1 text-gray-700 shadow hover:text-red-600"
                    title="Retirer la vidéo"
                    aria-label="Retirer la vidéo"
                  >
                    <XMarkIcon className="h-4 w-4" />
                  </button>
                </div>
              )}

              {isImageKitConfigured && (
                <label
                  className={`flex h-28 w-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-gray-300 text-center text-xs text-gray-500 transition-colors hover:border-primary hover:text-primary ${
                    uploading ? 'pointer-events-none opacity-60' : ''
                  }`}
                >
                  <ArrowUpTrayIcon className="h-6 w-6" />
                  {uploading ? 'Envoi…' : 'Ajouter'}
                  <input type="file" accept="image/*,video/*" multiple className="hidden" onChange={handleFiles} disabled={uploading} />
                </label>
              )}
            </div>
            <p className="mt-2 text-xs text-gray-500">
              Les fichiers sont envoyés sur ImageKit. Images : 10 Mo max. · Vidéo (une par produit) : 100 Mo max.
            </p>
            <div className="mt-3 flex max-w-xl gap-2">
              <input
                type="url"
                className="field"
                placeholder="Ou collez l'adresse d'un média (https://…)"
                value={manualUrl}
                onChange={(e) => setManualUrl(e.target.value)}
                aria-label="Adresse d'un média déjà en ligne"
              />
              <button type="button" onClick={addManualUrl} className="btn btn-outline btn-sm shrink-0" disabled={!manualUrl.trim()}>
                Ajouter
              </button>
            </div>
          </div>

          {/* Options */}
          <fieldset className="md:col-span-2">
            <legend className="field-label">Options</legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {OPTIONS.map(({ key, label, hint }) => (
                <label key={key} className="flex cursor-pointer items-start gap-3 rounded-lg border border-gray-200 p-3 hover:border-gray-300">
                  <input
                    type="checkbox"
                    className="check mt-0.5"
                    checked={Boolean(form[key])}
                    onChange={(e) => setField(key, e.target.checked as never)}
                  />
                  <span>
                    <span className="block text-sm font-medium text-gray-900">{label}</span>
                    <span className="block text-xs text-gray-500">{hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={closeForm} className="btn btn-ghost" disabled={saving}>
            Annuler
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving || uploading}>
            {saving ? 'Enregistrement…' : editingId === 'new' ? 'Ajouter le produit' : 'Enregistrer'}
          </button>
        </div>
      </form>
    );
  }

  /* ---------- Liste ---------- */
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[14rem] flex-1">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            className="field pl-10"
            placeholder="Nom, catégorie, pays…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Rechercher un produit"
          />
        </div>
        <button type="button" onClick={() => openForm()} className="btn btn-primary">
          <PlusIcon className="h-5 w-5" />
          Ajouter un produit
        </button>
      </div>

      {error && <p className="alert alert-error mb-4">{error}</p>}
      {notice && <p className="alert alert-success mb-4">{notice}</p>}

      {legacyCount > 0 && (
        <div className="alert alert-warning mb-4 flex-wrap items-center justify-between">
          <span>
            {legacyCount} média(s) sont encore hébergés sur Firebase Storage.
            {!isImageKitConfigured && ' Configurez ImageKit pour pouvoir les migrer.'}
          </span>
          {isImageKitConfigured && (
            <button type="button" onClick={migrateLegacyMedia} className="btn btn-outline btn-sm" disabled={Boolean(migration)}>
              {migration ? `Migration ${migration.done}/${migration.total}…` : 'Migrer vers ImageKit'}
            </button>
          )}
        </div>
      )}

      <p className="mb-3 text-sm text-gray-500">
        {filtered.length} produit{filtered.length > 1 ? 's' : ''}
      </p>

      <div className="card overflow-hidden">
        {filtered.length === 0 ? (
          <p className="p-6 text-center text-sm text-gray-500">Aucun produit.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table data-table-stack">
              <thead>
                <tr>
                  <th>Produit</th>
                  <th>Prix</th>
                  <th>Catégorie</th>
                  <th>Pays</th>
                  <th>Options</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, shown).map((product) => (
                  <tr key={product.id} className="hover:bg-gray-50">
                    <td className="stack-head">
                      <div className="flex items-center gap-3">
                        <MediaImage
                          src={product.image || product.images?.[0]}
                          alt=""
                          width={96}
                          height={96}
                          className="h-12 w-12 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-gray-900">{product.name}</div>
                          <div className="max-w-xs truncate text-xs text-gray-500">{product.description}</div>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap font-medium" data-label="Prix">{formatInCountry(product.price, product.country)}</td>
                    <td className="capitalize" data-label="Catégorie">{product.category || '—'}</td>
                    <td data-label="Pays">{countryLabel(product.country) || '—'}</td>
                    <td data-label="Options">
                      <div className="flex flex-wrap gap-1">
                        {!product.starred && !product.hasText && !product.hasPhoto && !product.hasSize && !product.hasDate && (
                          <span className="text-gray-400">—</span>
                        )}
                        {product.starred && <span className="badge bg-amber-100 text-amber-800">Vedette</span>}
                        {product.hasText && <span className="badge bg-gray-100 text-gray-700">Texte</span>}
                        {product.hasPhoto && <span className="badge bg-gray-100 text-gray-700">Photo</span>}
                        {product.hasSize && <span className="badge bg-gray-100 text-gray-700">Taille</span>}
                        {product.hasDate && <span className="badge bg-gray-100 text-gray-700">Date</span>}
                      </div>
                    </td>
                    <td data-label="Actions">
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => openForm(product)}
                          className="rounded p-1.5 text-gray-500 hover:bg-gray-100 hover:text-primary"
                          title="Modifier"
                          aria-label={`Modifier ${product.name}`}
                        >
                          <PencilIcon className="h-5 w-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(product)}
                          className="rounded p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600"
                          title="Supprimer"
                          aria-label={`Supprimer ${product.name}`}
                        >
                          <TrashIcon className="h-5 w-5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filtered.length > shown && (
              <div className="border-t border-gray-100 p-4 text-center">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setShown((count) => count + 50)}>
                  Afficher plus ({filtered.length - shown} restants)
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default AllProductsPage;
