import type { Firestore } from 'firebase-admin/firestore';
import { applyEvent, EVENT_TITLE, findMatch, shopDomain, type MatchCandidate } from '../src/shared/orders';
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
    // Kandidaten: alle Bestellungen rund um das Mail-Datum – der Shop-Vergleich passiert danach (Name ODER Domain),
    // weil derselbe Shop in verschiedenen Mails unterschiedlich heißt („Ganzoo OHG“ / „Ganzoo Paracord“).
    const DAY = 86_400_000;
    const snap = await orders.where('orderedAt', '>=', mail.date - 150 * DAY).where('orderedAt', '<=', mail.date + 60 * DAY).limit(400).get();
    const candidates: MatchCandidate[] = snap.docs.map((d) => ({ id: d.id, order: d.data() as OrderDoc }));
    const domain = shopDomain(mail.from);
    // Paketdienst-Mails: Bestellung über die Sendungsnummer finden, auch bei anderem Shopnamen
    if (ev.trackingNumber && ev.trackingNumber.length >= 8) {
      const byTracking = await orders.where('trackingNumbers', 'array-contains', ev.trackingNumber.trim()).limit(5).get();
      for (const d of byTracking.docs) if (!candidates.some((c) => c.id === d.id)) candidates.push({ id: d.id, order: d.data() as OrderDoc });
    }
    const matchId = findMatch(ev, mail.date, candidates, domain);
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
      // vollständige Erkennung aufheben – damit lässt sich später neu zuordnen, ohne die KI erneut zu fragen
      extracted: ev,
      shopDomain: domain,
    };
    const evRef = ref.collection('events').doc(shortHash(`${mail.accountId}|${mail.id}|${i}`));
    await evRef.set(evDoc);

    const all = await ref.collection('events').select('kind', 'at').get();
    const kinds = all.docs.map((d) => ({ kind: d.get('kind'), at: d.get('at') }));
    const prev = matchId ? (candidates.find((c) => c.id === matchId)!.order as OrderDoc) : null;
    // Bei Paketdienst-Mails bleibt der Shopname der Bestellung erhalten
    const next = applyEvent(prev, ev, mail.date, kinds, domain);
    if (prev) { next.shop = ev.kind === 'order' || ev.kind === 'preorder' ? next.shop : prev.shop; next.shopKey = prev.shopKey; }
    await ref.set(next);
  }
  return created;
}

/** Rückmeldung des Nutzers: „Ist angekommen“, „Fehlt noch“ oder „Doch angekommen“ rückgängig. */
export async function userFeedback(db: Firestore, uid: string, orderId: string, action: 'delivered' | 'picked_up' | 'missing' | 'undo_missing'): Promise<void> {
  const ref = db.collection('users').doc(uid).collection('orders').doc(orderId);
  const snap = await ref.get();
  if (!snap.exists) throw new Error('Bestellung nicht gefunden');
  const order = snap.data() as OrderDoc;
  const now = Date.now();
  if (action === 'undo_missing') {
    await ref.update({ userReportedMissingAt: null, updatedAt: now });
    return;
  }
  const confirm = action === 'delivered' || action === 'picked_up';
  const kind = confirm ? 'delivered' : 'message';
  const evDoc: OrderEventDoc = {
    kind,
    at: now,
    title: action === 'picked_up' ? 'Als abgeholt bestätigt' : action === 'delivered' ? 'Als angekommen bestätigt' : 'Als fehlend gemeldet',
    detail: confirm ? 'Von dir bestätigt' : 'Von dir gemeldet – bitte beim Shop oder Paketdienst nachfragen',
    sender: 'Du',
    subject: '',
    accountId: 'manual',
    messageId: `manual-${action}-${now}`,
    link: null,
    total: null,
    currency: null,
    extracted: null,
    shopDomain: null,
  };
  await ref.collection('events').doc(`manual-${action}`).set(evDoc);
  if (action === 'missing') {
    await ref.update({ userReportedMissingAt: now, updatedAt: now });
    return;
  }
  const all = await ref.collection('events').select('kind', 'at').get();
  const kinds = all.docs.map((d) => ({ kind: d.get('kind'), at: d.get('at') }));
  const ev: ExtractedEvent = { kind: 'delivered', shop: order.shop, orderNumber: null, items: [], total: null, currency: null, paymentMethod: null, carrier: null, trackingNumber: null, expectedDelivery: null, note: null };
  const next = applyEvent(order, ev, now, kinds);
  await ref.set({ ...next, userConfirmedDeliveredAt: now, userReportedMissingAt: null });
}

/** Alle erkannten Bestellungen löschen und die Postfächer neu einlesen lassen (z. B. nach besserer Zuordnung). */
export async function resetOrders(db: Firestore, uid: string): Promise<void> {
  const user = db.collection('users').doc(uid);
  await db.recursiveDelete(user.collection('orders'));
  await db.recursiveDelete(user.collection('processed'));
  const accounts = await user.collection('accounts').get();
  for (const a of accounts.docs) {
    await a.ref.update({
      lastSyncAt: null,
      cursor: { imapLastUid: {} },
      runStartedAt: null,
      lockUntil: 0,
      sync: { phase: 'idle', checked: 0, candidates: 0, ordersFound: 0, startedAt: null, finishedAt: null, error: null },
    });
  }
}
