import { saveAccount } from '../../server/accounts';
import { db, HttpError, requireUser } from '../../server/firebase';
import { body, handler } from '../../server/http';
import { IMAP_HOSTS, testLogin } from '../../server/mail/imap';
import type { MailProvider } from '../../src/shared/types';

// POST /api/accounts/imap { provider, email, password, host? } – Zugang prüfen und speichern.
export default handler(['POST'], async (req) => {
  const uid = await requireUser(req);
  const b = body<{ provider: MailProvider; email: string; password: string; host?: string }>(req);
  const email = (b.email ?? '').trim();
  if (!email.includes('@') || !b.password) throw new HttpError(400, 'Bitte E-Mail-Adresse und Passwort eingeben.');
  const host = (b.host?.trim() || IMAP_HOSTS[b.provider]) ?? '';
  if (!host) throw new HttpError(400, 'Bitte den IMAP-Server angeben.');
  try {
    await testLogin(host, email, b.password);
  } catch (e) {
    throw new HttpError(400, (e as Error).message);
  }
  const id = await saveAccount(db(), uid, { kind: 'imap', provider: b.provider, email, imapHost: host, secret: b.password });
  return { accountId: id };
});
