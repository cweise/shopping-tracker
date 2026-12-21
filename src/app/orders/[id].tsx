import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Badge, Button, Card, Logo, Notice, s as ui } from '@/components/ui';
import { api } from '@/lib/api';
import { useOrder, useUser } from '@/lib/data';
import { KIND_COLOR, STATUS_COLOR, timeLabel } from '@/lib/status';
import { C, font } from '@/lib/theme';
import { displayStatus, formatMoney, payLabel, openHint, STATUS_LABEL } from '@/shared/orders';

export default function OrderDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useUser();
  const { order, events } = useOrder(user?.uid, id);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const feedback = async (action: 'delivered' | 'picked_up' | 'missing' | 'undo_missing') => {
    setBusy(action); setErr(null);
    try { await api('orders/feedback', { orderId: id, action }); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };
  const back = () => (router.canGoBack() ? router.back() : router.replace('/orders'));

  if (!order) {
    return <SafeAreaView style={ui.safe}><View style={ui.frame}><Pressable onPress={back} style={[ui.round, { margin: 20 }]}><Text>‹</Text></Pressable></View></SafeAreaView>;
  }
  const now = Date.now();
  const ds = displayStatus(order, now);
  const [bg] = STATUS_COLOR[ds];
  const hint = openHint(order, now);
  const askDelivery = ds === 'unclear';

  return (
    <SafeAreaView style={ui.safe} edges={['top']}>
      <View style={ui.frame}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 12 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Zurück" onPress={back} style={ui.round}><Text style={{ fontSize: 20, color: C.ink }}>‹</Text></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Logo name={order.shop} size={48} />
            <View style={{ flex: 1 }}>
              <Text accessibilityRole="header" style={{ fontFamily: font.display, fontSize: 22, fontWeight: '700', color: C.ink }}>{order.shop}</Text>
              <Text style={{ fontSize: 13, color: C.muted }}>{order.items.map((x) => (x.quantity && x.quantity > 1 ? `${x.quantity}× ` : '') + x.name).join(', ') || 'Artikel unbekannt'}</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Meta label="Betrag" value={formatMoney(order.total, order.currency)} />
            <Meta label="Bezahlt mit" value={payLabel(order.paymentMethod) ?? '–'} />
            <Meta label="Bestellnr." value={order.orderNumbers[0] ?? '–'} />
          </View>
          <Badge label={STATUS_LABEL[ds]} bg={bg} fg={C.ink} />
          {askDelivery ? (
            <Card style={{ padding: 16, gap: 10 }}>
              <Text style={{ fontSize: 15, fontWeight: '600', color: C.ink }}>Ist die Lieferung angekommen?</Text>
              <Text style={{ fontSize: 13, lineHeight: 19, color: C.ink2 }}>Aus deinen Mails geht das nicht hervor – viele Shops schicken keine Zustellmail. Kurz bestätigen, dann stimmt der Status.</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button title="Ist angekommen" onPress={() => feedback('delivered')} loading={busy === 'delivered'} style={{ flex: 1 }} />
                <Button title="Fehlt noch" variant="secondary" onPress={() => feedback('missing')} loading={busy === 'missing'} style={{ flex: 1 }} />
              </View>
            </Card>
          ) : null}
          {ds === 'pickup_ready' ? (
            <Card style={{ padding: 16, gap: 10 }}>
              <Text style={{ fontSize: 15, fontWeight: '600', color: C.ink }}>Schon abgeholt?</Text>
              <Text style={{ fontSize: 13, lineHeight: 19, color: C.ink2 }}>Über die Abholung kommt keine Mail. Kurz bestätigen, dann steht die Bestellung auf „Angekommen“.</Text>
              <Button title="Abgeholt" onPress={() => feedback('picked_up')} loading={busy === 'picked_up'} />
            </Card>
          ) : null}
          {ds === 'missing' ? (
            <Card style={{ padding: 16, gap: 10 }}>
              <Text style={{ fontSize: 13, lineHeight: 19, color: C.ink2 }}>Du hast gemeldet, dass die Lieferung fehlt. Frag am besten beim Shop nach – die Sendungsnummer steht in der Versandmail.</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button title="Doch angekommen" onPress={() => feedback('delivered')} loading={busy === 'delivered'} style={{ flex: 1 }} />
                <Button title="Meldung zurücknehmen" variant="secondary" onPress={() => feedback('undo_missing')} loading={busy === 'undo_missing'} style={{ flex: 1 }} />
              </View>
            </Card>
          ) : null}
          {err ? <Notice tone="red">{err}</Notice> : null}

          <Text style={{ fontSize: 12, fontWeight: '600', color: C.muted, letterSpacing: 0.3 }}>VERLAUF AUS DEINEN E-MAILS</Text>
          <View>
            {events.map((e) => (
              <View key={e.id} style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ alignItems: 'center', width: 14 }}>
                  <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: KIND_COLOR[e.kind] ?? C.faint, borderWidth: 3, borderColor: '#fff' }} />
                  <View style={{ flex: 1, width: 2, backgroundColor: '#E3E5DF', minHeight: 14 }} />
                </View>
                <Pressable disabled={!e.link} onPress={() => e.link && Linking.openURL(e.link)} style={{ flex: 1, paddingBottom: 14 }}>
                  <Text style={{ fontSize: 12, color: C.muted }}>{timeLabel(e.at)} · {e.sender}</Text>
                  <Text style={{ fontSize: 14, fontWeight: '600', color: C.ink }}>{e.title}{e.total != null && e.kind === 'refund' ? ` · ${formatMoney(e.total, e.currency)}` : ''}</Text>
                  <Text style={{ fontSize: 12, lineHeight: 17, color: C.ink2 }}>{e.detail}</Text>
                  {e.link ? <Text style={{ fontSize: 12, color: C.accent, marginTop: 2 }}>Mail öffnen</Text> : null}
                </Pressable>
              </View>
            ))}
            {hint ? (
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderStyle: 'dashed', borderColor: C.faint }} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 12, color: C.muted }}>Noch offen</Text>
                  <Text style={{ fontSize: 13, lineHeight: 19, color: hint.attention ? C.warn : C.ink }}>{hint.text}</Text>
                </View>
              </View>
            ) : null}
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <Card style={{ flex: 1, paddingHorizontal: 10, paddingVertical: 8 }}>
      <Text style={{ fontSize: 11, color: C.muted }}>{label}</Text>
      <Text numberOfLines={2} style={{ fontSize: 13, fontWeight: '600', color: C.ink }}>{value}</Text>
    </Card>
  );
}
