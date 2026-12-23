// Lecture des paniers et des commandes.
// En base, les articles sont rangés directement dans l'objet panier/commande,
// à côté des champs de la commande (total, statut…) et des compteurs écrits par
// l'application mobile (« number of products »…). Selon l'origine, les clés
// sont numériques (mobile) ou générées par Firebase (site) : on reconnaît donc
// un article à sa forme, pas à sa clé.

export interface LineItem {
  key: string;
  id?: string | number;
  name: string;
  price: number;
  quantity: number;
  image?: string;
  country?: string;
  size?: string;
  customText?: string;
  customDate?: string;
  customPhoto?: string;
}

const isLineItem = (value: unknown): value is Record<string, any> =>
  typeof value === 'object' && value !== null && 'name' in value && 'price' in value;

export const getLineItems = (container: unknown): LineItem[] => {
  if (!container || typeof container !== 'object') return [];
  return Object.entries(container as Record<string, unknown>)
    .filter(([, value]) => isLineItem(value))
    .map(([key, value]) => {
      const item = value as Record<string, any>;
      return {
        ...item,
        key,
        name: String(item.name),
        price: Number(item.price) || 0,
        quantity: Math.max(1, Number(item.quantity) || 1),
        customDate: item.customDate ?? item.deliveryDate,
      };
    });
};

export const itemsSubtotal = (items: LineItem[]): number =>
  items.reduce((sum, item) => sum + item.price * item.quantity, 0);

export const itemsCount = (items: LineItem[]): number =>
  items.reduce((sum, item) => sum + item.quantity, 0);

/** Transforme un objet Firebase { clé: valeur } ou un tableau en liste avec identifiant. */
export const toList = <T = any>(data: unknown): (T & { id: string })[] => {
  if (!data || typeof data !== 'object') return [];
  return Object.entries(data as Record<string, unknown>)
    .filter(([, value]) => typeof value === 'object' && value !== null)
    .map(([id, value]) => ({ ...(value as T), id }));
};

/** Statut d'une commande enregistrée mais pas encore payée. */
export const AWAITING_PAYMENT = 'En attente de paiement';

export const ORDER_STATUSES = [AWAITING_PAYMENT, 'En traitement', 'Expédié', 'Livré', 'Annulé', 'Remboursé'] as const;

/** Les anciennes commandes peuvent porter un statut en anglais. */
export const normalizeStatus = (status?: string): string => {
  switch ((status || '').toLowerCase()) {
    case 'delivered':
      return 'Livré';
    case 'cancelled':
    case 'canceled':
      return 'Annulé';
    case 'shipped':
      return 'Expédié';
    case 'refunded':
      return 'Remboursé';
    case '':
    case 'processing':
    case 'pending':
      return 'En traitement';
    default:
      return status as string;
  }
};

export const statusColor = (status?: string): string => {
  switch (normalizeStatus(status)) {
    case 'Livré':
      return 'bg-green-100 text-green-800';
    case 'Annulé':
      return 'bg-red-100 text-red-800';
    case 'Expédié':
      return 'bg-blue-100 text-blue-800';
    case 'Remboursé':
      return 'bg-purple-100 text-purple-800';
    case AWAITING_PAYMENT:
      return 'bg-amber-100 text-amber-800';
    default:
      return 'bg-yellow-100 text-yellow-800';
  }
};

export const orderRecipient = (order: Record<string, any>): string =>
  order.recipient || order.delivery_name || '';

/** Vrai si la commande peut encore être payée en ligne par le client. */
export const canPayOnline = (order: Record<string, any>): boolean =>
  normalizeStatus(order.status) === AWAITING_PAYMENT && order.payment_status !== 'Payé';
