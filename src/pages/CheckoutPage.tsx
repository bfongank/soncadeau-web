import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  get,
  limitToLast,
  onValue,
  orderByKey,
  push,
  query,
  ref,
  runTransaction,
  update,
} from 'firebase/database';
import {
  BanknotesIcon,
  BuildingLibraryIcon,
  CreditCardIcon,
  DevicePhoneMobileIcon,
  WalletIcon,
} from '@heroicons/react/24/outline';
import LoginPrompt from '../components/LoginPrompt';
import Spinner from '../components/Spinner';
import { COUNTRIES, countryLabel, resolveCountry } from '../config/countries';
import { getPaymentMethods, PaymentKind, PaymentMethodId } from '../config/payments';
import { SITE } from '../config/site';
import { useCurrency } from '../contexts/CurrencyContext';
import { useUser } from '../contexts/UserContext';
import { database } from '../firebase/firebaseConfig';
import { formatXAF, todayISO } from '../lib/format';
import { getLineItems, itemsSubtotal, toList } from '../lib/orders';

const KIND_ICONS: Record<PaymentKind, typeof CreditCardIcon> = {
  mobile_money: DevicePhoneMobileIcon,
  card: CreditCardIcon,
  wallet: WalletIcon,
  transfer: BuildingLibraryIcon,
  cash: BanknotesIcon,
};

const DELIVERY_TYPES = ['Agent Son Cadeau', 'Envoi par poste'];
const FALLBACK_DELIVERY_COUNTRIES = ['Cameroun', 'France', 'Canada', 'États-Unis', 'Allemagne'];

/**
 * Numéro de la prochaine commande. Le compteur « orders/number of orders » est
 * incrémenté dans une transaction pour que deux commandes simultanées
 * n'obtiennent pas le même numéro.
 */
const reserveOrderNumber = async (): Promise<number> => {
  let lastSeen = 0;
  try {
    const snapshot = await get(query(ref(database, 'orders'), orderByKey(), limitToLast(3)));
    snapshot.forEach((child) => {
      const value = child.val();
      const number = typeof value === 'object' ? Number(value?.orderNumber) : Number(value);
      if (Number.isFinite(number)) lastSeen = Math.max(lastSeen, number);
    });
  } catch (error) {
    console.warn('Lecture du dernier numéro de commande impossible :', error);
  }
  try {
    const result = await runTransaction(
      ref(database, 'orders/number of orders'),
      (current) => Math.max(Number(current) || 0, lastSeen) + 1,
    );
    const number = Number(result.snapshot.val());
    if (result.committed && Number.isFinite(number)) return number;
  } catch (error) {
    console.warn('Compteur de commandes indisponible :', error);
  }
  return lastSeen > 0 ? lastSeen + 1 : Number(String(Date.now()).slice(-8));
};

const CheckoutPage = () => {
  const { currentUser, userData, loading: userLoading } = useUser();
  const { formatPrice, isConverted, country: visitorCountry } = useCurrency();
  const navigate = useNavigate();

  const [cart, setCart] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [deliveryCountries, setDeliveryCountries] = useState<string[]>(FALLBACK_DELIVERY_COUNTRIES);

  const [deliveryType, setDeliveryType] = useState(DELIVERY_TYPES[0]);
  const [deliveryDate, setDeliveryDate] = useState('');
  const [deliveryCountry, setDeliveryCountry] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [deliveryStreet, setDeliveryStreet] = useState('');
  const [deliveryTown, setDeliveryTown] = useState('');

  const [payerCountryCode, setPayerCountryCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId | ''>('');
  const [paymentPhone, setPaymentPhone] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!currentUser) return;
    return onValue(ref(database, `users/${currentUser.uid}/cart`), (snapshot) => {
      setCart(snapshot.val() || {});
      setLoading(false);
    });
  }, [currentUser]);

  // Pays de livraison proposés : ceux du catalogue
  useEffect(
    () =>
      onValue(ref(database, 'Country'), (snapshot) => {
        const list = toList<{ country?: string }>(snapshot.val())
          .map((entry) => entry.country)
          .filter((name): name is string => Boolean(name));
        if (list.length) setDeliveryCountries(list);
      }),
    [],
  );

  const items = useMemo(() => getLineItems(cart), [cart]);

  // Pays de livraison par défaut : celui des produits du panier
  useEffect(() => {
    if (deliveryCountry) return;
    const fromCart = items.find((item) => item.country)?.country;
    const match = deliveryCountries.find((name) => resolveCountry(name)?.code === resolveCountry(fromCart)?.code);
    setDeliveryCountry(match || fromCart || deliveryCountries[0] || '');
  }, [items, deliveryCountries, deliveryCountry]);

  // Pays de paiement par défaut : celui du profil, sinon celui détecté
  useEffect(() => {
    if (payerCountryCode || userLoading) return;
    const detected = resolveCountry(userData?.country) ?? visitorCountry;
    if (detected) setPayerCountryCode(detected.code);
  }, [userData, visitorCountry, userLoading, payerCountryCode]);

  useEffect(() => {
    if (!paymentPhone && userData?.mobileNumber) setPaymentPhone(userData.mobileNumber);
  }, [userData, paymentPhone]);

  const methods = useMemo(
    () => (payerCountryCode ? getPaymentMethods(payerCountryCode, deliveryCountry) : []),
    [payerCountryCode, deliveryCountry],
  );
  const selectedMethod = methods.find((method) => method.id === paymentMethod);

  // Le mode choisi doit rester disponible quand le pays change
  useEffect(() => {
    if (methods.length && !methods.some((method) => method.id === paymentMethod)) {
      setPaymentMethod(methods[0].id);
    }
  }, [methods, paymentMethod]);

  if (userLoading) return <Spinner />;
  if (!currentUser) {
    return <LoginPrompt title="Paiement" message="Veuillez vous connecter pour finaliser votre commande." />;
  }
  if (loading) return <Spinner />;

  if (items.length === 0) {
    return (
      <div className="container py-16 text-center">
        <h1 className="page-title mb-3">Paiement</h1>
        <p className="mb-6 text-gray-600">Votre panier est vide.</p>
        <Link to="/products" className="btn btn-primary">
          Parcourir les produits
        </Link>
      </div>
    );
  }

  const subtotal = itemsSubtotal(items);
  const total = subtotal + SITE.deliveryFee;
  const payerCountry = resolveCountry(payerCountryCode);
  const profileIncomplete = !userData?.name || !userData?.country || !userData?.mobileNumber;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;
    setError('');

    if (!selectedMethod || !payerCountryCode) {
      setError('Choisissez votre pays et un mode de paiement.');
      return;
    }

    setIsSubmitting(true);
    try {
      const orderNumber = await reserveOrderNumber();

      // Les articles gardent la clé qu'ils avaient dans le panier
      const orderItems = Object.fromEntries(items.map(({ key }) => [key, cart[key]]));
      const billingName = [userData?.name, userData?.surname].filter(Boolean).join(' ');

      const orderData: Record<string, unknown> = {
        ...orderItems,
        orderNumber,
        userId: currentUser.uid,
        customer_email: userData?.email || currentUser.email || '',
        status: 'En traitement',
        order_date: new Date().toISOString(),
        total,
        deliveryFee: String(SITE.deliveryFee),
        // Livraison
        delivery_type: deliveryType,
        delivery_date: deliveryDate,
        delivery_country: deliveryCountry,
        delivery_name: recipientName.trim(),
        recipient: recipientName.trim(),
        delivery_phone: recipientPhone.trim(),
        delivery_street: deliveryStreet.trim(),
        delivery_zip_Town: deliveryTown.trim(),
        // Facturation
        billing_name: billingName,
        billing_country: userData?.country || payerCountry?.value || '',
        billing_street: userData?.street || '',
        billing_zip_Town: [userData?.zipCode, userData?.town].filter(Boolean).join(' '),
        billing_phone: userData?.mobileNumber || '',
        // Paiement
        payment_method: selectedMethod.id,
        payment_country: payerCountry?.value || 'Autre',
        payment_status: 'En attente',
        ...(selectedMethod.needsPayerPhone ? { payment_phone: paymentPhone.trim() } : {}),
      };

      // Même identifiant côté client et côté administration, et panier vidé,
      // en une seule écriture.
      const orderId = push(ref(database, 'orders')).key as string;
      await update(ref(database), {
        [`orders/${orderId}`]: orderData,
        [`users/${currentUser.uid}/orders/${orderId}`]: orderData,
        [`users/${currentUser.uid}/cart`]: null,
      });

      navigate('/thank-you', {
        replace: true,
        state: { orderId, orderNumber, total, paymentMethod: selectedMethod.id },
      });
    } catch (err) {
      console.error('Erreur lors de la passation de commande :', err);
      setError("La commande n'a pas pu être enregistrée. Vérifiez votre connexion puis réessayez.");
      setIsSubmitting(false);
    }
  };

  const billingRows = [
    ['Nom', [userData?.name, userData?.surname].filter(Boolean).join(' ')],
    ['E-mail', userData?.email || currentUser.email],
    ['Téléphone', userData?.mobileNumber],
    ['Adresse', [userData?.street, userData?.zipCode, userData?.town].filter(Boolean).join(', ')],
    ['Pays', countryLabel(userData?.country)],
  ];

  return (
    <div className="container py-8">
      <h1 className="page-title mb-6">Finaliser la commande</h1>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Facturation */}
          <section className="card p-6">
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 className="text-lg font-bold">Vos coordonnées</h2>
              <Link to="/account" className="text-sm font-medium text-primary hover:underline">
                Modifier
              </Link>
            </div>
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {billingRows.map(([label, value]) => (
                <div key={label as string}>
                  <dt className="field-label">{label}</dt>
                  <dd className="field-static">{value || <span className="text-gray-400">Non renseigné</span>}</dd>
                </div>
              ))}
            </dl>
            {profileIncomplete && (
              <p className="alert alert-warning mt-4">
                Votre profil est incomplet : complétez-le depuis « Mon compte » pour que nous puissions vous joindre.
              </p>
            )}
          </section>

          {/* Livraison */}
          <section className="card p-6">
            <h2 className="mb-4 text-lg font-bold">Livraison</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="recipient" className="field-label">Nom du destinataire</label>
                <input
                  id="recipient"
                  type="text"
                  className="field"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="recipient-phone" className="field-label">Téléphone du destinataire</label>
                <input
                  id="recipient-phone"
                  type="tel"
                  className="field"
                  placeholder={`${resolveCountry(deliveryCountry)?.dialCode || '+237'} …`}
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  pattern="[0-9+ \(\)\-]{6,20}"
                  title="Numéro de téléphone du destinataire"
                  required
                />
              </div>
              <div>
                <label htmlFor="delivery-country" className="field-label">Pays de livraison</label>
                <select
                  id="delivery-country"
                  className="field"
                  value={deliveryCountry}
                  onChange={(e) => setDeliveryCountry(e.target.value)}
                  required
                >
                  {deliveryCountries.map((name) => (
                    <option key={name} value={name}>
                      {countryLabel(name)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="delivery-town" className="field-label">Ville / quartier</label>
                <input
                  id="delivery-town"
                  type="text"
                  className="field"
                  value={deliveryTown}
                  onChange={(e) => setDeliveryTown(e.target.value)}
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="delivery-street" className="field-label">Adresse ou repère de livraison</label>
                <input
                  id="delivery-street"
                  type="text"
                  className="field"
                  placeholder="Rue, immeuble, point de repère…"
                  value={deliveryStreet}
                  onChange={(e) => setDeliveryStreet(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="delivery-type" className="field-label">Type de livraison</label>
                <select
                  id="delivery-type"
                  className="field"
                  value={deliveryType}
                  onChange={(e) => setDeliveryType(e.target.value)}
                >
                  {DELIVERY_TYPES.map((type) => (
                    <option key={type}>{type}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="delivery-date" className="field-label">Date de livraison souhaitée</label>
                <input
                  id="delivery-date"
                  type="date"
                  className="field"
                  min={todayISO()}
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  required
                />
              </div>
            </div>
          </section>

          {/* Paiement */}
          <section className="card p-6">
            <h2 className="mb-1 text-lg font-bold">Paiement</h2>
            <p className="mb-4 text-sm text-gray-600">
              Les modes de paiement dépendent du pays depuis lequel vous payez.
            </p>

            <div className="mb-5 max-w-sm">
              <label htmlFor="payer-country" className="field-label">Je paie depuis</label>
              <select
                id="payer-country"
                className="field"
                value={payerCountryCode}
                onChange={(e) => setPayerCountryCode(e.target.value)}
                required
              >
                <option value="" disabled>
                  Sélectionnez votre pays
                </option>
                {COUNTRIES.map((country) => (
                  <option key={country.code} value={country.code}>
                    {country.label}
                  </option>
                ))}
                <option value="ZZ">Autre pays</option>
              </select>
            </div>

            {payerCountryCode && (
              <fieldset className="space-y-3">
                <legend className="sr-only">Mode de paiement</legend>
                {methods.map((method) => {
                  const Icon = KIND_ICONS[method.kind];
                  const checked = paymentMethod === method.id;
                  return (
                    <label
                      key={method.id}
                      className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors ${
                        checked ? 'border-primary bg-pink-50' : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        className="mt-1 h-4 w-4 accent-primary"
                        checked={checked}
                        onChange={() => setPaymentMethod(method.id)}
                      />
                      <Icon className="mt-0.5 h-6 w-6 shrink-0 text-gray-500" />
                      <span className="min-w-0">
                        <span className="block font-medium text-gray-900">{method.label}</span>
                        <span className="block text-sm text-gray-500">{method.description}</span>
                      </span>
                    </label>
                  );
                })}
              </fieldset>
            )}

            {selectedMethod && (
              <div className="mt-4 space-y-4">
                {selectedMethod.needsPayerPhone && (
                  <div className="max-w-sm">
                    <label htmlFor="payment-phone" className="field-label">
                      Numéro du compte {selectedMethod.label}
                    </label>
                    <input
                      id="payment-phone"
                      type="tel"
                      className="field"
                      placeholder={`${payerCountry?.dialCode || ''} …`}
                      value={paymentPhone}
                      onChange={(e) => setPaymentPhone(e.target.value)}
                      pattern="[0-9+ \(\)\-]{6,20}"
                      title="Numéro du compte Mobile Money utilisé pour payer"
                      required
                    />
                  </div>
                )}
                <p className="alert alert-info">{selectedMethod.instructions}</p>
              </div>
            )}
          </section>
        </div>

        {/* Récapitulatif */}
        <aside className="card h-fit p-6 lg:sticky lg:top-24">
          <h2 className="mb-4 text-lg font-bold">Votre commande</h2>
          <ul className="mb-4 space-y-2 border-b border-gray-200 pb-4 text-sm">
            {items.map((item) => (
              <li key={item.key} className="flex justify-between gap-4">
                <span className="min-w-0">
                  <span className="font-medium">{item.name}</span>
                  <span className="ml-1 text-gray-500">× {item.quantity}</span>
                </span>
                <span className="shrink-0">{formatPrice(item.price * item.quantity)}</span>
              </li>
            ))}
          </ul>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt>Sous-total</dt>
              <dd>{formatPrice(subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Livraison</dt>
              <dd>{formatPrice(SITE.deliveryFee)}</dd>
            </div>
            <div className="flex justify-between border-t border-gray-200 pt-3 text-base font-bold">
              <dt>Total</dt>
              <dd>{formatPrice(total)}</dd>
            </div>
          </dl>
          {isConverted && (
            <p className="mt-2 text-xs text-gray-500">
              Montant facturé : {formatXAF(total)}. La conversion affichée est indicative.
            </p>
          )}

          {error && <p className="alert alert-error mt-4">{error}</p>}

          <button type="submit" className="btn btn-primary mt-6 w-full py-3" disabled={isSubmitting}>
            {isSubmitting ? 'Enregistrement…' : 'Valider la commande'}
          </button>
          <p className="mt-3 text-center text-xs text-gray-500">
            Le règlement se fait après validation, selon le mode choisi.
          </p>
        </aside>
      </form>
    </div>
  );
};

export default CheckoutPage;
