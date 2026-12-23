// Webhook Notch Pay (événements payment.complete, payment.failed…).
// À déclarer dans Notch Pay : https://<votre-site>/.netlify/functions/notchpay-webhook
// Le contenu reçu ne sert qu'à retrouver la commande : l'état du paiement est
// toujours relu auprès de Notch Pay avant de valider quoi que ce soit.
import { db } from '../lib/firebase.mjs';
import { json } from '../lib/http.mjs';
import { isValidNotchSignature } from '../lib/notchpay.mjs';
import { refKey, settleOrder } from '../lib/settle.mjs';

export default async (request) => {
  if (request.method !== 'POST') return json(405, { error: 'Méthode non autorisée.' });
  const raw = await request.text();
  if (!isValidNotchSignature(raw, request.headers.get('x-notch-signature'))) {
    return json(401, { error: 'Signature invalide.' });
  }
  try {
    const event = JSON.parse(raw);
    const data = event?.data?.transaction || event?.data?.payment || event?.data || {};
    const references = [data.reference, data.merchant_reference, data.trxref].filter((value) => typeof value === 'string' && value);
    for (const reference of references) {
      const orderId = await db.get(`paymentRefs/${refKey(reference)}`);
      if (typeof orderId !== 'string') continue;
      const order = await db.get(`orders/${orderId}`);
      if (order) await settleOrder(orderId, order);
      break;
    }
  } catch (error) {
    // 500 : Notch Pay renverra la notification plus tard
    console.error('Webhook Notch Pay :', error);
    return json(500, { error: 'Traitement impossible pour le moment.' });
  }
  return json(200, { received: true });
};
