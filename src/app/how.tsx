import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { Button, Card, H1, Notice, Screen, StepHeader } from '@/components/ui';
import { C } from '@/lib/theme';

const STEPS = [
  ['E-Mail-Postfach verbinden', 'Gmail, web.de, GMX und weitere', true],
  ['Bestellungen werden erkannt', 'Bestätigungen, Versand, Retouren und Rechnungen werden pro Bestellung zusammengeführt', true],
  ['Später: Zahlungen abgleichen', 'Bank und PayPal kannst du jederzeit dazunehmen', false],
] as const;

export default function How() {
  return (
    <Screen header={<StepHeader step={1} total={7} />} footer={<Button title="Weiter" onPress={() => router.push('/login')} />}>
      <H1>So funktioniert's</H1>
      <View style={{ gap: 10 }}>
        {STEPS.map(([t, d, on], i) => (
          <Card key={t} style={{ padding: 16, flexDirection: 'row', gap: 14 }}>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: on ? C.accent : '#E3E5DF', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: on ? '#fff' : C.ink2, fontWeight: '700' }}>{i + 1}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: '600', color: C.ink }}>{t}</Text>
              <Text style={{ fontSize: 13, lineHeight: 19, color: C.ink2, marginTop: 2 }}>{d}</Text>
            </View>
          </Card>
        ))}
      </View>
      <Notice>Gelesen werden nur Mails von Shops, Versand- und Zahlungsdiensten. Private Mails bleiben privat. Die App kann keine Mails senden oder löschen.</Notice>
    </Screen>
  );
}
