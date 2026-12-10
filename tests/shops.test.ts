import { describe, expect, it } from 'vitest';
import { applyEvent, findMatch, sameShop, shopDomain, shopKey, type MatchCandidate } from '../src/shared/orders';
import type { ExtractedEvent, OrderDoc } from '../src/shared/types';

// Testdaten mit erfundenen Shops (Muster der echten Fälle: Bindestrich im Namen, Firmenname ≠ Shopname)
const DAY = 86_400_000;
const T0 = Date.UTC(2026, 10, 1);
const ev = (p: Partial<ExtractedEvent>): ExtractedEvent => ({
  kind: 'order', shop: 'Testshop', orderNumber: null, items: [], total: null, currency: null, paymentMethod: null,
  carrier: null, trackingNumber: null, expectedDelivery: null, note: null, ...p,
});
const cand = (id: string, e: ExtractedEvent, at: number, domain: string | null = null): MatchCandidate =>
  ({ id, order: applyEvent(null, e, at, [{ kind: e.kind, at }], domain) as OrderDoc });

describe('Gleicher Shop trotz anderer Schreibweise', () => {
  it('Bindestrich und Rechtsform', () => {
    expect(shopKey('Sonnen-Optik')).toBe(shopKey('Sonnenoptik GmbH'));
  });
  it('Firmenname vs. Shopname', () => {
    expect(sameShop('Knotenwerk OHG', null, { shopKey: shopKey('Knotenwerk Paracord') })).toBe(true);
  });
  it('alte Schlüssel mit Bindestrich passen weiter', () => {
    expect(sameShop('Sonnenoptik GmbH', null, { shopKey: 'sonnen-optik' })).toBe(true);
  });
  it('kurze Namen werden nicht über Präfix verbunden', () => {
    expect(sameShop('Lego', null, { shopKey: shopKey('Legoland Tickets') })).toBe(false);
  });
  it('gleiche Absender-Domain verbindet unterschiedliche Namen', () => {
    expect(shopDomain('rechnung@mail.knotenwerk.de')).toBe('knotenwerk.de');
    expect(sameShop('KW Handels OHG', 'knotenwerk.de', { shopKey: 'irgendwas', shopDomains: ['knotenwerk.de'] })).toBe(true);
  });
  it('Versand-/Zahlungsdienste zählen nicht als Shop-Domain', () => {
    expect(shopDomain('noreply@dhl.de')).toBeNull();
    expect(shopDomain('service@paypal.de')).toBeNull();
    expect(shopDomain('shop@email.shopifyemail.com')).toBeNull();
    expect(shopDomain('orders@shop.co.uk')).toBe('shop.co.uk');
  });
});

describe('Zuordnung über Shopnamen hinweg', () => {
  it('Versandmail mit Namen ohne Bindestrich landet bei der Bestellung', () => {
    const order = cand('a', ev({ shop: 'Sonnen-Optik', orderNumber: '55120', total: 89 }), T0);
    expect(findMatch(ev({ kind: 'shipped', shop: 'Sonnenoptik GmbH', carrier: 'DHL' }), T0 + 2 * DAY, [order])).toBe('a');
  });
  it('Rechnung mit eigener Rechnungsnummer landet bei der Bestellung', () => {
    const order = cand('b', ev({ shop: 'Knotenwerk Paracord', orderNumber: '72001', total: 24.9, items: [{ name: 'Paracord Armband', quantity: 1, price: 24.9 }] }), T0);
    const inv = ev({ kind: 'invoice', shop: 'Knotenwerk OHG', orderNumber: 'AU-1400001', total: 24.9 });
    expect(findMatch(inv, T0 + DAY, [order])).toBe('b');
  });
  it('Abo-Rechnung wird nicht mit Geräte-Bestellung zusammengelegt', () => {
    const device = cand('c', ev({ shop: 'Apfel Store', orderNumber: 'W100', total: 149, items: [{ name: 'Kopfhörer', quantity: 1, price: 149 }] }), T0);
    const sub = ev({ kind: 'invoice', shop: 'Apfel', orderNumber: 'MX9', total: 4.99, items: [{ name: 'Zeitungs-Abo', quantity: 1, price: 4.99 }] });
    expect(findMatch(sub, T0 + 3 * DAY, [device])).toBeNull();
  });
  it('Bestellmail findet eine zuvor aus der Versandmail angelegte Bestellung', () => {
    const fromShipping = cand('d', ev({ kind: 'shipped', shop: 'Sonnenoptik', carrier: 'DHL', trackingNumber: '00340434000000000001' }), T0 + 2 * DAY);
    expect(fromShipping.order.missingOrderMail).toBe(true);
    expect(findMatch(ev({ kind: 'order', shop: 'Sonnen-Optik', orderNumber: '55120', total: 89 }), T0, [fromShipping])).toBe('d');
  });
  it('neue Bestellung beim selben Shop bleibt eigene Bestellung', () => {
    const first = cand('e', ev({ shop: 'Sonnen-Optik', orderNumber: '55120', total: 89 }), T0);
    expect(findMatch(ev({ shop: 'Sonnen-Optik', orderNumber: '55999', total: 40 }), T0 + 5 * DAY, [first])).toBeNull();
  });
});
