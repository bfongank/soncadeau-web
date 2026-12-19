// Fournit la signature exigée par ImageKit pour un envoi de fichier depuis le
// navigateur. La clé privée ImageKit reste côté serveur (variable d'environnement
// IMAGEKIT_PRIVATE_KEY, à définir dans Netlify).
//
// Seuls les utilisateurs connectés (jeton Firebase valide) obtiennent une signature.
import crypto from 'node:crypto';

const FIREBASE_API_KEY =
  process.env.FIREBASE_WEB_API_KEY || 'AIzaSyDGBf-zUQk3p8q5GsjLQy0k05vQf9j6IDY';

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const isSignedIn = async (idToken) => {
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ idToken }),
    },
  );
  if (!response.ok) return false;
  const data = await response.json();
  return Array.isArray(data.users) && data.users.length > 0;
};

export default async (request) => {
  const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
  if (!privateKey) {
    return json(500, { error: "IMAGEKIT_PRIVATE_KEY n'est pas configurée sur le serveur." });
  }

  const idToken = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!idToken || !(await isSignedIn(idToken))) {
    return json(401, { error: 'Connexion requise pour envoyer un fichier.' });
  }

  const token = crypto.randomUUID();
  const expire = Math.floor(Date.now() / 1000) + 600; // valable 10 minutes
  const signature = crypto.createHmac('sha1', privateKey).update(token + expire).digest('hex');
  return json(200, { token, expire, signature });
};
