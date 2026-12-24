// Démarre le paiement d'une commande avec le moyen choisi.
// Le montant est toujours recalculé ici, à partir du catalogue.
import crypto from 'node:crypto';
import { handler, HttpError, readJson, requireEnv } from '../lib/http.mjs';
import { newReferenceCode } from '../lib/interac.mjs';
import { createNotchPayment } from '../lib/notchpay.mjs';
import { amountFor, assertMethodAllowed, isPaid, loadOwnOrder, sameAmount } from '../lib/orders.mjs';
import { createPayPalOrder } from '../lib/paypal.mjs';
import { db, requireUser, rows } from '../lib/supabase.mjs';

const siteUrl = (request) => {
  const origin = request.headers.get('origin') || process.env.URL || '';
  if (!/^https?:\/\//.test(origin)) throw new HttpError(400, 'Origine de la requête inconnue.');
  return origin.replace(/\/$/, '');
};

/** Téléphone au format international (+ et 8 à 15 chiffres) ; '' s'il n'est pas exploitable. */
const notchPhone = (value) => {
  const digits = String(value || '').replace(/[^\d+]/g, '').replace(/^00/, '+');
  return /^\+[1-9]\d{7,14}$/.test(digits) ? digits : '';
};

export default handler(async (request) => {
  const user = await requireUser(request);
  const { orderId, method } = await readJson(request);
  const order = await loadOwnOrder(orderId, user.uid);
  if (isPaid(order)) return { status: 'paid' };
  if (['Annulé', 'Remboursé'].includes(order.status)) throw new HttpError(409, 'Cette commande a été annulée.');
  assertMethodAllowed(order.payment_country_code, method);

  const { amount, currency } = await amountFor(order, method);
  const description = `Son Cadeau — commande n° ${order.order_number}`;

  // Une ligne de paiement par commande ; la référence Interac déjà attribuée y est conservée
  const payments = () => db().from('payments');
  await rows(
    payments().upsert({ order_id: orderId, user_id: user.uid, method, amount, currency }, { onConflict: 'order_id', ignoreDuplicates: true }),
    'création du paiement',
  );
  const save = (fields) =>
    Promise.all([
      rows(
        payments()
          .update({ method, amount, currency, status: 'pending', user_id: user.uid, created_at: new Date().toISOString(), ref: null, gateway_ref: null, ...fields })
          .eq('order_id', orderId),
        'enregistrement du paiement',
      ),
      rows(db().from('orders').update({ payment_method: method }).eq('id', orderId), 'mise à jour de la commande'),
    ]);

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
        ...(notchPhone(order.billing_phone) ? { phone: notchPhone(order.billing_phone) } : {}),
      },
    });
    await save({ ref, gateway_ref: gatewayReference });
    return { status: 'pending', redirectUrl: url };
  }

  if (method === 'paypal_eu' || method === 'paypal_us') {
    const paypalOrderId = await createPayPalOrder(method === 'paypal_eu' ? 'eu' : 'us', { orderId, amount, currency, description });
    await save({ gateway_ref: paypalOrderId });
    return { status: 'pending', paypalOrderId, amount, currency };
  }

  // Interac : une référence unique par commande, conservée tant que le montant ne change pas
  const email = requireEnv('VITE_INTERAC_EMAIL');
  const current = () =>
    rows(payments().select('interac_code, interac_amount').eq('order_id', orderId).maybeSingle(), 'lecture du paiement');
  let interac = await current();
  if (!interac?.interac_code || !sameAmount(interac.interac_amount, amount)) {
    // La mise à jour ne passe que si personne n'a attribué entre-temps une référence
    // valable : la page ouverte deux fois en même temps n'obtient qu'un seul code.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const { error } = await payments()
        .update({ interac_code: newReferenceCode(), interac_amount: amount, interac_created_at: new Date().toISOString() })
        .eq('order_id', orderId)
        .or(`interac_code.is.null,interac_amount.neq.${amount}`);
      if (!error) break;
      if (error.code !== '23505') throw new HttpError(502, 'Référence de paiement indisponible : réessayez.');
    }
    interac = await current();
    if (!interac?.interac_code) throw new HttpError(500, 'Référence de paiement indisponible : réessayez.');
  }
  await save({ ref: interac.interac_code, interac_active: true });
  return { status: 'pending', interac: { reference: interac.interac_code, amount: Number(interac.interac_amount), currency, email } };
});
