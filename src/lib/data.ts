// Accès aux données (Supabase). Les lignes de la base sont converties ici dans
// les formes utilisées par les pages : aucun composant ne manipule de requête.
import { countryLabel, sameCountry } from '../config/countries';
import type { Product } from '../components/ProductCard';
import type { LineItem } from './orders';
import { supabase } from './supabase';

// ---------------------------------------------------------------------------
// Abonnements : watch() charge une donnée, puis la recharge quand un sujet est
// invalidé (après une écriture), quand l'onglet redevient visible, et
// éventuellement à intervalle régulier (`poll`, en millisecondes).
// ---------------------------------------------------------------------------
export type Topic =
  | 'cart'
  | 'wishlist'
  | 'orders'
  | 'products'
  | 'categories'
  | 'countries'
  | 'profiles'
  | 'payments'
  | 'reviews'
  | 'scores';

const listeners = new Map<Topic, Set<() => void>>();

/** Signale que des données ont changé : les écrans concernés se rechargent. */
export const invalidate = (...topics: Topic[]) => {
  for (const topic of topics) listeners.get(topic)?.forEach((reload) => reload());
};

export const watch = <T>(
  topics: Topic | Topic[],
  fetcher: () => Promise<T>,
  onData: (data: T) => void,
  options: { onError?: (error: unknown) => void; poll?: number } = {},
): (() => void) => {
  let active = true;
  let running = false;
  const load = async () => {
    if (running) return;
    running = true;
    try {
      const data = await fetcher();
      if (active) onData(data);
    } catch (error) {
      console.error('Chargement impossible :', error);
      if (active) options.onError?.(error);
    } finally {
      running = false;
    }
  };
  const onVisible = () => document.visibilityState === 'visible' && load();

  const list = Array.isArray(topics) ? topics : [topics];
  for (const topic of list) {
    if (!listeners.has(topic)) listeners.set(topic, new Set());
    listeners.get(topic)!.add(load);
  }
  document.addEventListener('visibilitychange', onVisible);
  const timer = options.poll ? window.setInterval(onVisible, options.poll) : undefined;
  load();

  return () => {
    active = false;
    for (const topic of list) listeners.get(topic)?.delete(load);
    document.removeEventListener('visibilitychange', onVisible);
    if (timer) window.clearInterval(timer);
  };
};

/** Renvoie les données d'une requête Supabase, ou lève son erreur. */
const unwrap = <T>({ data, error }: { data: T | null; error: { message: string } | null }): T => {
  if (error) throw new Error(error.message);
  return data as T;
};

// ---------------------------------------------------------------------------
// Catalogue
// ---------------------------------------------------------------------------
export interface Category {
  id: string;
  category: string;
  title: string;
  picUrl: string;
}

export interface Country {
  id: string;
  country: string;
  url: string;
}

export const fetchCategories = async (): Promise<Category[]> =>
  unwrap<any[]>(await supabase.from('categories').select('*').order('position').order('id')).map((row) => ({
    id: String(row.id),
    category: row.category,
    title: row.title,
    picUrl: row.pic_url,
  }));

export const fetchCountries = async (): Promise<Country[]> =>
  unwrap<any[]>(await supabase.from('countries').select('*').order('position').order('id')).map((row) => ({
    id: String(row.id),
    country: row.country,
    url: row.url,
  }));

const productFromRow = (row: Record<string, any>): Product => ({
  id: row.id,
  name: row.name,
  description: row.description,
  price: Number(row.price) || 0,
  image: row.image,
  images: Array.isArray(row.images) ? row.images : [],
  video: row.video || '',
  country: row.country,
  category: row.category,
  category_country: `${row.category}_${row.country}`,
  starred: row.starred,
  favorite: row.favorite,
  hasDate: row.has_date,
  hasPhoto: row.has_photo,
  hasSize: row.has_size,
  hasText: row.has_text,
});

const productToRow = (product: Partial<Product>) => ({
  name: product.name ?? '',
  description: product.description ?? '',
  price: Math.round(Number(product.price) || 0),
  image: product.image ?? '',
  images: product.images ?? [],
  video: product.video ?? '',
  country: product.country ?? '',
  category: product.category ?? '',
  starred: Boolean(product.starred),
  favorite: Boolean(product.favorite),
  has_date: Boolean(product.hasDate),
  has_photo: Boolean(product.hasPhoto),
  has_size: Boolean(product.hasSize),
  has_text: Boolean(product.hasText),
});

// Supabase renvoie au plus 1 000 lignes par requête : le catalogue est lu par pages
const PRODUCTS_PAGE = 1000;
export const fetchProducts = async (): Promise<Product[]> => {
  const rows: any[] = [];
  for (let from = 0; ; from += PRODUCTS_PAGE) {
    const page = unwrap<any[]>(
      await supabase.from('products').select('*').order('created_at').order('id').range(from, from + PRODUCTS_PAGE - 1),
    );
    rows.push(...page);
    if (page.length < PRODUCTS_PAGE) break;
  }
  return rows.map(productFromRow);
};

export const fetchProduct = async (id: string): Promise<Product | null> => {
  const row = unwrap<any>(await supabase.from('products').select('*').eq('id', id).maybeSingle());
  return row ? productFromRow(row) : null;
};

/** Crée (sans `id`) ou met à jour un produit. Réservé aux administrateurs. */
export const saveProduct = async (product: Partial<Product>, id?: string): Promise<void> => {
  const row = productToRow(product);
  unwrap(id ? await supabase.from('products').update(row).eq('id', id) : await supabase.from('products').insert(row));
  invalidate('products', 'cart', 'wishlist');
};

export const patchProduct = async (id: string, product: Partial<Product>): Promise<void> => {
  const full = productToRow(product);
  const row: Record<string, unknown> = {};
  if ('image' in product) row.image = full.image;
  if ('images' in product) row.images = full.images;
  if ('video' in product) row.video = full.video;
  unwrap(await supabase.from('products').update(row).eq('id', id));
  invalidate('products');
};

export const deleteProduct = async (id: string): Promise<void> => {
  unwrap(await supabase.from('products').delete().eq('id', id));
  invalidate('products', 'cart', 'wishlist');
};

export const patchCategoryPicture = async (id: string, picUrl: string): Promise<void> => {
  unwrap(await supabase.from('categories').update({ pic_url: picUrl }).eq('id', id));
  invalidate('categories');
};

export const patchCountryPicture = async (id: string, url: string): Promise<void> => {
  unwrap(await supabase.from('countries').update({ url }).eq('id', id));
  invalidate('countries');
};

// ---------------------------------------------------------------------------
// Panier et liste de souhaits (ceux de l'utilisateur connecté)
// ---------------------------------------------------------------------------
const PRODUCT_SUMMARY = 'product:products(id, name, price, image, images, country)';

/** Photo principale d'un produit : `image`, sinon la première photo de la galerie. */
const mainImage = (product: Record<string, any>): string =>
  product.image ||
  (Array.isArray(product.images) ? product.images : []).find((url: string) => url && !/\.(mp4|webm|mov|m4v)(\?|$)/i.test(url)) ||
  '';

export const fetchCart = async (): Promise<LineItem[]> =>
  unwrap<any[]>(await supabase.from('cart_items').select(`*, ${PRODUCT_SUMMARY}`).order('created_at'))
    .filter((row) => row.product)
    .map((row) => ({
      key: row.id,
      id: row.product.id,
      name: row.product.name,
      price: Number(row.product.price) || 0,
      image: mainImage(row.product),
      country: row.product.country,
      quantity: row.quantity,
      size: row.size || undefined,
      customText: row.custom_text || undefined,
      customDate: row.custom_date || undefined,
      customPhoto: row.custom_photo || undefined,
    }));

export interface CartOptions {
  quantity: number;
  size?: string;
  customText?: string;
  customDate?: string;
  customPhoto?: string;
}

/** Pays des produits du panier (un panier ne contient que des produits d'un même pays) ; '' si le panier est vide. */
export const cartCountry = (items: LineItem[]): string => items.find((item) => item.country)?.country || '';

export const addToCart = async (productId: string, options: CartOptions): Promise<void> => {
  // Un panier ne mélange pas les pays : la livraison se fait dans un seul pays
  const [cart, product] = await Promise.all([
    fetchCart(),
    supabase.from('products').select('country').eq('id', productId).maybeSingle(),
  ]);
  const current = cartCountry(cart);
  const wanted = product.data?.country || '';
  if (current && wanted && !sameCountry(current, wanted)) {
    throw new Error(
      `Votre panier contient déjà des cadeaux pour ${countryLabel(current)}. Terminez cette commande ou videz le panier avant de choisir des cadeaux pour ${countryLabel(wanted)}.`,
    );
  }
  unwrap(
    await supabase.from('cart_items').insert({
      product_id: productId,
      quantity: options.quantity,
      size: options.size ?? null,
      custom_text: options.customText ?? null,
      custom_date: options.customDate ?? null,
      custom_photo: options.customPhoto ?? null,
    }),
  );
  invalidate('cart');
};

export const setCartQuantity = async (key: string, quantity: number): Promise<void> => {
  unwrap(await supabase.from('cart_items').update({ quantity }).eq('id', key));
  invalidate('cart');
};

export const removeFromCart = async (key: string): Promise<void> => {
  unwrap(await supabase.from('cart_items').delete().eq('id', key));
  invalidate('cart');
};

/** Liste de souhaits : la clé de chaque article est l'identifiant du produit. */
export const fetchWishlist = async (): Promise<LineItem[]> =>
  unwrap<any[]>(await supabase.from('wishlist_items').select(`product_id, created_at, ${PRODUCT_SUMMARY}`).order('created_at'))
    .filter((row) => row.product)
    .map((row) => ({
      key: row.product_id,
      id: row.product.id,
      name: row.product.name,
      price: Number(row.product.price) || 0,
      image: mainImage(row.product),
      country: row.product.country,
      quantity: 1,
    }));

export const addToWishlist = async (productId: string): Promise<void> => {
  unwrap(await supabase.from('wishlist_items').upsert({ product_id: productId }, { onConflict: 'user_id,product_id', ignoreDuplicates: true }));
  invalidate('wishlist');
};

export const removeFromWishlist = async (productId: string): Promise<void> => {
  unwrap(await supabase.from('wishlist_items').delete().eq('product_id', productId));
  invalidate('wishlist');
};

// ---------------------------------------------------------------------------
// Commandes
// ---------------------------------------------------------------------------
export type Order = Record<string, any> & { id: string; items: LineItem[] };

const orderFromRow = (row: Record<string, any>): Order => ({
  ...row,
  id: row.id,
  orderNumber: row.order_number,
  userId: row.user_id,
  items: Array.isArray(row.items) ? row.items : [],
  total: Number(row.total) || 0,
  deliveryFee: Number(row.delivery_fee) || 0,
  recipient: row.delivery_name,
  delivery_zip_Town: row.delivery_town,
  billing_zip_Town: row.billing_town,
  payment_amount: row.payment_amount == null ? null : Number(row.payment_amount),
});

/** Commandes de l'utilisateur connecté, les plus récentes d'abord. */
export const fetchMyOrders = async (userId: string): Promise<Order[]> =>
  unwrap<any[]>(
    await supabase.from('orders').select('*').eq('user_id', userId).order('order_date', { ascending: false }),
  ).map(orderFromRow);

/** Toutes les commandes (administrateurs), les plus récentes d'abord. */
export const fetchAllOrders = async (): Promise<Order[]> =>
  unwrap<any[]>(await supabase.from('orders').select('*').order('order_date', { ascending: false })).map(orderFromRow);

/** Une commande : la sienne, ou n'importe laquelle pour un administrateur. */
export const fetchOrder = async (id: string): Promise<Order | null> => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const row = unwrap<any>(await supabase.from('orders').select('*').eq('id', id).maybeSingle());
  return row ? orderFromRow(row) : null;
};

/**
 * Modifie une commande. Un client ne peut changer que `delivery_date` ; le
 * statut et le paiement sont réservés aux administrateurs (règles de la base).
 */
export const updateOrder = async (
  id: string,
  changes: Partial<Record<'status' | 'payment_status' | 'delivery_date', string>>,
): Promise<void> => {
  const updated = unwrap<any[]>(await supabase.from('orders').update(changes).eq('id', id).select('id'));
  if (!updated.length) throw new Error('Commande introuvable.');
  invalidate('orders');
};

// ---------------------------------------------------------------------------
// Profils
// ---------------------------------------------------------------------------
export interface Profile {
  id: string;
  name: string;
  surname: string;
  email: string;
  birthday: string;
  country: string;
  street: string;
  town: string;
  zipCode: string;
  mobileNumber: string;
  role: string;
  createdAt?: string;
}

const profileFromRow = (row: Record<string, any>): Profile => ({
  id: row.id,
  name: row.name || '',
  surname: row.surname || '',
  email: row.email || '',
  birthday: row.birthday || '',
  country: row.country || '',
  street: row.street || '',
  town: row.town || '',
  zipCode: row.zip_code || '',
  mobileNumber: row.mobile_number || '',
  role: row.role || 'client',
  createdAt: row.created_at,
});

export const fetchProfile = async (userId: string): Promise<Profile | null> => {
  const row = unwrap<any>(await supabase.from('profiles').select('*').eq('id', userId).maybeSingle());
  return row ? profileFromRow(row) : null;
};

/** Tous les profils (administrateurs). */
export const fetchProfiles = async (): Promise<Profile[]> =>
  unwrap<any[]>(await supabase.from('profiles').select('*').order('created_at')).map(profileFromRow);

export const updateProfile = async (
  userId: string,
  changes: Partial<Omit<Profile, 'id' | 'role' | 'createdAt'>>,
): Promise<void> => {
  const row: Record<string, unknown> = {};
  const columns: Record<string, string> = { zipCode: 'zip_code', mobileNumber: 'mobile_number' };
  for (const [field, value] of Object.entries(changes)) row[columns[field] || field] = value;
  unwrap(await supabase.from('profiles').update(row).eq('id', userId));
  invalidate('profiles');
};

/** Nombre d'articles en liste de souhaits par compte (administrateurs). */
export const fetchWishlistCounts = async (): Promise<Record<string, number>> => {
  const counts: Record<string, number> = {};
  for (const row of unwrap<any[]>(await supabase.from('wishlist_items').select('user_id'))) {
    counts[row.user_id] = (counts[row.user_id] || 0) + 1;
  }
  return counts;
};

/** Change le rôle d'un compte (administrateurs). */
export const setProfileRole = async (userId: string, role: string): Promise<void> => {
  unwrap(await supabase.from('profiles').update({ role }).eq('id', userId));
  invalidate('profiles');
};

// ---------------------------------------------------------------------------
// Suivi des virements Interac (administrateurs)
// ---------------------------------------------------------------------------
export const fetchInteracInbox = async (): Promise<Record<string, any>[]> =>
  unwrap<any[]>(
    await supabase.from('interac_inbox').select('*').order('received_at', { ascending: false }).limit(200),
  ).map((row) => ({
    ...row,
    receivedAt: row.received_at,
    from: row.from_address,
    senderName: row.sender_name,
    interacRef: row.interac_ref,
    orderId: row.order_id,
    suggestions: Array.isArray(row.suggestions) ? row.suggestions : [],
  }));

/** Commandes qui attendent un virement : { code, orderId, amount }. */
export const fetchInteracPending = async (): Promise<{ code: string; orderId: string; amount: number }[]> =>
  unwrap<any[]>(
    await supabase.from('payments').select('order_id, interac_code, interac_amount').eq('interac_active', true),
  ).map((row) => ({ code: row.interac_code, orderId: row.order_id, amount: Number(row.interac_amount) }));

export const fetchInteracState = async (): Promise<Record<string, any>> => {
  const row = unwrap<any>(await supabase.from('interac_state').select('*').eq('id', 1).maybeSingle());
  return row
    ? { lastRunAt: row.last_run_at, lastError: row.last_error, lastErrorAt: row.last_error_at }
    : {};
};

// ---------------------------------------------------------------------------
// Avis clients
// ---------------------------------------------------------------------------
export interface Review {
  id: string;
  name: string;
  location: string;
  comment: string;
  photoUrl: string;
  source: string;
  published: boolean;
  /** Date de publication de l'avis (AAAA-MM-JJ), vide si inconnue. */
  date: string;
}

const reviewFromRow = (row: any): Review => ({
  id: row.id,
  name: row.name,
  location: row.location || '',
  comment: row.comment,
  photoUrl: row.photo_url || '',
  source: row.source || '',
  published: Boolean(row.published),
  date: row.reviewed_at ? String(row.reviewed_at).slice(0, 10) : '',
});

/** Avis visibles : les avis publiés (tous les avis pour un administrateur). */
/** « 26 novembre 2026 », ou vide sans date. */
export const formatReviewDate = (date: string) =>
  date ? new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

export const fetchReviews = async (): Promise<Review[]> =>
  unwrap<any[]>(await supabase.from('reviews').select('*').order('reviewed_at', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false })).map(reviewFromRow);

export const addReview = async (review: Pick<Review, 'name' | 'location' | 'comment' | 'photoUrl' | 'date'>) => {
  unwrap(
    await supabase.from('reviews').insert({
      name: review.name,
      location: review.location,
      comment: review.comment,
      photo_url: review.photoUrl,
      reviewed_at: review.date || null,
      source: 'manuel',
    }),
  );
  invalidate('reviews');
};

export const updateReview = async (id: string, review: Pick<Review, 'name' | 'location' | 'comment' | 'date'> & { photoUrl?: string }) => {
  unwrap(
    await supabase
      .from('reviews')
      .update({
        name: review.name,
        location: review.location,
        comment: review.comment,
        reviewed_at: review.date || null,
        ...(review.photoUrl ? { photo_url: review.photoUrl } : {}),
      })
      .eq('id', id),
  );
  invalidate('reviews');
};

export const setReviewPublished = async (id: string, published: boolean) => {
  unwrap(await supabase.from('reviews').update({ published }).eq('id', id));
  invalidate('reviews');
};

export const deleteReview = async (id: string) => {
  unwrap(await supabase.from('reviews').delete().eq('id', id));
  invalidate('reviews');
};

// ---------------------------------------------------------------------------
// Scores du jeu (lecture réservée aux administrateurs)
// ---------------------------------------------------------------------------
export interface GameScore {
  id: string;
  userId: string | null;
  playerName: string;
  location: string;
  score: number;
  delivered: number;
  level: number;
  createdAt: string;
}

export const fetchGameScores = async (): Promise<GameScore[]> =>
  unwrap<any[]>(
    await supabase.from('game_scores').select('*').order('score', { ascending: false }).order('created_at', { ascending: false }).limit(500),
  ).map((row) => ({
    id: row.id,
    userId: row.user_id,
    playerName: row.player_name,
    location: row.location || '',
    score: row.score,
    delivered: row.delivered,
    level: row.level,
    createdAt: row.created_at,
  }));

