#!/usr/bin/env node
// Copie les données de l'ancien projet Firebase vers Supabase.
//
//   node scripts/migrate-firebase-to-supabase.mjs --database export.json --auth users.json [--dry-run]
//
//   --database  export JSON de la Realtime Database (console Firebase > Realtime
//               Database > ⋮ > Exporter au format JSON)
//   --auth      export des comptes : firebase auth:export users.json --format=json
//               (facultatif : sans lui, les comptes sont créés d'après les fiches `users`)
//
// Variables d'environnement : VITE_SUPABASE_URL et SUPABASE_SECRET_KEY.
// Le script peut être relancé sans créer de doublons. Les mots de passe ne sont
// pas transférables : chaque client en choisit un nouveau via « Mot de passe
// oublié » (ou se connecte avec Google).
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const dryRun = args.includes('--dry-run');
const databaseFile = option('--database');
if (!databaseFile || !process.env.VITE_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
  console.error('Usage : VITE_SUPABASE_URL=… SUPABASE_SECRET_KEY=… node scripts/migrate-firebase-to-supabase.mjs --database export.json [--auth users.json] [--dry-run]');
  process.exit(1);
}

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const data = JSON.parse(fs.readFileSync(databaseFile, 'utf8'));
const authExport = option('--auth') ? JSON.parse(fs.readFileSync(option('--auth'), 'utf8')).users || [] : [];

const report = { comptes: 0, comptesIgnorés: 0, catégories: 0, pays: 0, produits: 0, commandes: 0, panier: 0, souhaits: 0 };
const warnings = [];
const entries = (value) => (value && typeof value === 'object' ? Object.entries(value).filter(([, v]) => v && typeof v === 'object') : []);
const str = (value) => (value == null ? '' : String(value));

const write = async (label, query) => {
  if (dryRun) return;
  const { error } = await query();
  if (error) throw new Error(`${label} : ${error.message}`);
};

// Articles rangés directement dans un panier ou une commande (anciennes clés mêlées aux autres champs)
const lineItems = (container) =>
  entries(container)
    .filter(([, value]) => 'name' in value && 'price' in value)
    .map(([, item]) => ({
      id: str(item.id),
      name: str(item.name),
      price: Number(item.price) || 0,
      quantity: Math.max(1, Number(item.quantity) || 1),
      image: str(item.image),
      country: str(item.country),
      ...(item.size ? { size: str(item.size) } : {}),
      ...(item.customText ? { customText: str(item.customText) } : {}),
      ...(item.customDate || item.deliveryDate ? { customDate: str(item.customDate || item.deliveryDate) } : {}),
      ...(item.customPhoto ? { customPhoto: str(item.customPhoto) } : {}),
    }));

const STATUSES = { delivered: 'Livré', cancelled: 'Annulé', canceled: 'Annulé', shipped: 'Expédié', refunded: 'Remboursé', processing: 'En traitement', pending: 'En traitement', '': 'En traitement' };
const status = (value) => STATUSES[str(value).toLowerCase()] ?? str(value);
const isoDate = (value) => {
  const date = new Date(value || Date.now());
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
};

// ---------------------------------------------------------------- Comptes
const existingByEmail = new Map();
for (let page = 1; ; page += 1) {
  const { data: list, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw new Error(`Lecture des comptes Supabase : ${error.message}`);
  list.users.forEach((user) => user.email && existingByEmail.set(user.email.toLowerCase(), user.id));
  if (list.users.length < 1000) break;
}

const legacyUsers = new Map(); // uid Firebase → { email, fiche }
for (const account of authExport) legacyUsers.set(account.localId, { email: str(account.email), profile: {}, name: str(account.displayName) });
for (const [uid, profile] of entries(data.users)) {
  const known = legacyUsers.get(uid) || { email: '', name: '' };
  legacyUsers.set(uid, { ...known, email: known.email || str(profile.email), profile });
}

const userIds = new Map(); // uid Firebase → id Supabase
for (const [uid, { email, profile = {}, name }] of legacyUsers) {
  const address = email.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(address)) {
    report.comptesIgnorés += 1;
    warnings.push(`Compte ${uid} ignoré : pas d'adresse e-mail.`);
    continue;
  }
  let id = existingByEmail.get(address);
  if (!id && !dryRun) {
    const { data: created, error } = await supabase.auth.admin.createUser({ email: address, email_confirm: true });
    if (error) {
      warnings.push(`Compte ${address} non créé : ${error.message}`);
      report.comptesIgnorés += 1;
      continue;
    }
    id = created.user.id;
    existingByEmail.set(address, id);
  }
  userIds.set(uid, id || `(nouveau:${uid})`);
  const [first = '', ...rest] = str(name).trim().split(/\s+/);
  await write(`Profil ${address}`, () =>
    supabase.from('profiles').upsert({
      id,
      email: address,
      name: str(profile.name) || first,
      surname: str(profile.surname) || rest.join(' '),
      birthday: str(profile.birthday),
      country: str(profile.country),
      street: str(profile.street),
      town: str(profile.town || profile.city),
      zip_code: str(profile.zipCode),
      mobile_number: str(profile.mobileNumber || profile.phone),
      role: profile.role === 'admin' ? 'admin' : 'client',
      legacy_uid: uid,
    }),
  );
  report.comptes += 1;
}

// ---------------------------------------------------------------- Catalogue
let position = 0;
for (const [, category] of entries(data.Category)) {
  if (!category.category) continue;
  await write(`Catégorie ${category.category}`, () =>
    supabase.from('categories').upsert(
      { category: str(category.category), title: str(category.title), pic_url: str(category.picUrl), position: (position += 1) },
      { onConflict: 'category' },
    ),
  );
  report.catégories += 1;
}
position = 0;
for (const [, country] of entries(data.Country)) {
  if (!country.country) continue;
  await write(`Pays ${country.country}`, () =>
    supabase.from('countries').upsert({ country: str(country.country), url: str(country.url), position: (position += 1) }, { onConflict: 'country' }),
  );
  report.pays += 1;
}

const productIds = new Set();
for (const [key, product] of entries(data.products)) {
  if (!product.name) continue;
  const id = str(product.id ?? key);
  const images = (Array.isArray(product.images) ? product.images : Object.values(product.images || {})).filter(Boolean).map(str);
  await write(`Produit ${product.name}`, () =>
    supabase.from('products').upsert({
      id,
      name: str(product.name),
      description: str(product.description),
      price: Math.round(Number(product.price) || 0),
      image: str(product.image) || images[0] || '',
      images,
      video: str(product.video),
      country: str(product.country),
      category: str(product.category),
      starred: Boolean(product.starred),
      favorite: Boolean(product.favorite),
      has_date: Boolean(product.hasDate),
      has_photo: Boolean(product.hasPhoto),
      has_size: Boolean(product.hasSize),
      has_text: Boolean(product.hasText),
    }),
  );
  productIds.add(id);
  report.produits += 1;
}

// ---------------------------------------------------------------- Commandes
// La liste globale fait foi ; les copies rangées chez les clients complètent.
const legacyOrders = new Map();
for (const [key, order] of entries(data.orders)) legacyOrders.set(key, { ...order });
for (const [uid, profile] of entries(data.users)) {
  for (const [key, order] of entries(profile.orders)) {
    const sameNumber = [...legacyOrders.values()].find((known) => order.orderNumber != null && known.orderNumber === order.orderNumber);
    if (legacyOrders.has(key)) legacyOrders.set(key, { userId: uid, ...order, ...legacyOrders.get(key) });
    else if (sameNumber) sameNumber.userId ??= uid;
    else legacyOrders.set(key, { userId: uid, ...order });
  }
}

const usedNumbers = new Set();
let highestNumber = Number(data.orders?.['number of orders']) || 0;
for (const order of legacyOrders.values()) highestNumber = Math.max(highestNumber, Number(order.orderNumber) || 0);
for (const [key, order] of legacyOrders) {
  const items = lineItems(order);
  let number = Number(order.orderNumber);
  if (!Number.isInteger(number) || number <= 0 || usedNumbers.has(number)) number = highestNumber += 1;
  usedNumbers.add(number);
  const deliveryFee = Number(order.deliveryFee) || 0;
  await write(`Commande ${key}`, () =>
    supabase.from('orders').upsert(
      {
        legacy_id: key,
        order_number: number,
        user_id: userIds.get(str(order.userId)) || null,
        customer_email: str(order.customer_email),
        status: status(order.status),
        order_date: isoDate(order.order_date),
        items,
        total: Math.round(Number(order.total) || items.reduce((sum, item) => sum + item.price * item.quantity, 0) + deliveryFee),
        delivery_fee: deliveryFee,
        delivery_type: str(order.delivery_type),
        delivery_date: str(order.delivery_date),
        delivery_country: str(order.delivery_country),
        delivery_name: str(order.delivery_name || order.recipient),
        delivery_phone: str(order.delivery_phone),
        delivery_street: str(order.delivery_street),
        delivery_town: str(order.delivery_zip_Town ?? order.delivery_zip_town),
        billing_name: str(order.billing_name),
        billing_country: str(order.billing_country),
        billing_street: str(order.billing_street),
        billing_town: str(order.billing_zip_Town ?? order.billing_zip_town),
        billing_phone: str(order.billing_phone),
        payment_method: order.payment_method ? str(order.payment_method) : null,
        payment_country: order.payment_country ? str(order.payment_country) : null,
        payment_country_code: order.payment_country_code ? str(order.payment_country_code) : null,
        payment_status: str(order.payment_status) || 'En attente',
        payment_transaction: order.payment_transaction ? str(order.payment_transaction) : null,
        payment_amount: order.payment_amount ?? null,
        payment_currency: order.payment_currency ? str(order.payment_currency) : null,
        payment_note: order.payment_note ? str(order.payment_note) : null,
        payment_phone: order.payment_phone ? str(order.payment_phone) : null,
        paid_at: order.paid_at ? isoDate(order.paid_at) : null,
      },
      { onConflict: 'legacy_id' },
    ),
  );
  report.commandes += 1;
}
// Les prochaines commandes continuent la numérotation
if (!dryRun && highestNumber > 0) {
  const { error } = await supabase.rpc('set_order_number_floor', { floor: highestNumber });
  if (error) throw new Error(`Numérotation des commandes : ${error.message}`);
}

// ---------------------------------------------------------------- Paniers et souhaits
for (const [uid, profile] of entries(data.users)) {
  const userId = userIds.get(uid);
  if (!userId) continue;
  const wished = [...new Set(lineItems(profile['wished products']).map((item) => item.id))].filter((id) => productIds.has(id));
  for (const productId of wished) {
    await write('Liste de souhaits', () =>
      supabase.from('wishlist_items').upsert({ user_id: userId, product_id: productId }, { onConflict: 'user_id,product_id', ignoreDuplicates: true }),
    );
    report.souhaits += 1;
  }
  const cart = lineItems(profile.cart).filter((item) => productIds.has(item.id));
  if (cart.length) {
    // Le panier est remplacé, pour qu'une relance ne le double pas
    await write('Panier', () => supabase.from('cart_items').delete().eq('user_id', userId));
    for (const item of cart) {
      await write('Panier', () =>
        supabase.from('cart_items').insert({
          user_id: userId,
          product_id: item.id,
          quantity: Math.min(99, item.quantity),
          size: item.size ?? null,
          custom_text: item.customText ?? null,
          custom_date: item.customDate ?? null,
          custom_photo: item.customPhoto ?? null,
        }),
      );
      report.panier += 1;
    }
  }
}

console.log(dryRun ? 'Simulation (rien n’a été écrit) :' : 'Migration terminée :');
console.table(report);
if (warnings.length) console.log(`\n${warnings.length} avertissement(s) :\n- ${warnings.join('\n- ')}`);
console.log('\nLes mots de passe ne sont pas transférés : invitez vos clients à utiliser « Mot de passe oublié ».');
