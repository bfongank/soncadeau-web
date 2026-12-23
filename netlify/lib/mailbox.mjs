// Relève de la boîte courriel dédiée aux virements Interac (IMAP).
// Variables : INTERAC_IMAP_HOST, INTERAC_IMAP_USER, INTERAC_IMAP_PASSWORD,
// INTERAC_IMAP_PORT (993), INTERAC_IMAP_MAILBOX (INBOX).
// La boîte doit recevoir les avis directement d'Interac (pas de redirection).
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { db } from './firebase.mjs';
import { processEmail } from './interac.mjs';

const MAX_PER_RUN = 25;
const TIME_BUDGET_MS = 20_000;

export const isMailboxConfigured = () =>
  Boolean(process.env.INTERAC_IMAP_HOST && process.env.INTERAC_IMAP_USER && process.env.INTERAC_IMAP_PASSWORD);

/** Lit les nouveaux courriels et les rapproche. Renvoie un résumé de la relève. */
export const syncMailbox = async () => {
  if (!isMailboxConfigured()) return { configured: false };

  const started = Date.now();
  const summary = { configured: true, read: 0, matched: 0, review: 0 };
  const state = (await db.get('interacState')) || {};
  const client = new ImapFlow({
    host: process.env.INTERAC_IMAP_HOST,
    port: Number(process.env.INTERAC_IMAP_PORT) || 993,
    secure: true,
    auth: { user: process.env.INTERAC_IMAP_USER, pass: process.env.INTERAC_IMAP_PASSWORD },
    logger: false,
  });

  try {
    await client.connect();
    const lock = await client.getMailboxLock(process.env.INTERAC_IMAP_MAILBOX || 'INBOX');
    try {
      const uidValidity = String(client.mailbox.uidValidity);
      let lastUid = state.uidValidity === uidValidity ? Number(state.lastUid) || 0 : 0;
      const found = lastUid
        ? await client.search({ uid: `${lastUid + 1}:*` }, { uid: true })
        : await client.search({ since: new Date(Date.now() - 3 * 86_400_000) }, { uid: true });
      const uids = (found || []).filter((uid) => uid > lastUid).sort((a, b) => a - b).slice(0, MAX_PER_RUN);

      for (const uid of uids) {
        if (Date.now() - started > TIME_BUDGET_MS) break;
        const message = await client.fetchOne(String(uid), { source: true }, { uid: true });
        if (message?.source) {
          const mail = await simpleParser(message.source);
          const sender = mail.from?.value?.[0];
          const status = await processEmail({
            messageId: mail.messageId,
            from: (sender?.address || '').toLowerCase(),
            fromName: sender?.name || '',
            subject: mail.subject || '',
            text: mail.text || '',
            date: (mail.date || new Date()).toISOString(),
            headerLines: mail.headerLines,
          });
          summary.read += 1;
          if (status === 'matched') summary.matched += 1;
          if (status === 'review') summary.review += 1;
        }
        lastUid = uid;
        await db.update({ 'interacState/uidValidity': uidValidity, 'interacState/lastUid': lastUid });
      }
    } finally {
      lock.release();
    }
    await client.logout();
    await db.update({ 'interacState/lastRunAt': new Date().toISOString(), 'interacState/lastError': null });
  } catch (error) {
    console.error('Relève Interac impossible :', error);
    client.close();
    // L'erreur est affichée dans l'administration : une boîte qu'on ne lit plus doit se voir.
    await db.update({
      'interacState/lastErrorAt': new Date().toISOString(),
      'interacState/lastError': String(error?.responseText || error?.message || error).slice(0, 300),
    });
    summary.error = true;
  }
  return summary;
};
