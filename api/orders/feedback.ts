import { db, HttpError, requireUser } from '../../server/firebase';
import { body, handler } from '../../server/http';
import { userFeedback } from '../../server/store';

// POST /api/orders/feedback { orderId, action: 'delivered' | 'picked_up' | 'missing' | 'undo_missing' }
export default handler(['POST'], async (req) => {
  const uid = await requireUser(req);
  const { orderId, action } = body<{ orderId: string; action: 'delivered' | 'picked_up' | 'missing' | 'undo_missing' }>(req);
  if (!orderId || !['delivered', 'picked_up', 'missing', 'undo_missing'].includes(action)) throw new HttpError(400, 'Ungültige Anfrage');
  await userFeedback(db(), uid, orderId, action);
  return { ok: true };
});
