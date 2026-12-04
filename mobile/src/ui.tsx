import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native'
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg'
import { Ionicons } from '@expo/vector-icons'
import { Image } from 'expo-image'
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated'
import { useEffect, useState, type ComponentProps, type ReactNode, type Ref } from 'react'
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
// Glass tokens (site glass panels over the warm wash)
export const G = {
  line: 'rgba(10,46,47,0.12)', panel: 'rgba(255,255,255,0.72)', ring: 'rgba(255,255,255,0.55)', edge: 'rgba(255,255,255,0.85)',
  header: 'rgba(255,255,255,0.84)', dock: 'rgba(255,255,255,0.8)', active: 'rgba(255,255,255,0.92)', field: 'rgba(255,255,255,0.65)', chip: 'rgba(255,255,255,0.5)',
}
// Android draws elevation as an opaque grey slab under translucent fills, so glass keeps its shadow on iOS only
export const glassShadow = Platform.select({
  ios: { shadowColor: C.bgDark, shadowOpacity: .18, shadowOffset: { width: 0, height: 12 }, shadowRadius: 24 },
  default: { elevation: 0 },
})
const washSpots = [
  { id: 'w1', color: '#BFE3E0', cx: .12, cy: .08, rx: .6, ry: .55, fade: .6 },
  { id: 'w2', color: '#F6D7B0', cx: .92, cy: .18, rx: .55, ry: .5, fade: .62 },
  { id: 'w3', color: '#CFE9E4', cx: .7, cy: 1, rx: .7, ry: .6, fade: .6 },
]
// Site background wash: warm base with three soft radial colour pools
export function Wash() {
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    <Svg width="100%" height="100%">
      <Defs>{washSpots.map(w => <RadialGradient key={w.id} id={w.id} gradientUnits="objectBoundingBox" cx={w.cx} cy={w.cy} rx={w.rx} ry={w.ry} fx={w.cx} fy={w.cy}>
        <Stop offset={0} stopColor={w.color} stopOpacity={1} /><Stop offset={w.fade} stopColor={w.color} stopOpacity={0} />
      </RadialGradient>)}</Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill={C.bgAlt} />
      {washSpots.map(w => <Rect key={w.id} x="0" y="0" width="100%" height="100%" fill={`url(#${w.id})`} />)}
    </Svg>
  </View>
}
export const shadow = { shadowColor: C.teal, shadowOpacity: .08, shadowOffset: { width: 0, height: 4 }, shadowRadius: 12, elevation: 2 }
export function Icon({ name, color = C.teal, size = 22 }: { name: ComponentProps<typeof Ionicons>['name']; color?: string; size?: number }) {
  return <Ionicons name={name} color={color} size={size} />
}
// Motion tokens: decelerate curve for things entering, standard curve for things moving, one no-bounce spring
export const MOTION = {
  enter: Easing.bezier(0.05, 0.7, 0.1, 1),
  move: Easing.bezier(0.2, 0, 0, 1),
  // damping 26 / stiffness 380 is slightly under-damped on its own; clamping removes the overshoot
  spring: { damping: 26, stiffness: 380, mass: 1, overshootClamping: true },
} as const
// Shared press feedback: quick scale down on the move curve, spring back with the no-bounce spring
const pressIn = { duration: 80, easing: MOTION.move }
export function PressableScale({ containerStyle, onPressIn, onPressOut, ...props }: PressableProps & { containerStyle?: StyleProp<ViewStyle> }) {
  const scale = useSharedValue(1)
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }))
  return <Animated.View style={[containerStyle, animated]}>
    <Pressable {...props}
      onPressIn={e => { scale.value = withTiming(0.97, pressIn); onPressIn?.(e) }}
      onPressOut={e => { scale.value = withSpring(1, MOTION.spring); onPressOut?.(e) }} />
  </Animated.View>
}
export function Button({ title, onPress, secondary, busy, disabled, icon }: { title: string; onPress: () => void; secondary?: boolean; busy?: boolean; disabled?: boolean; icon?: ComponentProps<typeof Ionicons>['name'] }) {
  const color = secondary ? C.teal : C.white
  return <PressableScale accessibilityRole="button" accessibilityState={{ disabled: !!disabled || !!busy }} disabled={busy || disabled} onPress={onPress}
    style={({ pressed }) => [s.button, secondary && s.secondary, (pressed || busy || disabled) && { opacity: .65 }]}>
    {busy ? <ActivityIndicator color={color} /> : <View style={[s.row, { gap: 8 }]}>
      {icon && <Animated.View entering={FadeIn.duration(220).easing(MOTION.enter)}><Icon name={icon} color={color} size={20} /></Animated.View>}
      <Text style={[s.buttonText, secondary && { color: C.teal }]}>{title}</Text>
    </View>}
  </PressableScale>
}
function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w))
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || '?').slice(0, 2)).toUpperCase()
}
// Company logo with disk/memory caching; initials tile when missing or broken.
// failedUri (rather than a boolean) keeps the fallback correct when FlashList recycles the cell for another job.
export function CompanyLogo({ name, uri }: { name: string; uri?: string | null }) {
  const [failedUri, setFailedUri] = useState<string | null>(null)
  if (uri && failedUri !== uri) return <Image source={{ uri }} recyclingKey={uri} cachePolicy="memory-disk" transition={150} contentFit="cover"
    style={{ height: 44, width: 44, borderRadius: 12 }} onError={() => setFailedUri(uri)} accessibilityIgnoresInvertColors />
  return <View style={{ height: 44, width: 44, borderRadius: 12, backgroundColor: C.wash, borderWidth: StyleSheet.hairlineWidth, borderColor: G.line, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ fontFamily: F.semibold, color: C.teal, fontSize: 15 }}>{initials(name)}</Text>
  </View>
}
// Slow opacity pulse for loading placeholders (1.4s loop); static when the OS asks for reduced motion
export function usePulse() {
  const reduced = useReducedMotion()
  const opacity = useSharedValue(1)
  useEffect(() => {
    if (reduced) { opacity.value = 0.8; return }
    opacity.value = withRepeat(withSequence(withTiming(0.55, { duration: 700, easing: Easing.inOut(Easing.quad) }), withTiming(1, { duration: 700, easing: Easing.inOut(Easing.quad) })), -1)
  }, [reduced])
  return useAnimatedStyle(() => ({ opacity: opacity.value }))
}
const bone = { backgroundColor: 'rgba(10,46,47,0.07)', borderRadius: 8 }
export function SkeletonCard() {
  const pulse = usePulse()
  return <Animated.View accessible={false} importantForAccessibility="no-hide-descendants" style={[s.card, pulse]}>
    <View style={s.row}><View style={[bone, { width: 44, height: 44, borderRadius: 12 }]} />
      <View style={{ flex: 1, gap: 8 }}><View style={[bone, { width: '55%', height: 12 }]} /><View style={[bone, { width: '35%', height: 10 }]} /></View></View>
    <View style={[bone, { width: '80%', height: 18 }]} />
    <View style={s.row}><View style={[bone, { width: 76, height: 26, borderRadius: 30 }]} /><View style={[bone, { width: 56, height: 26, borderRadius: 30 }]} /></View>
  </Animated.View>
}
export function SkeletonBlock({ height = 120 }: { height?: number }) {
  const pulse = usePulse()
  return <Animated.View accessible={false} importantForAccessibility="no-hide-descendants" style={[s.card, { height }, pulse]} />
}
export function Field({ label, error, ref, ...props }: TextInputProps & { label: string; error?: string; ref?: Ref<TextInput> }) {
  return <View style={{ gap: 8 }}><Text style={s.label}>{label}</Text><TextInput ref={ref} accessibilityLabel={label} placeholderTextColor={C.muted} {...props} style={[s.input, props.multiline && { minHeight: 120, textAlignVertical: 'top' }, props.style]} />
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}</View>
}
export function Empty({ title, body, children, full, icon = 'briefcase-outline' }: { title: string; body: string; children?: ReactNode; full?: boolean; icon?: ComponentProps<typeof Ionicons>['name'] }) {
  const panel = <View style={[s.card, s.empty]}><Icon name={icon} size={52} /><Text style={s.h2}>{title}</Text><Text style={[s.body, { textAlign: 'center' }]}>{body}</Text>{children}</View>
  return full ? <View style={{ padding: 22 }}>{panel}</View> : panel
}
export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' }, content: { padding: 22, gap: 20, paddingBottom: 40 },
  h1: { fontFamily: F.headingBold, fontSize: 34, lineHeight: 41, letterSpacing: -.5, color: C.ink },
  h2: { fontFamily: F.heading, fontSize: 21, lineHeight: 28, letterSpacing: -.2, color: C.ink },
  body: { fontFamily: F.body, fontSize: 16, lineHeight: 25, color: C.muted }, eyebrow: { fontFamily: F.semibold, fontSize: 11, letterSpacing: 1.8, color: C.teal },
  card: { backgroundColor: G.panel, borderRadius: 22, padding: 20, borderWidth: 1, borderColor: G.ring, borderTopColor: G.edge, gap: 13, ...glassShadow },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 }, label: { fontFamily: F.semibold, fontSize: 14, color: C.ink },
  input: { fontFamily: F.body, backgroundColor: G.field, borderWidth: 1, borderColor: G.ring, borderRadius: 12, padding: 15, fontSize: 16, color: C.ink },
  button: { backgroundColor: C.teal, borderRadius: 12, minHeight: 52, alignItems: 'center', justifyContent: 'center', padding: 14 },
  secondary: { backgroundColor: C.wash }, buttonText: { fontFamily: F.semibold, color: C.white, fontSize: 16 },
  pill: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 30, backgroundColor: C.wash },
  chip: { backgroundColor: G.chip, borderWidth: 1, borderColor: G.ring }, pillActive: { backgroundColor: C.teal, borderColor: C.teal },
  pillText: { fontFamily: F.medium, color: C.teal, fontSize: 12 }, empty: { alignItems: 'center', padding: 28, gap: 16 },
  error: { fontFamily: F.medium, color: C.red, backgroundColor: G.panel, borderWidth: 1, borderColor: G.ring, padding: 14, borderRadius: 12, fontSize: 15, overflow: 'hidden' },
  link: { fontFamily: F.medium, color: C.teal },
})
