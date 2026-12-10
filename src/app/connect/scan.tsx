import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, H1, Notice, ProgressBar, Screen, Small, StepHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { useAccounts, useOrders, useUser } from '@/lib/data';
import { formatMoney } from '@/shared/orders';
import type { SyncState } from '@/shared/types';
import { C } from '@/lib/theme';

// Ruft /api/sync so lange auf, bis alles durchsucht ist. Fortschritt kommt live aus Firestore.
export default function Scan() {
  // account=all: alle Postfächer (z. B. nach „Bestellungen neu einlesen“)
  const { account } = useLocalSearchParams<{ account: string }>();
  const all = !account || account === 'all';
  const { user } = useUser();
  const { items: accounts } = useAccounts(user?.uid);
  const relevant = accounts.filter((a) => all || a.id === account);
  const sum = (k: 'checked' | 'candidates') => relevant.reduce((n, a) => n + (a.sync?.[k] ?? 0), 0);
  const { items: orders } = useOrders(user?.uid);
  const [err, setErr] = useState<string | null>(null);
  const [rounds, setRounds] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const running = useRef(false);

  useEffect(() => {
    if (!user || running.current) return;
    running.current = true;
    (async () => {
      try {
        for (let i = 0; i < 200; i++) {
          const r = await api<{ done: boolean; accounts: Record<string, SyncState> }>('sync', all ? {} : { accountId: account });
          setRounds(i + 1);
          const failed = Object.values(r.accounts).find((st) => st?.phase === 'error');
          if (failed) { setErr(failed.error ?? 'Unbekannter Fehler'); return; }
          if (r.done) { router.replace('/connect/result'); return; }
        }
      } catch (e) {
        setErr((e as Error).message);
      } finally {
        running.current = false;
      }
    })();
  }, [user, account, all, attempt]);

  const doneAll = relevant.length > 0 && relevant.every((a) => a.sync?.phase === 'done');
  // Fortschritt ist eine Schätzung: wir kennen die Gesamtzahl vorher nicht
  const pct = doneAll ? 100 : Math.min(95, 8 + rounds * 9 + sum('checked') / 20);

  return (
    <Screen header={<StepHeader step={6} total={7} />} footer={err ? <Button title="Noch einmal versuchen" onPress={() => { setErr(null); setAttempt((a) => a + 1); }} /> : undefined}>
      <View style={{ flex: 1, justifyContent: 'center', gap: 22 }}>
        <H1>Deine Bestellungen werden gesucht …</H1>
        <ProgressBar value={pct} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Stat n={sum('checked')} label="Mails geprüft" />
          <Stat n={sum('candidates')} label="Shop-Mails" />
          <Stat n={orders.length} label="Bestellungen" green />
        </View>
        <View style={{ gap: 8 }}>
          {orders.slice(0, 5).map((o) => (
            <Card key={o.id} style={{ paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: C.ink }}>{o.shop}</Text>
              <Text style={{ fontSize: 13, color: C.muted }}>{formatMoney(o.total, o.currency)}</Text>
            </Card>
          ))}
        </View>
        {err ? <Notice tone="red">{err}</Notice> : <Small>Das kann beim ersten Mal ein paar Minuten dauern. Lass die Seite dabei offen.</Small>}
      </View>
    </Screen>
  );
}

function Stat({ n, label, green }: { n: number; label: string; green?: boolean }) {
  return (
    <Card style={{ flex: 1, padding: 12, backgroundColor: green ? C.accentSoft : C.card }}>
      <Text style={{ fontSize: 22, fontWeight: '700', color: green ? C.accent : C.ink }}>{n.toLocaleString('de-DE')}</Text>
      <Text style={{ fontSize: 11, color: green ? C.accent : C.muted }}>{label}</Text>
    </Card>
  );
}
