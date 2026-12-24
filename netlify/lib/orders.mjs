// Commandes vues du serveur : montant à encaisser recalculé à partir du
// catalogue, et passage d'une commande à « Payé ».
import { convertFromXAF, DELIVERY_FEE, deliveryFeeFor, METHOD_CURRENCY, methodsForCountry, XAF_PER_UNIT } from '../../shared/payment-rules.mjs';
import { HttpError } from './http.mjs';
import { db, rows } from './supabase.mjs';

export const PAID = 'Payé';
export const AWAITING_PAYMENT = 'En attente de paiement';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isOrderId = (value) => typeof value === 'string' && UUID.test(value);

/** Taux de conversion : ceux du fichier partagé, remplaçables par XAF_PER_USD / XAF_PER_CAD. */
const rates = () => ({
  ...XAF_PER_UNIT,
  ...(Number(process.env.XAF_PER_USD) > 0 ? { USD: Number(process.env.XAF_PER_USD) } : {}),
  ...(Number(process.env.XAF_PER_CAD) > 0 ? { CAD: Number(process.env.XAF_PER_CAD) } : {}),
});

export const loadOrder = async (orderId) =>
  isOrderId(orderId) ? rows(db().from('orders').select('*').eq('id', orderId).maybeSingle(), 'lecture de la commande') : null;

/** Commande du client connecté, sinon erreur. */
export const loadOwnOrder = async (orderId, uid) => {
  const order = await loadOrder(orderId);
  if (!order || order.user_id !== uid) throw new HttpError(404, 'Commande introuvable.');
  return order;
};

/** Prix actuels du catalogue pour une liste d'identifiants de produits. */
export const catalogPrices = async (productIds) => {
  const ids = [...new Set(productIds.map(String))];
  if (!ids.length) return new Map();
  const products = await rows(db().from('products').select('id, price').in('id', ids), 'lecture du catalogue');
  return new Map(products.map((product) => [String(product.id), Number(product.price)]));
};

/**
 * Total de la commande en francs CFA, recalculé avec les prix du catalogue.
 * Le total enregistré n'est jamais cru sur parole.
 */
export const computeTotalXAF = async (order) => {
  const items = Array.isArray(order.items) ? order.items : [];
  if (items.length === 0) throw new HttpError(409, 'Cette commande ne contient aucun article.');

  const prices = await catalogPrices(items.map((item) => item.id));
  let subtotal = 0;
  for (const item of items) {
    const price = prices.get(String(item.id));
    const quantity = Number(item.quantity) || 1;
    if (price === undefined) {
      throw new HttpError(409, `« ${item.name} » n'est plus disponible : contactez-nous pour finaliser cette commande.`);
    }
    if (!Number.isInteger(quantity) || quantity < 1 || price !== Number(item.price)) {
      throw new HttpError(409, `Le prix de « ${item.name} » a changé depuis votre commande : merci de la repasser.`);
    }
    subtotal += price * quantity;
  }
  // Frais du pays de livraison ; une commande passée avant les frais par pays garde l'ancien forfait
  const expectedFee = deliveryFeeFor(order.delivery_country);
  const fee = Number(order.delivery_fee) === DELIVERY_FEE ? DELIVERY_FEE : expectedFee;
  const total = subtotal + fee;
  if (Number(order.total) !== total) {
    throw new HttpError(409, 'Le total de cette commande est incohérent : merci de la repasser ou de nous contacter.');
  }
  return total;
};

export const assertMethodAllowed = (countryCode, method) => {
  if (!METHOD_CURRENCY[method] || !methodsForCountry(countryCode).includes(method)) {
    throw new HttpError(400, "Ce moyen de paiement n'est pas proposé pour votre pays.");
  }
};

/** Montant et devise à encaisser pour une commande et un moyen de paiement. */
export const amountFor = async (order, method) => {
  const currency = METHOD_CURRENCY[method];
  return { currency, amount: convertFromXAF(await computeTotalXAF(order), currency, rates()) };
};

export const isPaid = (order) => order.payment_status === PAID;

/**
 * Passe la commande à « Payé » et la met en traitement. La mise à jour ne
 * touche que les commandes non payées : deux confirmations simultanées (retour
 * du client et webhook, par exemple) n'en valident qu'une. Renvoie true si
 * c'est cet appel qui a validé le paiement.
 */
export const markPaid = async (orderId, order, payment) => {
  if (isPaid(order)) return false;
  const paidAt = new Date().toISOString();
  const updated = await rows(
    db()
      .from('orders')
      .update({
        payment_status: PAID,
        payment_method: payment.method,
        payment_transaction: String(payment.transaction || ''),
        payment_amount: payment.amount,
        payment_currency: payment.currency,
        payment_note: payment.note || null,
        paid_at: paidAt,
        ...(!order.status || order.status === AWAITING_PAYMENT ? { status: 'En traitement' } : {}),
      })
      .eq('id', orderId)
      .neq('payment_status', PAID)
      .select('id'),
    'validation du paiement',
  );
  await rows(
    db().from('payments').update({ status: 'paid', paid_at: paidAt, interac_active: false }).eq('order_id', orderId),
    'mise à jour du paiement',
  );
  return updated.length > 0;
};

/** Comparaison de montants au centime près. */
export const sameAmount = (a, b) => Math.round(Number(a) * 100) === Math.round(Number(b) * 100);
