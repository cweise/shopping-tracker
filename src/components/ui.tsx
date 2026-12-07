import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { C, font, tintFor } from '@/lib/theme';

/** Grundgerüst eines Screens: heller Hintergrund, auf großen Bildschirmen mittig mit Handybreite. */
export function Screen({ children, scroll = true, footer, header }: { children: ReactNode; scroll?: boolean; footer?: ReactNode; header?: ReactNode }) {
  const body = scroll ? (
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">{children}</ScrollView>
  ) : (
    <View style={[s.content, { flex: 1 }]}>{children}</View>
  );
  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <View style={s.frame}>
        {header}
        {body}
        {footer ? <View style={s.footer}>{footer}</View> : null}
      </View>
    </SafeAreaView>
  );
}

export function StepHeader({ step, total, onBack }: { step: number; total: number; onBack?: () => void }) {
  return (
    <View style={s.stepHeader}>
      <Pressable accessibilityRole="button" accessibilityLabel="Zurück" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} style={s.round}>
        <Text style={{ fontSize: 20, color: C.ink }}>‹</Text>
      </Pressable>
      <View style={s.track}><View style={[s.trackFill, { width: `${Math.round((step / total) * 100)}%` }]} /></View>
      <Text style={s.stepNo}>{step}/{total}</Text>
    </View>
  );
}

export function H1({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text accessibilityRole="header" style={[s.h1, style]}>{children}</Text>;
}

export function P({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[s.p, style]}>{children}</Text>;
}

export function Small({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[s.small, style]}>{children}</Text>;
}

export function Button({ title, onPress, variant = 'primary', loading, disabled, style }: {
  title: string; onPress?: () => void; variant?: 'primary' | 'secondary' | 'ghost'; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const v = variant === 'primary' ? s.btnPrimary : variant === 'secondary' ? s.btnSecondary : s.btnGhost;
  const t = variant === 'primary' ? s.btnTextPrimary : s.btnText;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled || loading}
      style={({ pressed }) => [s.btn, v, (disabled || loading) && { opacity: 0.5 }, pressed && { opacity: 0.85 }, style]}>
      {loading ? <ActivityIndicator color={variant === 'primary' ? '#fff' : C.ink} /> : <Text style={t}>{title}</Text>}
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Badge({ label, bg, fg }: { label: string; bg: string; fg: string }) {
  return <Text style={[s.badge, { backgroundColor: bg, color: fg }]}>{label}</Text>;
}

export function Logo({ name, size = 40, color, textColor, letter }: { name: string; size?: number; color?: string; textColor?: string; letter?: string }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: color ?? tintFor(name), alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: font.display, fontWeight: '700', fontSize: size * 0.42, color: textColor ?? (color ? '#fff' : C.ink) }}>
        {letter ?? name.charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}

export function ProgressBar({ value }: { value: number }) {
  return <View style={s.bar}><View style={[s.barFill, { width: `${Math.max(3, Math.min(100, value))}%` }]} /></View>;
}

export function Notice({ children, tone = 'green' }: { children: ReactNode; tone?: 'green' | 'warn' | 'red' }) {
  const bg = tone === 'green' ? C.accentSoft : tone === 'warn' ? C.warnSoft : C.dangerSoft;
  const fg = tone === 'green' ? C.accentDark : tone === 'warn' ? '#6B3A06' : C.danger;
  return <View style={[s.notice, { backgroundColor: bg }]}><Text style={{ color: fg, fontSize: 13, lineHeight: 19 }}>{children}</Text></View>;
}

export const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  frame: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  content: { padding: 24, paddingTop: 12, gap: 16, flexGrow: 1 },
  footer: { paddingHorizontal: 24, paddingBottom: 16, paddingTop: 8, gap: 8 },
  stepHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 12 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  track: { flex: 1, height: 4, borderRadius: 2, backgroundColor: '#E3E5DF', overflow: 'hidden' },
  trackFill: { height: 4, backgroundColor: C.accent },
  stepNo: { width: 36, textAlign: 'right', fontSize: 12, fontWeight: '600', color: C.muted },
  h1: { fontFamily: font.display, fontSize: 28, fontWeight: '700', letterSpacing: -0.5, color: C.ink },
  p: { fontSize: 15, lineHeight: 22, color: C.ink2 },
  small: { fontSize: 12, lineHeight: 17, color: C.muted },
  btn: { minHeight: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  btnPrimary: { backgroundColor: C.accent },
  btnSecondary: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
  btnGhost: { backgroundColor: 'transparent', minHeight: 44 },
  btnTextPrimary: { color: '#fff', fontSize: 16, fontWeight: '600' },
  btnText: { color: C.accent, fontSize: 15, fontWeight: '600' },
  card: { backgroundColor: C.card, borderRadius: 18, overflow: 'hidden' },
  badge: { alignSelf: 'flex-start', fontSize: 11, fontWeight: '600', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: 'hidden' },
  bar: { height: 8, borderRadius: 4, backgroundColor: '#E3E5DF', overflow: 'hidden' },
  barFill: { height: 8, backgroundColor: C.accent },
  notice: { borderRadius: 14, padding: 14 },
  input: {
    height: 50, borderRadius: 14, borderWidth: 1, borderColor: '#C4C8C0', backgroundColor: C.card, paddingHorizontal: 14, fontSize: 16, color: C.ink,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  label: { fontSize: 13, fontWeight: '500', color: C.ink2, marginBottom: 6 },
});
