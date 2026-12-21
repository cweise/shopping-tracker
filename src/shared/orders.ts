import type { DisplayStatus, EventKind, ExtractedEvent, OrderDoc, OrderStatus } from './types';

const DAY = 24 * 60 * 60 * 1000;

/** Normalisierter Shop-Schlüssel, damit „Amazon.de“, „amazon“ und „Amazon EU“ zusammenfallen. */
/**
 * Normalisierter Shop-Schlüssel ohne Trennzeichen, damit „Edel-Optics“, „Edeloptics GmbH“
 * und „edel optics“ gleich sind, ebenso „Amazon.de“ und „Amazon EU S.a.r.l.“.
 */
export function shopKey(shop: string): string {
  const s = shop
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/\.(de|com|net|org|eu|at|ch|co\.uk|it|fr|nl)\b/g, ' ')
    .replace(/\b(gmbh|ag|kg|ohg|ug|se|ltd|inc|llc|s\.?a\.?r?\.?l\.?|co|eu|europe|deutschland|germany|online|shop|store|kundenservice|customer service|service|team)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return s.split(' ').filter(Boolean).slice(0, 3).join('') || 'unbekannt';
}

/** Absender-Domains, die nichts über den Shop aussagen (Versand, Zahlung, Shop-Plattformen, Webmailer). */
const NEUTRAL_DOMAINS = ['shopifyemail.com', 'paypal.de', 'paypal.com', 'dhl.de', 'dhl.com', 'ups.com', 'dpd.de', 'dpd.com', 'hermesworld.com', 'myhermes.de', 'gls-group.eu', 'gls-pakete.de', 'klarna.com', 'klarna.de', 'unzer.com', 'sendcloud.sc', 'parcellab.com', 'picqerapp.com', 'stripe.com', 'gmail.com', 'googlemail.com', 'web.de', 'gmx.de', 'gmx.net', 't-online.de', 'icloud.com', 'outlook.com', 'hotmail.com', 'sovendus.com'];

/** Kern-Domain des Absenders (z. B. „service@mail.ganzoo.de“ → „ganzoo.de“), null bei neutralen Absendern. */
export function shopDomain(fromAddress: string): string | null {
  const host = (fromAddress.split('@')[1] ?? '').toLowerCase();
  const parts = host.split('.').filter(Boolean);
  if (parts.length < 2) return null;
  const twoLevel = /^(co|com|org|net)\.[a-z]{2}$/.test(parts.slice(-2).join('.'));
  const base = parts.slice(twoLevel ? -3 : -2).join('.');
  return NEUTRAL_DOMAINS.includes(base) ? null : base;
}

/** Gehören Ereignis und Bestellung zum selben Shop? Gleiche Absender-Domain oder (fast) gleicher Name. */
export function sameShop(evShop: string, evDomain: string | null, order: { shopKey: string; shopDomains?: string[] }): boolean {
  if (evDomain && (order.shopDomains ?? []).includes(evDomain)) return true;
  const a = shopKey(evShop);
  const b = order.shopKey.replace(/-/g, ''); // ältere Schlüssel hatten Bindestriche
  if (a === b) return true;
  // „ganzoo“ ↔ „ganzooparacord“: einer ist der Anfang des anderen (mind. 5 Zeichen)
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= 5 && long.startsWith(short);
}

export function normalizeOrderNumber(n: string): string {
  return n.replace(/^#/, '').replace(/\s+/g, '').toUpperCase();
}

export function normalizeTracking(n: string): string {
  return n.replace(/[\s-]+/g, '').toUpperCase();
}

function tokens(s: string): Set<string> {
  return new Set(
    s.toLowerCase().replace(/[^a-z0-9äöüß]+/g, ' ').split(' ').filter((t) => t.length > 2),
  );
}

/** Wie ähnlich sind zwei Artikellisten (0..1)? Für Versandmails ohne Bestellnummer. */
export function itemSimilarity(a: { name: string }[], b: { name: string }[]): number {
  if (!a.length || !b.length) return 0;
  const ta = tokens(a.map((i) => i.name.replace(/\.\.\.$|…$/, '')).join(' '));
  const tb = tokens(b.map((i) => i.name).join(' '));
  if (!ta.size || !tb.size) return 0;
  let hit = 0;
  ta.forEach((t) => { if (tb.has(t)) hit++; });
  return hit / Math.min(ta.size, tb.size);
}

export interface MatchCandidate {
  id: string;
  order: Pick<OrderDoc, 'shopKey' | 'shopDomains' | 'orderNumbers' | 'trackingNumbers' | 'items' | 'orderedAt' | 'status' | 'lastEventAt' | 'total' | 'missingOrderMail'>;
}

const FOLLOW_UP: EventKind[] = ['shipped', 'out_for_delivery', 'delivered', 'delayed', 'pickup_ready', 'return_requested', 'return_received', 'refund', 'cancelled', 'invoice', 'payment', 'message'];

/**
 * Findet die Bestellung, zu der ein erkanntes Ereignis gehört.
 * 1. gleiche Bestellnummer → sicher
 * 2. Folge-Mail ohne Nummer: gleicher Shop, offene Bestellung der letzten 60 Tage,
 *    bevorzugt mit ähnlichen Artikeln oder gleichem Betrag
 * Gibt null zurück, wenn eine neue Bestellung angelegt werden soll.
 */
export function findMatch(ev: ExtractedEvent, at: number, candidates: MatchCandidate[], domain: string | null = null): string | null {
  // Sendungsnummer ist eindeutig – damit finden auch DHL-/Hermes-Mails ihre Bestellung, egal wie der Shop dort heißt
  if (ev.trackingNumber && ev.trackingNumber.length >= 8) {
    const t = normalizeTracking(ev.trackingNumber);
    const hit = candidates.find((c) => (c.order.trackingNumbers ?? []).some((x) => normalizeTracking(x) === t));
    if (hit) return hit.id;
  }
  if (ev.orderNumber) {
    const n = normalizeOrderNumber(ev.orderNumber);
    const hit = candidates.find((c) => c.order.orderNumbers.some((o) => normalizeOrderNumber(o) === n));
    if (hit) return hit.id;
  }
  if (ev.kind === 'order' || ev.kind === 'preorder') {
    // Mails kommen oft neueste zuerst: Versand oder Rechnung wurde schon als Bestellung „ohne Bestellmail“ angelegt.
    // Die Bestellmail gehört dann zu genau dieser Bestellung – wenn Shop, Zeitraum und Inhalt passen.
    const orphans = candidates
      .filter((c) => c.order.missingOrderMail && sameShop(ev.shop, domain, c.order))
      .filter((c) => c.order.orderedAt >= at - DAY && c.order.orderedAt - at <= 45 * DAY)
      .filter((c) => !ev.orderNumber || !c.order.orderNumbers.length || c.order.orderNumbers.some((o) => normalizeOrderNumber(o) === normalizeOrderNumber(ev.orderNumber!)))
      .map((c) => ({ id: c.id, score: itemSimilarity(ev.items, c.order.items) * 2 + (ev.total != null && c.order.total != null && Math.abs(ev.total - c.order.total) < 0.01 ? 1.5 : 0) }))
      .sort((a, b) => b.score - a.score);
    if (orphans.length === 1 || (orphans.length > 1 && orphans[0].score >= 0.8 && orphans[0].score > orphans[1].score)) return orphans[0].id;
    return null;
  }
  if (!FOLLOW_UP.includes(ev.kind)) return null;

  const window = ev.kind === 'refund' || ev.kind === 'return_received' ? 120 * DAY : 60 * DAY;
  const pool = candidates
    .filter((c) => sameShop(ev.shop, domain, c.order))
    .filter((c) => c.order.orderedAt <= at + DAY && at - c.order.orderedAt <= window)
    .filter((c) => !['cancelled', 'refunded'].includes(c.order.status))
    // anderer Betrag und andere Artikel → gehört nicht dazu (z. B. App-Abo-Rechnung neben Geräte-Bestellung)
    .filter((c) => !(ev.total != null && c.order.total != null && Math.abs(ev.total - c.order.total) > Math.max(1, c.order.total * 0.02)
      && itemSimilarity(ev.items, c.order.items) < 0.3 && ev.kind !== 'refund'));
  if (!pool.length) return null;

  const scored = pool.map((c) => {
    let score = 0;
    score += itemSimilarity(ev.items, c.order.items) * 2;
    if (ev.total != null && c.order.total != null && Math.abs(ev.total - c.order.total) < 0.01) score += 1.5;
    // Andere Nummer: bei Versand/Retoure ein Gegenargument; Rechnungen und Zahlungen haben oft eigene Nummern
    if (ev.orderNumber && c.order.orderNumbers.length && !['invoice', 'payment', 'message'].includes(ev.kind)) score -= 1;
    // jüngere Bestellungen leicht bevorzugen
    score += Math.max(0, 1 - (at - c.order.orderedAt) / window) * 0.3;
    return { id: c.id, score };
  }).sort((a, b) => b.score - a.score);

  const best = scored[0];
  if (pool.length === 1 && best.score > -0.5) return best.id;
  return best.score >= 0.8 ? best.id : null;
}

const RANK: Record<EventKind, number> = {
  order: 1, preorder: 1, payment: 0, invoice: 0, message: 0,
  shipped: 3, out_for_delivery: 4, delayed: 4, pickup_ready: 5, delivered: 6,
  return_requested: 7, return_received: 8, refund: 9, cancelled: 10,
};

/** Status aus der Menge der Ereignisse ableiten (das „fortgeschrittenste“ gewinnt). */
export function deriveStatus(kinds: { kind: EventKind; at: number }[]): OrderStatus {
  let best: { kind: EventKind; at: number } | null = null;
  for (const k of kinds) {
    if (!best || RANK[k.kind] > RANK[best.kind] || (RANK[k.kind] === RANK[best.kind] && k.at > best.at)) best = k;
  }
  // Verzögerung zählt nur, wenn danach nichts mehr kam
  const lastShipping = kinds.filter((k) => ['shipped', 'out_for_delivery', 'delayed'].includes(k.kind)).sort((a, b) => b.at - a.at)[0];
  switch (best?.kind) {
    case 'cancelled': return 'cancelled';
    case 'refund': return 'refunded';
    case 'return_received': return 'returned';
    case 'return_requested': return 'return_requested';
    case 'delivered': return 'delivered';
    case 'pickup_ready': return 'pickup_ready';
    case 'delayed':
    case 'out_for_delivery':
    case 'shipped': return lastShipping?.kind === 'delayed' ? 'delayed' : 'shipped';
    case 'preorder': return 'preorder';
    default: return kinds.some((k) => k.kind === 'preorder') ? 'preorder' : 'ordered';
  }
}

export const STATUS_LABEL: Record<DisplayStatus, string> = {
  ordered: 'Bestellt',
  preorder: 'Vorbestellt',
  shipped: 'Unterwegs',
  delayed: 'Verzögert',
  pickup_ready: 'Abholbereit',
  delivered: 'Angekommen',
  unclear: 'Unklar',
  missing: 'Lieferung fehlt',
  return_requested: 'Retoure angemeldet',
  returned: 'Retoure angekommen',
  refunded: 'Erstattet',
  cancelled: 'Storniert',
};

export const EVENT_TITLE: Record<EventKind, string> = {
  order: 'Bestellt',
  preorder: 'Vorbestellt',
  payment: 'Zahlung',
  invoice: 'Rechnung erhalten',
  shipped: 'Versendet',
  out_for_delivery: 'In Zustellung',
  delivered: 'Zugestellt',
  delayed: 'Verzögerung gemeldet',
  pickup_ready: 'Abholbereit',
  return_requested: 'Rücksendung angemeldet',
  return_received: 'Rücksendung angekommen',
  refund: 'Erstattung',
  cancelled: 'Storniert',
  message: 'Nachricht vom Shop',
};

/** Nach so vielen Tagen ohne neue Mail ist der Status nicht mehr eindeutig. */
export const UNCLEAR_AFTER_SHIPPED_DAYS = 6;
export const UNCLEAR_AFTER_ORDERED_DAYS = 10;

type HintFields = Pick<OrderDoc, 'status' | 'orderedAt' | 'shippedAt' | 'lastEventAt' | 'returnRequestedAt' | 'returnReceivedAt' | 'missingOrderMail' | 'expectedDelivery' | 'userReportedMissingAt'>;

/**
 * Status für die Anzeige – kein Raten: Er kommt nur aus den Mails. Kommt nach dem Versand
 * 6 Tage keine neue Mail (oder nach der Bestellung 10 Tage keine Versandmail), ist er „unklar“
 * und der Nutzer wird gefragt. „Fehlt noch“ vom Nutzer macht daraus „missing“.
 */
export function displayStatus(o: HintFields, now: number): DisplayStatus {
  const open = o.status === 'shipped' || o.status === 'delayed' || o.status === 'ordered';
  if (open && o.userReportedMissingAt) return 'missing';
  if (o.status === 'shipped' || o.status === 'delayed') {
    const ref = o.status === 'delayed' ? o.lastEventAt : (o.shippedAt ?? o.lastEventAt);
    const expected = o.expectedDelivery ? Date.parse(o.expectedDelivery) : NaN;
    const pastExpected = !Number.isNaN(expected) && now > expected + 2 * DAY;
    if (pastExpected || now - ref > UNCLEAR_AFTER_SHIPPED_DAYS * DAY) return 'unclear';
  }
  if (o.status === 'ordered' && now - o.orderedAt > UNCLEAR_AFTER_ORDERED_DAYS * DAY) return 'unclear';
  return o.status;
}

/** „Noch offen“-Hinweis für Detail und Liste; null = alles gut. */
export function openHint(o: HintFields, now: number): { text: string; attention: boolean } | null {
  const days = (t: number | null) => (t ? Math.floor((now - t) / DAY) : 0);
  switch (displayStatus(o, now)) {
    case 'missing':
      return { text: 'Du hast gemeldet, dass die Lieferung noch fehlt.', attention: true };
    case 'unclear':
      return { text: `Seit ${days(Math.max(o.lastEventAt, o.orderedAt))} Tagen keine neue Mail – ob die Lieferung angekommen ist, geht aus deinen Mails nicht hervor.`, attention: true };
    case 'ordered':
      return { text: 'Versand steht noch aus.', attention: false };
    case 'preorder':
      return { text: o.expectedDelivery ? `Vorbestellt – Lieferung ab ${formatIsoDate(o.expectedDelivery)}.` : 'Vorbestellt – Versand folgt.', attention: false };
    case 'shipped':
      return { text: o.expectedDelivery ? `Zustellung erwartet am ${formatIsoDate(o.expectedDelivery)}.` : 'Zustellung steht noch aus.', attention: false };
    case 'delayed':
      return { text: 'Der Versanddienst hat eine Verzögerung gemeldet.', attention: true };
    case 'pickup_ready':
      return { text: 'Liegt zur Abholung bereit.', attention: true };
    case 'return_requested':
      return days(o.returnRequestedAt) > 21
        ? { text: `Rücksendung vor ${days(o.returnRequestedAt)} Tagen angemeldet – noch keine Erstattung.`, attention: true }
        : { text: 'Rücksendung läuft – Erstattung steht aus.', attention: false };
    case 'returned':
      return days(o.returnReceivedAt) > 14
        ? { text: `Rücksendung seit ${days(o.returnReceivedAt)} Tagen beim Shop – keine Erstattungsmail.`, attention: true }
        : { text: 'Rücksendung ist angekommen – Erstattung steht aus.', attention: false };
    default:
      return o.missingOrderMail ? { text: 'Zu dieser Bestellung fehlt die Bestellbestätigung.', attention: false } : null;
  }
}

export function formatIsoDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}.${m[2]}.` : iso;
}

export function formatMoney(v: number | null, currency: string | null): string {
  if (v == null) return '–';
  const cur = (currency || 'EUR').toUpperCase();
  const num = v.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sym: Record<string, string> = { EUR: '€', GBP: '£', USD: '$', CHF: 'CHF' };
  return `${num} ${sym[cur] ?? cur}`;
}

/** Wendet ein Ereignis auf eine (neue oder bestehende) Bestellung an. Reine Funktion, gut testbar. */
export function applyEvent(prev: OrderDoc | null, ev: ExtractedEvent, at: number, allKinds: { kind: EventKind; at: number }[], domain: string | null = null): OrderDoc {
  const base: OrderDoc = prev ?? {
    shop: ev.shop,
    shopKey: shopKey(ev.shop),
    orderNumbers: [],
    trackingNumbers: [],
    items: [],
    total: null,
    currency: null,
    paymentMethod: null,
    status: 'ordered',
    orderedAt: at,
    shippedAt: null,
    deliveredAt: null,
    returnRequestedAt: null,
    returnReceivedAt: null,
    refundedAt: null,
    expectedDelivery: null,
    userConfirmedDeliveredAt: null,
    userReportedMissingAt: null,
    missingOrderMail: !(ev.kind === 'order' || ev.kind === 'preorder'),
    lastEventAt: at,
    eventCount: 0,
    updatedAt: at,
  };
  const o: OrderDoc = { ...base, orderNumbers: [...base.orderNumbers], trackingNumbers: [...(base.trackingNumbers ?? [])], shopDomains: [...(base.shopDomains ?? [])], items: [...base.items] };
  if (domain && !o.shopDomains!.includes(domain)) o.shopDomains!.push(domain);
  if (ev.trackingNumber && ev.trackingNumber.length >= 8) {
    const t = ev.trackingNumber.trim();
    if (!o.trackingNumbers!.some((x) => normalizeTracking(x) === normalizeTracking(t))) o.trackingNumbers!.push(t);
  }
  if (ev.orderNumber) {
    const n = ev.orderNumber.trim();
    if (!o.orderNumbers.some((x) => normalizeOrderNumber(x) === normalizeOrderNumber(n))) o.orderNumbers.push(n);
  }
  const isOrderMail = ev.kind === 'order' || ev.kind === 'preorder';
  if (isOrderMail) {
    o.missingOrderMail = false;
    o.orderedAt = Math.min(o.orderedAt, at);
    if (ev.items.length) o.items = ev.items;
    if (ev.total != null) { o.total = ev.total; o.currency = ev.currency; }
    if (ev.shop && ev.shop.length > 1) o.shop = ev.shop;
  } else {
    if (!o.items.length && ev.items.length) o.items = ev.items;
    if (o.total == null && ev.total != null && ev.kind !== 'refund') { o.total = ev.total; o.currency = ev.currency; }
    o.orderedAt = Math.min(o.orderedAt, at);
  }
  if (ev.paymentMethod && (!o.paymentMethod || isOrderMail)) o.paymentMethod = ev.paymentMethod;
  if (ev.expectedDelivery) o.expectedDelivery = ev.expectedDelivery;
  const first = (cur: number | null) => (cur == null ? at : Math.min(cur, at));
  if (['shipped', 'out_for_delivery'].includes(ev.kind)) o.shippedAt = first(o.shippedAt);
  if (ev.kind === 'delivered' || ev.kind === 'pickup_ready') o.deliveredAt = first(o.deliveredAt);
  if (ev.kind === 'return_requested') o.returnRequestedAt = first(o.returnRequestedAt);
  if (ev.kind === 'return_received') o.returnReceivedAt = first(o.returnReceivedAt);
  if (ev.kind === 'refund') o.refundedAt = first(o.refundedAt);
  o.status = deriveStatus(allKinds);
  o.lastEventAt = Math.max(o.lastEventAt, at);
  o.eventCount = allKinds.length;
  o.updatedAt = Date.now();
  return o;
}

/** Zahlart schlicht anzeigen: Kreditkarte, PayPal, Rechnung … – ohne Kartendetails. */
export function payLabel(method: string | null | undefined): string | null {
  if (!method) return null;
  const m = method.toLowerCase();
  if (/apple\s*pay/.test(m)) return 'Apple Pay';
  if (/google\s*pay/.test(m)) return 'Google Pay';
  if (/amazon\s*pay/.test(m)) return 'Amazon Pay';
  if (/paypal/.test(m)) return 'PayPal';
  if (/(gutschein|geschenkkarte|gift)/.test(m)) return 'Gutschein';
  if (/(girocard|ec-karte|\bec\b|maestro|v\s?pay)/.test(m)) return 'Girocard';
  if (/(visa|master|amex|american express|kredit|credit|karte|card)/.test(m)) return 'Kreditkarte';
  if (/(lastschrift|sepa|direct debit|bankeinzug)/.test(m)) return 'Lastschrift';
  if (/(rechnung|invoice|klarna|ratepay|billie)/.test(m)) return 'Rechnung';
  if (/(überweisung|ueberweisung|vorkasse|sofort|bank transfer|wero)/.test(m)) return 'Überweisung';
  if (/(\bbar\b|barzahlung|nachnahme|vor ort|cash)/.test(m)) return 'Vor Ort';
  return method.length > 18 ? method.slice(0, 18) + '…' : method;
}
