// Règles de paiement partagées par le site (src/) et les fonctions serveur
// (netlify/functions/). C'est le seul endroit à modifier pour changer les pays
// couverts par un prestataire, les frais de livraison ou les taux de conversion.

/** Frais de livraison par défaut, en francs CFA (pays absents du tableau ci-dessous). */
export const DELIVERY_FEE = 5000;

/**
 * Frais de livraison par pays de livraison, en francs CFA. Ils sont choisis
 * pour donner un montant rond dans la devise du pays :
 * 9,90 € en France et en Allemagne, 14,99 $ CA au Canada, 12,99 $ US aux États-Unis.
 */
export const DELIVERY_FEES = { FR: 6494, DE: 6494, CA: 6575, US: 7872 };

const COUNTRY_ALIASES = {
  cameroun: 'CM', allemagne: 'DE', 'etats-unis': 'US', 'united states': 'US', 'cote d ivoire': 'CI',
  "cote d'ivoire": 'CI', tchad: 'TD', espagne: 'ES', italie: 'IT', belgique: 'BE', suisse: 'CH', 'royaume-uni': 'GB',
};

/** Code ISO d'un pays donné par son code ou son nom (français ou anglais) ; '' si inconnu. */
export const countryCode = (country) => {
  const value = String(country ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  if (!value) return '';
  if (COUNTRY_NAMES[value.toUpperCase()]) return value.toUpperCase();
  if (COUNTRY_ALIASES[value]) return COUNTRY_ALIASES[value];
  return Object.keys(COUNTRY_NAMES).find((code) => COUNTRY_NAMES[code].toLowerCase() === value) || '';
};

/** Frais de livraison (en francs CFA) pour un pays de livraison. */
export const deliveryFeeFor = (country) => DELIVERY_FEES[countryCode(country)] ?? DELIVERY_FEE;

/**
 * Pays où le paiement passe par Notch Pay (Mobile Money, carte…).
 * À ajuster selon les pays activés sur votre compte Notch Pay.
 */
export const NOTCHPAY_COUNTRIES = ['CM', 'CI', 'SN'];

/** Pays encaissés sur le compte PayPal « Europe » (en euros). */
export const PAYPAL_EUROPE_COUNTRIES = [
  'FR', 'DE', 'BE', 'IT', 'ES', 'PT', 'NL', 'LU', 'CH', 'GB', 'IE', 'AT', 'DK', 'SE', 'NO', 'FI', 'PL', 'GR',
];

/** Pays encaissés sur le compte PayPal « Amérique » (en dollars US). */
export const PAYPAL_AMERICA_COUNTRIES = ['US', 'CA', 'MX', 'BR', 'AR', 'CL', 'CO', 'PE', 'HT', 'DO'];

/** Pays où le virement Interac est proposé. */
export const INTERAC_COUNTRIES = ['CA'];

/** Compte PayPal utilisé pour les pays qui ne figurent dans aucune liste. */
export const DEFAULT_PAYPAL_REGION = 'eu';

/** Devise encaissée par chaque moyen de paiement. */
export const METHOD_CURRENCY = { notchpay: 'XAF', paypal_eu: 'EUR', paypal_us: 'USD', interac: 'CAD' };

/** Nombre de francs CFA pour une unité de la devise (EUR : parité fixe). */
export const XAF_PER_UNIT = { XAF: 1, EUR: 655.957, USD: 606, CAD: 438.6 };

/**
 * Moyens de paiement proposés pour un pays (code ISO à deux lettres), par
 * ordre de préférence : 'notchpay', 'interac', 'paypal_eu', 'paypal_us'.
 */
export const methodsForCountry = (countryCode) => {
  const code = String(countryCode || '').toUpperCase();
  const methods = [];
  if (NOTCHPAY_COUNTRIES.includes(code)) methods.push('notchpay');
  if (INTERAC_COUNTRIES.includes(code)) methods.push('interac');
  if (PAYPAL_AMERICA_COUNTRIES.includes(code)) methods.push('paypal_us');
  else if (PAYPAL_EUROPE_COUNTRIES.includes(code)) methods.push('paypal_eu');
  if (methods.length === 0) methods.push(`paypal_${DEFAULT_PAYPAL_REGION}`);
  return methods;
};

/**
 * Montant à encaisser pour un total en francs CFA. `rates` permet au serveur
 * de remplacer les taux par défaut. Le franc CFA n'a pas de décimales.
 */
export const convertFromXAF = (totalXAF, currency, rates = XAF_PER_UNIT) => {
  const rate = Number(rates[currency]) || XAF_PER_UNIT[currency];
  if (!rate) throw new Error(`Devise inconnue : ${currency}`);
  if (currency === 'XAF') return Math.round(totalXAF);
  return Math.round((totalXAF / rate) * 100) / 100;
};

/** Nom enregistré sur la commande pour le pays du payeur (code ISO → nom). */
export const COUNTRY_NAMES = {
  CM: 'Cameroon', GA: 'Gabon', CG: 'Congo', TD: 'Chad', CF: 'Central African Republic', GQ: 'Equatorial Guinea',
  CI: 'Ivory Coast', SN: 'Senegal', FR: 'France', DE: 'Germany', BE: 'Belgium', IT: 'Italy', ES: 'Spain',
  PT: 'Portugal', NL: 'Netherlands', LU: 'Luxembourg', CH: 'Switzerland', GB: 'United Kingdom', US: 'USA', CA: 'Canada',
};
