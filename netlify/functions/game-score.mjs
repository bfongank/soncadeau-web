// Enregistre le score d'une partie du jeu « La Tournée Son Cadeau ».
// Ouvert à tous : un client connecté est enregistré sous le nom de son profil,
// un visiteur sous le nom tiré au hasard par son navigateur.
import { handler, HttpError, readJson } from '../lib/http.mjs';
import { db, requireUser, rows } from '../lib/supabase.mjs';
import { COUNTRY_NAMES } from '../../shared/payment-rules.mjs';

const clean = (value, max) => String(value ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
const whole = (value) => (Number.isInteger(value) && value >= 0 ? value : null);

export default handler(async (request, context) => {
  const body = await readJson(request);
  const score = whole(body.score);
  const delivered = whole(body.delivered);
  const level = whole(body.level) ?? 1;
  // Une livraison rapporte au plus 100 points : au-delà, le score n'est pas celui du jeu
  if (score === null || delivered === null || score > delivered * 100 || delivered > 5000 || level < 1 || level > 4) {
    throw new HttpError(400, 'Score invalide.');
  }

  let userId = null;
  let name = '';
  let country = '';
  if (request.headers.get('authorization')) {
    const user = await requireUser(request);
    const profile = await rows(db().from('profiles').select('name, surname, country').eq('id', user.uid).maybeSingle(), 'lecture du profil');
    userId = user.uid;
    name = clean(`${profile?.name || ''} ${profile?.surname || ''}`, 60);
    country = COUNTRY_NAMES[profile?.country] || profile?.country || '';
  }
  if (!name) name = clean(body.playerName, 40) || 'Joueur mystère';

  // Localisation : celle que Netlify déduit de la connexion, sinon le pays connu du site
  const geo = context?.geo || {};
  const location = clean([geo.city, geo.country?.name].filter(Boolean).join(', ') || country || body.country, 80);

  await rows(
    db().from('game_scores').insert({ user_id: userId, player_name: name, location, score, delivered, level }),
    'enregistrement du score',
  );
  return { playerName: name, location, registered: Boolean(userId) };
});
