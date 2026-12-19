import { GoogleAuthProvider, signInWithPopup, User } from 'firebase/auth';
import { get, ref, set } from 'firebase/database';
import { auth, database } from '../firebase/firebaseConfig';

const MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Adresse e-mail ou mot de passe incorrect.',
  'auth/wrong-password': 'Adresse e-mail ou mot de passe incorrect.',
  'auth/user-not-found': 'Aucun compte ne correspond à cette adresse e-mail.',
  'auth/invalid-email': "L'adresse e-mail n'est pas valide.",
  'auth/email-already-in-use': 'Un compte existe déjà avec cette adresse e-mail.',
  'auth/weak-password': 'Le mot de passe doit contenir au moins 6 caractères.',
  'auth/too-many-requests': 'Trop de tentatives. Réessayez dans quelques minutes.',
  'auth/network-request-failed': 'Problème de connexion. Vérifiez votre accès à Internet.',
  'auth/popup-blocked': 'La fenêtre de connexion a été bloquée par le navigateur.',
  'auth/user-disabled': 'Ce compte a été désactivé.',
};

/** Message lisible pour une erreur d'authentification ; null si l'utilisateur a simplement fermé la fenêtre. */
export const authErrorMessage = (error: any): string | null => {
  const code: string = error?.code || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return null;
  return MESSAGES[code] || error?.message || 'Une erreur est survenue. Réessayez.';
};

/**
 * Crée la fiche client à la première connexion Google.
 * Une fiche existante n'est jamais écrasée (rôle, commandes, panier…).
 * Renvoie true si la fiche vient d'être créée.
 */
const ensureProfile = async (user: User): Promise<boolean> => {
  const profileRef = ref(database, `users/${user.uid}`);
  if ((await get(profileRef)).exists()) return false;
  const [name = '', ...rest] = (user.displayName || '').trim().split(/\s+/);
  await set(profileRef, {
    name,
    surname: rest.join(' '),
    email: user.email || '',
    createdAt: new Date().toISOString(),
    role: 'client',
  });
  return true;
};

export const signInWithGoogle = async (): Promise<{ isNewProfile: boolean }> => {
  const { user } = await signInWithPopup(auth, new GoogleAuthProvider());
  return { isNewProfile: await ensureProfile(user) };
};
