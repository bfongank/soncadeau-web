// Les prix sont enregistrés en francs CFA (XAF) et affichés au client dans la
// devise de son pays de résidence. Pour l'euro, le dollar américain et le
// dollar canadien, le taux est celui qu'applique le paiement en ligne.
import { XAF_PER_UNIT } from '../../shared/payment-rules.mjs';
import { CurrencyCode, resolveCountry } from '../config/countries';
import { formatXAF } from './format';

export interface CurrencyData {
  code: CurrencyCode;
  /** Taux de conversion depuis le franc CFA */
  rate: number;
  locale: string;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyData> = {
  XAF: { code: 'XAF', rate: 1, locale: 'fr-FR' },
  XOF: { code: 'XOF', rate: 1, locale: 'fr-FR' },
  EUR: { code: 'EUR', rate: 1 / XAF_PER_UNIT.EUR, locale: 'fr-FR' },
  USD: { code: 'USD', rate: 1 / XAF_PER_UNIT.USD, locale: 'en-US' },
  CAD: { code: 'CAD', rate: 1 / XAF_PER_UNIT.CAD, locale: 'fr-CA' },
  GBP: { code: 'GBP', rate: 0.0013, locale: 'en-GB' },
  CHF: { code: 'CHF', rate: 0.00145, locale: 'fr-CH' },
};

/** Devise du pays donné (nom ou code) ; franc CFA si le pays est inconnu. */
export const currencyForCountry = (country?: string | null): CurrencyData =>
  CURRENCIES[resolveCountry(country)?.currency ?? 'XAF'];

/** Montant en francs CFA, affiché dans la devise du pays donné (pays d'origine d'un produit, pays de livraison d'une commande). */
export const formatInCountry = (xafAmount: unknown, country?: string | null): string =>
  formatMoney(xafAmount, currencyForCountry(country));

/** Montant saisi dans une devise, converti en francs CFA entiers. */
export const toXAF = (amount: number, currency: CurrencyData): number =>
  currency.rate === 1 ? Math.round(amount) : Math.round(amount / currency.rate);

/** Montant en francs CFA converti dans la devise donnée. */
export const convertXAF = (xafAmount: number, currency: CurrencyData): number =>
  currency.rate === 1 ? xafAmount : Math.round(xafAmount * currency.rate * 100) / 100;

/** Montant en francs CFA, affiché dans la devise donnée. */
export const formatMoney = (xafAmount: unknown, currency: CurrencyData): string => {
  const amount = Number(xafAmount);
  if (currency.rate === 1 || !Number.isFinite(amount)) return formatXAF(xafAmount);
  return new Intl.NumberFormat(currency.locale, { style: 'currency', currency: currency.code }).format(
    convertXAF(amount, currency),
  );
};
