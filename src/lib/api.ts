import { Platform } from 'react-native';
import { auth } from './firebase';

// Im Browser liegt die API unter derselben Adresse wie die App.
// In der Handy-App muss EXPO_PUBLIC_API_URL auf die Vercel-Adresse zeigen.
const BASE = Platform.OS === 'web' ? '' : (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/$/, '');

export async function api<T>(path: string, body?: unknown): Promise<T> {
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch(`${BASE}/api/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body ?? {}),
  });
  const raw = await res.text();
  let data: unknown = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { /* keine JSON-Antwort, z. B. Absturz der Server-Funktion */ }
  if (!res.ok) {
    const msg = (data as { error?: string }).error ?? (raw.slice(0, 160) || `Fehler ${res.status}`);
    throw new Error(`${msg} (HTTP ${res.status})`);
  }
  return data as T;
}
