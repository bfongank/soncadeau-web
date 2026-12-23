// Fournit la signature exigée par ImageKit pour un envoi de fichier depuis le
// navigateur. La clé privée ImageKit reste côté serveur (variable d'environnement
// IMAGEKIT_PRIVATE_KEY, à définir dans Netlify).
//
// Seuls les utilisateurs connectés (session Supabase valide) obtiennent une signature.
import crypto from 'node:crypto';
import { HttpError, json } from '../lib/http.mjs';
import { requireUser } from '../lib/supabase.mjs';

export default async (request) => {
  const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
  if (!privateKey) {
    return json(500, { error: "IMAGEKIT_PRIVATE_KEY n'est pas configurée sur le serveur." });
  }
  try {
    await requireUser(request);
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) {
      return json(401, { error: 'Connexion requise pour envoyer un fichier.' });
    }
    return json(500, { error: error instanceof HttpError ? error.message : 'Erreur interne.' });
  }

  const token = crypto.randomUUID();
  const expire = Math.floor(Date.now() / 1000) + 600; // valable 10 minutes
  const signature = crypto.createHmac('sha1', privateKey).update(token + expire).digest('hex');
  return json(200, { token, expire, signature });
};
