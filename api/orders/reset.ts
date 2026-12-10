import { db, requireUser } from '../../server/firebase';
import { handler } from '../../server/http';
import { resetOrders } from '../../server/store';

// POST /api/orders/reset – Bestellungen löschen und Postfächer neu einlesen (Zugänge bleiben verbunden).
export const config = { maxDuration: 60 };

export default handler(['POST'], async (req) => {
  const uid = await requireUser(req);
  await resetOrders(db(), uid);
  return { ok: true };
});
