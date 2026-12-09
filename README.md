# Shopping Tracker

Erkennt Online-Bestellungen automatisch aus deinem E-Mail-Postfach und zeigt pro Bestellung den Verlauf: bestellt → versendet → zugestellt → Retoure → Erstattung.

**Stand: Schritt 1** – Einstieg, E-Mail verbinden (Gmail, web.de, GMX, T-Online, iCloud, Yahoo, IMAP), Bestellübersicht und Detail.
Schritt 2 (Bank & PayPal abgleichen) folgt.

## Aufbau

| Teil | Technik | Ordner |
|---|---|---|
| App (Web, iOS, Android) | Expo + Expo Router, TypeScript | `src/app` (Screens), `src/components`, `src/lib` |
| Gemeinsame Logik | Zusammenführen von Mails zu Bestellungen, Status, Hinweise | `src/shared` |
| Server | Vercel Functions (Node) | `api/` (Endpunkte), `server/` (Logik) |
| Login & Datenbank | Firebase Auth + Firestore | `firestore.rules` |
| Erkennung | feste Regeln (z. B. Amazon) + Claude Haiku für alle anderen Shops | `server/extract` |

So läuft ein Suchlauf:

1. **Vorfilter** (`server/extract/prefilter.ts`): Nur Mails, deren Betreff nach Bestellung/Versand/Retoure/Rechnung klingt. Werbung und Dienstleister-Rechnungen fliegen raus – kostenlos.
2. **Regeln** (`server/extract/rules.ts`): Bekannte Absender wie Amazon werden ohne KI ausgelesen.
3. **KI** (`server/extract/llm.ts`): Alles andere liest Claude Haiku aus (Shop, Bestellnummer, Artikel, Betrag, Art der Nachricht) – als festes JSON-Schema.
4. **Zusammenführen** (`src/shared/orders.ts`): Über Bestellnummer, sonst Shop + Artikel + Zeitraum. Daraus entstehen Status und „Noch offen“-Hinweise.
5. Der Lauf arbeitet in Paketen von ca. 45 Sekunden (`POST /api/sync`) und merkt sich, wo er war. Die App ruft so lange auf, bis alles durch ist.

### Daten in Firestore

```
users/{uid}/accounts/{accountId}              Postfach (ohne Passwort/Token), Suchfortschritt
users/{uid}/orders/{orderId}                  Bestellung
users/{uid}/orders/{orderId}/events/{id}      Eintrag im Verlauf (eine Mail)
users/{uid}/processed/{key}                   „Diese Mail wurde schon geprüft“
accountSecrets/{uid_accountId}                Google-Refresh-Token bzw. IMAP-Passwort – AES-256-GCM verschlüsselt, für die App nicht lesbar
```

Die App liest nur ihre eigenen Daten, schreiben darf ausschließlich der Server (siehe `firestore.rules`).

## Einrichtung

Einmalig, ca. 30–45 Minuten. Du brauchst Konten bei Firebase/Google Cloud, Vercel und Anthropic.

### 1. Firebase

1. In der [Firebase-Konsole](https://console.firebase.google.com) ein Projekt anlegen, z. B. `shopping-tracker`.
2. **Authentication** → Anmeldemethoden: **E-Mail/Passwort** und **Google** aktivieren.
3. **Firestore** anlegen (Region z. B. `europe-west3`, Produktionsmodus).
4. Firestore → **Regeln**: Inhalt von `firestore.rules` einfügen und veröffentlichen.
5. Firestore → **Indexe** → Einzelfeld: für die Sammlungsgruppe `accounts`, Feld `status` den Bereich „Sammlungsgruppe“ aktivieren (für den täglichen Abruf). Alternativ `firebase deploy --only firestore` mit der Firebase-CLI.
6. Projekteinstellungen → Allgemein → **Web-App hinzufügen**. Die Werte `apiKey`, `authDomain`, `projectId`, `appId` brauchst du gleich.
7. Projekteinstellungen → **Dienstkonten** → „Neuen privaten Schlüssel generieren“. Die JSON-Datei base64-kodieren:
   `base64 -i dienstkonto.json | tr -d '\n'` (macOS) bzw. `base64 -w0 dienstkonto.json` (Linux).

### 2. Google Cloud (Gmail-Zugriff)

Firebase legt automatisch ein Google-Cloud-Projekt gleichen Namens an – das verwenden.

1. [Google Cloud Console](https://console.cloud.google.com) → Projekt wählen → **APIs & Dienste → Bibliothek** → „Gmail API“ aktivieren.
2. **OAuth-Zustimmungsbildschirm**: Typ „Extern“, Status „Test“. Bei „Bereiche“ `…/auth/gmail.readonly` hinzufügen. Bei **Testnutzer** deine Gmail-Adresse(n) eintragen.
3. **Anmeldedaten → OAuth-Client-ID** → „Webanwendung“:
   - Autorisierte JavaScript-Quellen: `https://<dein-projekt>.vercel.app`
   - Autorisierte Weiterleitungs-URI: `https://<dein-projekt>.vercel.app/api/auth/google/callback`
4. Client-ID und Client-Secret notieren.

> Solange die App im Status „Test“ ist, zeigt Google beim Verbinden „App nicht überprüft“ (→ „Erweitert“ → „Weiter“) und nur eingetragene Testnutzer (max. 100) können sich verbinden. Für eine öffentliche App ist eine Prüfung durch Google inkl. jährlichem Sicherheitsgutachten nötig.

### 3. Anthropic

Unter [platform.claude.com](https://platform.claude.com) einen API-Schlüssel anlegen. Kosten grob: ca. 0,3 Cent pro ausgelesener Shop-Mail.

### 4. Vercel

1. Bei [vercel.com](https://vercel.com) → **Add New → Project** → dieses GitHub-Repository importieren. Build-Einstellungen kommen aus `vercel.json`.
2. **Environment Variables** eintragen (Vorlage: `.env.example`):

   | Name | Wert |
   |---|---|
   | `EXPO_PUBLIC_FIREBASE_API_KEY` / `_AUTH_DOMAIN` / `_PROJECT_ID` / `_APP_ID` | aus Firebase, Schritt 1.6 |
   | `APP_URL` | `https://<dein-projekt>.vercel.app` |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | aus Schritt 2.4 |
   | `FIREBASE_SERVICE_ACCOUNT_B64` | aus Schritt 1.7 |
   | `ENCRYPTION_KEY` | `openssl rand -base64 32` – **gut aufbewahren**, sonst sind gespeicherte Zugänge unlesbar |
   | `ANTHROPIC_API_KEY` | aus Schritt 3 |
   | `CRON_SECRET` | beliebige lange Zeichenkette |

3. Deployen. Danach in Firebase → Authentication → Einstellungen → **Autorisierte Domains** die Vercel-Adresse hinzufügen.

Der tägliche Abruf neuer Mails läuft über Vercel Cron (`vercel.json`, 6 Uhr UTC). Im kostenlosen Hobby-Tarif ist nur ein Lauf pro Tag möglich; zusätzlich holt die App beim Öffnen per „↻“ neue Mails.

## Lokal entwickeln

```bash
npm install
cp .env.example .env.local   # Werte eintragen
npx vercel dev               # App + API zusammen auf http://localhost:3000
```

Für den Google-Login lokal zusätzlich `http://localhost:3000` und `http://localhost:3000/api/auth/google/callback` im OAuth-Client eintragen und `APP_URL=http://localhost:3000` setzen.

Nur die Oberfläche: `npm run web`.

```bash
npm run typecheck   # App + Server
npm test            # Tests für Erkennung und Zusammenführung
```

## Handy-App

Der Code läuft auch als iOS-/Android-App (`npx expo start`, dann Expo Go). Dafür `EXPO_PUBLIC_API_URL` auf die Vercel-Adresse setzen. Noch offen für die Handy-Version: Google-Anmeldung in der App (aktuell nur im Browser) und dauerhafte Anmeldung über AsyncStorage.

## Datenschutz

- Gelesen werden nur Mails, die nach Bestellung/Versand/Retoure/Rechnung aussehen. Inhalte dieser Mails gehen zur Auswertung an die Claude-API (laut Anthropic standardmäßig nicht zum Training genutzt).
- Gmail-Zugriff ist nur lesend (`gmail.readonly`). Zugangsdaten liegen verschlüsselt und sind für die App selbst nicht lesbar.
- „Trennen“ in den Einstellungen löscht Zugangsdaten und Konto-Eintrag.
