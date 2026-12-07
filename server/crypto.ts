import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env, requireEnv } from './env';

// Geheimnisse (Google-Refresh-Token, IMAP-Passwort) werden nur verschlüsselt gespeichert.

function key(): Buffer {
  requireEnv('encryptionKey');
  const k = Buffer.from(env.encryptionKey, 'base64');
  if (k.length !== 32) throw new Error('ENCRYPTION_KEY muss 32 Byte (base64) lang sein');
  return k;
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString('base64')).join('.');
}

export function decrypt(blob: string): string {
  const [iv, tag, data] = blob.split('.').map((s) => Buffer.from(s, 'base64'));
  const d = createDecipheriv('aes-256-gcm', key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString('utf8');
}

/** Signierter, kurzlebiger „state“ für den Google-Login (verknüpft den Rückruf mit dem App-Nutzer). */
export function signState(payload: Record<string, unknown>, ttlMs = 10 * 60 * 1000): string {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + ttlMs })).toString('base64url');
  const sig = createHmac('sha256', key()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyState<T>(state: string): T {
  const [body, sig] = state.split('.');
  const expected = createHmac('sha256', key()).update(body ?? '').digest('base64url');
  if (!sig || sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) throw new Error('Ungültiger state');
  const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  if (data.exp < Date.now()) throw new Error('state abgelaufen');
  return data as T;
}

export function shortHash(s: string): string {
  return createHash('sha256').update(s).digest('hex').slice(0, 16);
}
