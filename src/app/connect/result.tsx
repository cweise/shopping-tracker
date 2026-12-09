import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { Button, Card, H1, Screen, StepHeader } from '@/components/ui';
import { useOrders, useUser } from '@/lib/data';
import { displayStatus, openHint } from '@/shared/orders';
import { C } from '@/lib/theme';

export default function Result() {
  const { user } = useUser();
  const { items: orders } = useOrders(user?.uid);
  const now = Date.now();
  const underway = orders.filter((o) => ['ordered', 'preorder', 'shipped', 'delayed', 'pickup_ready', 'missing'].includes(displayStatus(o, now))).length;
  const returns = orders.filter((o) => ['return_requested', 'returned'].includes(o.status)).length;
  const attention = orders.filter((o) => openHint(o, now)?.attention).length;
  return (
    <Screen header={<StepHeader step={7} total={7} />} footer={<>
      <Button title="Bestellungen ansehen" onPress={() => router.replace('/orders')} />
      <Button title="Weitere E-Mail-Adresse hinzufügen" variant="ghost" onPress={() => router.push('/connect/provider')} />
    </>}>
      <View style={{ flex: 1, justifyContent: 'center', gap: 18 }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 30, color: C.accent }}>✓</Text>
        </View>
        <H1 style={{ fontSize: 30 }}>{orders.length === 1 ? '1 Bestellung gefunden' : `${orders.length} Bestellungen gefunden`}</H1>
        <Card style={{ paddingHorizontal: 16 }}>
          <Line label="Unterwegs" value={underway} />
          <Line label="Rücksendungen" value={returns} />
          <Line label="Brauchen deine Aufmerksamkeit" value={attention} warn last />
        </Card>
      </View>
    </Screen>
  );
}

function Line({ label, value, warn, last }: { label: string; value: number; warn?: boolean; last?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.line }}>
      <Text style={{ fontSize: 14, color: C.ink }}>{label}</Text>
      <Text style={{ fontSize: 14, fontWeight: '600', color: warn && value ? C.warn : C.ink }}>{value}</Text>
    </View>
  );
}
