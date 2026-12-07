import { describe, expect, it } from 'vitest';
import { applyEvent, deriveStatus, findMatch, openHint, shopKey, type MatchCandidate } from '../src/shared/orders';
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
