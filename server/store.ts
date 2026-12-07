import type { Firestore } from 'firebase-admin/firestore';
import { applyEvent, EVENT_TITLE, findMatch, shopKey, type MatchCandidate } from '../src/shared/orders';
import type { ExtractedEvent, OrderDoc, OrderEventDoc } from '../src/shared/types';
import { shortHash } from './crypto';
import type { RawMail } from './mail/types';

// Schreibt erkannte Ereignisse in Firestore und führt sie zu Bestellungen zusammen.
//
// users/{uid}/orders/{orderId}                 – Bestellung (OrderDoc)
// users/{uid}/orders/{orderId}/events/{evId}   – ein Eintrag im Verlauf (OrderEventDoc)
// users/{uid}/processed/{key}                  – Mail schon geprüft (damit nichts doppelt läuft)

export function processedKey(accountId: string, mailId: string): string {
  return shortHash(`${accountId}|${mailId}`);
}

function describe(ev: ExtractedEvent, mail: RawMail): string {
  if (ev.note) return ev.note;
  const parts: string[] = [];
  if (ev.items.length) parts.push(ev.items.slice(0, 2).map((i) => i.name).join(', ') + (ev.items.length > 2 ? ` +${ev.items.length - 2}` : ''));
  if (ev.carrier) parts.push(ev.carrier);
  return parts.join(' · ') || mail.subject.slice(0, 90);
}

/** Speichert die Ereignisse einer Mail. Gibt zurück, wie viele Bestellungen neu angelegt wurden. */
export async function storeEvents(db: Firestore, uid: string, mail: RawMail, events: ExtractedEvent[]): Promise<number> {
  const orders = db.collection('users').doc(uid).collection('orders');
  let created = 0;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const key = shopKey(ev.shop);
    const snap = await orders.where('shopKey', '==', key).limit(60).get();
    const candidates: MatchCandidate[] = snap.docs.map((d) => ({ id: d.id, order: d.data() as OrderDoc }));
    const matchId = findMatch(ev, mail.date, candidates);
    const ref = matchId ? orders.doc(matchId) : orders.doc();
    if (!matchId) created++;

    const evDoc: OrderEventDoc = {
      kind: ev.kind,
      at: mail.date,
      title: EVENT_TITLE[ev.kind],
      detail: describe(ev, mail),
      sender: mail.fromName || mail.from,
      subject: mail.subject,
      accountId: mail.accountId,
      messageId: mail.id,
      link: mail.link,
      total: ev.total,
      currency: ev.currency,
    };
    const evRef = ref.collection('events').doc(shortHash(`${mail.accountId}|${mail.id}|${i}`));
    await evRef.set(evDoc);

    const all = await ref.collection('events').select('kind', 'at').get();
    const kinds = all.docs.map((d) => ({ kind: d.get('kind'), at: d.get('at') }));
    const prev = matchId ? (candidates.find((c) => c.id === matchId)!.order as OrderDoc) : null;
    await ref.set(applyEvent(prev, ev, mail.date, kinds));
  }
  return created;
}
