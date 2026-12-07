import { db, HttpError, requireUser } from '../../server/firebase';
import { body, handler } from '../../server/http';

// POST /api/accounts/settings { accountId, rangeMonths, includePromotions }
export default handler(['POST'], async (req) => {
  const uid = await requireUser(req);
  const b = body<{ accountId: string; rangeMonths: number; includePromotions: boolean }>(req);
  if (![3, 6, 12, 24].includes(b.rangeMonths)) throw new HttpError(400, 'Ungültiger Zeitraum');
  const ref = db().collection('users').doc(uid).collection('accounts').doc(b.accountId);
  if (!(await ref.get()).exists) throw new HttpError(404, 'Konto nicht gefunden');
  await ref.update({ rangeMonths: b.rangeMonths, includePromotions: !!b.includePromotions });
  return { ok: true };
});
