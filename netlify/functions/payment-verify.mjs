// Vérifie auprès du prestataire que la commande a bien été payée.
// Seul le serveur peut passer une commande à « Payé ».
import { requireUser } from '../lib/firebase.mjs';
import { handler, readJson } from '../lib/http.mjs';
import { loadOwnOrder } from '../lib/orders.mjs';
import { settleOrder } from '../lib/settle.mjs';

export default handler(async (request) => {
  const user = await requireUser(request);
  const { orderId, paypalOrderId } = await readJson(request);
  const order = await loadOwnOrder(orderId, user.uid);
  return settleOrder(orderId, order, { paypalOrderId: typeof paypalOrderId === 'string' ? paypalOrderId : undefined });
});
