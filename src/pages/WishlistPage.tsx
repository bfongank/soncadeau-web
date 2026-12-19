import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { onValue, ref, remove } from 'firebase/database';
import { TrashIcon } from '@heroicons/react/24/outline';
import LoginPrompt from '../components/LoginPrompt';
import MediaImage from '../components/MediaImage';
import Spinner from '../components/Spinner';
import { countryLabel } from '../config/countries';
import { useCurrency } from '../contexts/CurrencyContext';
import { useUser } from '../contexts/UserContext';
import { database } from '../firebase/firebaseConfig';
import { getLineItems, LineItem } from '../lib/orders';

const WishlistPage = () => {
  const { currentUser, loading: userLoading } = useUser();
  const { formatPrice } = useCurrency();
  const [items, setItems] = useState<LineItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!currentUser) return;
    return onValue(ref(database, `users/${currentUser.uid}/wished products`), (snapshot) => {
      setItems(getLineItems(snapshot.val()));
      setLoading(false);
    });
  }, [currentUser]);

  if (userLoading) return <Spinner />;
  if (!currentUser) {
    return (
      <LoginPrompt title="Votre liste de souhaits" message="Veuillez vous connecter pour voir votre liste de souhaits." />
    );
  }
  if (loading) return <Spinner label="Chargement de la liste…" />;

  const removeItem = (key: string) => {
    remove(ref(database, `users/${currentUser.uid}/wished products/${key}`)).catch((error) =>
      console.error('Erreur lors du retrait de la liste de souhaits :', error),
    );
  };

  if (items.length === 0) {
    return (
      <div className="container py-16 text-center">
        <h1 className="page-title mb-3">Votre liste de souhaits</h1>
        <p className="mb-6 text-gray-600">Votre liste de souhaits est vide.</p>
        <Link to="/products" className="btn btn-primary">
          Parcourir les produits
        </Link>
      </div>
    );
  }

  return (
    <div className="container py-8">
      <h1 className="page-title mb-6">Votre liste de souhaits</h1>
      <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
        {items.map((item) => (
          <div key={item.key} className="card group relative flex flex-col overflow-hidden">
            <Link to={`/product/${item.id}`} className="flex flex-1 flex-col">
              <div className="aspect-square overflow-hidden bg-gray-100">
                <MediaImage
                  src={item.image}
                  alt={item.name}
                  width={480}
                  height={480}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="flex flex-1 flex-col p-4">
                <h3 className="font-semibold group-hover:text-primary">{item.name}</h3>
                {item.country && <p className="text-sm text-gray-500">{countryLabel(item.country)}</p>}
                <p className="mt-auto pt-2 font-bold text-primary">{formatPrice(item.price)}</p>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => removeItem(item.key)}
              className="absolute right-2 top-2 rounded-full bg-white/90 p-2 text-gray-500 shadow hover:bg-red-50 hover:text-red-600"
              aria-label={`Retirer ${item.name} de la liste de souhaits`}
            >
              <TrashIcon className="h-5 w-5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

export default WishlistPage;
