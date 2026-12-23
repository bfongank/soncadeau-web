// Relève automatique de la boîte courriel des virements Interac.
// Tâche planifiée par Netlify (toutes les deux minutes).
import { syncMailbox } from '../lib/mailbox.mjs';

export default async () => {
  const summary = await syncMailbox();
  console.log('Relève Interac :', JSON.stringify(summary));
  return new Response('ok');
};

export const config = { schedule: '*/2 * * * *' };
