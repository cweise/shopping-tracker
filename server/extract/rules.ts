import type { EventKind, ExtractedEvent, ExtractedItem } from '../../src/shared/types';
import type { RawMail } from '../mail/types';

// Feste Regeln für häufige, gut strukturierte Absender. Wenn eine Regel greift,
// brauchen wir keine KI. Gibt null zurück, wenn keine Regel passt.

const GENERIC_NAMES = /^(no-?reply|noreply|info|service|kundenservice|customer ?service|shop|store|support|notifications?|news|order|orders|bestellung|versand)$/i;

/** Shopname aus Absender ableiten (Anzeigename, sonst Domain). */
export function shopFromSender(fromName: string, from: string): string {
  const name = fromName.replace(/["'®™]/g, '').replace(/\s*[|–-]\s.*$/, '').trim();
  if (name && !GENERIC_NAMES.test(name) && !/@/.test(name)) return name;
  const domain = from.split('@')[1] ?? '';
  const parts = domain.split('.').filter((p) => !['mail', 'email', 'e', 't', 'm', 'news', 'service', 'shop', 'notifications', 'crm', 'info'].includes(p));
  const base = parts.length >= 2 ? parts[parts.length - 2] : parts[0] ?? 'Unbekannt';
  return base.charAt(0).toUpperCase() + base.slice(1);
}

function parseNumber(s: string): number | null {
  // 28.89 / 28,89 / 1.234,56 / 1,234.56
  const t = s.replace(/[^\d.,]/g, '');
  if (!t) return null;
  const lastSep = Math.max(t.lastIndexOf(','), t.lastIndexOf('.'));
  if (lastSep === -1) return Number(t);
  const decimals = t.length - lastSep - 1;
  if (decimals === 2) {
    const int = t.slice(0, lastSep).replace(/[.,]/g, '');
    return Number(`${int}.${t.slice(lastSep + 1)}`);
  }
  return Number(t.replace(/[.,]/g, ''));
}

const AMAZON_SUBJECT: [RegExp, EventKind][] = [
  [/^bestellt:/i, 'order'],
  [/^versendet:/i, 'shipped'],
  [/^in zustellung:/i, 'out_for_delivery'],
  [/^(geliefert|zugestellt):/i, 'delivered'],
  [/^(storniert|stornierung)/i, 'cancelled'],
  [/(rückerstattung|erstattung)/i, 'refund'],
  [/rücksendung/i, 'return_requested'],
];

function amazonItemFromSubject(subject: string): ExtractedItem[] {
  const m = /[„"]([^“"]+)[“"]/.exec(subject);
  return m ? [{ name: m[1].replace(/\.\.\.$/, '').trim(), quantity: null, price: null }] : [];
}

function amazon(mail: RawMail): ExtractedEvent[] | null {
  if (!/(^|\.)amazon\.(de|com|co\.uk|fr|it|es|nl|at)$/i.test(mail.from.split('@')[1] ?? '')) return null;
  const rule = AMAZON_SUBJECT.find(([re]) => re.test(mail.subject.trim()));
  if (!rule) return null;
  const kind = rule[1];
  const base = (orderNumber: string | null, items: ExtractedItem[], total: number | null): ExtractedEvent => ({
    kind, shop: 'Amazon', orderNumber, items, total, currency: total != null ? 'EUR' : null,
    paymentMethod: null, carrier: null, trackingNumber: null, expectedDelivery: null, note: null,
  });

  // Eine Amazon-Mail kann mehrere Bestellungen enthalten – Blöcke an „Bestellnr.“ trennen.
  const blocks = mail.text.split(/Bestellnr\.?|Bestellnummer:?/i).slice(1);
  if (!blocks.length) return [base(null, amazonItemFromSubject(mail.subject), null)];
  const out: ExtractedEvent[] = [];
  for (const b of blocks) {
    const num = /(\d{3}-\d{7}-\d{7})/.exec(b)?.[1] ?? null;
    const items: ExtractedItem[] = [];
    const itemRe = /\*\s+(.+?)\n\s*Menge:\s*(\d+)\s*\n\s*([\d.,]+)\s*EUR/g;
    let m: RegExpExecArray | null;
    while ((m = itemRe.exec(b))) items.push({ name: m[1].trim(), quantity: Number(m[2]), price: parseNumber(m[3]) });
    const sum = /Summe\s*\n?\s*([\d.,]+)\s*EUR/i.exec(b);
    out.push(base(num, items.length ? items : amazonItemFromSubject(mail.subject), sum ? parseNumber(sum[1]) : null));
  }
  return out;
}

export const RULES: ((m: RawMail) => ExtractedEvent[] | null)[] = [amazon];

export function applyRules(mail: RawMail): ExtractedEvent[] | null {
  for (const r of RULES) {
    const res = r(mail);
    if (res) return res;
  }
  return null;
}

export const _test = { parseNumber };
