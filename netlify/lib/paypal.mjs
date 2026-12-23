// PayPal : un compte marchand pour l'Europe (euros), un autre pour l'Amérique
// (dollars US). Variables, pour chaque région (EU, US) :
// VITE_PAYPAL_CLIENT_ID_EU / PAYPAL_SECRET_EU, VITE_PAYPAL_CLIENT_ID_US / PAYPAL_SECRET_US.
// PAYPAL_ENV=live en production (sandbox par défaut).
import { HttpError, requireEnv } from './http.mjs';

const base = () =>
  (process.env.PAYPAL_API_BASE ||
    (process.env.PAYPAL_ENV === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com')
  ).replace(/\/$/, '');

const tokens = {};

const accessToken = async (region) => {
  const cached = tokens[region];
  if (cached && Date.now() < cached.expires - 60_000) return cached.value;
  const suffix = region.toUpperCase();
  const id = requireEnv(`VITE_PAYPAL_CLIENT_ID_${suffix}`);
  const secret = requireEnv(`PAYPAL_SECRET_${suffix}`);
  const response = await fetch(`${base()}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    console.error(`PayPal (${region}) : identifiants refusés`, response.status, data);
    throw new HttpError(502, 'PayPal est momentanément indisponible.');
  }
  tokens[region] = { value: data.access_token, expires: Date.now() + (data.expires_in || 3000) * 1000 };
  return data.access_token;
};

const call = async (region, method, path, body) => {
  const response = await fetch(`${base()}${path}`, {
    method,
    headers: { authorization: `Bearer ${await accessToken(region)}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { ok: response.ok, status: response.status, data: await response.json().catch(() => ({})) };
};

export const createPayPalOrder = async (region, { orderId, amount, currency, description }) => {
  const { ok, status, data } = await call(region, 'POST', '/v2/checkout/orders', {
    intent: 'CAPTURE',
    purchase_units: [
      {
        reference_id: orderId,
        custom_id: orderId,
        description,
        amount: { currency_code: currency, value: amount.toFixed(2) },
      },
    ],
    application_context: { shipping_preference: 'NO_SHIPPING', user_action: 'PAY_NOW', brand_name: 'Son Cadeau' },
  });
  if (!ok || !data.id) {
    console.error(`PayPal (${region}) : création refusée`, status, data);
    throw new HttpError(502, "PayPal n'a pas pu démarrer le paiement. Réessayez dans un instant.");
  }
  return String(data.id);
};

const summarize = (data) => {
  const unit = data?.purchase_units?.[0];
  const capture = unit?.payments?.captures?.[0];
  return {
    orderStatus: data?.status,
    captureStatus: capture?.status,
    captureId: capture?.id,
    amount: Number(capture?.amount?.value),
    currency: capture?.amount?.currency_code,
    customId: capture?.custom_id || unit?.custom_id,
    referenceId: unit?.reference_id,
  };
};

/** Encaisse un paiement approuvé par le client (ou relit un encaissement déjà fait). */
export const capturePayPalOrder = async (region, paypalOrderId) => {
  const path = `/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`;
  let { ok, status, data } = await call(region, 'POST', `${path}/capture`, {});
  if (!ok && data?.details?.some((detail) => detail.issue === 'ORDER_ALREADY_CAPTURED')) {
    ({ ok, status, data } = await call(region, 'GET', path));
  }
  if (!ok) {
    if (data?.details?.some((detail) => detail.issue === 'ORDER_NOT_APPROVED')) return { orderStatus: 'NOT_APPROVED' };
    if (data?.details?.some((detail) => detail.issue === 'INSTRUMENT_DECLINED')) return { orderStatus: 'DECLINED' };
    console.error(`PayPal (${region}) : encaissement refusé`, status, data);
    throw new HttpError(502, "PayPal n'a pas confirmé le paiement.");
  }
  return summarize(data);
};
