import { describe, expect, it } from 'vitest';
import { applyEvent, deriveStatus, displayStatus, findMatch, openHint, shopKey, type MatchCandidate } from '../src/shared/orders';
import type { ExtractedEvent, OrderDoc } from '../src/shared/types';

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 10, 1);

const ev = (p: Partial<ExtractedEvent>): ExtractedEvent => ({
  kind: 'order', shop: 'Testshop', orderNumber: null, items: [], total: null, currency: null, paymentMethod: null,
  carrier: null, trackingNumber: null, expectedDelivery: null, note: null, ...p,
});

function build(events: [ExtractedEvent, number][]): OrderDoc {
  let o: OrderDoc | null = null;
  const kinds: { kind: ExtractedEvent['kind']; at: number }[] = [];
  for (const [e, at] of events) {
    kinds.push({ kind: e.kind, at });
    o = applyEvent(o, e, at, [...kinds]);
  }
  return o!;
}

describe('Shop-Schlüssel', () => {
  it('fasst Schreibweisen zusammen', () => {
    expect(shopKey('Amazon.de')).toBe(shopKey('Amazon EU S.a.r.l.'));
    expect(shopKey('Sonnenwerk Optik GmbH')).toBe(shopKey('sonnenwerk optik'));
  });
});

describe('Zuordnung', () => {
  const order = build([[ev({ shop: 'Schuhwerk Classic', orderNumber: '#SE-1', items: [{ name: 'Lederslipper braun', quantity: 1, price: 250 }], total: 250, currency: 'EUR' }), T0]]);
  const cands: MatchCandidate[] = [{ id: 'A', order }];

  it('findet Folge-Mail über die Bestellnummer', () => {
    expect(findMatch(ev({ kind: 'shipped', shop: 'Schuhwerk Classic', orderNumber: 'SE-1' }), T0 + DAY, cands)).toBe('A');
  });
  it('ordnet Retoure ohne Nummer der einzigen offenen Bestellung zu', () => {
    expect(findMatch(ev({ kind: 'return_requested', shop: 'Schuhwerk Classic GmbH' }), T0 + 7 * DAY, cands)).toBe('A');
  });
  it('legt bei neuer Bestellnummer eine neue Bestellung an', () => {
    expect(findMatch(ev({ kind: 'order', shop: 'Schuhwerk Classic', orderNumber: 'SE-2' }), T0 + 2 * DAY, cands)).toBeNull();
  });
  it('wählt bei zwei offenen Bestellungen die mit passenden Artikeln', () => {
    const other = build([[ev({ shop: 'Schuhwerk Classic', orderNumber: 'SE-3', items: [{ name: 'Wollsocken grau', quantity: 2, price: 9 }] }), T0 + DAY]]);
    const two = [...cands, { id: 'B', order: other }];
    expect(findMatch(ev({ kind: 'shipped', shop: 'Schuhwerk Classic', items: [{ name: 'Lederslipper braun', quantity: null, price: null }] }), T0 + 3 * DAY, two)).toBe('A');
  });
  it('ignoriert andere Shops', () => {
    expect(findMatch(ev({ kind: 'shipped', shop: 'Anderer Laden' }), T0 + DAY, cands)).toBeNull();
  });
});

describe('Status und Hinweise', () => {
  it('nimmt den fortgeschrittensten Schritt', () => {
    expect(deriveStatus([{ kind: 'order', at: 1 }, { kind: 'shipped', at: 2 }, { kind: 'delivered', at: 3 }])).toBe('delivered');
    expect(deriveStatus([{ kind: 'order', at: 1 }, { kind: 'shipped', at: 2 }, { kind: 'delayed', at: 3 }])).toBe('delayed');
    expect(deriveStatus([{ kind: 'order', at: 1 }, { kind: 'delayed', at: 2 }, { kind: 'out_for_delivery', at: 3 }])).toBe('shipped');
    expect(deriveStatus([{ kind: 'delivered', at: 1 }, { kind: 'return_received', at: 5 }])).toBe('returned');
  });
  it('meldet fehlende Erstattung nach angekommener Retoure', () => {
    const o = build([
      [ev({ orderNumber: 'X', total: 115.95, currency: 'EUR' }), T0],
      [ev({ kind: 'shipped', orderNumber: 'X' }), T0 + 2 * DAY],
      [ev({ kind: 'return_received', orderNumber: 'X' }), T0 + 15 * DAY],
    ]);
    expect(o.status).toBe('returned');
    expect(openHint(o, T0 + 45 * DAY)).toEqual({ text: 'Rücksendung seit 30 Tagen beim Shop – keine Erstattungsmail.', attention: true });
    expect(o.total).toBe(115.95);
  });
  it('merkt sich, wenn die Bestellmail fehlt', () => {
    const o = build([[ev({ kind: 'shipped', shop: 'Amazon', items: [{ name: 'Druckerpatronen', quantity: null, price: null }] }), T0]]);
    expect(o.missingOrderMail).toBe(true);
    expect(o.status).toBe('shipped');
  });
});

describe('Lieferung ohne Zustellmail – kein Raten', () => {
  const shipped = build([
    [ev({ shop: 'LEGO', orderNumber: 'T1', total: 119.99, currency: 'EUR' }), T0],
    [ev({ kind: 'shipped', shop: 'LEGO', orderNumber: 'T1', trackingNumber: '00340434512296940248', carrier: 'DHL' }), T0 + DAY],
  ]);
  it('ist kurz nach Versand „unterwegs“ ohne Warnung', () => {
    expect(displayStatus(shipped, T0 + 3 * DAY)).toBe('shipped');
    expect(openHint(shipped, T0 + 3 * DAY)?.attention).toBe(false);
  });
  it('rät nicht: nach 6 Tagen ohne neue Mail ist der Status „unklar“', () => {
    expect(displayStatus(shipped, T0 + 10 * DAY)).toBe('unclear');
    expect(openHint(shipped, T0 + 10 * DAY)).toEqual({ text: 'Seit 9 Tagen keine neue Mail – ob die Lieferung angekommen ist, geht aus deinen Mails nicht hervor.', attention: true });
  });
  it('ist auch ohne Versandmail nach 10 Tagen „unklar“', () => {
    const ordered = build([[ev({ shop: 'Sneakerei', orderNumber: 'S1' }), T0]]);
    expect(displayStatus(ordered, T0 + 5 * DAY)).toBe('ordered');
    expect(displayStatus(ordered, T0 + 11 * DAY)).toBe('unclear');
  });
  it('wird zum Problem, wenn der Nutzer „Fehlt noch“ meldet', () => {
    const o = { ...shipped, userReportedMissingAt: T0 + 9 * DAY };
    expect(displayStatus(o, T0 + 10 * DAY)).toBe('missing');
    expect(openHint(o, T0 + 10 * DAY)?.attention).toBe(true);
  });
  it('ordnet eine DHL-Mail über die Sendungsnummer zu, auch mit anderem Shopnamen', () => {
    expect(shipped.trackingNumbers).toEqual(['00340434512296940248']);
    const dhl = ev({ kind: 'delivered', shop: 'LEGO System A/S', trackingNumber: '0034 0434 5122 9694 0248' });
    expect(findMatch(dhl, T0 + 3 * DAY, [{ id: 'L', order: shipped }])).toBe('L');
  });
});

describe('Abholung', () => {
  it('Bestätigung „Abgeholt“ macht aus Abholbereit Angekommen', () => {
    const kinds = [{ kind: 'order' as const, at: T0 }, { kind: 'pickup_ready' as const, at: T0 + DAY }, { kind: 'delivered' as const, at: T0 + 2 * DAY }];
    expect(deriveStatus(kinds)).toBe('delivered');
  });
});

describe('Zahlart', () => {
  it('zeigt die Zahlart schlicht ohne Kartendetails', async () => {
    const { payLabel } = await import('../src/shared/orders');
    expect(payLabel('Visa endet auf 1234')).toBe('Kreditkarte');
    expect(payLabel('Mastercard')).toBe('Kreditkarte');
    expect(payLabel('Barclaycard')).toBe('Kreditkarte');
    expect(payLabel('PayPal (Später bezahlen)')).toBe('PayPal');
    expect(payLabel('Apple Pay')).toBe('Apple Pay');
    expect(payLabel('Kauf auf Rechnung (Klarna)')).toBe('Rechnung');
    expect(payLabel('SEPA-Lastschrift')).toBe('Lastschrift');
    expect(payLabel('Vorkasse')).toBe('Überweisung');
    expect(payLabel(null)).toBeNull();
  });
});
