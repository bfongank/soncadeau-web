#!/usr/bin/env node
// Envoie les photos des produits sur ImageKit et les rattache aux produits.
//
//   node scripts/upload-product-photos.mjs --dir photos [--dry-run]
//
// Le dossier contient deux photos par produit, nommées d'après la liste
// supabase/seed/product-photos.json :
//   <clé>-1.jpg  photo sur fond blanc (photo principale)
//   <clé>-2.jpg  photo en situation
// (jpg, jpeg, png ou webp). Un produit vendu dans plusieurs pays n'a besoin de
// ses photos qu'une fois. Les produits sans photo dans le dossier sont laissés
// tels quels ; le script peut être relancé à mesure que les photos arrivent.
//
// Variables : IMAGEKIT_PRIVATE_KEY, VITE_SUPABASE_URL, SUPABASE_SECRET_KEY.
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const dryRun = args.includes('--dry-run');
const dir = option('--dir');
const { IMAGEKIT_PRIVATE_KEY, VITE_SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
if (!dir || !fs.existsSync(dir) || !IMAGEKIT_PRIVATE_KEY || !VITE_SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  console.error('Usage : IMAGEKIT_PRIVATE_KEY=… VITE_SUPABASE_URL=… SUPABASE_SECRET_KEY=… node scripts/upload-product-photos.mjs --dir <dossier> [--dry-run]');
  process.exit(1);
}

const UPLOAD_URL = process.env.IMAGEKIT_UPLOAD_URL || 'https://upload.imagekit.io/api/v1/files/upload';
const FOLDER = '/soncadeau/products';
const TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

const manifest = JSON.parse(fs.readFileSync(new URL('../supabase/seed/product-photos.json', import.meta.url), 'utf8'));
const supabase = createClient(VITE_SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

// Fichiers du dossier, repérés par leur nom sans extension
const files = new Map();
for (const file of fs.readdirSync(dir)) {
  const extension = path.extname(file).toLowerCase();
  if (TYPES[extension]) files.set(path.basename(file, path.extname(file)).toLowerCase(), file);
}

const upload = async (file) => {
  const body = new FormData();
  const extension = path.extname(file).toLowerCase();
  body.append('file', new Blob([fs.readFileSync(path.join(dir, file))], { type: TYPES[extension] }), file);
  body.append('fileName', file.toLowerCase());
  body.append('folder', FOLDER);
  // Même nom à chaque envoi : relancer le script remplace la photo au lieu de la doubler
  body.append('useUniqueFileName', 'false');
  body.append('overwriteFile', 'true');
  const response = await fetch(UPLOAD_URL, {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${IMAGEKIT_PRIVATE_KEY}:`).toString('base64')}` },
    body,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.url) throw new Error(result.message || `ImageKit a répondu ${response.status}`);
  return result.url;
};

const report = { complets: 0, incomplets: 0, sansPhoto: 0, produitsMisAJour: 0, erreurs: 0 };
const incomplete = [];
for (const entry of manifest) {
  const [white, scene] = entry.files.map((name) => files.get(name));
  if (!white && !scene) {
    report.sansPhoto += 1;
    continue;
  }
  if (!white || !scene) {
    report.incomplets += 1;
    incomplete.push(`${entry.name} : il manque ${white ? `${entry.files[1]} (en situation)` : `${entry.files[0]} (fond blanc)`}`);
    continue;
  }
  if (dryRun) {
    report.complets += 1;
    report.produitsMisAJour += entry.productIds.length;
    continue;
  }
  try {
    const images = [await upload(white), await upload(scene)];
    const { error } = await supabase.from('products').update({ image: images[0], images }).in('id', entry.productIds);
    if (error) throw new Error(error.message);
    report.complets += 1;
    report.produitsMisAJour += entry.productIds.length;
    console.log(`✓ ${entry.name} (${entry.productIds.length} produit${entry.productIds.length > 1 ? 's' : ''})`);
  } catch (error) {
    report.erreurs += 1;
    console.error(`✗ ${entry.name} : ${error.message}`);
  }
}

console.log(dryRun ? '\nSimulation (rien n’a été envoyé) :' : '\nTerminé :');
console.table(report);
if (incomplete.length) console.log(`Photos incomplètes (non envoyées) :\n- ${incomplete.join('\n- ')}`);
process.exit(report.erreurs ? 1 : 0);
