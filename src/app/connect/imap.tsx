import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Button, Card, H1, Logo, Notice, P, s, Screen, Small, StepHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { providerById } from '@/lib/providers';
import { C } from '@/lib/theme';

// web.de, GMX & Co.: erst IMAP freischalten (Anleitung), dann mit E-Mail + Passwort anmelden.
export default function ConnectImap() {
  const { provider } = useLocalSearchParams<{ provider?: string }>();
  const p = providerById(provider);
  const [phase, setPhase] = useState<'prep' | 'login'>('prep');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [host, setHost] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const connect = async () => {
    setBusy(true); setErr(null);
    try {
      const { accountId } = await api<{ accountId: string }>('accounts/imap', { provider: p.id, email, password: pw, host: host || undefined });
      router.replace(`/connect/scope?account=${accountId}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (phase === 'prep') {
    return (
      <Screen header={<StepHeader step={4} total={7} />} footer={<Button title="Erledigt, weiter" onPress={() => setPhase('login')} />}>
        <Logo name={p.name} letter={p.letter} color={p.color} textColor={p.textColor} size={56} />
        <H1>Einmal in {p.name} freischalten</H1>
        <P>{p.name} erlaubt den Zugriff durch Apps erst, wenn du ihn einmalig einschaltest. Das dauert eine Minute.</P>
        <Card style={{ paddingHorizontal: 16 }}>
          {p.prep.map((t, i) => (
            <View key={t} style={{ flexDirection: 'row', gap: 12, paddingVertical: 12, borderBottomWidth: i < p.prep.length - 1 ? 1 : 0, borderBottomColor: C.line }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 12, fontWeight: '700' }}>{i + 1}</Text>
              </View>
              <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: C.ink }}>{t}</Text>
            </View>
          ))}
        </Card>
      </Screen>
    );
  }

  return (
    <Screen header={<StepHeader step={4} total={7} onBack={() => setPhase('prep')} />} footer={<Button title="Verbinden" onPress={connect} loading={busy} disabled={!email.includes('@') || !pw || (p.id === 'other' && !host)} />}>
      <H1>Bei {p.name} anmelden</H1>
      <View>
        <Text style={s.label}>E-Mail-Adresse</Text>
        <TextInput style={s.input} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" inputMode="email" autoComplete="email" />
      </View>
      <View>
        <Text style={s.label}>Passwort</Text>
        <TextInput style={s.input} value={pw} onChangeText={setPw} secureTextEntry autoComplete="password" />
      </View>
      {p.id === 'other' ? (
        <View>
          <Text style={s.label}>IMAP-Server</Text>
          <TextInput style={s.input} value={host} onChangeText={setHost} autoCapitalize="none" placeholder="imap.anbieter.de" />
        </View>
      ) : null}
      <Notice tone="warn">Nutzt du die Zwei-Faktor-Absicherung? Dann brauchst du hier ein App-Passwort aus den {p.name}-Sicherheitseinstellungen.</Notice>
      <Small>Dein Passwort wird verschlüsselt gespeichert und nur für den Mailabruf verwendet.</Small>
      {err ? <Notice tone="red">{err}</Notice> : null}
    </Screen>
  );
}
