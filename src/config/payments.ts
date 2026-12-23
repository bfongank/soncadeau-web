// Moyens de paiement en ligne, selon le pays depuis lequel le client paie :
//  - Notch Pay (Mobile Money, carte) pour les pays d'Afrique couverts ;
//  - PayPal, compte « Europe » (euros) ou compte « Amérique » (dollars US) ;
//  - virement Interac pour le Canada.
// Les listes de pays, les devises et les taux sont dans shared/payment-rules.mjs,
// fichier commun au site et aux fonctions serveur (netlify/functions).
// Le paiement lui-même est toujours confirmé par le serveur : voir README.
import { methodsForCountry, PaymentMethodId } from '../../shared/payment-rules.mjs';
import { resolveCountry } from './countries';

export type { PaymentMethodId };

export interface PaymentMethod {
  id: PaymentMethodId;
  label: string;
  description: string;
}

export const PAYMENT_METHODS: Record<PaymentMethodId, PaymentMethod> = {
  notchpay: {
    id: 'notchpay',
    label: 'Mobile Money ou carte',
    description: 'MTN MoMo, Orange Money, carte bancaire — paiement sécurisé par Notch Pay',
  },
  interac: {
    id: 'interac',
    label: 'Virement Interac',
    description: 'Depuis votre banque canadienne, validé en quelques minutes',
  },
  paypal_eu: {
    id: 'paypal_eu',
    label: 'PayPal',
    description: 'Compte PayPal ou carte bancaire, en euros',
  },
  paypal_us: {
    id: 'paypal_us',
    label: 'PayPal',
    description: 'Compte PayPal ou carte bancaire, en dollars US',
  },
};

/** Moyens de paiement proposés pour un pays (nom, code ISO ou « ZZ » pour un autre pays). */
export const getPaymentMethods = (payerCountry?: string | null): PaymentMethod[] =>
  methodsForCountry(resolveCountry(payerCountry)?.code ?? payerCountry).map((id) => PAYMENT_METHODS[id]);

// Modes des commandes passées avant le paiement en ligne
const LEGACY_LABELS: Record<string, string> = {
  mtn_momo: 'MTN Mobile Money',
  orange_money: 'Orange Money',
  mobile_money: 'Mobile Money',
  card: 'Carte bancaire',
  paypal: 'PayPal',
  bank_transfer: 'Virement bancaire',
  cash: 'Paiement à la livraison',
};

/** Libellé d'un mode de paiement, y compris pour les anciennes commandes. */
export const paymentMethodLabel = (id?: string | null): string => {
  if (!id) return 'Non précisé';
  if (id === 'paypal_eu') return 'PayPal (Europe)';
  if (id === 'paypal_us') return 'PayPal (Amérique)';
  if (id === 'notchpay') return 'Notch Pay';
  return PAYMENT_METHODS[id as PaymentMethodId]?.label ?? LEGACY_LABELS[id] ?? id;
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

/** Montant dans la devise d'encaissement, ex. « 45,73 € » ou « 30 000 FCFA ». */
export const formatAmount = (amount: number, currency: string): string =>
  currency === 'XAF'
    ? `${Math.round(amount).toLocaleString('fr-FR')} FCFA`
    : new Intl.NumberFormat('fr-CA', { style: 'currency', currency, currencyDisplay: 'code' })
        .format(amount)
        .replace(/\u00a0|\u202f/g, ' ');
