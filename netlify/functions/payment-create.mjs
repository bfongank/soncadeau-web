// Démarre le paiement d'une commande avec le moyen choisi.
// Le montant est toujours recalculé ici, à partir du catalogue.
import crypto from 'node:crypto';
import { db, requireUser } from '../lib/firebase.mjs';
import { handler, HttpError, readJson, requireEnv } from '../lib/http.mjs';
import { newReferenceCode } from '../lib/interac.mjs';
import { createNotchPayment } from '../lib/notchpay.mjs';
import { amountFor, assertMethodAllowed, isPaid, loadOwnOrder, orderFieldUpdates, sameAmount } from '../lib/orders.mjs';
import { createPayPalOrder } from '../lib/paypal.mjs';
import { refKey } from '../lib/settle.mjs';

const siteUrl = (request) => {
  const origin = request.headers.get('origin') || process.env.URL || '';
  if (!/^https?:\/\//.test(origin)) throw new HttpError(400, 'Origine de la requête inconnue.');
  return origin.replace(/\/$/, '');
};

export default handler(async (request) => {
  const user = await requireUser(request);
  const { orderId, method } = await readJson(request);
  const order = await loadOwnOrder(orderId, user.uid);
  if (isPaid(order)) return { status: 'paid' };
  if (['Annulé', 'Remboursé'].includes(order.status)) throw new HttpError(409, 'Cette commande a été annulée.');
  assertMethodAllowed(order, method);

  const { amount, currency } = await amountFor(order, method);
  const description = `Son Cadeau — commande n° ${order.orderNumber ?? orderId}`;
  const now = new Date().toISOString();
  // Écrit champ par champ : la référence Interac déjà attribuée (payments/<id>/interac) est conservée
  const record = (fields) =>
    Object.fromEntries(
      Object.entries({ method, amount, currency, status: 'pending', userId: user.uid, createdAt: now, ref: null, gatewayRef: null, ...fields })
        .map(([field, value]) => [`payments/${orderId}/${field}`, value]),
    );
  const chosen = orderFieldUpdates(orderId, order, { payment_method: method });

  if (method === 'notchpay') {
    const ref = `SC${Date.now().toString(36)}${crypto.randomBytes(5).toString('hex')}`.toUpperCase();
    const { url, gatewayReference } = await createNotchPayment({
      amount,
      currency,
      reference: ref,
      description,
      callback: `${siteUrl(request)}/orders/${orderId}/pay?retour=notchpay`,
      customer: {
        email: order.customer_email || user.email,
        ...(order.billing_name ? { name: order.billing_name } : {}),
        ...(order.billing_phone ? { phone: String(order.billing_phone).replace(/[^\d+]/g, '') } : {}),
      },
    });
    await db.update({
      ...record({ ref, gatewayRef: gatewayReference }),
      [`paymentRefs/${refKey(ref)}`]: orderId,
      [`paymentRefs/${refKey(gatewayReference)}`]: orderId,
      ...chosen,
    });
    return { status: 'pending', redirectUrl: url };
  }

  if (method === 'paypal_eu' || method === 'paypal_us') {
    const paypalOrderId = await createPayPalOrder(method === 'paypal_eu' ? 'eu' : 'us', { orderId, amount, currency, description });
    await db.update({
      ...record({ gatewayRef: paypalOrderId }),
      ...chosen,
    });
    return { status: 'pending', paypalOrderId, amount, currency };
  }

  // Interac : une référence unique par commande, conservée tant que le montant ne change pas
  const email = requireEnv('VITE_INTERAC_EMAIL');
  let interac = await db.get(`payments/${orderId}/interac`);
  if (interac?.code && !sameAmount(interac.amount, amount)) {
    // Le montant de la commande a changé : l'ancienne référence n'est plus valable
    await db.update({ [`interacPending/${interac.code}`]: null, [`payments/${orderId}/interac`]: null });
    interac = null;
  }
  if (!interac?.code) {
    let code = '';
    for (let attempt = 0; attempt < 5 && !code; attempt += 1) {
      const candidate = newReferenceCode();
      if (await db.createIfAbsent(`interacRefs/${candidate}`, orderId)) code = candidate;
    }
    if (!code) throw new HttpError(500, 'Référence de paiement indisponible : réessayez.');
    // Une seule référence par commande, même si la page est ouverte deux fois en même temps
    const mine = { code, amount, createdAt: now };
    interac = (await db.createIfAbsent(`payments/${orderId}/interac`, mine)) ? mine : await db.get(`payments/${orderId}/interac`);
    if (!interac?.code) throw new HttpError(500, 'Référence de paiement indisponible : réessayez.');
  }
  await db.update({
    ...record({ ref: interac.code }),
    [`interacPending/${interac.code}`]: { orderId, amount: interac.amount, name: order.billing_name || '', createdAt: interac.createdAt },
    ...chosen,
  });
  return { status: 'pending', interac: { reference: interac.code, amount: interac.amount, currency, email } };
});
