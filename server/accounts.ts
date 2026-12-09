import type { Firestore } from 'firebase-admin/firestore';
import type { MailAccountDoc, MailProvider } from '../src/shared/types';
import { encrypt, shortHash } from './crypto';
import { secretRef } from './sync';

/** Legt ein Mailkonto an oder aktualisiert es (inkl. verschlüsseltem Geheimnis). */
export async function saveAccount(
  db: Firestore,
  uid: string,
  a: { kind: 'gmail' | 'imap'; provider: MailProvider; email: string; imapHost: string | null; secret: string },
): Promise<string> {
  const id = `${a.kind}_${shortHash(a.email.toLowerCase())}`;
  const ref = db.collection('users').doc(uid).collection('accounts').doc(id);
  const existing = await ref.get();
  const doc: MailAccountDoc = {
    kind: a.kind,
    provider: a.provider,
    email: a.email.toLowerCase(),
    imapHost: a.imapHost,
    rangeMonths: existing.get('rangeMonths') ?? 12,
    includePromotions: existing.get('includePromotions') ?? false,
    status: 'connected',
    createdAt: existing.get('createdAt') ?? Date.now(),
    lastSyncAt: existing.get('lastSyncAt') ?? null,
    sync: existing.get('sync') ?? { phase: 'idle', checked: 0, candidates: 0, ordersFound: 0, startedAt: null, finishedAt: null, error: null },
  };
  await ref.set(doc, { merge: true });
  await secretRef(db, uid, id).set({ secret: encrypt(a.secret), updatedAt: Date.now() });
  await db.collection('users').doc(uid).set({ updatedAt: Date.now() }, { merge: true });
  return id;
}
