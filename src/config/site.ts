import { DELIVERY_FEE } from '../../shared/payment-rules.mjs';
import { SON_CADEAU } from './brands';
// Réglages généraux du site. Les valeurs sensibles au déploiement viennent des
// variables d'environnement (voir .env.example).
const env = import.meta.env;

export const SITE = {
  name: 'Son Cadeau',
  logo: SON_CADEAU.logo,
  /** Frais de livraison forfaitaires, en FCFA */
  deliveryFee: DELIVERY_FEE,
  contactEmail: (env.VITE_CONTACT_EMAIL as string) || '',
  facebook: 'https://facebook.com/SonCadeau',
  instagram: 'https://instagram.com/SonCadeau',
  heroVideoId: '8Gl-95J-VNo',
};

export interface WhatsAppAgent {
  id: string;
  name: string;
  description: string;
  number: string;
}

/** Seuls les agents dont le numéro est configuré sont affichés. */
export const WHATSAPP_AGENTS: WhatsAppAgent[] = [
  {
    id: 'sales',
    name: 'Service commercial',
    description: 'Questions sur les produits et les commandes',
    number: (env.VITE_WHATSAPP_SALES as string) || '',
  },
  {
    id: 'support',
    name: 'Assistance',
    description: 'Suivi de commande, livraison, paiement',
    number: (env.VITE_WHATSAPP_SUPPORT as string) || '',
  },
  {
    id: 'international',
    name: 'Clients à l’étranger',
    description: 'Pour les commandes passées hors du Cameroun',
    number: (env.VITE_WHATSAPP_INTERNATIONAL as string) || '',
  },
].filter((agent) => /^\d{8,15}$/.test(agent.number));

// Médias statiques de la page d'accueil (témoignages et galerie).
// Ils pointent encore vers l'ancien hébergeur : une fois les fichiers déposés
// dans ImageKit, il suffit de remplacer les adresses ici.
const LEGACY_CDN = 'https://cdn.website-editor.net/dced8da0f897401f8b56afdccef143ab/dms3rep/multi/';

export const TESTIMONIALS = [
  {
    id: 1,
    name: 'Jessy Tinanga',
    location: 'Paris, France',
    comment:
      "Expérience incroyable 😍 ! Vous êtes superbes ! Vous avez fait tout ce que je voulais dans les moindres détails. Professionnels, disponibles, et à l'écoute de mes besoins. Je suis très heureuse de vous avoir fait confiance et je ne le regrette pas.",
    imageUrl: `${LEGACY_CDN}28059475_1691928197530076_2838968451251281703_n.jpg`,
  },
  {
    id: 2,
    name: 'Nelly Wandji',
    location: 'Douala, Cameroun',
    comment:
      "Je suis émerveillée par la qualité d'exécution et le professionnalisme avec lequel ma prestation a été réalisée. Merci beaucoup Son Cadeau !",
    imageUrl: `${LEGACY_CDN}26685876_10204342617242395_7261026629083803201_o.jpg`,
  },
  {
    id: 3,
    name: 'Bertrand Motchoffo',
    location: 'Seattle, USA',
    comment:
      "Promptitude et patience combinées ! Rapides dans l'exécution avec effet garanti, et patients dans l'écoute des désirs du client. J'ai fait appel à SonCadeau à 3 reprises déjà, et à chaque fois, c'est une nouvelle expérience innovante malgré les délais courts.",
    imageUrl: `${LEGACY_CDN}40406238_1810014545720734_1840733102284996608_n.jpg`,
  },
  {
    id: 4,
    name: 'Jores de BA',
    location: 'Pointe-Noire, Congo',
    comment:
      "Client satisfait par l'enthousiasme et le sérieux des acteurs du projet, par leurs remarques, conseils et assistance. Chaque cadeau a atteint son objectif.",
    imageUrl: `${LEGACY_CDN}24273887_1965839163432286_2192640463953490974_o.jpg`,
  },
];

export const CUSTOMER_PHOTOS = [
  '155406553_1620606598140720_6138579493245828968_n.jpg',
  '155302688_154625129815680_5737191345923804152_n.jpg',
  '154969745_464614758008176_1108387400120356608_n.jpg',
  '141560795_815948472352315_1457204433175815888_n.jpg',
  '154783610_792569248285087_895449525820739432_n.jpg',
  '154347018_428889208336851_8990918555008595228_n.jpg',
].map((file) => LEGACY_CDN + file);
