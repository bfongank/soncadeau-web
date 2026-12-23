import { supabase } from './supabase';

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'Adresse e-mail ou mot de passe incorrect.',
  email_not_confirmed: 'Confirmez d’abord votre adresse e-mail grâce au lien reçu par courriel.',
  user_already_exists: 'Un compte existe déjà avec cette adresse e-mail.',
  email_exists: 'Un compte existe déjà avec cette adresse e-mail.',
  weak_password: 'Le mot de passe doit contenir au moins 6 caractères.',
  email_address_invalid: "L'adresse e-mail n'est pas valide.",
  validation_failed: "L'adresse e-mail ou le mot de passe n'est pas valide.",
  over_request_rate_limit: 'Trop de tentatives. Réessayez dans quelques minutes.',
  over_email_send_rate_limit: 'Trop de courriels envoyés. Réessayez dans quelques minutes.',
  user_banned: 'Ce compte a été désactivé.',
  same_password: 'Le nouveau mot de passe doit être différent de l’ancien.',
  signup_disabled: 'Les inscriptions sont momentanément fermées.',
};

/** Message lisible pour une erreur d'authentification. */
export const authErrorMessage = (error: any): string => {
  if (error?.name === 'AuthRetryableFetchError' || /fetch/i.test(error?.message || '')) {
    return 'Problème de connexion. Vérifiez votre accès à Internet.';
  }
  return MESSAGES[error?.code || ''] || error?.message || 'Une erreur est survenue. Réessayez.';
};

export const signIn = async (email: string, password: string): Promise<void> => {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
};

export interface SignUpProfile {
  name: string;
  surname: string;
  country?: string;
  street?: string;
  town?: string;
  zipCode?: string;
  mobileNumber?: string;
  birthday?: string;
}

/**
 * Crée un compte ; le profil est créé par la base à partir de ces informations.
 * Renvoie `needsConfirmation` si un courriel de confirmation doit d'abord être validé.
 */
export const signUp = async (
  email: string,
  password: string,
  profile: SignUpProfile,
): Promise<{ needsConfirmation: boolean }> => {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: window.location.origin,
      data: {
        first_name: profile.name,
        surname: profile.surname,
        country: profile.country || '',
        street: profile.street || '',
        town: profile.town || '',
        zip_code: profile.zipCode || '',
        mobile_number: profile.mobileNumber || '',
        birthday: profile.birthday || '',
      },
    },
  });
  if (error) throw error;
  // Adresse déjà inscrite : Supabase répond sans erreur, avec un compte sans identité
  if (data.user && data.user.identities?.length === 0) {
    throw Object.assign(new Error('Compte existant'), { code: 'user_already_exists' });
  }
  return { needsConfirmation: !data.session };
};

/** Connexion Google : le navigateur part chez Google puis revient sur `returnTo`. */
export const signInWithGoogle = async (returnTo = '/'): Promise<void> => {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}${returnTo}` },
  });
  if (error) throw error;
};

export const signOut = async (): Promise<void> => {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
};

/** Envoie le courriel de réinitialisation ; le lien ramène sur /reset-password. */
export const sendPasswordReset = async (email: string): Promise<void> => {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/reset-password`,
  });
  if (error) throw error;
};

export const changePassword = async (password: string): Promise<void> => {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
};
