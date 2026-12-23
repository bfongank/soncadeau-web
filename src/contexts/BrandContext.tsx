import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { Brand, SON_CADEAU } from '../config/brands';

interface BrandContextType {
  brand: Brand;
  setBrand: (brand: Brand) => void;
}

const BrandContext = createContext<BrandContextType>({ brand: SON_CADEAU, setBrand: () => {} });

export const BrandProvider = ({ children }: { children: ReactNode }) => {
  const [brand, setBrand] = useState<Brand>(SON_CADEAU);
  const value = useMemo(() => ({ brand, setBrand }), [brand]);
  return <BrandContext.Provider value={value}>{children}</BrandContext.Provider>;
};

/** Enseigne affichée en ce moment (logo de l'en-tête). */
export const useBrand = () => useContext(BrandContext).brand;

/**
 * À appeler dans une page : affiche cette enseigne tant que la page est
 * ouverte, puis revient à Son Cadeau.
 */
export const usePageBrand = (brand: Brand) => {
  const { setBrand } = useContext(BrandContext);
  useEffect(() => {
    setBrand(brand);
    return () => setBrand(SON_CADEAU);
  }, [brand, setBrand]);
};
