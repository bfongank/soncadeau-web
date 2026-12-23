// Actions réservées aux administrateurs : relever la boîte Interac tout de
// suite, rattacher un virement à une commande, ou classer un courriel.
import { handler, HttpError, readJson } from '../lib/http.mjs';
import { syncMailbox } from '../lib/mailbox.mjs';
import { isOrderId, isPaid, loadOrder, markPaid } from '../lib/orders.mjs';
import { db, requireAdmin, rows } from '../lib/supabase.mjs';

const loadEntry = async (inboxId) => {
  if (typeof inboxId !== 'string' || !/^[a-f0-9]{8,64}$/.test(inboxId)) throw new HttpError(400, 'Courriel invalide.');
  const entry = await rows(db().from('interac_inbox').select('*').eq('id', inboxId).maybeSingle(), 'lecture du courriel');
  if (!entry || entry.status !== 'review') throw new HttpError(404, 'Ce courriel a déjà été traité.');
  return entry;
};

const closeEntry = (inboxId, admin, fields) =>
  rows(
    db()
      .from('interac_inbox')
      .update({ ...fields, handled_by: admin.email, handled_at: new Date().toISOString() })
      .eq('id', inboxId)
      .eq('status', 'review'),
    'mise à jour du courriel',
  );

export default handler(async (request) => {
  const admin = await requireAdmin(request);
  const { action, inboxId, orderId } = await readJson(request);

  if (action === 'sync') return syncMailbox();

  if (action === 'dismiss') {
    await loadEntry(inboxId);
    await closeEntry(inboxId, admin, { status: 'dismissed' });
    return { status: 'dismissed' };
  }

  if (action === 'resolve') {
    const entry = await loadEntry(inboxId);
    if (!isOrderId(orderId)) throw new HttpError(400, 'Commande invalide.');
    const order = await loadOrder(orderId);
    if (!order) throw new HttpError(404, 'Commande introuvable.');
    if (isPaid(order)) throw new HttpError(409, 'Cette commande est déjà payée.');
    await markPaid(orderId, order, {
      method: 'interac',
      transaction: entry.interac_ref || inboxId,
      amount: entry.amount ?? null,
      currency: 'CAD',
      note: `Virement Interac de ${entry.sender_name || 'expéditeur inconnu'} — validé manuellement par ${admin.email}`,
    });
    await closeEntry(inboxId, admin, { status: 'matched', match: 'validation manuelle', order_id: orderId });
    return { status: 'matched' };
  }

  throw new HttpError(400, 'Action inconnue.');
});
