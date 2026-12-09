import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { Button, Card, H1, Notice, Screen, Small, StepHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { useAccount, useUser } from '@/lib/data';
import { C } from '@/lib/theme';

const RANGES = [3, 6, 12, 24];

export default function Scope() {
  const { account } = useLocalSearchParams<{ account: string }>();
  const { user } = useUser();
  const acc = useAccount(user?.uid, account);
  const [range, setRange] = useState(12);
  const [promo, setPromo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const start = async () => {
    setBusy(true); setErr(null);
    try {
      await api('accounts/settings', { accountId: account, rangeMonths: range, includePromotions: promo });
      router.replace(`/connect/scan?account=${account}`);
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };

  return (
    <Screen header={<StepHeader step={5} total={7} />} footer={<Button title="Suche starten" onPress={start} loading={busy} />}>
      {acc ? <Notice>✓ {acc.email} verbunden</Notice> : null}
      <H1>Wie weit zurück suchen?</H1>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {RANGES.map((m) => {
          const on = m === range;
          return (
            <Pressable key={m} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setRange(m)}
              style={{ flex: 1, height: 44, borderRadius: 12, borderWidth: 1, borderColor: on ? C.ink : C.border, backgroundColor: on ? C.ink : C.card, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: on ? '#fff' : C.ink }}>{m} Mon.</Text>
            </Pressable>
          );
        })}
      </View>
      <Card style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 15, fontWeight: '500', color: C.ink }}>Werbung / Promotions mit durchsuchen</Text>
          <Text style={{ fontSize: 12, color: C.muted }}>Manche Shops landen dort – dauert etwas länger</Text>
        </View>
        <Switch value={promo} onValueChange={setPromo} trackColor={{ true: C.accent, false: '#C4C8C0' }} />
      </Card>
      <Small>Posteingang, Archiv und eigene Ordner werden immer durchsucht. Newsletter werden übersprungen – nur Bestellbestätigungen, Versand, Retouren, Rechnungen und Zahlungsbelege.</Small>
      {err ? <Notice tone="red">{err}</Notice> : null}
    </Screen>
  );
}
