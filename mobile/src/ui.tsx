import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { ComponentProps, ReactNode } from 'react'
// Site design tokens (src/app/globals.css on main)
export const C = {
  teal: '#0D7377', light: '#14919B', dark: '#095355', wash: '#E6F4F5',
  amber: '#E8973E', warmHover: '#D4821F', coral: '#E76F51', coralLight: '#F4A261',
  bg: '#FAF8F5', bgAlt: '#F5F0EA', bgDark: '#0A2E2F',
  ink: '#1A1A1A', muted: '#62626C', faint: '#666670', line: '#E8E3DB', white: '#FFFFFF', red: '#A32A2A',
}
// Family names exported by @expo-google-fonts/fraunces and @expo-google-fonts/inter
export const F = {
  headingMedium: 'Fraunces_500Medium', heading: 'Fraunces_600SemiBold', headingBold: 'Fraunces_700Bold',
  body: 'Inter_400Regular', medium: 'Inter_500Medium', semibold: 'Inter_600SemiBold', bold: 'Inter_700Bold',
}
export const shadow = { shadowColor: C.teal, shadowOpacity: .08, shadowOffset: { width: 0, height: 4 }, shadowRadius: 12, elevation: 2 }
export function Icon({ name, color = C.teal, size = 22 }: { name: ComponentProps<typeof Ionicons>['name']; color?: string; size?: number }) {
  return <Ionicons name={name} color={color} size={size} />
}
export function Button({ title, onPress, secondary, busy, disabled }: { title: string; onPress: () => void; secondary?: boolean; busy?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled || !!busy }} disabled={busy || disabled} onPress={onPress}
    style={({ pressed }) => [s.button, secondary && s.secondary, (pressed || busy || disabled) && { opacity: .65 }]}>
    {busy ? <ActivityIndicator color={secondary ? C.teal : C.white} /> : <Text style={[s.buttonText, secondary && { color: C.teal }]}>{title}</Text>}
  </Pressable>
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return <View style={{ gap: 8 }}><Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} placeholderTextColor={C.muted} {...props} style={[s.input, props.multiline && { minHeight: 120, textAlignVertical: 'top' }, props.style]} /></View>
}
export function Empty({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return <View style={s.empty}><Icon name="briefcase-outline" size={36} /><Text style={s.h2}>{title}</Text><Text style={[s.body, { textAlign: 'center' }]}>{body}</Text>{children}</View>
}
export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg }, content: { padding: 22, gap: 20, paddingBottom: 40 },
  h1: { fontFamily: F.headingBold, fontSize: 34, lineHeight: 41, letterSpacing: -.5, color: C.ink },
  h2: { fontFamily: F.heading, fontSize: 21, lineHeight: 28, letterSpacing: -.2, color: C.ink },
  body: { fontFamily: F.body, fontSize: 16, lineHeight: 25, color: C.muted }, eyebrow: { fontFamily: F.semibold, fontSize: 11, letterSpacing: 1.8, color: C.teal },
  card: { backgroundColor: C.white, borderRadius: 16, padding: 20, borderWidth: 1, borderColor: C.line, gap: 13, ...shadow },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 }, label: { fontFamily: F.semibold, fontSize: 14, color: C.ink },
  input: { fontFamily: F.body, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 15, fontSize: 16, color: C.ink },
  button: { backgroundColor: C.teal, borderRadius: 12, minHeight: 52, alignItems: 'center', justifyContent: 'center', padding: 14 },
  secondary: { backgroundColor: C.wash }, buttonText: { fontFamily: F.semibold, color: C.white, fontSize: 16 },
  pill: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 30, backgroundColor: C.wash },
  pillText: { fontFamily: F.medium, color: C.teal, fontSize: 12 }, empty: { alignItems: 'center', padding: 28, gap: 16 },
  error: { fontFamily: F.medium, color: C.red, backgroundColor: '#FFF0ED', padding: 14, borderRadius: 10, fontSize: 15 },
  link: { fontFamily: F.medium, color: C.teal },
})
