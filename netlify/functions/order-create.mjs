// Enregistre la commande du client connecté à partir de son panier.
// Les articles et les prix sont relus dans la base : rien de ce qui fixe le
// montant ne vient du navigateur.
import { COUNTRY_NAMES, countryCode as isoCode, deliveryFeeFor } from '../../shared/payment-rules.mjs';
import { handler, HttpError, readJson } from '../lib/http.mjs';
import { assertMethodAllowed, AWAITING_PAYMENT } from '../lib/orders.mjs';
import { db, requireUser, rows } from '../lib/supabase.mjs';

const text = (value, max = 200) => String(value ?? '').trim().slice(0, max);

export default handler(async (request) => {
  const user = await requireUser(request);
  const body = await readJson(request);

  const recipient = text(body.recipientName);
  const phone = text(body.recipientPhone, 30);
  const deliveryCountry = text(body.deliveryCountry, 80);
  const deliveryTown = text(body.deliveryTown);
  const deliveryDate = text(body.deliveryDate, 10);
  if (!recipient || !phone || !deliveryCountry || !deliveryTown || !/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate)) {
    throw new HttpError(400, 'Renseignez le destinataire, son téléphone, le lieu et la date de livraison.');
  }
  // Livraison au plus tôt dans 3 jours (un jour de marge pour le décalage horaire du client)
  const earliest = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  if (deliveryDate < earliest) {
    throw new HttpError(400, 'La livraison doit être prévue au moins 3 jours à l’avance : choisissez une date plus éloignée.');
  }
  // En Afrique, la livraison se fait uniquement par un agent Son Cadeau
  const AFRICA = ['CM', 'GA', 'CG', 'TD', 'CF', 'GQ', 'CI', 'SN'];
  const deliveryType = AFRICA.includes(isoCode(deliveryCountry)) ? 'Agent Son Cadeau' : text(body.deliveryType, 80);

  const countryCode = /^[A-Z]{2}$/.test(body.paymentCountryCode || '') ? body.paymentCountryCode : 'ZZ';
  assertMethodAllowed(countryCode, body.paymentMethod);

  const cart = await rows(
    db()
      .from('cart_items')
      .select('*, product:products(id, name, price, image, images, country)')
      .eq('user_id', user.uid)
      .order('created_at'),
    'lecture du panier',
  );
  const lines = cart.filter((line) => line.product);
  if (lines.length === 0) throw new HttpError(409, 'Votre panier est vide.');

  // Une commande ne concerne qu'un pays : celui de ses produits, où elle est livrée
  const key = (country) => isoCode(country) || String(country || '').trim().toLowerCase();
  const productCountries = new Set(lines.map((line) => key(line.product.country)).filter(Boolean));
  if (productCountries.size > 1) {
    throw new HttpError(409, 'Votre panier contient des cadeaux de plusieurs pays : gardez ceux d’un seul pays pour commander.');
  }
  if (productCountries.size === 1 && !productCountries.has(key(deliveryCountry))) {
    throw new HttpError(409, 'Le pays de livraison doit être celui des cadeaux de votre panier.');
  }

  const items = lines.map((line) => ({
    id: line.product.id,
    name: line.product.name,
    price: Number(line.product.price),
    quantity: line.quantity,
    image: line.product.image || (Array.isArray(line.product.images) ? line.product.images[0] : '') || '',
    country: line.product.country,
    ...(line.size ? { size: line.size } : {}),
    ...(line.custom_text ? { customText: line.custom_text } : {}),
    ...(line.custom_date ? { customDate: line.custom_date } : {}),
    ...(line.custom_photo ? { customPhoto: line.custom_photo } : {}),
  }));
  // Les frais de livraison dépendent du pays de livraison
  const deliveryFee = deliveryFeeFor(deliveryCountry);
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0) + deliveryFee;

  const profile =
    (await rows(db().from('profiles').select('*').eq('id', user.uid).maybeSingle(), 'lecture du profil')) || {};

  const [order] = await rows(
    db()
      .from('orders')
      .insert({
        user_id: user.uid,
        customer_email: profile.email || user.email,
        status: AWAITING_PAYMENT,
        items,
        total,
        delivery_fee: deliveryFee,
        delivery_type: deliveryType,
        delivery_date: deliveryDate,
        delivery_country: deliveryCountry,
        delivery_name: recipient,
        delivery_phone: phone,
        delivery_street: text(body.deliveryStreet),
        delivery_town: deliveryTown,
        billing_name: [profile.name, profile.surname].filter(Boolean).join(' '),
        billing_country: profile.country || COUNTRY_NAMES[countryCode] || '',
        billing_street: profile.street || '',
        billing_town: [profile.zip_code, profile.town].filter(Boolean).join(' '),
        billing_phone: profile.mobile_number || '',
        payment_method: body.paymentMethod,
        payment_country: COUNTRY_NAMES[countryCode] || 'Autre',
        payment_country_code: countryCode,
        payment_status: 'En attente',
      })
      .select('id, order_number'),
    'enregistrement de la commande',
  );

  // Seuls les articles repris dans la commande quittent le panier
  await rows(db().from('cart_items').delete().in('id', lines.map((line) => line.id)), 'vidage du panier');

  return { orderId: order.id, orderNumber: order.order_number };
});
