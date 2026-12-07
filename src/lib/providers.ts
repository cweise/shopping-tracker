import type { MailProvider } from '@/shared/types';

export interface ProviderInfo {
  id: MailProvider;
  name: string;
  letter: string;
  color: string;
  textColor?: string;
  /** 'oauth' = „Mit … anmelden“, 'imap' = E-Mail + Passwort, 'soon' = noch nicht verfügbar */
  method: 'oauth' | 'imap' | 'soon';
  prep: string[];
}

export const PROVIDERS: ProviderInfo[] = [
  { id: 'gmail', name: 'Gmail', letter: 'G', color: '#EA4335', method: 'oauth', prep: [] },
  { id: 'outlook', name: 'Outlook', letter: 'O', color: '#0F6CBD', method: 'soon', prep: [] },
  { id: 'webde', name: 'web.de', letter: 'W', color: '#FFD800', textColor: '#14161A', method: 'imap', prep: [
    'Bei web.de einloggen und oben rechts über dein Profil die „Einstellungen“ öffnen',
    'Links „POP3/IMAP Abruf“ wählen',
    'Haken bei „POP3 und IMAP Zugriff erlauben“ setzen',
    'Speichern – fertig',
  ] },
  { id: 'gmx', name: 'GMX', letter: 'G', color: '#1C449B', method: 'imap', prep: [
    'Bei GMX einloggen → „Einstellungen“',
    'Links „POP3/IMAP Abruf“ wählen',
    'Haken bei „POP3 und IMAP Zugriff erlauben“ setzen',
    'Speichern – fertig',
  ] },
  { id: 'tonline', name: 'T-Online', letter: 'T', color: '#E20074', method: 'imap', prep: [
    'Im Telekom-Kundencenter einloggen',
    'Ein „E-Mail-Passwort“ für externe Programme anlegen',
    'Dieses Passwort im nächsten Schritt verwenden',
  ] },
  { id: 'icloud', name: 'iCloud', letter: 'i', color: '#3D3D3F', method: 'imap', prep: [
    'account.apple.com öffnen und anmelden',
    '„App-spezifische Passwörter“ wählen',
    'Neues Passwort für „Shopping Tracker“ erzeugen',
    'Dieses Passwort im nächsten Schritt verwenden',
  ] },
  { id: 'yahoo', name: 'Yahoo', letter: 'Y', color: '#6001D2', method: 'imap', prep: [
    'Yahoo-Kontosicherheit öffnen',
    '„App-Passwort generieren“',
    'Dieses Passwort im nächsten Schritt verwenden',
  ] },
  { id: 'other', name: 'Anderer Anbieter', letter: '@', color: '#6A6F77', method: 'imap', prep: [
    'Prüfe bei deinem Anbieter, ob IMAP-Zugriff erlaubt ist',
    'Lege ggf. ein App-Passwort an',
    'Den IMAP-Server findest du in der Hilfe deines Anbieters (meist imap.<anbieter>.de)',
  ] },
];

export const providerById = (id: string | undefined) => PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[PROVIDERS.length - 1];
