import { db, requireUser } from '../../server/firebase';
import { body, handler } from '../../server/http';
import { secretRef } from '../../server/sync';

// POST /api/accounts/remove { accountId } – Verbindung trennen, Zugangsdaten löschen.
export default handler(['POST'], async (req) => {
  const uid = await requireUser(req);
  const { accountId } = body<{ accountId: string }>(req);
  const d = db();
  await secretRef(d, uid, accountId).delete();
  await d.collection('users').doc(uid).collection('accounts').doc(accountId).delete();
  return { ok: true };
});
