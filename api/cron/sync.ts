import type { VercelRequest, VercelResponse } from '@vercel/node';
import { env } from '../../server/env';
import { db } from '../../server/firebase';
import { runSync } from '../../server/sync';

// GET /api/cron/sync – von Vercel Cron aufgerufen, holt neue Mails für alle Konten.
export const config = { maxDuration: 60 };

export default async function cron(req: VercelRequest, res: VercelResponse) {
  if (!env.cronSecret || req.headers.authorization !== `Bearer ${env.cronSecret}`) return res.status(401).end();
  const d = db();
  const accounts = await d.collectionGroup('accounts').where('status', '==', 'connected').get();
  const deadline = Date.now() + 50_000;
  let ran = 0;
  for (const a of accounts.docs) {
    if (Date.now() > deadline) break;
    const uid = a.ref.parent.parent!.id;
    await runSync(d, uid, a.id, Math.min(15_000, deadline - Date.now()));
    ran++;
  }
  return res.status(200).json({ accounts: accounts.size, ran });
}
