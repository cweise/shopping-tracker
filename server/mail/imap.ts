import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import type { MailProvider } from '../../src/shared/types';
import { htmlToText } from './gmail';
import type { MailHeader, RawMail } from './types';

// IMAP für web.de, GMX, T-Online, iCloud, Yahoo und andere Anbieter.

export const IMAP_HOSTS: Partial<Record<MailProvider, string>> = {
  webde: 'imap.web.de',
  gmx: 'imap.gmx.net',
  tonline: 'secureimap.t-online.de',
  icloud: 'imap.mail.me.com',
  yahoo: 'imap.mail.yahoo.com',
};

export function client(host: string, user: string, pass: string): ImapFlow {
  return new ImapFlow({ host, port: 993, secure: true, auth: { user, pass }, logger: false, socketTimeout: 30_000 });
}

/** Prüft die Zugangsdaten. Wirft einen verständlichen Fehler, wenn es nicht klappt. */
export async function testLogin(host: string, user: string, pass: string): Promise<void> {
  const c = client(host, user, pass);
  try {
    await c.connect();
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    if (/auth|login|credentials|password/i.test(msg)) {
      throw new Error('Anmeldung fehlgeschlagen. Ist IMAP beim Anbieter freigeschaltet und das Passwort (ggf. App-Passwort) richtig?');
    }
    throw new Error(`Verbindung zu ${host} fehlgeschlagen: ${msg}`);
  } finally {
    await c.logout().catch(() => undefined);
  }
}

const SKIP_SPECIAL = ['\\Trash', '\\Junk', '\\Drafts', '\\Sent'];
const SKIP_NAMES = /^(papierkorb|trash|gelöscht|spam|junk|unerwünscht|entwürfe|drafts|gesendet|sent|postausgang|outbox)$/i;
const PROMO_NAMES = /(werbung|promotion|newsletter|angebote)/i;

/** Ordner, die durchsucht werden sollen (Posteingang + Archiv + eigene Ordner). */
export async function foldersToScan(c: ImapFlow, includePromotions: boolean): Promise<string[]> {
  const list = await c.list();
  return list
    .filter((f) => !f.flags?.has('\\Noselect'))
    .filter((f) => !SKIP_SPECIAL.some((s) => f.specialUse === s))
    .filter((f) => !SKIP_NAMES.test(f.name))
    .filter((f) => includePromotions || !PROMO_NAMES.test(f.name))
    .map((f) => f.path);
}

/** Neue UIDs in einem Ordner seit Datum/letzter UID, plus Kopfdaten für den Vorfilter. */
export async function listHeaders(c: ImapFlow, folder: string, since: Date, afterUid: number, limit: number): Promise<{ uid: number; header: MailHeader }[]> {
  const lock = await c.getMailboxLock(folder, { readOnly: true });
  try {
    const found = await c.search({ since }, { uid: true });
    const uids = (Array.isArray(found) ? found : []).filter((u) => u > afterUid).sort((a, b) => a - b).slice(0, limit);
    if (!uids.length) return [];
    const out: { uid: number; header: MailHeader }[] = [];
    for await (const m of c.fetch(uids, { envelope: true, uid: true }, { uid: true })) {
      const f = m.envelope?.from?.[0];
      out.push({ uid: m.uid, header: { from: (f?.address ?? '').toLowerCase(), fromName: f?.name ?? '', subject: m.envelope?.subject ?? '' } });
    }
    return out.sort((a, b) => a.uid - b.uid);
  } finally {
    lock.release();
  }
}

export async function fetchMail(c: ImapFlow, folder: string, uid: number, accountId: string): Promise<RawMail | null> {
  const lock = await c.getMailboxLock(folder, { readOnly: true });
  try {
    const m = await c.fetchOne(String(uid), { source: true, uid: true, internalDate: true }, { uid: true });
    if (!m || !m.source) return null;
    const parsed = await simpleParser(m.source);
    const from = parsed.from?.value?.[0];
    const text = (parsed.text?.trim() || (parsed.html ? htmlToText(parsed.html) : '')).trim();
    const date = parsed.date?.getTime() ?? (m.internalDate ? new Date(m.internalDate).getTime() : Date.now());
    return {
      id: `${folder}:${uid}`,
      accountId,
      from: (from?.address ?? '').toLowerCase(),
      fromName: from?.name ?? '',
      subject: parsed.subject ?? '',
      date,
      text,
      link: null,
    };
  } finally {
    lock.release();
  }
}
