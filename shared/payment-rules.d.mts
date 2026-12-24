export type PaymentMethodId = 'notchpay' | 'paypal_eu' | 'paypal_us' | 'interac';
export type PaymentCurrency = 'XAF' | 'EUR' | 'USD' | 'CAD';
export const DELIVERY_FEE: number;
export const DELIVERY_FEES: Record<string, number>;
export function countryCode(country?: string | null): string;
export function deliveryFeeFor(country?: string | null): number;
export const NOTCHPAY_COUNTRIES: string[];
export const PAYPAL_EUROPE_COUNTRIES: string[];
export const PAYPAL_AMERICA_COUNTRIES: string[];
export const INTERAC_COUNTRIES: string[];
export const DEFAULT_PAYPAL_REGION: 'eu' | 'us';
export const METHOD_CURRENCY: Record<PaymentMethodId, PaymentCurrency>;
export const XAF_PER_UNIT: Record<PaymentCurrency, number>;
export function methodsForCountry(countryCode?: string | null): PaymentMethodId[];
export function convertFromXAF(
  totalXAF: number,
  currency: PaymentCurrency,
  rates?: Partial<Record<PaymentCurrency, number>>,
): number;
export const COUNTRY_NAMES: Record<string, string>;
