import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { CameraIcon, CheckIcon, HeartIcon as HeartOutline } from '@heroicons/react/24/outline';
import { HeartIcon as HeartSolid } from '@heroicons/react/24/solid';
import MediaImage from '../components/MediaImage';
import { Product } from '../components/ProductCard';
import Spinner from '../components/Spinner';
import { countryLabel, sameCountry } from '../config/countries';
import { brandFor } from '../config/brands';
import { usePageBrand } from '../contexts/BrandContext';
import { useCurrency } from '../contexts/CurrencyContext';
import { useUser } from '../contexts/UserContext';
import {
  cartCountry,
  fetchCart,
  addToCart as addCartItem,
  addToWishlist,
  CartOptions,
  fetchProduct,
  fetchWishlist,
  removeFromWishlist,
  watch,
} from '../lib/data';
import { todayISO } from '../lib/format';
import { IMAGEKIT_FOLDERS, isVideoUrl, uploadToImageKit } from '../lib/imagekit';

const SIZES = ['S', 'M', 'L', 'XL'];

const ProductPage = () => {
  const { id } = useParams();
  const location = useLocation();
  const { currentUser } = useUser();
  const { formatPrice, country: visitorCountry } = useCurrency();

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [lockedCountry, setLockedCountry] = useState('');
  useEffect(() => watch('cart', fetchCart, (items) => setLockedCountry(cartCountry(items)), { onError: () => setLockedCountry('') }), []);
  const [selectedMedia, setSelectedMedia] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [customText, setCustomText] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [cartStatus, setCartStatus] = useState<'idle' | 'adding' | 'added'>('idle');
  const [wishlistKey, setWishlistKey] = useState<string | null>(null);
  const [wishlistBusy, setWishlistBusy] = useState(false);
  const [error, setError] = useState('');

  // Client au Canada devant un cadeau livré au Canada : enseigne GMT Elite
  usePageBrand(brandFor(visitorCountry?.code, product?.country));

  useEffect(() => {
    setLoading(true);
    setSelectedMedia(0);
    const done = (data: Product | null) => {
      setProduct(data);
      setLoading(false);
    };
    return watch('products', () => fetchProduct(id || ''), done, { onError: () => done(null) });
  }, [id]);

  // Présence du produit dans la liste de souhaits
  useEffect(() => {
    if (!currentUser || !id) {
      setWishlistKey(null);
      return;
    }
    return watch('wishlist', fetchWishlist, (items) =>
      setWishlistKey(items.find((item) => String(item.id) === String(id))?.key ?? null),
    );
  }, [currentUser, id]);

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreview(null);
      return;
    }
    const url = URL.createObjectURL(photoFile);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  const gallery = useMemo(() => {
    if (!product) return [];
    const media = [...(Array.isArray(product.images) ? product.images : []), product.video].filter(
      (url): url is string => Boolean(url),
    );
    if (product.image && !media.includes(product.image)) media.unshift(product.image);
    return media;
  }, [product]);

  if (loading) return <Spinner />;

  if (!product) {
    return (
      <div className="container py-16 text-center">
        <h1 className="page-title mb-4">Produit introuvable</h1>
        <Link to="/products" className="btn btn-primary">
          Retour au catalogue
        </Link>
      </div>
    );
  }

  const currentMedia = gallery[selectedMedia] || gallery[0];
  // Panier commencé avec un autre pays : ce produit ne peut pas s'y ajouter
  const otherCountry = lockedCountry && product.country && !sameCountry(lockedCountry, product.country) ? lockedCountry : '';
  const addToCart = async () => {
    if (!currentUser) return;
    setError('');
    if (product.hasSize && !selectedSize) return setError('Choisissez une taille.');
    if (product.hasDate && !selectedDate) return setError('Choisissez une date.');
    if (product.hasText && !customText.trim()) return setError('Saisissez le texte à personnaliser.');
    if (product.hasPhoto && !photoFile) return setError('Ajoutez la photo à utiliser pour la personnalisation.');

    setCartStatus('adding');
    try {
      const cartItem: CartOptions = { quantity };
      if (product.hasSize) cartItem.size = selectedSize;
      if (product.hasDate) cartItem.customDate = selectedDate;
      if (product.hasText) cartItem.customText = customText.trim();
      if (product.hasPhoto && photoFile) {
        // La photo du client est envoyée sur ImageKit ; seul son lien est enregistré.
        const uploaded = await uploadToImageKit(photoFile, {
          folder: `${IMAGEKIT_FOLDERS.customers}/${currentUser.uid}`,
        });
        cartItem.customPhoto = uploaded.url;
      }
      await addCartItem(product.id, cartItem);
      setCartStatus('added');
      setTimeout(() => setCartStatus('idle'), 2500);
    } catch (err: any) {
      console.error("Erreur lors de l'ajout au panier :", err);
      setError(err?.message || "Impossible d'ajouter le produit au panier.");
      setCartStatus('idle');
    }
  };

  const toggleWishlist = async () => {
    if (!currentUser) return;
    setWishlistBusy(true);
    try {
      if (wishlistKey) await removeFromWishlist(product.id);
      else await addToWishlist(product.id);
    } catch (err) {
      console.error('Erreur lors de la mise à jour de la liste de souhaits :', err);
    } finally {
      setWishlistBusy(false);
    }
  };

  return (
    <div className="container py-8">
      <nav className="mb-6 text-sm text-gray-500">
        <Link to="/products" className="hover:text-primary">Produits</Link>
        <span className="mx-2">/</span>
        <span className="text-gray-800">{product.name}</span>
      </nav>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
        {/* Galerie */}
        <div>
          <div className="mb-3 aspect-square overflow-hidden rounded-xl bg-white ring-1 ring-gray-100">
            {isVideoUrl(currentMedia) ? (
              <video src={currentMedia} controls playsInline className="h-full w-full bg-black object-contain" />
            ) : (
              <MediaImage
                src={currentMedia}
                alt={product.name}
                width={900}
                eager
                className="h-full w-full object-contain"
              />
            )}
          </div>
          {gallery.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {gallery.map((url, index) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => setSelectedMedia(index)}
                  className={`h-20 w-20 shrink-0 overflow-hidden rounded-lg ring-2 ${
                    selectedMedia === index ? 'ring-primary' : 'ring-transparent hover:ring-gray-300'
                  }`}
                  aria-label={`Voir le média ${index + 1}`}
                >
                  {isVideoUrl(url) ? (
                    <span className="flex h-full w-full items-center justify-center bg-gray-900 text-xs font-semibold text-white">
                      ▶ Vidéo
                    </span>
                  ) : (
                    <MediaImage src={url} alt="" width={160} height={160} className="h-full w-full object-cover" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Détails */}
        <div>
          <h1 className="mb-2 text-2xl font-bold sm:text-3xl">{product.name}</h1>
          <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
            {product.country && (
              <span className="badge bg-gray-100 text-gray-700">Livré en : {countryLabel(product.country)}</span>
            )}
            {product.category && <span className="badge bg-pink-50 capitalize text-primary">{product.category}</span>}
          </div>
          <p className="text-2xl font-bold text-primary">{formatPrice(product.price)}</p>
          {product.description && (
            <p className="mt-5 whitespace-pre-line text-gray-700">{product.description}</p>
          )}

          {/* Personnalisation */}
          <div className="mt-6 space-y-5">
            {product.hasSize && (
              <div>
                <span className="field-label">Taille</span>
                <div className="flex flex-wrap gap-2">
                  {SIZES.map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setSelectedSize(size)}
                      className={`min-w-[3rem] rounded-lg border px-4 py-2 text-sm font-medium ${
                        selectedSize === size
                          ? 'border-primary bg-pink-50 text-primary'
                          : 'border-gray-300 bg-white hover:border-gray-400'
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {product.hasDate && (
              <div>
                <label htmlFor="custom-date" className="field-label">Date souhaitée</label>
                <input
                  id="custom-date"
                  type="date"
                  value={selectedDate}
                  min={todayISO()}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="field max-w-xs"
                />
              </div>
            )}

            {product.hasText && (
              <div>
                <label htmlFor="custom-text" className="field-label">Texte personnalisé</label>
                <textarea
                  id="custom-text"
                  value={customText}
                  onChange={(e) => setCustomText(e.target.value)}
                  className="field"
                  rows={3}
                  maxLength={100}
                  placeholder="Entrez votre texte personnalisé ici"
                />
                <p className="mt-1 text-right text-xs text-gray-400">{customText.length}/100</p>
              </div>
            )}

            {product.hasPhoto && (
              <div>
                <span className="field-label">Photo personnalisée</span>
                <label className="flex cursor-pointer items-center gap-4 rounded-lg border-2 border-dashed border-gray-300 bg-white p-4 transition-colors hover:border-primary">
                  {photoPreview ? (
                    <img src={photoPreview} alt="Aperçu de votre photo" className="h-20 w-20 rounded-md object-cover" />
                  ) : (
                    <CameraIcon className="h-10 w-10 text-gray-400" />
                  )}
                  <span className="text-sm text-gray-600">
                    {photoFile ? `${photoFile.name} — cliquez pour changer` : 'Cliquez pour choisir une photo (10 Mo max.)'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
            )}

            <div>
              <span className="field-label">Quantité</span>
              <div className="inline-flex items-center rounded-lg border border-gray-300 bg-white">
                <button
                  type="button"
                  className="px-3 py-2 text-lg leading-none hover:bg-gray-100 disabled:opacity-40"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  disabled={quantity <= 1}
                  aria-label="Diminuer la quantité"
                >
                  −
                </button>
                <span className="w-10 text-center text-sm font-medium">{quantity}</span>
                <button
                  type="button"
                  className="px-3 py-2 text-lg leading-none hover:bg-gray-100"
                  onClick={() => setQuantity((q) => Math.min(99, q + 1))}
                  aria-label="Augmenter la quantité"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          {error && <div className="alert alert-error mt-5">{error}</div>}
          {currentUser && otherCountry && (
            <div className="alert alert-info mt-5">
              Votre panier contient déjà des cadeaux pour {countryLabel(otherCountry)}. Un panier ne peut réunir que des cadeaux d’un même pays :{' '}
              <Link to="/cart" className="font-semibold underline">terminez ou videz votre panier</Link> pour commander celui-ci.
            </div>
          )}

          {currentUser ? (
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={addToCart}
                className="btn btn-primary flex-1 py-3"
                disabled={cartStatus !== 'idle' || Boolean(otherCountry)}
              >
                {cartStatus === 'idle' && 'Ajouter au panier'}
                {cartStatus === 'adding' && 'Ajout en cours…'}
                {cartStatus === 'added' && (
                  <>
                    <CheckIcon className="h-5 w-5" /> Ajouté !
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={toggleWishlist}
                className="btn btn-outline flex-1 py-3"
                disabled={wishlistBusy}
                aria-pressed={Boolean(wishlistKey)}
              >
                {wishlistKey ? <HeartSolid className="h-5 w-5" /> : <HeartOutline className="h-5 w-5" />}
                {wishlistKey ? 'Dans votre liste' : 'Liste de souhaits'}
              </button>
            </div>
          ) : (
            <div className="alert alert-info mt-6 items-center justify-between">
              <span>Connectez-vous pour commander ce produit.</span>
              <Link to="/login" state={{ from: location.pathname }} className="btn btn-primary btn-sm shrink-0">
                Connexion
              </Link>
            </div>
          )}

          {cartStatus === 'added' && (
            <Link to="/cart" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
              Voir mon panier →
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProductPage;
