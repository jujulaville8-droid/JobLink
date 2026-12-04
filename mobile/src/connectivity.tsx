import { useEffect, useRef, useSyncExternalStore } from 'react'
import { AccessibilityInfo, Text, View } from 'react-native'
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated'
import { C, F, Icon, ICON, MOTION, SPACE, TYPE } from './ui'

// One shared NetInfo subscription for the whole app. Offline means no network at all, or a network that is
// known not to reach the internet; an unknown reachability (null, still checking) is treated as online.
let offline = false
let stop: (() => void) | null = null
const listeners = new Set<() => void>()
const isOfflineState = (state: NetInfoState) => state.isConnected === false || state.isInternetReachable === false
function subscribe(listener: () => void) {
  listeners.add(listener)
  if (!stop) stop = NetInfo.addEventListener(state => {
    const next = isOfflineState(state)
    if (next === offline) return
    offline = next
    listeners.forEach(l => l())
  })
  return () => {
    listeners.delete(listener)
    if (!listeners.size && stop) { stop(); stop = null }
  }
}
const getOffline = () => offline
export const useIsOffline = () => useSyncExternalStore(subscribe, getOffline)

// Auto retry once when connectivity comes back. If the screen is visible at that moment and needsRetry() says its
// last load failed or it has nothing yet, retry() runs. A hidden screen remembers the reconnect and checks when it next becomes visible.
export function useReconnectRetry(active: boolean, needsRetry: () => boolean, retry: () => void) {
  const isOffline = useIsOffline()
  const wasOffline = useRef(isOffline)
  const pending = useRef(false)
  const latest = useRef({ needsRetry, retry })
  latest.current = { needsRetry, retry }
  useEffect(() => {
    if (isOffline) pending.current = false
    else if (wasOffline.current) pending.current = true
    wasOffline.current = isOffline
    if (!pending.current || !active) return
    pending.current = false
    if (latest.current.needsRetry()) latest.current.retry()
  }, [isOffline, active])
}

const OFFLINE_TEXT = 'You are offline. Showing what loaded earlier.'
// Slim deep teal strip under the app header. Always mounted; its height and opacity animate between 0 and the measured
// content height so it slides open and closed without a jump. Instant when the OS asks for reduced motion.
export function OfflineBanner() {
  const isOffline = useIsOffline()
  const reduced = useReducedMotion()
  const height = useSharedValue(0)
  const progress = useSharedValue(isOffline ? 1 : 0)
  useEffect(() => {
    const target = isOffline ? 1 : 0
    progress.value = reduced ? target : withTiming(target, isOffline ? { duration: 260, easing: MOTION.enter } : { duration: 200, easing: MOTION.move })
    if (isOffline) AccessibilityInfo.announceForAccessibility(OFFLINE_TEXT)
  }, [isOffline, reduced])
  const animated = useAnimatedStyle(() => ({ height: height.value * progress.value, opacity: progress.value }))
  return <Animated.View pointerEvents="none" accessible={isOffline} accessibilityLabel={OFFLINE_TEXT} accessibilityElementsHidden={!isOffline}
    importantForAccessibility={isOffline ? 'yes' : 'no-hide-descendants'} style={[{ overflow: 'hidden', backgroundColor: C.bgDark }, animated]}>
    <View onLayout={e => { height.value = e.nativeEvent.layout.height }}
      style={{ position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingHorizontal: SPACE.gutter, paddingVertical: SPACE.sm }}>
      <Icon name="cloud-offline-outline" color={C.white} size={ICON.sm} />
      <Text style={{ flex: 1, fontFamily: F.medium, ...TYPE.meta, color: C.white }}>{OFFLINE_TEXT}</Text>
    </View>
  </Animated.View>
}
