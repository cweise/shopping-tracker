import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Badge, Card, Logo, s as ui } from '@/components/ui';
import { api } from '@/lib/api';
import { useOrders, useUser } from '@/lib/data';
import { monthLabel, dayLabel, STATUS_COLOR } from '@/lib/status';
import { C, font } from '@/lib/theme';
import { displayStatus, formatMoney, openHint, STATUS_LABEL } from '@/shared/orders';

export default function Orders() {
  const { user } = useUser();
  const { items, loading } = useOrders(user?.uid);
  const [syncing, setSyncing] = useState(false);
  const now = Date.now();

  const groups = useMemo(() => {
    const out: { month: string; items: typeof items }[] = [];
    for (const o of items) {
      const m = monthLabel(o.orderedAt);
      let g = out.find((x) => x.month === m);
      if (!g) { g = { month: m, items: [] }; out.push(g); }
      g.items.push(o);
    }
    return out;
  }, [items]);

  const sync = async () => {
    setSyncing(true);
    try { for (let i = 0; i < 20; i++) { const r = await api<{ done: boolean }>('sync', {}); if (r.done) break; } } catch { /* Fehler zeigt das Konto in den Einstellungen */ }
    setSyncing(false);
  };

  return (
    <SafeAreaView style={ui.safe} edges={['top']}>
      <View style={ui.frame}>
        <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text accessibilityRole="header" style={{ fontFamily: font.display, fontSize: 28, fontWeight: '700', letterSpacing: -0.5, color: C.ink }}>Bestellungen</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Neue Mails abrufen" onPress={sync} style={ui.round}>
              {syncing ? <ActivityIndicator color={C.accent} /> : <Text style={{ fontSize: 18, color: C.ink }}>↻</Text>}
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Konten und Einstellungen" onPress={() => router.push('/settings')} style={ui.round}>
              <Text style={{ fontSize: 18, color: C.ink }}>⚙</Text>
            </Pressable>
          </View>
        </View>
        <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, gap: 16 }} refreshControl={<RefreshControl refreshing={syncing} onRefresh={sync} />}>
          {loading ? <ActivityIndicator color={C.accent} /> : null}
          {!loading && !items.length ? (
            <Card style={{ padding: 20, gap: 6 }}>
              <Text style={{ fontSize: 15, fontWeight: '600', color: C.ink }}>Noch keine Bestellungen</Text>
              <Text style={{ fontSize: 13, color: C.ink2, lineHeight: 19 }}>Sobald Bestellmails gefunden werden, erscheinen sie hier. Ziehe zum Aktualisieren nach unten.</Text>
            </Card>
          ) : null}
          {groups.map((g) => (
            <View key={g.month} style={{ gap: 8 }}>
              <Text style={{ paddingHorizontal: 4, fontSize: 13, fontWeight: '600', color: C.muted }}>{g.month}</Text>
              <Card>
                {g.items.map((o, i) => {
                  const ds = displayStatus(o, now);
                  const [bg, fg] = STATUS_COLOR[ds];
                  const hint = openHint(o, now);
                  const item = o.items.map((x) => x.name).join(', ') || o.orderNumbers[0] || '';
                  return (
                    <Pressable key={o.id} accessibilityRole="button" onPress={() => router.push(`/orders/${o.id}`)}
                      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 13, borderBottomWidth: i < g.items.length - 1 ? 1 : 0, borderBottomColor: C.line, backgroundColor: pressed ? '#FAFAF8' : C.card })}>
                      <Logo name={o.shop} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '600', color: C.ink }}>
                          {o.shop} <Text style={{ fontWeight: '400', color: C.muted, fontSize: 12 }}>· {dayLabel(o.orderedAt)}</Text>
                        </Text>
                        <Text numberOfLines={1} style={{ fontSize: 12, color: C.ink2 }}>{item}</Text>
                        {hint?.attention ? <Text numberOfLines={1} style={{ fontSize: 11, color: C.warn, marginTop: 2 }}>{hint.text}</Text> : null}
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 3 }}>
                        <Text style={{ fontSize: 14, fontWeight: '600', color: C.ink }}>{formatMoney(o.total, o.currency)}</Text>
                        <Badge label={STATUS_LABEL[ds]} bg={bg} fg={fg} />
                      </View>
                    </Pressable>
                  );
                })}
              </Card>
            </View>
          ))}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}
