// Alle Server-Umgebungsvariablen an einer Stelle. Werte in Vercel unter
// Project → Settings → Environment Variables eintragen (siehe README).

function opt(name: string): string {
  return process.env[name] ?? '';
}

export const env = {
  /** öffentliche Adresse der App, z. B. https://shopping-tracker.vercel.app */
  appUrl: opt('APP_URL').replace(/\/$/, ''),
  googleClientId: opt('GOOGLE_CLIENT_ID'),
  googleClientSecret: opt('GOOGLE_CLIENT_SECRET'),
  /** Service-Account-JSON von Firebase, base64-kodiert */
  firebaseServiceAccount: opt('FIREBASE_SERVICE_ACCOUNT_B64'),
  /** 32 Byte, base64 – verschlüsselt Tokens und IMAP-Passwörter */
  encryptionKey: opt('ENCRYPTION_KEY'),
  anthropicKey: opt('ANTHROPIC_API_KEY'),
  /** Vercel setzt das für Cron-Aufrufe automatisch als Bearer-Token */
  cronSecret: opt('CRON_SECRET'),
};

export function requireEnv(...keys: (keyof typeof env)[]): void {
  const missing = keys.filter((k) => !env[k]);
  if (missing.length) throw new Error(`Fehlende Umgebungsvariablen: ${missing.join(', ')}`);
}
