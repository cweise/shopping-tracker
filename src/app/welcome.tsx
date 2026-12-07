import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { Button, H1, Screen } from '@/components/ui';
import { C } from '@/lib/theme';

const POINTS = [
  'Bestellungen werden automatisch aus deinen E-Mails erkannt',
  'Versand, Retoure und Rechnung – alles in einem Verlauf',
  'Du siehst sofort, wo noch etwas offen ist',
];

export default function Welcome() {
  return (
    <Screen scroll={false} footer={<>
      <Button title="Los geht's" onPress={() => router.push('/how')} />
      <Button title="Ich habe schon ein Konto" variant="ghost" onPress={() => router.push('/login?mode=signin')} />
    </>}>
      <View style={{ flex: 1, justifyContent: 'flex-end', gap: 22 }}>
        <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontSize: 28, fontWeight: '700' }}>S</Text>
        </View>
        <H1 style={{ fontSize: 34, lineHeight: 38 }}>Alle Online-Bestellungen an einem Ort</H1>
        <View style={{ gap: 12 }}>
          {POINTS.map((p, i) => (
            <View key={p} style={{ flexDirection: 'row', gap: 12 }}>
              <Text style={{ color: C.accent, fontWeight: '700', fontSize: 15 }}>{i + 1}</Text>
              <Text style={{ flex: 1, fontSize: 15, lineHeight: 21, color: C.ink }}>{p}</Text>
            </View>
          ))}
        </View>
      </View>
    </Screen>
  );
}
