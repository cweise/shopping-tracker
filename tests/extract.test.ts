import { describe, expect, it } from 'vitest';
import { gmailQuery, isCandidate } from '../server/extract/prefilter';
import { _test, applyRules, shopFromSender } from '../server/extract/rules';
import type { RawMail } from '../server/mail/types';

const mail = (p: Partial<RawMail>): RawMail => ({
  id: '1', accountId: 'a', from: 'x@example.com', fromName: '', subject: '', date: Date.UTC(2026, 11, 5), text: '', link: null, ...p,
});

// Aufbau wie eine echte Amazon-Bestellmail (Testdaten)
const AMAZON_TWO_ORDERS = `Vielen Dank für deine Bestellung!
Bestellnr.
306-1111111-2222222

* Bluetooth-Maus, kabellos
  Menge: 1
  19.99 EUR

Summe
19.99 EUR

Bestellnr.
306-3333333-4444444

* USB-C-Hub mit 7 Anschlüssen
  Menge: 2
  17.45 EUR

Summe
34.90 EUR
`;

describe('Vorfilter', () => {
  it('lässt Bestell- und Versandmails durch', () => {
    expect(isCandidate({ from: 'bestellbestaetigung@amazon.de', fromName: 'Amazon.de', subject: 'Bestellt: „USB-C-Hub…“' })).toBe(true);
    expect(isCandidate({ from: 'info@shop.de', fromName: 'Shop', subject: 'Deine Bestellung ist unterwegs' })).toBe(true);
    expect(isCandidate({ from: 'customer@shop.com', fromName: 'Shop', subject: 'Ihre Rücksendeanfrage wurde genehmigt' })).toBe(true);
  });
  it('filtert Werbung und Dienstleister-Rechnungen', () => {
    expect(isCandidate({ from: 'news@shop.de', fromName: 'Shop', subject: 'Black Friday: 20 % auf alles' })).toBe(false);
    expect(isCandidate({ from: 'notifications@stripe.com', fromName: 'Stripe', subject: 'Neue Rechnung verfügbar' })).toBe(false);
    expect(isCandidate({ from: 'noreply@lego.com', fromName: 'LEGO', subject: 'Bewerte deine Bestellung' })).toBe(false);
  });
  it('baut eine Gmail-Suche mit Zeitraum', () => {
    const q = gmailQuery(Date.UTC(2026, 0, 1), false);
    expect(q).toContain('after:1767225600');
    expect(q).toContain('-category:promotions');
  });
});

describe('Regeln', () => {
  it('liest mehrere Amazon-Bestellungen aus einer Mail', () => {
    const r = applyRules(mail({ from: 'bestellbestaetigung@amazon.de', subject: 'Bestellt: „Bluetooth-Maus…“ und 1 mehr Artikel', text: AMAZON_TWO_ORDERS }))!;
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ kind: 'order', shop: 'Amazon', orderNumber: '306-1111111-2222222', total: 19.99 });
    expect(r[1].items[0]).toEqual({ name: 'USB-C-Hub mit 7 Anschlüssen', quantity: 2, price: 17.45 });
    expect(r[1].total).toBe(34.9);
  });
  it('erkennt Amazon-Versand ohne Bestellnummer am Betreff', () => {
    const r = applyRules(mail({ from: 'versandbestaetigung@amazon.de', subject: 'Versendet: „Bluetooth-Maus, kabellos...“', text: 'Dein Paket ist unterwegs.' }))!;
    expect(r[0]).toMatchObject({ kind: 'shipped', orderNumber: null });
    expect(r[0].items[0].name).toBe('Bluetooth-Maus, kabellos');
  });
  it('lässt andere Absender für die KI übrig', () => {
    expect(applyRules(mail({ from: 'store+123@t.shopifyemail.com', subject: 'Bestellung #41427 bestätigt' }))).toBeNull();
  });
  it('leitet den Shopnamen aus dem Absender ab', () => {
    expect(shopFromSender('Nordlicht Interior', 'store+1@t.shopifyemail.com')).toBe('Nordlicht Interior');
    expect(shopFromSender('noreply', 'noreply@mail.seilmanufaktur.de')).toBe('Seilmanufaktur');
    expect(shopFromSender('Stoov® | Heizkissen', 'noreply@stoov.com')).toBe('Stoov');
  });
  it('versteht deutsche und englische Zahlen', () => {
    expect(_test.parseNumber('1.234,56')).toBe(1234.56);
    expect(_test.parseNumber('28.89')).toBe(28.89);
    expect(_test.parseNumber('€109,95')).toBe(109.95);
  });
});
