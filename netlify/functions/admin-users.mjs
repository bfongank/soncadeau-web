// Gestion des comptes, réservée aux administrateurs.
// Supprimer un compte efface son identifiant de connexion, son profil, son
// panier et sa liste de souhaits ; ses commandes sont conservées.
import { handler, HttpError, readJson } from '../lib/http.mjs';
import { db, requireAdmin } from '../lib/supabase.mjs';

export default handler(async (request) => {
  const admin = await requireAdmin(request);
  const { action, userId } = await readJson(request);
  if (action !== 'delete') throw new HttpError(400, 'Action inconnue.');
  if (typeof userId !== 'string' || !/^[0-9a-f-]{36}$/i.test(userId)) throw new HttpError(400, 'Compte invalide.');
  if (userId === admin.uid) throw new HttpError(409, 'Vous ne pouvez pas supprimer votre propre compte.');

  const { error } = await db().auth.admin.deleteUser(userId);
  if (error) {
    console.error('Suppression du compte refusée :', error);
    throw new HttpError(502, "Le compte n'a pas pu être supprimé.");
  }
  return { status: 'deleted' };
});
