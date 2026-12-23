// Accès serveur à Firebase sans dépendance : vérification du jeton d'un
// utilisateur et lecture/écriture de la base (API REST) avec les droits d'un
// compte de service. Les écritures faites ici ne passent pas par les règles de
// sécurité : c'est ce qui permet de réserver « Payé » au serveur.
//
// Variables : FIREBASE_CLIENT_EMAIL et FIREBASE_PRIVATE_KEY (compte de
// service), FIREBASE_DATABASE_URL et FIREBASE_WEB_API_KEY (facultatives).
import crypto from 'node:crypto';
import { HttpError, requireEnv } from './http.mjs';

const WEB_API_KEY = () => process.env.FIREBASE_WEB_API_KEY || 'AIzaSyDGBf-zUQk3p8q5GsjLQy0k05vQf9j6IDY';
const DATABASE_URL = () =>
  (process.env.FIREBASE_DATABASE_URL || 'https://soncadeau-a01ed-default-rtdb.europe-west1.firebasedatabase.app').replace(/\/$/, '');

// Émulateurs Firebase (développement et tests uniquement)
const AUTH_EMULATOR = () => process.env.FIREBASE_AUTH_EMULATOR_HOST;
const DB_EMULATOR = () => process.env.FIREBASE_DATABASE_EMULATOR_HOST;

/** Utilisateur connecté à l'origine de la requête ({ uid, email }), sinon erreur 401. */
export const requireUser = async (request) => {
  const idToken = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!idToken) throw new HttpError(401, 'Connexion requise.');
  const base = AUTH_EMULATOR()
    ? `http://${AUTH_EMULATOR()}/identitytoolkit.googleapis.com`
    : 'https://identitytoolkit.googleapis.com';
  const response = await fetch(`${base}/v1/accounts:lookup?key=${WEB_API_KEY()}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });
  const data = response.ok ? await response.json() : null;
  const user = data?.users?.[0];
  if (!user?.localId) throw new HttpError(401, 'Session expirée : reconnectez-vous.');
  return { uid: user.localId, email: user.email || '' };
};

export const requireAdmin = async (request) => {
  const user = await requireUser(request);
  if ((await db.get(`users/${user.uid}/role`)) !== 'admin') throw new HttpError(403, 'Réservé aux administrateurs.');
  return user;
};

// ---------- Jeton d'accès du compte de service ----------
let cachedToken = { value: '', expires: 0 };

const base64url = (input) => Buffer.from(input).toString('base64url');

const accessToken = async () => {
  if (DB_EMULATOR()) return 'owner';
  if (cachedToken.value && Date.now() < cachedToken.expires - 60_000) return cachedToken.value;

  const clientEmail = requireEnv('FIREBASE_CLIENT_EMAIL');
  const privateKey = requireEnv('FIREBASE_PRIVATE_KEY').replace(/\\n/g, '\n');
  const now = Math.floor(Date.now() / 1000);
  const unsigned = [
    base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' })),
    base64url(
      JSON.stringify({
        iss: clientEmail,
        scope: 'https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email',
        aud: 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3600,
      }),
    ),
  ].join('.');
  let signature;
  try {
    signature = crypto.createSign('RSA-SHA256').update(unsigned).sign(privateKey).toString('base64url');
  } catch {
    throw new HttpError(500, 'Configuration serveur incorrecte : FIREBASE_PRIVATE_KEY est illisible.');
  }
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${signature}`,
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    console.error('Jeton du compte de service refusé :', data);
    throw new HttpError(500, 'Le compte de service Firebase a été refusé (FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY).');
  }
  cachedToken = { value: data.access_token, expires: Date.now() + (data.expires_in || 3600) * 1000 };
  return cachedToken.value;
};

// ---------- Base de données ----------
const urlFor = (path) => {
  const encoded = String(path).split('/').filter(Boolean).map(encodeURIComponent).join('/');
  if (DB_EMULATOR()) {
    const ns = new URL(DATABASE_URL()).hostname.split('.')[0];
    return `http://${DB_EMULATOR()}/${encoded}.json?ns=${ns}`;
  }
  return `${DATABASE_URL()}/${encoded}.json`;
};

const call = async (method, path, body, headers = {}) => {
  const response = await fetch(urlFor(path), {
    method,
    headers: {
      authorization: `Bearer ${await accessToken()}`,
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return response;
};

const check = async (response, action) => {
  if (!response.ok) {
    console.error(`Base de données : ${action} refusé (${response.status})`, await response.text().catch(() => ''));
    throw new HttpError(502, 'La base de données est momentanément indisponible.');
  }
  return response;
};

export const db = {
  get: async (path) => (await check(await call('GET', path), `lecture ${path}`)).json(),
  set: async (path, value) => void (await check(await call('PUT', path, value), `écriture ${path}`)),
  /** Écriture simultanée de plusieurs chemins : { 'a/b': 1, 'c/d': null }. */
  update: async (updates) => void (await check(await call('PATCH', '', updates), 'mise à jour')),
  /**
   * Écrit `value` seulement si rien n'existe encore à cet endroit.
   * Renvoie false si l'emplacement était déjà pris (y compris par une requête
   * concurrente) : sert à ne traiter qu'une fois un courriel ou une référence.
   */
  createIfAbsent: async (path, value) => {
    const current = await check(await call('GET', path, undefined, { 'x-firebase-etag': 'true' }), `lecture ${path}`);
    if ((await current.json()) !== null) return false;
    const response = await call('PUT', path, value, { 'if-match': current.headers.get('etag') || 'null_etag' });
    if (response.status === 412) return false;
    await check(response, `création ${path}`);
    return true;
  },
};
