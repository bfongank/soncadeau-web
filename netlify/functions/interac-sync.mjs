// Relève de la boîte courriel des virements Interac.
//
// Netlify déclenche cette tâche toutes les deux minutes, mais la boîte n'est
// ouverte que si un client attend la reconnaissance de son virement :
//  - une commande Interac non payée dont le client a ouvert la page de paiement
//    depuis moins d'une heure (rouvrir la page, par « Payer maintenant », relance
//    cette heure) ;
//  - sinon, une relève de rattrapage par jour, pour les virements tardifs ou
//    reçus sans commande en attente.
// Le reste du temps la tâche s'arrête aussitôt, sans se connecter à la boîte.
import { isMailboxConfigured, syncMailbox } from '../lib/mailbox.mjs';
import { db, rows } from '../lib/supabase.mjs';

const WAIT_WINDOW_MS = 60 * 60_000;
const CATCH_UP_MS = 24 * 60 * 60_000;

/** Raison de relever la boîte maintenant, ou null s'il n'y a rien à attendre. */
export const syncReason = async (now = Date.now()) => {
  // `created_at` du paiement est remis à l'heure à chaque ouverture de la page de paiement
  const waiting = await rows(
    db()
      .from('payments')
      .select('order_id, order:orders(payment_status)')
      .eq('method', 'interac')
      .eq('interac_active', true)
      .eq('status', 'pending')
      .gte('created_at', new Date(now - WAIT_WINDOW_MS).toISOString()),
    'lecture des virements attendus',
  );
  if (waiting.some((row) => row.order && row.order.payment_status !== 'Payé')) return 'virement attendu';

  const state = (await rows(db().from('interac_state').select('last_run_at, last_error_at').eq('id', 1).maybeSingle(), 'état de la relève')) || {};
  const last = Math.max(Date.parse(state.last_run_at || '') || 0, Date.parse(state.last_error_at || '') || 0);
  return now - last >= CATCH_UP_MS ? 'rattrapage quotidien' : null;
};

export default async () => {
  if (!isMailboxConfigured()) return new Response('ok');
  const reason = await syncReason();
  if (!reason) return new Response('ok');
  const summary = await syncMailbox();
  console.log(`Relève Interac (${reason}) :`, JSON.stringify(summary));
  return new Response('ok');
};

export const config = { schedule: '*/2 * * * *' };
