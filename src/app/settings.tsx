import { router } from 'expo-router';
import { signOut } from 'firebase/auth';
import { Pressable, Text, View } from 'react-native';
import { Button, Card, H1, Logo, Screen, Small } from '@/components/ui';
import { api } from '@/lib/api';
import { useAccounts, useUser } from '@/lib/data';
import { auth } from '@/lib/firebase';
import { providerById } from '@/lib/providers';
import { dayLabel } from '@/lib/status';
import { C } from '@/lib/theme';

export default function Settings() {
  const { user } = useUser();
  const { items } = useAccounts(user?.uid);
  return (
    <Screen header={
      <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Zurück" onPress={() => (router.canGoBack() ? router.back() : router.replace('/orders'))} style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 20 }}>‹</Text>
        </Pressable>
      </View>
    }>
      <H1>Konten</H1>
      <Text style={{ fontSize: 13, fontWeight: '600', color: C.muted }}>E-Mail-Postfächer</Text>
      <Card>
        {items.map((a) => {
          const p = providerById(a.provider);
          const state = a.status === 'error' ? `Fehler: ${a.sync.error ?? 'unbekannt'}` : a.lastSyncAt ? `Zuletzt abgerufen ${dayLabel(a.lastSyncAt)}` : 'Noch nicht abgerufen';
          return (
            <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderBottomWidth: 1, borderBottomColor: C.line }}>
              <Logo name={p.name} letter={p.letter} color={p.color} textColor={p.textColor} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '600', color: C.ink }}>{a.email}</Text>
                <Text style={{ fontSize: 12, color: a.status === 'error' ? C.danger : C.muted }}>{state}</Text>
              </View>
              <Pressable accessibilityRole="button" onPress={() => api('accounts/remove', { accountId: a.id })} style={{ minHeight: 44, justifyContent: 'center' }}>
                <Text style={{ color: C.danger, fontSize: 13, fontWeight: '600' }}>Trennen</Text>
              </Pressable>
            </View>
          );
        })}
        <Pressable accessibilityRole="button" onPress={() => router.push('/connect/provider')} style={{ minHeight: 52, justifyContent: 'center', paddingHorizontal: 16 }}>
          <Text style={{ color: C.accent, fontSize: 14, fontWeight: '600' }}>+ Weiteres Postfach hinzufügen</Text>
        </Pressable>
      </Card>
      <Card style={{ padding: 16, gap: 6 }}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: C.ink }}>Zahlungen abgleichen</Text>
        <Small>Bank und PayPal verbinden – kommt in Schritt 2.</Small>
      </Card>
      <Small>Angemeldet als {user?.email}</Small>
      <Button title="Abmelden" variant="secondary" onPress={async () => { await signOut(auth); router.replace('/'); }} />
    </Screen>
  );
}
