// Accès serveur à Supabase avec la clé secrète : ces lectures et écritures ne
// sont pas soumises aux règles d'accès de la base. C'est ce qui réserve au
// serveur la création des commandes et leur passage à « Payé ».
//
// Variables : VITE_SUPABASE_URL (la même que pour le site) et
// SUPABASE_SECRET_KEY (clé « secret » ou « service_role » — jamais de préfixe VITE_).
import { createClient } from '@supabase/supabase-js';
import { HttpError, requireEnv } from './http.mjs';

let client;

/** Client Supabase du serveur (créé à la première utilisation). */
export const db = () => {
  if (!client) {
    client = createClient(requireEnv('VITE_SUPABASE_URL'), requireEnv('SUPABASE_SECRET_KEY'), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
};

/** Résultat d'une requête, ou erreur 502 si la base a refusé. */
export const rows = async (query, action = 'requête') => {
  const { data, error } = await query;
  if (error) {
    console.error(`Base de données : ${action} refusée`, error);
    throw new HttpError(502, 'La base de données est momentanément indisponible.');
  }
  return data;
};

/** Insère une ligne ; renvoie false si elle existait déjà (clé en double). */
export const insertOnce = async (table, row) => {
  const { error } = await db().from(table).insert(row);
  if (!error) return true;
  if (error.code === '23505') return false;
  console.error(`Base de données : insertion dans ${table} refusée`, error);
  throw new HttpError(502, 'La base de données est momentanément indisponible.');
};

/** Utilisateur connecté à l'origine de la requête ({ uid, email }), sinon erreur 401. */
export const requireUser = async (request) => {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) throw new HttpError(401, 'Connexion requise.');
  const { data, error } = await db().auth.getUser(token);
  if (error || !data?.user?.id) throw new HttpError(401, 'Session expirée : reconnectez-vous.');
  return { uid: data.user.id, email: data.user.email || '' };
};

export const requireAdmin = async (request) => {
  const user = await requireUser(request);
  const profile = await rows(db().from('profiles').select('role').eq('id', user.uid).maybeSingle(), 'lecture du profil');
  if (profile?.role !== 'admin') throw new HttpError(403, 'Réservé aux administrateurs.');
  return user;
};
