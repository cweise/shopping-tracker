import { db, requireUser } from '../server/firebase';
import { body, handler } from '../server/http';
import { runSync } from '../server/sync';

// POST /api/sync { accountId? } – arbeitet ein Paket ab. Die App ruft so lange erneut auf, bis done=true.
export const config = { maxDuration: 60 };

export default handler(['POST'], async (req) => {
  const uid = await requireUser(req);
  const { accountId } = body<{ accountId?: string }>(req);
  const d = db();
  const ids = accountId
    ? [accountId]
    : (await d.collection('users').doc(uid).collection('accounts').get()).docs.map((x) => x.id);
  const results: Record<string, unknown> = {};
  let done = true;
  const budget = Math.floor(45_000 / Math.max(1, ids.length));
  for (const id of ids) {
    const r = await runSync(d, uid, id, budget);
    results[id] = r.sync;
    done = done && r.done;
  }
  return { done, accounts: results };
});
