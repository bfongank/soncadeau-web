// Les prix sont enregistrés en francs CFA (XAF). Ils sont affichés dans la
// devise du pays du visiteur : pays du profil s'il est connecté, sinon pays
// détecté à partir de son adresse IP.
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { CountryInfo, resolveCountry } from '../config/countries';
import { convertXAF, CURRENCIES, CurrencyData, formatMoney } from '../lib/currency';
import { useUser } from './UserContext';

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
      return Number.isFinite(amount) ? convertXAF(amount, currency) : 0;
    };
    const formatPrice = (xafPrice: unknown) => formatMoney(xafPrice, currency);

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
