// Confirmation d'un paiement Notch Pay ou PayPal auprès du prestataire.
// Utilisé par la page de paiement (payment-verify) et par le webhook Notch Pay.
import { db } from './firebase.mjs';
import { HttpError } from './http.mjs';
import { fetchNotchPayment } from './notchpay.mjs';
import { amountFor, isPaid, markPaid, sameAmount } from './orders.mjs';
import { capturePayPalOrder } from './paypal.mjs';

/** Clé de base de données sûre pour une référence de prestataire. */
export const refKey = (reference) => String(reference).replace(/[^\w-]/g, '_').slice(0, 120);

/**
 * Le montant réellement encaissé doit être celui de la commande telle qu'elle
 * est aujourd'hui en base (recalculé), pas seulement celui du jour de la demande.
 */
const assertAmount = async (order, method, paid) => {
  const expected = await amountFor(order, method);
  if (paid.currency !== expected.currency || !sameAmount(paid.amount, expected.amount)) {
    console.error('Montant encaissé inattendu', { paid, expected });
    throw new HttpError(409, 'Le montant payé ne correspond pas à la commande : contactez-nous, votre paiement va être vérifié.');
  }
};

/** Renvoie { status: 'paid' | 'pending' | 'failed', message? }. */
export const settleOrder = async (orderId, order, { paypalOrderId } = {}) => {
  if (isPaid(order)) return { status: 'paid' };
  const record = await db.get(`payments/${orderId}`);
  if (!record?.method) return { status: 'pending' };

  if (record.method === 'notchpay') {
    const payment = await fetchNotchPayment(record.gatewayRef);
    if (payment.status === 'complete') {
      if (payment.merchantReference && payment.merchantReference !== record.ref) {
        throw new HttpError(409, 'Ce paiement ne correspond pas à cette commande.');
      }
      await assertAmount(order, 'notchpay', payment);
      await markPaid(orderId, order, { method: 'notchpay', transaction: payment.reference, amount: payment.amount, currency: payment.currency });
      return { status: 'paid' };
    }
    if (['failed', 'canceled', 'cancelled', 'expired', 'abandoned', 'rejected'].includes(payment.status)) {
      return { status: 'failed', message: "Le paiement n'a pas abouti. Vous pouvez réessayer." };
    }
    return { status: 'pending' };
  }

  if (record.method === 'paypal_eu' || record.method === 'paypal_us') {
    if (!paypalOrderId || paypalOrderId !== record.gatewayRef) return { status: 'pending' };
    const capture = await capturePayPalOrder(record.method === 'paypal_eu' ? 'eu' : 'us', record.gatewayRef);
    if (capture.orderStatus === 'DECLINED') {
      return { status: 'failed', message: 'PayPal a refusé ce moyen de paiement. Essayez-en un autre.' };
    }
    if (capture.captureStatus === 'COMPLETED') {
      if (capture.customId !== orderId) throw new HttpError(409, 'Ce paiement ne correspond pas à cette commande.');
      await assertAmount(order, record.method, capture);
      await markPaid(orderId, order, { method: record.method, transaction: capture.captureId, amount: capture.amount, currency: capture.currency });
      return { status: 'paid' };
    }
    if (capture.captureStatus === 'PENDING') {
      return { status: 'pending', message: 'PayPal vérifie encore ce paiement : la commande sera validée dès sa confirmation.' };
    }
    return { status: 'pending' };
  }

  return { status: 'pending' }; // Interac : validé par la relève de la boîte courriel
};
