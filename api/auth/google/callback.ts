import type { VercelRequest, VercelResponse } from '@vercel/node';
import { saveAccount } from '../../../server/accounts';
import { verifyState } from '../../../server/crypto';
import { env } from '../../../server/env';
import { db } from '../../../server/firebase';
import { exchangeCode, GMAIL_SCOPE } from '../../../server/mail/gmail';

// GET /api/auth/google/callback – Google leitet nach „Zulassen“ hierher zurück.
export default async function callback(req: VercelRequest, res: VercelResponse) {
  const back = (path: string) => res.redirect(302, `${env.appUrl}${path}`);
  const q = req.query as Record<string, string>;
  if (q.error) return back(`/connect/gmail?error=${encodeURIComponent(q.error === 'access_denied' ? 'Zugriff wurde nicht erlaubt.' : q.error)}`);
  try {
    const { uid, returnTo } = verifyState<{ uid: string; returnTo: string | null }>(q.state ?? '');
    const { refreshToken, email, scope } = await exchangeCode(q.code ?? '');
    if (!scope.includes(GMAIL_SCOPE)) return back(`/connect/gmail?error=${encodeURIComponent('Bitte den Haken bei „E-Mails lesen“ setzen.')}`);
    const id = await saveAccount(db(), uid, { kind: 'gmail', provider: 'gmail', email, imapHost: null, secret: refreshToken });
    return back(`${returnTo || '/connect/scope'}?account=${id}`);
  } catch (e) {
    console.error(e);
    return back(`/connect/gmail?error=${encodeURIComponent('Verbindung fehlgeschlagen. Bitte noch einmal versuchen.')}`);
  }
}
