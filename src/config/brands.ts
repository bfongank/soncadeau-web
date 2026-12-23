// Enseignes du site. Son Cadeau partout, sauf pour un client au Canada qui
// offre un cadeau à quelqu'un au Canada : c'est GMT Elite qui s'en charge, et
// son logo remplace celui de Son Cadeau au choix des produits, au paiement et
// sur la facture.
import { resolveCountry } from './countries';

export interface Brand {
  id: 'soncadeau' | 'gmt-elite';
  name: string;
  logo: string;
  /** Couleur du nom sur la facture */
  color: string;
}

export const SON_CADEAU: Brand = {
  id: 'soncadeau',
  name: 'Son Cadeau',
  logo: '/images/son_cadeau_512-removebg-preview.png',
  color: '#DB2777',
};

export const GMT_ELITE: Brand = {
  id: 'gmt-elite',
  name: 'GMT Elite',
  // Remplacer ce fichier par le logo officiel (ou changer le chemin ici)
  logo: '/images/gmt-elite.svg',
  color: '#111827',
};

const isCanada = (country?: string | null) => resolveCountry(country)?.code === 'CA';

/**
 * Enseigne à afficher selon le pays du client et celui du destinataire
 * (noms ou codes de pays, tels qu'ils sont enregistrés).
 */
export const brandFor = (clientCountry?: string | null, recipientCountry?: string | null): Brand =>
  isCanada(clientCountry) && isCanada(recipientCountry) ? GMT_ELITE : SON_CADEAU;

/** Enseigne d'une commande enregistrée. */
export const brandForOrder = (order: Record<string, any>): Brand =>
  brandFor(order.payment_country_code || order.payment_country || order.billing_country, order.delivery_country);
