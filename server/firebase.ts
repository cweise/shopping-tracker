import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import type { VercelRequest } from '@vercel/node';
import { env, requireEnv } from './env';

function app() {
  if (getApps().length) return getApps()[0];
  requireEnv('firebaseServiceAccount');
  const sa = JSON.parse(Buffer.from(env.firebaseServiceAccount, 'base64').toString('utf8'));
  return initializeApp({ credential: cert(sa) });
}

export const db = () => getFirestore(app());

/** Prüft das Firebase-ID-Token aus dem Authorization-Header und gibt die Nutzer-ID zurück. */
export async function requireUser(req: VercelRequest): Promise<string> {
  const h = req.headers.authorization ?? '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) throw new HttpError(401, 'Nicht angemeldet');
  try {
    const decoded = await getAuth(app()).verifyIdToken(token);
    return decoded.uid;
  } catch {
    throw new HttpError(401, 'Anmeldung abgelaufen');
  }
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
