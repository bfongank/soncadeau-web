// Commandes vues du serveur : montant à encaisser recalculé à partir du
// catalogue, et passage d'une commande à « Payé ».
import { convertFromXAF, DELIVERY_FEE, METHOD_CURRENCY, methodsForCountry, XAF_PER_UNIT } from '../../shared/payment-rules.mjs';
import { db } from './firebase.mjs';
import { HttpError } from './http.mjs';

export const PAID = 'Payé';
export const AWAITING_PAYMENT = 'En attente de paiement';

/** Taux de conversion : ceux du fichier partagé, remplaçables par XAF_PER_USD / XAF_PER_CAD. */
const rates = () => ({
  ...XAF_PER_UNIT,
  ...(Number(process.env.XAF_PER_USD) > 0 ? { USD: Number(process.env.XAF_PER_USD) } : {}),
  ...(Number(process.env.XAF_PER_CAD) > 0 ? { CAD: Number(process.env.XAF_PER_CAD) } : {}),
});

const lineItems = (order) =>
  Object.values(order).filter((value) => value && typeof value === 'object' && 'name' in value && 'price' in value);

/** Commande du client connecté, sinon erreur. */
export const loadOwnOrder = async (orderId, uid) => {
  if (typeof orderId !== 'string' || !/^[\w-]{1,80}$/.test(orderId)) throw new HttpError(400, 'Commande invalide.');
  const order = await db.get(`orders/${orderId}`);
  if (!order || typeof order !== 'object' || order.userId !== uid) throw new HttpError(404, 'Commande introuvable.');
  return order;
};

/**
 * Total de la commande en francs CFA, recalculé avec les prix du catalogue.
 * Le total enregistré par le navigateur n'est jamais cru sur parole.
 */
export const computeTotalXAF = async (order) => {
  const items = lineItems(order);
  if (items.length === 0) throw new HttpError(409, 'Cette commande ne contient aucun article.');

  const catalog = (await db.get('products')) || {};
  const byId = new Map();
  for (const [key, product] of Object.entries(catalog)) {
    if (!product || typeof product !== 'object') continue;
    byId.set(String(key), product);
    if (product.id !== undefined) byId.set(String(product.id), product);
  }

  let subtotal = 0;
  for (const item of items) {
    const product = byId.get(String(item.id));
    const quantity = Number(item.quantity) || 1;
    if (!product) throw new HttpError(409, `« ${item.name} » n'est plus disponible : contactez-nous pour finaliser cette commande.`);
    if (!Number.isInteger(quantity) || quantity < 1 || Number(product.price) !== Number(item.price)) {
      throw new HttpError(409, `Le prix de « ${item.name} » a changé depuis votre commande : merci de la repasser.`);
    }
    subtotal += Number(product.price) * quantity;
  }
  const total = subtotal + DELIVERY_FEE;
  if (Number(order.total) !== total) {
    throw new HttpError(409, 'Le total de cette commande est incohérent : merci de la repasser ou de nous contacter.');
  }
  return total;
};

export const assertMethodAllowed = (order, method) => {
  if (!METHOD_CURRENCY[method] || !methodsForCountry(order.payment_country_code).includes(method)) {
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
 * Passe la commande à « Payé » (copie globale et copie du client) et la met
 * en traitement. Sans effet si elle est déjà payée.
 */
export const markPaid = async (orderId, order, payment) => {
  if (isPaid(order)) return false;
  const changes = {
    payment_status: PAID,
    payment_method: payment.method,
    payment_transaction: String(payment.transaction || ''),
    payment_amount: payment.amount,
    payment_currency: payment.currency,
    paid_at: new Date().toISOString(),
    ...(payment.note ? { payment_note: payment.note } : {}),
    ...(!order.status || order.status === AWAITING_PAYMENT ? { status: 'En traitement' } : {}),
  };
  const paths = [`orders/${orderId}`];
  if (order.userId && (await db.get(`users/${order.userId}/orders/${orderId}/userId`))) {
    paths.push(`users/${order.userId}/orders/${orderId}`);
  }
  const updates = { [`payments/${orderId}/status`]: 'paid', [`payments/${orderId}/paidAt`]: changes.paid_at };
  for (const path of paths) for (const [field, value] of Object.entries(changes)) updates[`${path}/${field}`] = value;
  await db.update(updates);
  return true;
};

/** Mémorise le moyen de paiement choisi sur la commande (les deux copies). */
export const orderFieldUpdates = (orderId, order, changes) => {
  const updates = {};
  for (const path of [`orders/${orderId}`, `users/${order.userId}/orders/${orderId}`]) {
    for (const [field, value] of Object.entries(changes)) updates[`${path}/${field}`] = value;
  }
  return updates;
};

/** Comparaison de montants au centime près. */
export const sameAmount = (a, b) => Math.round(Number(a) * 100) === Math.round(Number(b) * 100);
