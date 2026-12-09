import Anthropic from '@anthropic-ai/sdk';
import { EVENT_KINDS, type ExtractedEvent } from '../../src/shared/types';
import type { RawMail } from '../mail/types';
import { env } from '../env';
import { shopFromSender } from './rules';

// KI-Erkennung für alle Mails, die keine feste Regel abdeckt.
// Modell: Claude Haiku – klein, schnell, günstig. Antwort als festes JSON-Schema.

const MODEL = 'claude-haiku-5-5';
const MAX_CHARS = 6000;

const nullable = (type: string) => ({ type: [type, 'null'] });

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['relevant', 'events'],
  properties: {
    relevant: { type: 'boolean', description: 'true nur, wenn die Mail zu einem konkreten Einkauf/einer Bestellung gehört' },
    events: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'shop', 'orderNumber', 'items', 'total', 'currency', 'paymentMethod', 'carrier', 'trackingNumber', 'expectedDelivery', 'note'],
        properties: {
          kind: { type: 'string', enum: EVENT_KINDS },
          shop: { type: 'string', description: 'Name des Shops/Händlers, bei dem gekauft wurde (nicht der Versanddienst, nicht Shopify)' },
          orderNumber: nullable('string'),
          items: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['name', 'quantity', 'price'],
              properties: { name: { type: 'string' }, quantity: nullable('number'), price: nullable('number') },
            },
          },
          total: { ...nullable('number'), description: 'Gesamtbetrag dieser Bestellung bzw. dieses Ereignisses (bei Erstattung: erstatteter Betrag)' },
          currency: { ...nullable('string'), description: 'ISO-Code, z. B. EUR, GBP' },
          paymentMethod: { ...nullable('string'), description: 'z. B. PayPal, PayPal Später bezahlen, Kreditkarte, Rechnung, Vorkasse, Klarna' },
          carrier: nullable('string'),
          trackingNumber: nullable('string'),
          expectedDelivery: { ...nullable('string'), description: 'YYYY-MM-DD' },
          note: { ...nullable('string'), description: 'ein kurzer deutscher Satz für den Verlauf, max. 90 Zeichen' },
        },
      },
    },
  },
} as const;

const SYSTEM = `Du liest E-Mails und erkennst, ob sie zu einem Online-Einkauf gehören.
Gib relevant=false bei Newslettern, Werbung, Bewertungsanfragen, Abo-/Hosting-/Software-Rechnungen ohne Warenkauf, Arztrechnungen, Kanzleien und privaten Mails.
Bei relevant=true liefere ein Ereignis pro betroffener Bestellung (meist genau eins).
kind-Bedeutungen: order=Bestellbestätigung, preorder=Vorbestellung, payment=Zahlungsbeleg/Zahlungsdienst, invoice=Rechnung, shipped=versendet, out_for_delivery=in Zustellung, delivered=zugestellt, delayed=Verzögerung, pickup_ready=abholbereit, return_requested=Rücksendung angemeldet/genehmigt, return_received=Rücksendung beim Shop eingetroffen, refund=Erstattung/Gutschrift, cancelled=storniert, message=sonstige Shop-Nachricht (z. B. Kundenservice).
Bei Versanddiensten (DHL, UPS, DPD …) ist shop der Absender der Sendung, nicht der Versanddienst.
Beträge als Zahl mit Punkt als Dezimaltrenner. Unbekanntes als null. Erfinde nichts.`;

let client: Anthropic | null = null;

export async function extractWithLlm(mail: RawMail): Promise<ExtractedEvent[]> {
  if (!env.anthropicKey) return [];
  client ??= new Anthropic({ apiKey: env.anthropicKey });
  const body = mail.text.replace(/\n{3,}/g, '\n\n').slice(0, MAX_CHARS);
  const res = await client.messages.create({
    model: MODEL,
    max_tokens: 1200,
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    output_config: { format: { type: 'json_schema', schema: SCHEMA as unknown as Record<string, unknown> } },
    messages: [{
      role: 'user',
      content: `Absender: ${mail.fromName} <${mail.from}>\nBetreff: ${mail.subject}\nDatum: ${new Date(mail.date).toISOString().slice(0, 10)}\n\n${body}`,
    }],
  });
  const text = res.content.map((c) => (c.type === 'text' ? c.text : '')).join('');
  let parsed: { relevant: boolean; events: ExtractedEvent[] };
  try {
    parsed = JSON.parse(text);
  } catch {
    return [];
  }
  if (!parsed.relevant) return [];
  const fallbackShop = shopFromSender(mail.fromName, mail.from);
  return parsed.events
    .filter((e) => EVENT_KINDS.includes(e.kind))
    .map((e) => ({ ...e, shop: e.shop?.trim() || fallbackShop }));
}
