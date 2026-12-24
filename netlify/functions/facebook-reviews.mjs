// Importe les avis (recommandations) de la page Facebook dans la table `reviews`.
// Réservé aux administrateurs ; lancé depuis Administration > Avis.
//
// Variables : FACEBOOK_PAGE_ID et FACEBOOK_PAGE_TOKEN (jeton d'accès de la PAGE,
// avec la permission pages_read_user_content). FACEBOOK_GRAPH_VERSION est
// facultative. Facebook restreint cet accès selon les versions de son API : si
// l'import est refusé, les avis se saisissent à la main dans l'administration.
import { createHash } from 'node:crypto';
import { handler, HttpError, requireEnv } from '../lib/http.mjs';
import { db, requireAdmin, rows } from '../lib/supabase.mjs';

const GRAPH = process.env.FACEBOOK_GRAPH_BASE || 'https://graph.facebook.com';

export default handler(async (request) => {
  await requireAdmin(request);
  const pageId = requireEnv('FACEBOOK_PAGE_ID');
  const token = requireEnv('FACEBOOK_PAGE_TOKEN');
  const version = process.env.FACEBOOK_GRAPH_VERSION || 'v21.0';

  const url = new URL(`${GRAPH}/${version}/${encodeURIComponent(pageId)}/ratings`);
  url.searchParams.set('fields', 'reviewer{id,name,picture.width(240).height(240)},review_text,recommendation_type,created_time,open_graph_story');
  url.searchParams.set('limit', '100');
  url.searchParams.set('access_token', token);

  // Facebook renvoie les avis par pages : on les suit toutes (dans la limite de 10)
  const entries = [];
  let next = url;
  for (let page = 0; next && page < 10; page += 1) {
    let payload;
    try {
      const response = await fetch(next);
      payload = await response.json();
    } catch {
      throw new HttpError(502, 'Facebook est injoignable pour le moment.');
    }
    if (payload?.error) {
      console.error('Import des avis Facebook refusé :', payload.error);
      throw new HttpError(
        502,
        `Facebook a refusé l'import (${payload.error.message || 'erreur inconnue'}). Vérifiez le jeton de la page, ou saisissez les avis à la main.`,
      );
    }
    entries.push(...(payload?.data || []));
    next = payload?.paging?.next || null;
  }
  const payload = { data: entries };

  // Décompte pour expliquer, dans l'administration, pourquoi un avis n'est pas repris
  const stats = {
    found: entries.length,
    withText: entries.filter((entry) => entry.review_text).length,
    withName: entries.filter((entry) => entry.reviewer?.name).length,
    negative: entries.filter((entry) => entry.recommendation_type === 'negative').length,
  };

  // Les avis positifs accompagnés d'un texte sont repris. Facebook ne communique
  // en général pas l'auteur : l'avis arrive alors en brouillon (non publié), à
  // compléter avec le nom et la photo dans l'administration.
  const reviews = (payload?.data || [])
    .filter((entry) => entry.review_text && entry.recommendation_type !== 'negative')
    .map((entry) => {
      const name = entry.reviewer?.name ? String(entry.reviewer.name).slice(0, 120) : '';
      const comment = String(entry.review_text).trim().slice(0, 1200);
      const key = entry.open_graph_story?.id || `${entry.created_time}-${createHash('sha1').update(comment).digest('hex').slice(0, 12)}`;
      return {
        name,
        comment,
        photo_url: entry.reviewer?.picture?.data?.is_silhouette ? '' : entry.reviewer?.picture?.data?.url || '',
        source: 'facebook',
        external_id: `fb-${key}`,
        published: Boolean(name),
        reviewed_at: entry.created_time || null,
      };
    });

  if (reviews.length) {
    // Un avis déjà importé garde ses réglages (publié ou non, photo remplacée)
    await rows(
      db().from('reviews').upsert(reviews, { onConflict: 'external_id', ignoreDuplicates: true }),
      'enregistrement des avis',
    );
  }
  return { ...stats, imported: reviews.length, drafts: reviews.filter((review) => !review.name).length };
});
