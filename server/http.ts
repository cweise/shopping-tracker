import type { VercelRequest, VercelResponse } from '@vercel/node';
import { HttpError } from './firebase';

type Handler = (req: VercelRequest, res: VercelResponse) => Promise<unknown>;

/** Einheitliche Fehlerbehandlung + CORS (für die Handy-App, die von einer anderen Adresse kommt). */
export function handler(methods: string[], fn: Handler) {
  return async (req: VercelRequest, res: VercelResponse) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', [...methods, 'OPTIONS'].join(', '));
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (!methods.includes(req.method ?? '')) return res.status(405).json({ error: 'Methode nicht erlaubt' });
    try {
      const out = await fn(req, res);
      if (!res.headersSent) res.status(200).json(out ?? { ok: true });
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      const message = e instanceof Error ? e.message : String(e);
      if (status >= 500) console.error(e);
      if (!res.headersSent) res.status(status).json({ error: message });
    }
  };
}

export function body<T>(req: VercelRequest): T {
  return (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body ?? {}) as T;
}
