// Webhook Notch Pay (événements payment.complete, payment.failed…).
// À déclarer dans Notch Pay : https://<votre-site>/.netlify/functions/notchpay-webhook
// Le contenu reçu ne sert qu'à retrouver la commande : l'état du paiement est
// toujours relu auprès de Notch Pay avant de valider quoi que ce soit.
import { json } from '../lib/http.mjs';
import { isValidNotchSignature } from '../lib/notchpay.mjs';
import { loadOrder } from '../lib/orders.mjs';
import { settleOrder } from '../lib/settle.mjs';
import { db, rows } from '../lib/supabase.mjs';

export default async (request) => {
  if (request.method !== 'POST') return json(405, { error: 'Méthode non autorisée.' });
  const raw = await request.text();
  if (!isValidNotchSignature(raw, request.headers.get('x-notch-signature'))) {
    return json(401, { error: 'Signature invalide.' });
  }
  try {
    const event = JSON.parse(raw);
    const data = event?.data?.transaction || event?.data?.payment || event?.data || {};
    const references = [data.reference, data.merchant_reference, data.trxref].filter(
      (value) => typeof value === 'string' && /^[\w.:-]{4,120}$/.test(value),
    );
    for (const reference of references) {
      const found = await rows(
        db().from('payments').select('order_id').eq('method', 'notchpay').or(`gateway_ref.eq."${reference}",ref.eq."${reference}"`).limit(1),
        'recherche du paiement',
      );
      if (!found.length) continue;
      const order = await loadOrder(found[0].order_id);
      if (order) await settleOrder(order.id, order);
      break;
    }
  } catch (error) {
    // 500 : Notch Pay renverra la notification plus tard
    console.error('Webhook Notch Pay :', error);
    return json(500, { error: 'Traitement impossible pour le moment.' });
  }
  return json(200, { received: true });
};
