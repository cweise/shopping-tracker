// Gemeinsame Typen für App (src/) und Server (server/, api/).
// Keine Imports aus React Native oder Node hier – nur reines TypeScript.

/** Was eine einzelne Mail über eine Bestellung aussagt. */
export type EventKind =
  | 'order' // Bestellbestätigung
  | 'preorder' // Vorbestellung bestätigt
  | 'payment' // Zahlung / Zahlungsbeleg (z. B. PayPal)
  | 'invoice' // Rechnung
  | 'shipped' // versendet
  | 'out_for_delivery' // in Zustellung
  | 'delivered' // zugestellt
  | 'delayed' // Verzögerung gemeldet
  | 'pickup_ready' // abholbereit
  | 'return_requested' // Retoure angemeldet / genehmigt
  | 'return_received' // Retoure beim Shop angekommen
  | 'refund' // Erstattung / Gutschrift
  | 'cancelled' // storniert
  | 'message'; // sonstige Nachricht vom Shop (Kundenservice etc.)

export const EVENT_KINDS: EventKind[] = [
  'order', 'preorder', 'payment', 'invoice', 'shipped', 'out_for_delivery', 'delivered', 'delayed',
  'pickup_ready', 'return_requested', 'return_received', 'refund', 'cancelled', 'message',
];

export interface ExtractedItem {
  name: string;
  quantity: number | null;
  price: number | null;
}

/** Ergebnis der Erkennung für eine Mail (eine Mail kann mehrere Bestellungen betreffen, z. B. Amazon). */
export interface ExtractedEvent {
  kind: EventKind;
  shop: string;
  orderNumber: string | null;
  items: ExtractedItem[];
  total: number | null;
  currency: string | null;
  paymentMethod: string | null;
  carrier: string | null;
  trackingNumber: string | null;
  expectedDelivery: string | null; // YYYY-MM-DD
  note: string | null; // kurzer Satz für den Verlauf
}

export type OrderStatus =
  | 'ordered'
  | 'preorder'
  | 'shipped'
  | 'delayed'
  | 'pickup_ready'
  | 'delivered'
  | 'return_requested'
  | 'returned'
  | 'refunded'
  | 'cancelled';

/** Was die App anzeigt: Status aus den Mails – oder „unklar“, wenn die Mails es nicht hergeben – plus Rückmeldungen des Nutzers */
export type DisplayStatus = OrderStatus | 'unclear' | 'missing';

/** So liegt eine Bestellung in Firestore: users/{uid}/orders/{orderId} */
export interface OrderDoc {
  shop: string;
  shopKey: string;
  /** Absender-Domains des Shops (z. B. ganzoo.de) – verbinden Mails mit unterschiedlichem Firmennamen */
  shopDomains?: string[];
  orderNumbers: string[];
  /** Sendungsnummern aus Versand-/Paketdienst-Mails – verknüpfen DHL & Co. mit der Bestellung */
  trackingNumbers?: string[];
  items: ExtractedItem[];
  total: number | null;
  currency: string | null;
  paymentMethod: string | null;
  status: OrderStatus;
  /** Zeitpunkte (ms) der wichtigsten Ereignisse, für „Noch offen“-Hinweise */
  orderedAt: number;
  shippedAt: number | null;
  deliveredAt: number | null;
  returnRequestedAt: number | null;
  returnReceivedAt: number | null;
  refundedAt: number | null;
  expectedDelivery: string | null;
  /** vom Nutzer bestätigt bzw. als fehlend gemeldet (ms) */
  userConfirmedDeliveredAt?: number | null;
  userReportedMissingAt?: number | null;
  /** true, wenn wir nur Folge-Mails (z. B. Versand) gefunden haben, aber keine Bestellmail */
  missingOrderMail: boolean;
  lastEventAt: number;
  eventCount: number;
  updatedAt: number;
}

/** users/{uid}/orders/{orderId}/events/{eventId} */
export interface OrderEventDoc {
  kind: EventKind;
  at: number;
  title: string;
  detail: string;
  sender: string;
  subject: string;
  accountId: string;
  messageId: string;
  link: string | null;
  total: number | null;
  currency: string | null;
  /** vollständiges Erkennungsergebnis (für spätere Neuzuordnung ohne KI) */
  extracted?: ExtractedEvent | null;
  shopDomain?: string | null;
}

export type MailProvider = 'gmail' | 'outlook' | 'webde' | 'gmx' | 'tonline' | 'icloud' | 'yahoo' | 'other';

export interface SyncState {
  phase: 'idle' | 'running' | 'done' | 'error';
  checked: number;
  candidates: number;
  ordersFound: number;
  startedAt: number | null;
  finishedAt: number | null;
  error: string | null;
}

/** users/{uid}/accounts/{accountId} – ohne geheime Felder (die liegen in accountSecrets) */
export interface MailAccountDoc {
  kind: 'gmail' | 'imap';
  provider: MailProvider;
  email: string;
  imapHost: string | null;
  rangeMonths: number;
  includePromotions: boolean;
  status: 'connected' | 'error';
  createdAt: number;
  lastSyncAt: number | null;
  sync: SyncState;
}
