// Notch Pay : paiements en Afrique (Mobile Money, carte…) sur la page de
// paiement hébergée par Notch Pay.
// Variables : NOTCHPAY_PUBLIC_KEY, NOTCHPAY_WEBHOOK_HASH (clé de hachage du
// webhook), NOTCHPAY_API_BASE (facultative).
import crypto from 'node:crypto';
import { HttpError, requireEnv } from './http.mjs';

const base = () => (process.env.NOTCHPAY_API_BASE || 'https://api.notchpay.co').replace(/\/$/, '');

const call = async (method, path, body) => {
  const response = await fetch(`${base()}${path}`, {
    method,
    headers: {
      authorization: requireEnv('NOTCHPAY_PUBLIC_KEY'),
      accept: 'application/json',
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, data };
};

// Selon les versions de l'API, la transaction est à la racine ou dans « data ».
const transactionOf = (data) =>
  data?.transaction || data?.payment || data?.data?.transaction || data?.data?.payment || (data?.data?.reference ? data.data : null);

/** Crée un paiement et renvoie l'adresse de la page de paiement. */
export const createNotchPayment = async ({ amount, currency, reference, description, callback, customer }) => {
  const send = (client) => call('POST', '/payments', { amount, currency, reference, description, callback, customer: client });
  let { ok, status, data } = await send(customer);
  // Le téléphone est facultatif : si Notch Pay refuse son format, le paiement est créé sans lui
  // (le client saisit de toute façon son numéro Mobile Money sur la page de paiement)
  if (!ok && customer?.phone && /phone/i.test(JSON.stringify(data?.errors || data?.message || ''))) {
    const { phone: _phone, ...withoutPhone } = customer;
    ({ ok, status, data } = await send(withoutPhone));
  }
  const transaction = transactionOf(data);
  const url = data?.authorization_url || data?.data?.authorization_url;
  if (!ok || !url || !transaction?.reference) {
    console.error('Notch Pay : création refusée', status, JSON.stringify(data));
    // La raison donnée par Notch Pay (clé refusée, devise non activée, client incomplet…) est affichée telle quelle
    const reason = [data?.message, ...Object.values(data?.errors || {}).flat()].filter(Boolean).join(' ').slice(0, 300);
    throw new HttpError(
      502,
      `Notch Pay n'a pas pu démarrer le paiement${reason ? ` (réponse ${status} : ${reason})` : ` (réponse ${status})`}. Réessayez dans un instant ou contactez-nous.`,
    );
  }
  return { url, gatewayReference: String(transaction.reference) };
};

/** État d'un paiement d'après Notch Pay : { status, amount, currency, merchantReference }. */
export const fetchNotchPayment = async (gatewayReference) => {
  const { ok, status, data } = await call('GET', `/payments/${encodeURIComponent(gatewayReference)}`);
  const transaction = transactionOf(data);
  if (!ok || !transaction) {
    console.error('Notch Pay : vérification impossible', status, data);
    throw new HttpError(502, 'Notch Pay ne répond pas : le paiement sera revérifié automatiquement.');
  }
  return {
    status: String(transaction.status || '').toLowerCase(),
    amount: Number(transaction.amount),
    currency: String(transaction.currency || '').toUpperCase(),
    merchantReference: String(transaction.merchant_reference || transaction.trxref || ''),
    reference: String(transaction.reference || gatewayReference),
  };
};

/** Signature du webhook : HMAC SHA-256 du corps brut avec la clé de hachage. */
export const isValidNotchSignature = (rawBody, signature) => {
  const secret = process.env.NOTCHPAY_WEBHOOK_HASH;
  if (!secret) return true; // non configurée : on s'en remet à la revérification par l'API
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const given = String(signature || '').trim().toLowerCase();
  return given.length === expected.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
};
