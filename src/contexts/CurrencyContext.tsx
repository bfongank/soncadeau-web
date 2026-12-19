// Les prix sont enregistrés en francs CFA (XAF). Ils sont affichés dans la
// devise du pays du visiteur : pays du profil s'il est connecté, sinon pays
// détecté à partir de son adresse IP.
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { CountryInfo, CurrencyCode, resolveCountry } from '../config/countries';
import { formatXAF } from '../lib/format';
import { useUser } from './UserContext';

interface CurrencyData {
  code: CurrencyCode;
  /** Taux de conversion depuis le franc CFA (indicatif, sauf EUR : parité fixe) */
  rate: number;
  locale: string;
}

const CURRENCIES: Record<CurrencyCode, CurrencyData> = {
  XAF: { code: 'XAF', rate: 1, locale: 'fr-FR' },
  XOF: { code: 'XOF', rate: 1, locale: 'fr-FR' },
  EUR: { code: 'EUR', rate: 1 / 655.957, locale: 'fr-FR' },
  USD: { code: 'USD', rate: 0.00165, locale: 'en-US' },
  GBP: { code: 'GBP', rate: 0.0013, locale: 'en-GB' },
  CHF: { code: 'CHF', rate: 0.00145, locale: 'fr-CH' },
  CAD: { code: 'CAD', rate: 0.00228, locale: 'fr-CA' },
};

interface CurrencyContextType {
  currency: CurrencyData;
  /** Pays du visiteur (profil ou géolocalisation), s'il est connu */
  country: CountryInfo | null;
  /** Vrai si les prix affichés sont une conversion (devise ≠ franc CFA) */
  isConverted: boolean;
  formatPrice: (xafPrice: unknown) => string;
  convertPrice: (xafPrice: number) => number;
  loading: boolean;
}

const CurrencyContext = createContext<CurrencyContextType | undefined>(undefined);

const GEO_CACHE_KEY = 'soncadeau:geo-country';

const detectCountryFromIP = async (): Promise<string | null> => {
  try {
    const cached = sessionStorage.getItem(GEO_CACHE_KEY);
    if (cached !== null) return cached || null;
  } catch {
    /* stockage indisponible */
  }
  try {
    const response = await fetch('https://ipapi.co/json/');
    const data = await response.json();
    const code: string = data.country_code || data.country_name || '';
    try {
      sessionStorage.setItem(GEO_CACHE_KEY, code);
    } catch {
      /* stockage indisponible */
    }
    return code || null;
  } catch {
    return null;
  }
};

export const CurrencyProvider = ({ children }: { children: React.ReactNode }) => {
  const { userData, loading: userLoading } = useUser();
  const [geoCountry, setGeoCountry] = useState<CountryInfo | null>(null);
  const [geoLoading, setGeoLoading] = useState(false);

  const profileCountry = useMemo(() => resolveCountry(userData?.country), [userData?.country]);

  useEffect(() => {
    if (userLoading || profileCountry) return;
    let cancelled = false;
    setGeoLoading(true);
    detectCountryFromIP().then((code) => {
      if (cancelled) return;
      setGeoCountry(resolveCountry(code));
      setGeoLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [userLoading, profileCountry]);

  const value = useMemo<CurrencyContextType>(() => {
    const country = profileCountry ?? geoCountry;
    const currency = CURRENCIES[country?.currency ?? 'XAF'];
    const isConverted = currency.rate !== 1;

    const convertPrice = (xafPrice: number) => {
      const amount = Number(xafPrice);
      if (!Number.isFinite(amount)) return 0;
      return isConverted ? Math.round(amount * currency.rate * 100) / 100 : amount;
    };

    const formatPrice = (xafPrice: unknown) => {
      const amount = Number(xafPrice);
      if (!isConverted || !Number.isFinite(amount)) return formatXAF(xafPrice);
      return new Intl.NumberFormat(currency.locale, {
        style: 'currency',
        currency: currency.code,
      }).format(convertPrice(amount));
    };

    return {
      currency,
      country,
      isConverted,
      formatPrice,
      convertPrice,
      loading: userLoading || geoLoading,
    };
  }, [profileCountry, geoCountry, userLoading, geoLoading]);

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
};

export const useCurrency = () => {
  const context = useContext(CurrencyContext);
  if (!context) {
    throw new Error('useCurrency doit être utilisé dans un CurrencyProvider');
  }
  return context;
};
