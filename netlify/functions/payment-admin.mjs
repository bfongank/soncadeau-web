// Actions réservées aux administrateurs : relever la boîte Interac tout de
// suite, rattacher un virement à une commande, ou classer un courriel.
import { db, requireAdmin } from '../lib/firebase.mjs';
import { handler, HttpError, readJson } from '../lib/http.mjs';
import { syncMailbox } from '../lib/mailbox.mjs';
import { isPaid, markPaid } from '../lib/orders.mjs';

const loadEntry = async (inboxId) => {
  if (typeof inboxId !== 'string' || !/^[a-f0-9]{8,64}$/.test(inboxId)) throw new HttpError(400, 'Courriel invalide.');
  const entry = await db.get(`interacInbox/${inboxId}`);
  if (!entry || entry.status !== 'review') throw new HttpError(404, 'Ce courriel a déjà été traité.');
  return entry;
};

export default handler(async (request) => {
  const admin = await requireAdmin(request);
  const { action, inboxId, orderId } = await readJson(request);

  if (action === 'sync') return syncMailbox();

  if (action === 'dismiss') {
    await loadEntry(inboxId);
    await db.update({
      [`interacInbox/${inboxId}/status`]: 'dismissed',
      [`interacInbox/${inboxId}/handledBy`]: admin.email,
      [`interacInbox/${inboxId}/handledAt`]: new Date().toISOString(),
    });
    return { status: 'dismissed' };
  }

  if (action === 'resolve') {
    const entry = await loadEntry(inboxId);
    if (typeof orderId !== 'string' || !/^[\w-]{1,80}$/.test(orderId)) throw new HttpError(400, 'Commande invalide.');
    const order = await db.get(`orders/${orderId}`);
    if (!order) throw new HttpError(404, 'Commande introuvable.');
    if (isPaid(order)) throw new HttpError(409, 'Cette commande est déjà payée.');
    await markPaid(orderId, order, {
      method: 'interac',
      transaction: entry.interacRef || inboxId,
      amount: entry.amount ?? null,
      currency: 'CAD',
      note: `Virement Interac de ${entry.senderName || 'expéditeur inconnu'} — validé manuellement par ${admin.email}`,
    });
    const code = await db.get(`payments/${orderId}/interac/code`);
    await db.update({
      ...(typeof code === 'string' ? { [`interacPending/${code}`]: null } : {}),
      [`interacInbox/${inboxId}/status`]: 'matched',
      [`interacInbox/${inboxId}/match`]: 'validation manuelle',
      [`interacInbox/${inboxId}/orderId`]: orderId,
      [`interacInbox/${inboxId}/handledBy`]: admin.email,
      [`interacInbox/${inboxId}/handledAt`]: new Date().toISOString(),
    });
    return { status: 'matched' };
  }

  throw new HttpError(400, 'Action inconnue.');
});
