import { convert } from 'html-to-text';
import { env, requireEnv } from '../env';
import type { RawMail } from './types';

// Gmail über die offizielle Gmail-API (nur Lesezugriff).
// Der Nutzer erlaubt den Zugriff über „Mit Google anmelden“; wir speichern das Refresh-Token verschlüsselt.

export const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';

export function redirectUri(): string {
  return `${env.appUrl}/api/auth/google/callback`;
}

export function authUrl(state: string, loginHint?: string): string {
  requireEnv('googleClientId', 'appUrl');
  const p = new URLSearchParams({
    client_id: env.googleClientId,
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: `openid email ${GMAIL_SCOPE}`,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });
  if (loginHint) p.set('login_hint', loginHint);
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  expires_in: number;
  scope?: string;
}

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  requireEnv('googleClientId', 'googleClientSecret');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.googleClientId, client_secret: env.googleClientSecret, ...params }),
  });
  if (!res.ok) throw new Error(`Google-Token-Fehler ${res.status}: ${await res.text()}`);
  return res.json() as Promise<TokenResponse>;
}

export async function exchangeCode(code: string): Promise<{ refreshToken: string; email: string; scope: string }> {
  const t = await tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: redirectUri() });
  if (!t.refresh_token) throw new Error('Google hat kein Refresh-Token geliefert');
  // id_token kommt direkt von Google über TLS – Payload lesen genügt hier
  const payload = t.id_token ? JSON.parse(Buffer.from(t.id_token.split('.')[1], 'base64url').toString('utf8')) : {};
  return { refreshToken: t.refresh_token, email: payload.email ?? '', scope: t.scope ?? '' };
}

export async function accessToken(refreshToken: string): Promise<string> {
  const t = await tokenRequest({ refresh_token: refreshToken, grant_type: 'refresh_token' });
  return t.access_token;
}

async function api<T>(token: string, path: string): Promise<T> {
  const res = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Gmail-API ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json() as Promise<T>;
}

export async function listMessageIds(token: string, q: string, pageToken?: string): Promise<{ ids: string[]; next?: string }> {
  const p = new URLSearchParams({ q, maxResults: '100' });
  if (pageToken) p.set('pageToken', pageToken);
  const r = await api<{ messages?: { id: string }[]; nextPageToken?: string }>(token, `messages?${p}`);
  return { ids: (r.messages ?? []).map((m) => m.id), next: r.nextPageToken };
}

interface Part {
  mimeType: string;
  body?: { data?: string };
  parts?: Part[];
  headers?: { name: string; value: string }[];
}

function collect(p: Part, out: { plain: string[]; html: string[] }) {
  const data = p.body?.data ? Buffer.from(p.body.data, 'base64url').toString('utf8') : '';
  if (p.mimeType === 'text/plain' && data) out.plain.push(data);
  if (p.mimeType === 'text/html' && data) out.html.push(data);
  p.parts?.forEach((c) => collect(c, out));
}

export function parseAddress(v: string): { name: string; address: string } {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(v);
  return m ? { name: m[1].trim(), address: m[2].trim().toLowerCase() } : { name: '', address: v.trim().toLowerCase() };
}

export function htmlToText(html: string): string {
  return convert(html, {
    wordwrap: false,
    selectors: [
      { selector: 'img', format: 'skip' },
      { selector: 'a', options: { ignoreHref: true } },
      { selector: 'style', format: 'skip' },
      { selector: 'script', format: 'skip' },
    ],
  });
}

export async function getMessage(token: string, id: string, accountId: string, accountEmail: string): Promise<RawMail> {
  const m = await api<{ id: string; threadId: string; internalDate: string; payload: Part }>(token, `messages/${id}?format=full`);
  const h = (n: string) => m.payload.headers?.find((x) => x.name.toLowerCase() === n)?.value ?? '';
  const from = parseAddress(h('from'));
  const bodies = { plain: [] as string[], html: [] as string[] };
  collect(m.payload, bodies);
  const text = bodies.plain.join('\n').trim() || htmlToText(bodies.html.join('\n'));
  return {
    id: m.id,
    accountId,
    from: from.address,
    fromName: from.name,
    subject: h('subject'),
    date: Number(m.internalDate),
    text,
    link: `https://mail.google.com/mail/?authuser=${encodeURIComponent(accountEmail)}#all/${m.threadId}`,
  };
}

/** Nur Kopfzeilen – für den Vorfilter, spart Datenvolumen. */
export async function getHeader(token: string, id: string): Promise<{ from: string; fromName: string; subject: string }> {
  const m = await api<{ payload: Part }>(token, `messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`);
  const h = (n: string) => m.payload.headers?.find((x) => x.name.toLowerCase() === n)?.value ?? '';
  const from = parseAddress(h('from'));
  return { from: from.address, fromName: from.name, subject: h('subject') };
}
