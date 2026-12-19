// Référentiel des pays : nom affiché, valeur stockée en base, devise et indicatif.
// `value` reprend les valeurs déjà enregistrées dans les profils (Cameroon, USA, Germany…)
// pour rester compatible avec les données existantes.

export type CurrencyCode = 'XAF' | 'XOF' | 'EUR' | 'USD' | 'GBP' | 'CHF' | 'CAD';

export interface CountryInfo {
  code: string;
  /** Valeur enregistrée dans la base */
  value: string;
  /** Nom affiché (français) */
  label: string;
  aliases: string[];
  currency: CurrencyCode;
  dialCode: string;
}

const c = (
  code: string,
  value: string,
  label: string,
  currency: CurrencyCode,
  dialCode: string,
  aliases: string[] = [],
): CountryInfo => ({ code, value, label, currency, dialCode, aliases });

export const COUNTRIES: CountryInfo[] = [
  c('CM', 'Cameroon', 'Cameroun', 'XAF', '+237', ['Kamerun']),
  c('GA', 'Gabon', 'Gabon', 'XAF', '+241'),
  c('CG', 'Congo', 'Congo', 'XAF', '+242', ['Congo-Brazzaville', 'Republic of the Congo']),
  c('TD', 'Chad', 'Tchad', 'XAF', '+235'),
  c('CF', 'Central African Republic', 'République centrafricaine', 'XAF', '+236', ['Centrafrique']),
  c('GQ', 'Equatorial Guinea', 'Guinée équatoriale', 'XAF', '+240'),
  c('CI', 'Ivory Coast', "Côte d'Ivoire", 'XOF', '+225', ["Cote d'Ivoire", 'Côte d’Ivoire']),
  c('SN', 'Senegal', 'Sénégal', 'XOF', '+221'),
  c('FR', 'France', 'France', 'EUR', '+33'),
  c('DE', 'Germany', 'Allemagne', 'EUR', '+49', ['Deutschland']),
  c('BE', 'Belgium', 'Belgique', 'EUR', '+32'),
  c('IT', 'Italy', 'Italie', 'EUR', '+39', ['Italia']),
  c('ES', 'Spain', 'Espagne', 'EUR', '+34', ['España']),
  c('PT', 'Portugal', 'Portugal', 'EUR', '+351'),
  c('NL', 'Netherlands', 'Pays-Bas', 'EUR', '+31', ['Nederland', 'Holland']),
  c('LU', 'Luxembourg', 'Luxembourg', 'EUR', '+352'),
  c('CH', 'Switzerland', 'Suisse', 'CHF', '+41', ['Schweiz']),
  c('GB', 'United Kingdom', 'Royaume-Uni', 'GBP', '+44', ['UK', 'Great Britain', 'England']),
  c('US', 'USA', 'États-Unis', 'USD', '+1', ['United States', 'United States of America', 'Etats-Unis']),
  c('CA', 'Canada', 'Canada', 'CAD', '+1'),
];

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, "'")
    .trim()
    .toLowerCase();

const INDEX = new Map<string, CountryInfo>();
for (const country of COUNTRIES) {
  for (const key of [country.code, country.value, country.label, ...country.aliases]) {
    INDEX.set(normalize(key), country);
  }
}

/** Retrouve un pays à partir d'un code ISO, d'un nom français/anglais ou d'un alias. */
export const resolveCountry = (input?: string | null): CountryInfo | null => {
  if (!input) return null;
  return INDEX.get(normalize(String(input))) ?? null;
};

/** Nom français d'un pays, quelle que soit la façon dont il est stocké. */
export const countryLabel = (input?: string | null): string =>
  resolveCountry(input)?.label ?? (input ? String(input) : '');

/** Vrai si les deux valeurs désignent le même pays (« Cameroon » = « Cameroun »). */
export const sameCountry = (a?: string | null, b?: string | null): boolean => {
  if (!a || !b) return false;
  const ca = resolveCountry(a);
  const cb = resolveCountry(b);
  if (ca && cb) return ca.code === cb.code;
  return normalize(a) === normalize(b);
};
