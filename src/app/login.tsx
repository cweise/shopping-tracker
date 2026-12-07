import { router, useLocalSearchParams } from 'expo-router';
import { createUserWithEmailAndPassword, GoogleAuthProvider, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup } from 'firebase/auth';
import { useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Button, H1, Notice, P, s, Screen, Small, StepHeader } from '@/components/ui';
import { auth } from '@/lib/firebase';
import { C } from '@/lib/theme';

function message(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  if (code.includes('invalid-credential') || code.includes('wrong-password')) return 'E-Mail oder Passwort stimmt nicht.';
  if (code.includes('email-already-in-use')) return 'Für diese Adresse gibt es schon ein Konto – bitte anmelden.';
  if (code.includes('weak-password')) return 'Das Passwort braucht mindestens 6 Zeichen.';
  if (code.includes('popup-closed')) return 'Anmeldung abgebrochen.';
  return 'Das hat nicht geklappt. Bitte noch einmal versuchen.';
}

// App-Konto anlegen bzw. anmelden. (Das ist noch nicht das Mailkonto – das kommt im nächsten Schritt.)
export default function Login() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<'signup' | 'signin'>(params.mode === 'signin' ? 'signin' : 'signup');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const done = () => router.replace('/');
  const google = async () => {
    setErr(null); setBusy(true);
    try { await signInWithPopup(auth, new GoogleAuthProvider()); done(); } catch (e) { setErr(message(e)); } finally { setBusy(false); }
  };
  const submit = async () => {
    setErr(null); setBusy(true);
    try {
      if (mode === 'signup') await createUserWithEmailAndPassword(auth, email.trim(), pw);
      else await signInWithEmailAndPassword(auth, email.trim(), pw);
      done();
    } catch (e) { setErr(message(e)); } finally { setBusy(false); }
  };
  const reset = async () => {
    if (!email.includes('@')) { setErr('Bitte zuerst deine E-Mail-Adresse eingeben.'); return; }
    await sendPasswordResetEmail(auth, email.trim()).catch(() => undefined);
    setInfo('Wenn es ein Konto gibt, ist eine Mail zum Zurücksetzen unterwegs.');
  };

  return (
    <Screen header={<StepHeader step={2} total={7} />}>
      <H1>{mode === 'signup' ? 'Konto anlegen' : 'Anmelden'}</H1>
      <P>Damit deine Bestellungen auf allen Geräten da sind.</P>
      {Platform.OS === 'web' ? (
        <Button title="Mit Google fortfahren" variant="secondary" onPress={google} disabled={busy} />
      ) : null}
      <Small style={{ textAlign: 'center' }}>oder mit E-Mail</Small>
      <View>
        <Text style={s.label}>E-Mail-Adresse</Text>
        <TextInput style={s.input} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" inputMode="email" />
      </View>
      <View>
        <Text style={s.label}>Passwort</Text>
        <TextInput style={s.input} value={pw} onChangeText={setPw} secureTextEntry autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} onSubmitEditing={submit} />
      </View>
      {err ? <Notice tone="red">{err}</Notice> : null}
      {info ? <Notice>{info}</Notice> : null}
      <Button title={mode === 'signup' ? 'Konto anlegen' : 'Anmelden'} onPress={submit} loading={busy} disabled={!email || pw.length < 6} />
      <Pressable accessibilityRole="button" onPress={() => setMode(mode === 'signup' ? 'signin' : 'signup')} style={{ minHeight: 44, justifyContent: 'center' }}>
        <Text style={{ textAlign: 'center', color: C.accent, fontWeight: '600' }}>{mode === 'signup' ? 'Ich habe schon ein Konto' : 'Neues Konto anlegen'}</Text>
      </Pressable>
      {mode === 'signin' ? (
        <Pressable accessibilityRole="button" onPress={reset} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ textAlign: 'center', color: C.muted }}>Passwort vergessen?</Text>
        </Pressable>
      ) : null}
    </Screen>
  );
}
