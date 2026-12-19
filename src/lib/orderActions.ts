import { get, ref, update } from 'firebase/database';
import { database } from '../firebase/firebaseConfig';

/**
 * Applique une modification à une commande, dans la liste globale et dans la
 * copie rangée chez le client. Les anciennes commandes n'ont pas toujours le
 * même identifiant aux deux endroits : on ne modifie que les copies existantes.
 */
export const updateOrder = async (
  orderId: string,
  userId: string | undefined,
  changes: Record<string, unknown>,
  primary: 'global' | 'user' = 'global',
): Promise<void> => {
  const globalPath = `orders/${orderId}`;
  const userPath = userId ? `users/${userId}/orders/${orderId}` : null;
  const primaryPath = primary === 'user' && userPath ? userPath : globalPath;
  const secondaryPath = primaryPath === globalPath ? userPath : globalPath;

  const paths = [primaryPath];
  if (secondaryPath) {
    try {
      if ((await get(ref(database, secondaryPath))).exists()) paths.push(secondaryPath);
    } catch {
      /* copie illisible avec les droits actuels : on s'en tient à la principale */
    }
  }

  const updates: Record<string, unknown> = {};
  for (const path of paths) {
    for (const [field, value] of Object.entries(changes)) updates[`${path}/${field}`] = value;
  }
  await update(ref(database), updates);
};
