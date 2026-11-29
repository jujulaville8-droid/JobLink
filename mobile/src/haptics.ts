import { Platform } from 'react-native'
import * as Haptics from 'expo-haptics'

/**
 * Fire and forget haptics. Web and devices without a haptic engine no-op, and
 * neither a synchronous throw nor a rejected promise can reach the UI flow.
 */
function run(fire: () => Promise<void>) {
  if (Platform.OS === 'web') return
  try { void fire().catch(() => {}) } catch {}
}
/** A tick for picking between options: tabs and the seeker/employer toggle. */
export const select = () => run(() => Haptics.selectionAsync())
/** A light tap for toggles such as saving a job. */
export const tap = () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light))
/** A success pattern for completed actions such as a sent application. */
export const success = () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success))
