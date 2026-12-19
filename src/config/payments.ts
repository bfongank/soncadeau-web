// Modes de paiement proposés selon le pays du payeur.
//
// Le site n'encaisse rien lui-même : la commande est enregistrée avec le mode
// choisi et un statut « En attente », puis le paiement est confirmé depuis
// l'administration (Mobile Money / virement reçus, lien de paiement réglé…).
// Pour brancher un prestataire (Stripe, CinetPay, NotchPay…), il suffit de
// traiter la commande créée dans CheckoutPage à partir de `payment_method`.
import { resolveCountry } from './countries';

const env = import.meta.env;

export type PaymentMethodId =
  | 'mtn_momo'
  | 'orange_money'
  | 'mobile_money'
  | 'card'
  | 'paypal'
  | 'bank_transfer'
  | 'cash';

export type PaymentKind = 'mobile_money' | 'card' | 'wallet' | 'transfer' | 'cash';

export interface PaymentMethod {
  id: PaymentMethodId;
  kind: PaymentKind;
  label: string;
  description: string;
  /** Ce que le client doit faire une fois la commande validée */
  instructions: string;
  /** Coordonnées marchandes affichées au client (issues de la configuration) */
  merchant?: { label: string; value: string }[];
  /** Le numéro du compte Mobile Money du payeur est demandé */
  needsPayerPhone?: boolean;
}

const filled = (rows: { label: string; value: string | undefined }[]) =>
  rows.filter((row): row is { label: string; value: string } => Boolean(row.value));

export const PAYMENT_METHODS: Record<PaymentMethodId, PaymentMethod> = {
  mtn_momo: {
    id: 'mtn_momo',
    kind: 'mobile_money',
    label: 'MTN Mobile Money',
    description: 'Paiement depuis votre compte MTN MoMo',
    instructions:
      'Envoyez le montant total au compte MTN MoMo de Son Cadeau en indiquant votre numéro de commande. Votre commande est lancée dès réception.',
    merchant: filled([
      { label: 'Numéro MoMo', value: env.VITE_PAY_MTN_MOMO_NUMBER },
      { label: 'Nom du compte', value: env.VITE_PAY_MTN_MOMO_NAME },
    ]),
    needsPayerPhone: true,
  },
  orange_money: {
    id: 'orange_money',
    kind: 'mobile_money',
    label: 'Orange Money',
    description: 'Paiement depuis votre compte Orange Money',
    instructions:
      'Envoyez le montant total au compte Orange Money de Son Cadeau en indiquant votre numéro de commande. Votre commande est lancée dès réception.',
    merchant: filled([
      { label: 'Numéro Orange Money', value: env.VITE_PAY_ORANGE_MONEY_NUMBER },
      { label: 'Nom du compte', value: env.VITE_PAY_ORANGE_MONEY_NAME },
    ]),
    needsPayerPhone: true,
  },
  mobile_money: {
    id: 'mobile_money',
    kind: 'mobile_money',
    label: 'Mobile Money',
    description: 'Airtel Money, Moov Money et autres opérateurs',
    instructions:
      'Notre équipe vous contacte au numéro indiqué pour finaliser le transfert Mobile Money avec votre opérateur.',
    needsPayerPhone: true,
  },
  card: {
    id: 'card',
    kind: 'card',
    label: 'Carte bancaire',
    description: 'Visa, Mastercard — via un lien de paiement sécurisé',
    instructions:
      'Vous recevez par e-mail un lien de paiement sécurisé. Aucune donnée de carte n’est saisie ni conservée sur ce site.',
  },
  paypal: {
    id: 'paypal',
    kind: 'wallet',
    label: 'PayPal',
    description: 'Paiement avec votre compte PayPal',
    instructions:
      'Réglez le montant total via PayPal en indiquant votre numéro de commande dans le message.',
    merchant: filled([{ label: 'Lien PayPal', value: env.VITE_PAY_PAYPAL_LINK }]),
  },
  bank_transfer: {
    id: 'bank_transfer',
    kind: 'transfer',
    label: 'Virement bancaire (SEPA)',
    description: 'Virement depuis votre banque, sans frais en zone euro',
    instructions:
      'Effectuez un virement du montant total en indiquant votre numéro de commande en référence. Votre commande est lancée dès réception (1 à 2 jours ouvrés).',
    merchant: filled([
      { label: 'Titulaire', value: env.VITE_PAY_BANK_HOLDER },
      { label: 'IBAN', value: env.VITE_PAY_BANK_IBAN },
      { label: 'BIC', value: env.VITE_PAY_BANK_BIC },
    ]),
  },
  cash: {
    id: 'cash',
    kind: 'cash',
    label: 'Paiement à la livraison',
    description: 'En espèces, remis à l’agent Son Cadeau',
    instructions: 'Préparez le montant exact : il est remis à l’agent au moment de la livraison.',
  },
};

/** Modes de paiement par pays (code ISO du pays du payeur). */
const METHODS_BY_COUNTRY: Record<string, PaymentMethodId[]> = {
  CM: ['mtn_momo', 'orange_money', 'card', 'cash'],
  GA: ['mobile_money', 'card'],
  CG: ['mtn_momo', 'mobile_money', 'card'],
  TD: ['mobile_money', 'card'],
  CF: ['orange_money', 'mobile_money', 'card'],
  GQ: ['mobile_money', 'card'],
  CI: ['mtn_momo', 'orange_money', 'mobile_money', 'card'],
  SN: ['orange_money', 'mobile_money', 'card'],
  FR: ['card', 'paypal', 'bank_transfer'],
  DE: ['card', 'paypal', 'bank_transfer'],
  BE: ['card', 'paypal', 'bank_transfer'],
  IT: ['card', 'paypal', 'bank_transfer'],
  ES: ['card', 'paypal', 'bank_transfer'],
  PT: ['card', 'paypal', 'bank_transfer'],
  NL: ['card', 'paypal', 'bank_transfer'],
  LU: ['card', 'paypal', 'bank_transfer'],
  CH: ['card', 'paypal', 'bank_transfer'],
  GB: ['card', 'paypal'],
  US: ['card', 'paypal'],
  CA: ['card', 'paypal'],
};

const DEFAULT_METHODS: PaymentMethodId[] = ['card', 'paypal'];

/**
 * Modes de paiement disponibles pour un payeur.
 * Le paiement à la livraison n'est proposé que si le payeur se trouve dans le
 * pays de livraison.
 */
export const getPaymentMethods = (
  payerCountry?: string | null,
  deliveryCountry?: string | null,
): PaymentMethod[] => {
  const payer = resolveCountry(payerCountry);
  const delivery = resolveCountry(deliveryCountry);
  const ids = (payer && METHODS_BY_COUNTRY[payer.code]) || DEFAULT_METHODS;
  return ids
    .filter((id) => id !== 'cash' || (payer && delivery && payer.code === delivery.code))
    .map((id) => PAYMENT_METHODS[id]);
};

/** Libellé d'un mode de paiement, y compris pour les anciennes commandes. */
export const paymentMethodLabel = (id?: string | null): string => {
  if (!id) return 'Non précisé';
  return PAYMENT_METHODS[id as PaymentMethodId]?.label ?? id;
};

export const PAYMENT_STATUSES = ['En attente', 'Payé', 'Échoué', 'Remboursé'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const paymentStatusColor = (status?: string): string => {
  switch (status) {
    case 'Payé':
      return 'bg-green-100 text-green-800';
    case 'Échoué':
      return 'bg-red-100 text-red-800';
    case 'Remboursé':
      return 'bg-purple-100 text-purple-800';
    default:
      return 'bg-amber-100 text-amber-800';
  }
};
