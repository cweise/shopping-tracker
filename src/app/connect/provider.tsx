import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { H1, Logo, Screen, Small, StepHeader } from '@/components/ui';
import { PROVIDERS } from '@/lib/providers';
import { C } from '@/lib/theme';

export default function Provider() {
  const main = PROVIDERS.filter((p) => p.id !== 'other');
  const go = (id: string, method: string) => {
    if (method === 'soon') return;
    router.push(method === 'oauth' ? '/connect/gmail' : `/connect/imap?provider=${id}`);
  };
  return (
    <Screen header={<StepHeader step={3} total={7} />}>
      <H1>Wo kommen deine Bestellmails an?</H1>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {main.map((p) => (
          <Pressable key={p.id} accessibilityRole="button" onPress={() => go(p.id, p.method)}
            style={({ pressed }) => [{ width: '48%', flexGrow: 1, minHeight: 64, borderRadius: 16, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, opacity: p.method === 'soon' ? 0.5 : pressed ? 0.8 : 1 }]}>
            <Logo name={p.name} letter={p.letter} color={p.color} textColor={p.textColor} size={36} />
            <View>
              <Text style={{ fontSize: 15, fontWeight: '600', color: C.ink }}>{p.name}</Text>
              {p.method === 'soon' ? <Text style={{ fontSize: 11, color: C.muted }}>bald</Text> : null}
            </View>
          </Pressable>
        ))}
      </View>
      <Pressable accessibilityRole="button" onPress={() => go('other', 'imap')} style={{ minHeight: 52, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: '#C4C8C0', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: C.ink2 }}>Anderer Anbieter (IMAP)</Text>
      </Pressable>
      <Small>Du kannst später weitere Postfächer hinzufügen – praktisch, wenn du mit mehreren Adressen bestellst.</Small>
    </Screen>
  );
}
