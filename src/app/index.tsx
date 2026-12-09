import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAccounts, useUser } from '@/lib/data';
import { firebaseConfigured } from '@/lib/firebase';
import { H1, P, Screen } from '@/components/ui';
import { C } from '@/lib/theme';

// Einstieg: entscheidet, wohin es geht (Willkommen → Konto verbinden → Bestellungen).
export default function Index() {
  const { user, ready } = useUser();
  const { items: accounts, loading } = useAccounts(user?.uid);
  if (!firebaseConfigured) {
    return (
      <Screen>
        <H1>Firebase fehlt noch</H1>
        <P>Bitte die EXPO_PUBLIC_FIREBASE_*-Werte setzen (siehe README → Einrichtung).</P>
      </Screen>
    );
  }
  if (!ready || (user && loading)) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg }}><ActivityIndicator color={C.accent} /></View>;
  }
  if (!user) return <Redirect href="/welcome" />;
  if (!accounts.length) return <Redirect href="/connect/provider" />;
  return <Redirect href="/orders" />;
}
