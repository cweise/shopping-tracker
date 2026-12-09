import type { DocumentReference, Firestore } from 'firebase-admin/firestore';
import type { MailAccountDoc, SyncState } from '../src/shared/types';
import { decrypt } from './crypto';
import { extractWithLlm } from './extract/llm';
import { gmailQuery, isCandidate } from './extract/prefilter';
import { applyRules } from './extract/rules';
import { accessToken, getHeader, getMessage, listMessageIds } from './mail/gmail';
import { client as imapClient, fetchMail, foldersToScan, listHeaders } from './mail/imap';
import type { RawMail } from './mail/types';
import { processedKey, storeEvents } from './store';

// Ein Suchlauf läuft in Paketen: jeder Aufruf arbeitet höchstens `budgetMs`,
// merkt sich, wo er war, und der nächste Aufruf macht dort weiter.

const MONTH = 30 * 24 * 60 * 60 * 1000;

interface Cursor {
  gmailPageToken?: string | null;
  imapFolders?: string[] | null;
  imapFolderIndex?: number;
  imapLastUid?: Record<string, number>;
}

type AccountRecord = MailAccountDoc & { cursor?: Cursor; lockUntil?: number; runStartedAt?: number };

export interface SyncResult {
  done: boolean;
  sync: SyncState;
}

export function secretRef(db: Firestore, uid: string, accountId: string) {
  return db.collection('accountSecrets').doc(`${uid}_${accountId}`);
}

async function handleMail(db: Firestore, uid: string, mail: RawMail): Promise<number> {
  const events = applyRules(mail) ?? (await extractWithLlm(mail));
  if (!events.length) return 0;
  return storeEvents(db, uid, mail, events);
}

export async function runSync(db: Firestore, uid: string, accountId: string, budgetMs: number): Promise<SyncResult> {
  const started = Date.now();
  const deadline = started + budgetMs;
  const ref = db.collection('users').doc(uid).collection('accounts').doc(accountId) as DocumentReference<AccountRecord>;

  // einfache Sperre gegen parallele Läufe
  const locked = await db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const a = s.data();
    if (!a) throw new Error('Konto nicht gefunden');
    if (a.lockUntil && a.lockUntil > Date.now()) return a;
    tx.update(ref, { lockUntil: Date.now() + budgetMs + 15_000 });
    return null;
  });
  if (locked) return { done: locked.sync.phase === 'done', sync: locked.sync };

  const acc = (await ref.get()).data()!;
  const secret = decrypt((await secretRef(db, uid, accountId).get()).get('secret'));
  const sync: SyncState = acc.sync.phase === 'running'
    ? { ...acc.sync }
    : { phase: 'running', checked: 0, candidates: 0, ordersFound: 0, startedAt: started, finishedAt: null, error: null };
  const runStartedAt = acc.sync.phase === 'running' && acc.runStartedAt ? acc.runStartedAt : started;
  const cursor: Cursor = acc.sync.phase === 'running' ? { ...(acc.cursor ?? {}) } : { imapLastUid: acc.cursor?.imapLastUid ?? {} };
  const since = acc.lastSyncAt ? acc.lastSyncAt - 2 * 24 * 60 * 60 * 1000 : started - acc.rangeMonths * MONTH;
  const processed = db.collection('users').doc(uid).collection('processed');
  let finished = false;

  const seen = async (mailId: string) => (await processed.doc(processedKey(accountId, mailId)).get()).exists;
  const markSeen = (mailId: string) => processed.doc(processedKey(accountId, mailId)).set({ at: Date.now() });

  try {
    if (acc.kind === 'gmail') {
      const token = await accessToken(secret);
      const q = gmailQuery(since, acc.includePromotions);
      for (;;) {
        const page = await listMessageIds(token, q, cursor.gmailPageToken ?? undefined);
        let pageDone = true;
        for (const id of page.ids) {
          if (Date.now() > deadline) { pageDone = false; break; }
          if (await seen(id)) continue;
          sync.checked++;
          const header = await getHeader(token, id);
          if (isCandidate(header)) {
            sync.candidates++;
            const mail = await getMessage(token, id, accountId, acc.email);
            sync.ordersFound += await handleMail(db, uid, mail);
          }
          await markSeen(id);
        }
        if (!pageDone) break;
        if (!page.next) { finished = true; cursor.gmailPageToken = null; break; }
        cursor.gmailPageToken = page.next;
        if (Date.now() > deadline) break;
      }
    } else {
      const c = imapClient(acc.imapHost!, acc.email, secret);
      await c.connect();
      try {
        cursor.imapFolders ??= await foldersToScan(c, acc.includePromotions);
        cursor.imapFolderIndex ??= 0;
        cursor.imapLastUid ??= {};
        while (cursor.imapFolderIndex < cursor.imapFolders.length && Date.now() < deadline) {
          const folder = cursor.imapFolders[cursor.imapFolderIndex];
          const batch = await listHeaders(c, folder, new Date(since), cursor.imapLastUid[folder] ?? 0, 200);
          if (!batch.length) { cursor.imapFolderIndex++; continue; }
          for (const { uid: mailUid, header } of batch) {
            if (Date.now() > deadline) break;
            sync.checked++;
            if (isCandidate(header)) {
              sync.candidates++;
              const mail = await fetchMail(c, folder, mailUid, accountId);
              if (mail) sync.ordersFound += await handleMail(db, uid, mail);
            }
            cursor.imapLastUid[folder] = mailUid;
          }
        }
        if (cursor.imapFolderIndex >= cursor.imapFolders.length) {
          finished = true;
          cursor.imapFolders = null;
          cursor.imapFolderIndex = 0;
        }
      } finally {
        await c.logout().catch(() => undefined);
      }
    }
    if (finished) {
      sync.phase = 'done';
      sync.finishedAt = Date.now();
    }
    await ref.update({
      sync,
      cursor,
      runStartedAt: finished ? null : runStartedAt,
      lockUntil: 0,
      ...(finished ? { lastSyncAt: runStartedAt, status: 'connected' } : {}),
    } as Partial<AccountRecord>);
    return { done: finished, sync };
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    sync.phase = 'error';
    sync.error = msg.slice(0, 300);
    await ref.update({ sync, cursor, lockUntil: 0, status: 'error' } as Partial<AccountRecord>);
    return { done: true, sync };
  }
}
