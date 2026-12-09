import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { Button, Card, H1, Logo, Notice, P, Screen, Small, StepHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { C } from '@/lib/theme';

// Erklärt kurz, was passiert, und leitet dann zur Google-Freigabe weiter.
export default function ConnectGmail() {
  const { error } = useLocalSearchParams<{ error?: string }>();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(error ?? null);

  const start = async () => {
    setBusy(true); setErr(null);
    try {
      const { url } = await api<{ url: string }>('auth/google/start', {});
      if (Platform.OS === 'web') window.location.href = url;
      else await WebBrowser.openBrowserAsync(url);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Screen header={<StepHeader step={4} total={7} />} footer={<Button title="Mit Google verbinden" onPress={start} loading={busy} />}>
      <Logo name="Gmail" letter="G" color="#EA4335" size={56} />
      <H1>Gmail verbinden</H1>
      <P>Du wirst gleich zu Google weitergeleitet. Wähle dort dein Konto und erlaube „E-Mails lesen“.</P>
      <Card style={{ padding: 16, gap: 10 }}>
        <Row text="Nur Lesen – die App kann keine Mails senden, ändern oder löschen" />
        <Row text="Ausgewertet werden nur Shop-, Versand- und Zahlungsmails" />
        <Row text="Jederzeit widerrufbar in deinem Google-Konto" />
      </Card>
      <Small>Hinweis: Solange die App nicht von Google geprüft ist, zeigt Google vorher eine Warnung „App nicht überprüft“. Über „Erweitert → Weiter zu Shopping Tracker“ geht es weiter.</Small>
      {err ? <Notice tone="red">{err}</Notice> : null}
    </Screen>
  );
}

function Row({ text }: { text: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Text style={{ color: C.accent, fontWeight: '700' }}>✓</Text>
      <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: C.ink }}>{text}</Text>
    </View>
  );
}
