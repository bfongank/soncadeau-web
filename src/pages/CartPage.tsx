import { useEffect, useState } from 'react';
import { deliveryFeeFor } from '../../shared/payment-rules.mjs';
import { Link } from 'react-router-dom';
import { TrashIcon } from '@heroicons/react/24/outline';
import LoginPrompt from '../components/LoginPrompt';
import MediaImage from '../components/MediaImage';
import Spinner from '../components/Spinner';
import { countryLabel } from '../config/countries';
import { useCurrency } from '../contexts/CurrencyContext';
import { useUser } from '../contexts/UserContext';
import { fetchCart, removeFromCart, setCartQuantity, watch } from '../lib/data';
import { itemsSubtotal, LineItem } from '../lib/orders';

export const ItemOptions = ({ item }: { item: LineItem }) => (
  <>
    {item.size && <p className="text-sm text-gray-500">Taille : {item.size}</p>}
    {item.customDate && <p className="text-sm text-gray-500">Date : {item.customDate}</p>}
    {item.customText && <p className="text-sm text-gray-500">Texte : « {item.customText} »</p>}
    {item.customPhoto && (
      <a
        href={item.customPhoto}
        target="_blank"
        rel="noopener noreferrer"
        className="text-sm text-primary hover:underline"
      >
        Photo personnalisée
      </a>
    )}
  </>
);

const CartPage = () => {
  const { currentUser, loading: userLoading } = useUser();
  const { formatPrice, isConverted } = useCurrency();
  const [items, setItems] = useState<LineItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!currentUser) return;
    setLoading(true);
    const done = (list: LineItem[]) => {
      setItems(list);
      setLoading(false);
    };
    return watch('cart', fetchCart, done, { onError: () => setLoading(false) });
  }, [currentUser]);

  if (userLoading) return <Spinner />;
  if (!currentUser) {
    return <LoginPrompt title="Votre panier" message="Veuillez vous connecter pour voir votre panier." />;
  }
  if (loading) return <Spinner label="Chargement du panier…" />;

  const updateQuantity = (key: string, quantity: number) => {
    if (quantity < 1 || quantity > 99) return;
    setCartQuantity(key, quantity).catch((error) =>
      console.error('Erreur lors de la mise à jour de la quantité :', error),
    );
  };

  const removeItem = (key: string) => {
    removeFromCart(key).catch((error) => console.error('Erreur lors de la suppression :', error));
  };

  const subtotal = itemsSubtotal(items);
  // Frais du pays de livraison : celui des produits du panier
  const deliveryFee = deliveryFeeFor(items.find((item) => item.country)?.country);
  const total = subtotal + deliveryFee;

  if (items.length === 0) {
    return (
      <div className="container py-16 text-center">
        <h1 className="page-title mb-3">Votre panier</h1>
        <p className="mb-6 text-gray-600">Votre panier est vide.</p>
        <Link to="/products" className="btn btn-primary">
          Continuer vos achats
        </Link>
      </div>
    );
  }

  return (
    <div className="container py-8">
      <h1 className="page-title mb-6">Votre panier</h1>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <ul className="card divide-y divide-gray-100 lg:col-span-2">
          {items.map((item) => (
            <li key={item.key} className="flex gap-4 p-4">
              <Link to={item.id !== undefined ? `/product/${item.id}` : '#'} className="shrink-0">
                <MediaImage
                  src={item.image}
                  alt={item.name}
                  width={160}
                  height={160}
                  className="h-20 w-20 rounded-lg object-cover sm:h-24 sm:w-24"
                />
              </Link>
              <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h3 className="font-semibold text-gray-900">{item.name}</h3>
                  {item.country && <p className="text-sm text-gray-500">{countryLabel(item.country)}</p>}
                  <ItemOptions item={item} />
                  <p className="mt-1 text-sm text-gray-500">{formatPrice(item.price)} l’unité</p>
                </div>
                <div className="flex items-center gap-4 sm:gap-6">
                  <div className="inline-flex items-center rounded-lg border border-gray-300">
                    <button
                      type="button"
                      className="px-3 py-1.5 text-lg leading-none hover:bg-gray-100 disabled:opacity-40"
                      onClick={() => updateQuantity(item.key, item.quantity - 1)}
                      disabled={item.quantity <= 1}
                      aria-label={`Diminuer la quantité de ${item.name}`}
                    >
                      −
                    </button>
                    <span className="w-8 text-center text-sm font-medium">{item.quantity}</span>
                    <button
                      type="button"
                      className="px-3 py-1.5 text-lg leading-none hover:bg-gray-100"
                      onClick={() => updateQuantity(item.key, item.quantity + 1)}
                      aria-label={`Augmenter la quantité de ${item.name}`}
                    >
                      +
                    </button>
                  </div>
                  <span className="w-28 text-right font-semibold">{formatPrice(item.price * item.quantity)}</span>
                  <button
                    type="button"
                    onClick={() => removeItem(item.key)}
                    className="rounded-md p-2 text-gray-400 hover:bg-red-50 hover:text-red-600"
                    aria-label={`Retirer ${item.name} du panier`}
                  >
                    <TrashIcon className="h-5 w-5" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>

        <aside className="card h-fit p-6 lg:sticky lg:top-24">
          <h2 className="mb-4 text-lg font-bold">Récapitulatif</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt>Sous-total</dt>
              <dd>{formatPrice(subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Frais de livraison</dt>
              <dd>{formatPrice(deliveryFee)}</dd>
            </div>
            <div className="flex justify-between border-t border-gray-200 pt-3 text-base font-bold">
              <dt>Total</dt>
              <dd>{formatPrice(total)}</dd>
            </div>
          </dl>
          {isConverted && (
            <p className="mt-2 text-xs text-gray-500">Montant converti dans votre devise ; le montant exact est confirmé au paiement.</p>
          )}
          <Link to="/checkout" className="btn btn-primary mt-6 w-full py-3">
            Passer la commande
          </Link>
          <Link to="/products" className="mt-3 block text-center text-sm text-gray-600 hover:text-primary">
            Continuer vos achats
          </Link>
        </aside>
      </div>
    </div>
  );
};

export default CartPage;
