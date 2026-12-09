import type { MailHeader } from '../mail/types';

// Vorfilter: entscheidet anhand von Absender und Betreff, ob eine Mail überhaupt
// zu einem Einkauf gehören könnte. Alles, was hier rausfliegt, kostet nichts.

const ORDER_WORDS = [
  'bestellung', 'bestellt', 'bestellbestätigung', 'bestelleingang', 'auftrag', 'order', 'vorbestellung',
  'versand', 'versendet', 'verschickt', 'unterwegs', 'shipped', 'shipment', 'sendung', 'paket', 'lieferung',
  'zugestellt', 'geliefert', 'delivered', 'in zustellung', 'abholbereit', 'abholnummer', 'abholung',
  'rücksendung', 'rücksende', 'rückgabe', 'retoure', 'widerruf', 'return', 'erstattung', 'rückerstattung', 'gutschrift', 'refund',
  'rechnung', 'invoice', 'quittung', 'receipt', 'zahlung', 'payment', 'storniert', 'stornierung', 'cancel',
  'thank you for your purchase', 'vielen dank für deinen einkauf', 'vielen dank für ihren einkauf',
];

const NOISE_WORDS = [
  'newsletter', 'sale', '% rabatt', '%', 'gutscheincode', 'angebot', 'black friday', 'cyber monday',
  'neuheiten', 'entdecke', 'bewerte', 'bewertung', 'umfrage', 'webinar', 'wir vermissen dich',
];

const SHOP_SENDER_HINTS = [
  'amazon.', 'shopifyemail.com', 'paypal.', 'klarna.', 'dhl.', 'ups.com', 'dpd.', 'hermes', 'gls-', 'zalando.',
  'otto.de', 'ebay.', 'apple.com', 'lego.com', 'ikea.', 'mediamarkt.', 'saturn.', 'notebooksbilliger.',
  'decathlon.', 'unzer.com', 'picqerapp.com', 'sendcloud', 'parcellab',
];

// Absender, die zwar „Rechnung“ schreiben, aber keine Einkäufe sind
const NON_SHOP_HINTS = ['stripe.com', 'strato.de', 'df.eu', 'hetzner', 'ionos', 'telekom', 'vodafone', 'stadtwerke', 'finanzamt', 'elster'];

export function isCandidate(h: MailHeader): boolean {
  const subject = h.subject.toLowerCase();
  const from = h.from.toLowerCase();
  if (NON_SHOP_HINTS.some((s) => from.includes(s))) return false;
  const orderish = ORDER_WORDS.some((w) => subject.includes(w));
  const knownSender = SHOP_SENDER_HINTS.some((s) => from.includes(s));
  const noisy = NOISE_WORDS.some((w) => subject.includes(w));
  if (!orderish) return false;
  // Werbewörter schließen aus – außer bei bekannten Shop-/Versandabsendern mit eindeutigem Betreff
  return !noisy || (knownSender && /(bestellt|versendet|zugestellt|geliefert|rückerstattung|erstattung)/.test(subject));
}

/** Gmail-Suchanfrage, die grob denselben Filter abbildet (spart Abrufe). */
export function gmailQuery(afterMs: number, includePromotions: boolean): string {
  const after = Math.floor(afterMs / 1000);
  const words = [
    'bestellung', 'bestellt', 'auftrag', 'order', 'versand', 'versendet', 'unterwegs', 'sendung', 'lieferung',
    'zugestellt', 'geliefert', 'abholbereit', 'rücksendung', 'rücksende', 'rückgabe', 'retoure', 'widerruf', 'erstattung', 'rückerstattung',
    'gutschrift', 'rechnung', 'storniert', 'shipped', 'delivered', 'refund', 'invoice', 'receipt', 'einkauf', 'purchase',
  ];
  const q = `after:${after} (category:purchases OR subject:(${words.join(' OR ')}))`;
  return includePromotions ? q : `${q} -category:promotions -category:social`;
}
