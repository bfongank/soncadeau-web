import { auth } from '../firebase/firebaseConfig';

/** Appelle une fonction serveur (netlify/functions) au nom de l'utilisateur connecté. */
export const callFunction = async <T = Record<string, any>>(name: string, body: Record<string, unknown>): Promise<T> => {
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) throw new Error('Connexion requise.');
  let response: Response;
  try {
    response = await fetch(`/.netlify/functions/${name}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${idToken}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Connexion au serveur de paiement impossible. Vérifiez votre connexion.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(data?.error || 'Le serveur de paiement est indisponible pour le moment.');
  }
  return data as T;
};
