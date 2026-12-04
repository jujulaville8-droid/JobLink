import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native'
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg'
import { Ionicons } from '@expo/vector-icons'
import { Image } from 'expo-image'
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated'
import { useEffect, useRef, useState, type ComponentProps, type ReactNode, type Ref } from 'react'
// Site design tokens (src/app/globals.css on main)
export const C = {
  teal: '#0D7377', light: '#14919B', dark: '#095355', wash: '#E6F4F5',
  amber: '#E8973E', warmHover: '#D4821F', coral: '#E76F51', coralLight: '#F4A261',
  bg: '#FAF8F5', bgAlt: '#F5F0EA', bgDark: '#0A2E2F',
  // muted darkened from #62626C so meta and secondary text clear 4.5:1 even on the bare wash pools (#F6D7B0 / #BFE3E0)
  ink: '#1A1A1A', muted: '#60606A', faint: '#666670', line: '#E8E3DB', white: '#FFFFFF', red: '#A32A2A',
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
// Layout tokens. Spacing sits on a 4 point grid; the named steps are what screens should reach for.
export const SPACE = {
  xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32, huge: 40,
  gutter: 20, // horizontal screen padding (screens, sheet, header, banners, sticky bars)
  card: 20, // internal padding of full-width cards
  tile: 16, // internal padding of compact half and third width tiles
  stack: 16, // vertical gap between cards, sections and list rows
  inner: 12, // gap between elements inside a card or tile
  section: 8, // extra space above a section header, on top of the stack gap
} as const
// Card radius 22 (site glass), compact tile 16, controls 12 (site button radius)
export const RADIUS = { sm: 8, control: 12, tile: 16, card: 22, pill: 999 } as const
export const SIZE = { control: 52, chip: 40, logo: 44, tile: 42 } as const
export const ICON = { sm: 16, md: 20, lg: 22, hero: 52 } as const
// Type scale: size and line height pairs
export const TYPE = {
  display: { fontSize: 34, lineHeight: 41 }, title: { fontSize: 21, lineHeight: 28 }, cardTitle: { fontSize: 19, lineHeight: 25 },
  body: { fontSize: 16, lineHeight: 25 }, callout: { fontSize: 15, lineHeight: 21 }, label: { fontSize: 14, lineHeight: 20 },
  meta: { fontSize: 13, lineHeight: 18 }, caption: { fontSize: 12, lineHeight: 16 }, eyebrow: { fontSize: 11 },
} as const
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
export function Icon({ name, color = C.teal, size = ICON.lg }: { name: ComponentProps<typeof Ionicons>['name']; color?: string; size?: number }) {
  return <Ionicons name={name} color={color} size={size} />
}
// Motion tokens: decelerate curve for things entering, standard curve for things moving, one no-bounce spring
export const MOTION = {
  enter: Easing.bezier(0.05, 0.7, 0.1, 1),
  move: Easing.bezier(0.2, 0, 0, 1),
  // damping 26 / stiffness 380 is slightly under-damped on its own; clamping removes the overshoot
  spring: { damping: 26, stiffness: 380, mass: 1, overshootClamping: true },
} as const
// Shared press feedback: quick scale down on the move curve, spring back with the no-bounce spring.
// Under Reduce Motion there is no scale at all; the pressed styles (background / opacity) carry the feedback.
const pressIn = { duration: 80, easing: MOTION.move }
// Pads a small inline control's hit area to the 44pt minimum without changing its drawn size
// Inline text links render about 17pt tall (14pt Inter, no fixed line height), so hitSlopFor(LINK_HEIGHT) gives 14pt all round
export const LINK_HEIGHT = 17
export const hitSlopFor = (height: number, width = height) => {
  const v = Math.max(0, Math.ceil((44 - height) / 2)), h = Math.max(0, Math.ceil((44 - width) / 2))
  return { top: v, bottom: v, left: h, right: h }
}
export function PressableScale({ containerStyle, onPressIn, onPressOut, ...props }: PressableProps & { containerStyle?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion()
  const scale = useSharedValue(1)
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }))
  return <Animated.View style={[containerStyle, animated]}>
    <Pressable {...props}
      onPressIn={e => { if (!reduced) scale.value = withTiming(0.97, pressIn); onPressIn?.(e) }}
      onPressOut={e => { scale.value = reduced ? 1 : withSpring(1, MOTION.spring); onPressOut?.(e) }} />
  </Animated.View>
}
export function Button({ title, onPress, secondary, busy, disabled, icon }: { title: string; onPress: () => void; secondary?: boolean; busy?: boolean; disabled?: boolean; icon?: ComponentProps<typeof Ionicons>['name'] }) {
  const color = secondary ? C.teal : C.white
  return <PressableScale accessibilityRole="button" accessibilityState={{ disabled: !!disabled || !!busy }} disabled={busy || disabled} onPress={onPress}
    style={({ pressed }) => [s.button, secondary && s.secondary, (pressed || busy || disabled) && { opacity: .65 }]}>
    {busy ? <ActivityIndicator color={color} /> : <View style={[s.row, { gap: SPACE.sm }]}>
      {icon && <Animated.View entering={FadeIn.duration(220).easing(MOTION.enter)}><Icon name={icon} color={color} size={ICON.md} /></Animated.View>}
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
// size defaults to the feed logo (44); larger tiles scale the initials with it
export function CompanyLogo({ name, uri, size = SIZE.logo }: { name: string; uri?: string | null; size?: number }) {
  const [failedUri, setFailedUri] = useState<string | null>(null)
  if (uri && failedUri !== uri) return <Image source={{ uri }} recyclingKey={uri} cachePolicy="memory-disk" transition={150} contentFit="cover"
    style={{ height: size, width: size, borderRadius: RADIUS.control }} onError={() => setFailedUri(uri)} accessibilityIgnoresInvertColors />
  return <View style={{ height: size, width: size, borderRadius: RADIUS.control, backgroundColor: C.wash, borderWidth: StyleSheet.hairlineWidth, borderColor: G.line, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ fontFamily: F.semibold, color: C.teal, fontSize: Math.round(TYPE.callout.fontSize * size / SIZE.logo) }}>{initials(name)}</Text>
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
export const bone = { backgroundColor: 'rgba(10,46,47,0.07)', borderRadius: RADIUS.sm }
// Skeleton timing: stay hidden for loads under `delay` ms, and once shown stay up at least `minVisible` ms so it never flickers.
// While it returns true the caller should render the skeleton instead of content (even if the data has already arrived).
export function useSkeletonGate(loading: boolean, delay = 250, minVisible = 450) {
  const [shown, setShown] = useState(false)
  const since = useRef(0)
  useEffect(() => {
    if (loading) {
      if (shown) return
      const timer = setTimeout(() => { since.current = Date.now(); setShown(true) }, delay)
      return () => clearTimeout(timer)
    }
    if (!shown) return
    const timer = setTimeout(() => setShown(false), Math.max(0, minVisible - (Date.now() - since.current)))
    return () => clearTimeout(timer)
  }, [loading, shown, delay, minVisible])
  return shown
}
// Mirrors JobCard: logo tile with company and location lines, title line, then the pill row.
// feed: type pill + second pill; saved: type pill; application: type pill + the warm status pill.
export function SkeletonCard({ variant = 'feed' }: { variant?: 'feed' | 'saved' | 'application' }) {
  const pulse = usePulse()
  return <Animated.View accessible={false} importantForAccessibility="no-hide-descendants" style={[s.card, pulse]}>
    <View style={s.row}><View style={[bone, { width: SIZE.logo, height: SIZE.logo, borderRadius: RADIUS.control }]} />
      <View style={{ flex: 1, gap: SPACE.sm }}><View style={[bone, { width: '55%', height: 12 }]} /><View style={[bone, { width: '35%', height: 10 }]} /></View></View>
    <View style={[bone, { width: '80%', height: 18 }]} />
    <View style={s.row}><View style={[bone, { width: 76, height: 28, borderRadius: RADIUS.pill }]} />
      {variant === 'feed' && <View style={[bone, { width: 56, height: 28, borderRadius: RADIUS.pill }]} />}
      {variant === 'application' && <View style={[bone, { width: 64, height: 28, borderRadius: RADIUS.pill, backgroundColor: 'rgba(232,151,62,0.16)' }]} />}
    </View>
  </Animated.View>
}
export function SkeletonBlock({ height = 120 }: { height?: number }) {
  const pulse = usePulse()
  return <Animated.View accessible={false} importantForAccessibility="no-hide-descendants" style={[s.card, { height }, pulse]} />
}
export function Field({ label, error, ref, ...props }: TextInputProps & { label: string; error?: string; ref?: Ref<TextInput> }) {
  return <View style={{ gap: SPACE.sm }}><Text style={s.label}>{label}</Text><TextInput ref={ref} accessibilityLabel={label} placeholderTextColor={C.muted} {...props} style={[s.input, props.multiline && { minHeight: 120, textAlignVertical: 'top' }, props.style]} />
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}</View>
}
export function Empty({ title, body, children, full, icon = 'briefcase-outline' }: { title: string; body: string; children?: ReactNode; full?: boolean; icon?: ComponentProps<typeof Ionicons>['name'] }) {
  const panel = <View style={[s.card, s.empty]}><Icon name={icon} size={ICON.hero} /><Text style={s.h2}>{title}</Text><Text style={[s.body, { textAlign: 'center' }]}>{body}</Text>{children}</View>
  return full ? <View style={{ padding: SPACE.gutter }}>{panel}</View> : panel
}
export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' }, content: { padding: SPACE.gutter, gap: SPACE.stack, paddingBottom: SPACE.huge },
  h1: { fontFamily: F.headingBold, ...TYPE.display, letterSpacing: -.5, color: C.ink },
  h2: { fontFamily: F.heading, ...TYPE.title, letterSpacing: -.2, color: C.ink },
  // Section header: h2 with a little extra air above it, on top of the stack gap
  section: { marginTop: SPACE.section },
  cardTitle: { fontFamily: F.heading, ...TYPE.cardTitle, letterSpacing: -.2, color: C.ink },
  body: { fontFamily: F.body, ...TYPE.body, color: C.muted }, eyebrow: { fontFamily: F.semibold, ...TYPE.eyebrow, letterSpacing: 1.8, color: C.teal },
  meta: { fontFamily: F.body, ...TYPE.meta, color: C.muted }, caption: { fontFamily: F.body, ...TYPE.caption, color: C.muted },
  card: { backgroundColor: G.panel, borderRadius: RADIUS.card, padding: SPACE.card, borderWidth: 1, borderColor: G.ring, borderTopColor: G.edge, gap: SPACE.inner, ...glassShadow },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md }, label: { fontFamily: F.semibold, ...TYPE.label, color: C.ink },
  input: { fontFamily: F.body, backgroundColor: G.field, borderWidth: 1, borderColor: G.ring, borderRadius: RADIUS.control, minHeight: SIZE.control, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md, fontSize: TYPE.body.fontSize, color: C.ink },
  button: { backgroundColor: C.teal, borderRadius: RADIUS.control, minHeight: SIZE.control, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md },
  secondary: { backgroundColor: C.wash }, buttonText: { fontFamily: F.semibold, color: C.white, fontSize: TYPE.body.fontSize },
  pill: { paddingVertical: 6, paddingHorizontal: SPACE.md, borderRadius: RADIUS.pill, backgroundColor: C.wash },
  chip: { backgroundColor: G.chip, borderWidth: 1, borderColor: G.ring }, pillActive: { backgroundColor: C.teal, borderColor: C.teal },
  pillText: { fontFamily: F.medium, color: C.teal, ...TYPE.caption }, empty: { alignItems: 'center', padding: 28, gap: SPACE.lg },
  error: { fontFamily: F.medium, color: C.red, backgroundColor: G.panel, borderWidth: 1, borderColor: G.ring, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md, borderRadius: RADIUS.control, ...TYPE.callout, overflow: 'hidden' },
  link: { fontFamily: F.medium, color: C.teal },
  // Small teal text (eyebrows, inline links) placed straight on the wash or ivory: brand teal only reaches about 4.09:1
  // over the wash pools, so it takes the dark teal (about 6.4:1). On white and glass it stays brand teal.
  onWash: { color: C.dark },
})
