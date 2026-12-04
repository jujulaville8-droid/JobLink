import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { countJobs, getJobCategories, types } from './jobs'
import { Button, C, G, hitSlopFor, Icon, LINK_HEIGHT, MOTION, RADIUS, s, SIZE, SPACE, TYPE } from './ui'

export type JobFilters = { type: string; category: string }
const COUNT_DEBOUNCE = 250
const OPEN = { duration: 320, easing: MOTION.enter }
const CLOSE = { duration: 220, easing: MOTION.move }

// Filters bottom sheet. It edits a draft copy of the applied filters: only "Show N jobs" hands the draft back,
// the close icon, backdrop and Android back all discard it. N is a live, debounced count for the current search
// plus the draft filters, from the same filter builder the list uses.
export function FilterSheet({ visible, applied, query, appliedCount, onApply, onClose }: {
  visible: boolean; applied: JobFilters; query: string; appliedCount: number | null
  onApply: (filters: JobFilters) => void; onClose: () => void
}) {
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const reduced = useReducedMotion()
  const [mounted, setMounted] = useState(visible)
  const [draft, setDraft] = useState(applied)
  const [categories, setCategories] = useState<string[] | null>(null)
  const [categoryError, setCategoryError] = useState(false)
  const [count, setCount] = useState<number | null>(appliedCount)
  const [counting, setCounting] = useState(false)
  const progress = useSharedValue(0)
  const generation = useRef(0)

  // Open: fresh draft from the applied filters, seed N with the list's own count, slide up on the UI thread.
  // Close: slide down, then unmount the Modal once the motion has finished.
  useEffect(() => {
    if (visible) {
      setDraft(applied); setCount(appliedCount); setMounted(true)
      progress.value = 0
      progress.value = reduced ? 1 : withTiming(1, OPEN)
      return
    }
    if (!mounted) return
    progress.value = reduced ? 0 : withTiming(0, CLOSE)
    const timer = setTimeout(() => setMounted(false), reduced ? 0 : CLOSE.duration)
    return () => clearTimeout(timer)
  }, [visible])

  // Same runtime category list as Home, fetched each time the sheet opens so new categories appear
  useEffect(() => {
    if (!visible) return
    let live = true
    setCategoryError(false)
    getJobCategories().then(list => { if (live) setCategories(list.map(c => c.category)) })
      .catch(() => { if (live) { setCategoryError(true); setCategories(old => old ?? []) } })
    return () => { live = false }
  }, [visible])

  // Live count: settles for 250ms after each draft change; only the newest request may write
  useEffect(() => {
    if (!visible) return
    const version = ++generation.current
    setCounting(true)
    const timer = setTimeout(() => {
      countJobs(query, draft.type, draft.category)
        .then(n => { if (version === generation.current) setCount(n) })
        .catch(() => { if (version === generation.current) setCount(null) })
        .finally(() => { if (version === generation.current) setCounting(false) })
    }, COUNT_DEBOUNCE)
    return () => { clearTimeout(timer); generation.current++ }
  }, [visible, query, draft.type, draft.category])

  const backdrop = useAnimatedStyle(() => ({ opacity: progress.value }))
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - progress.value) * height }] }))
  if (!mounted) return null

  // A category that arrived from Home but is not in the fetched list still shows, so the selection is visible
  const categoryList = categories && draft.category && !categories.includes(draft.category) ? [draft.category, ...categories] : categories ?? []
  const isDefault = !draft.type && !draft.category
  const title = count === null ? 'Show jobs' : `Show ${count} ${count === 1 ? 'job' : 'jobs'}`

  return <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(10,46,47,0.4)' }, backdrop]}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close filters" onPress={onClose} />
    </Animated.View>
    <Animated.View accessibilityViewIsModal style={[styles.sheet, { maxHeight: height * 0.86 }, sheet]}>
      <View style={styles.grabber} />
      <View style={[s.row, { justifyContent: 'space-between', paddingHorizontal: SPACE.gutter, paddingTop: SPACE.sm, paddingBottom: SPACE.xs }]}>
        <Text accessibilityRole="header" style={s.h2}>Filters</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close filters" onPress={onClose} hitSlop={8} style={{ padding: SPACE.sm }}><Icon name="close" /></Pressable>
      </View>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: SPACE.gutter, paddingTop: SPACE.sm, paddingBottom: SPACE.xl, gap: SPACE.md }}>
        <Text style={s.label}>Category</Text>
        <View style={styles.options}>
          <Option label="All categories" selected={!draft.category} onPress={() => setDraft(d => ({ ...d, category: '' }))} />
          {categories === null ? <ActivityIndicator color={C.teal} style={{ alignSelf: 'flex-start', marginVertical: SPACE.sm }} />
            : categoryList.map(c => <Option key={c} label={c} selected={draft.category === c} onPress={() => setDraft(d => ({ ...d, category: c }))} />)}
        </View>
        {categoryError && <Text style={s.meta}>Could not load categories.</Text>}
        <Text style={[s.label, s.section]}>Job type</Text>
        <View style={styles.options}>
          {[['', 'All jobs'], ...Object.entries(types)].map(([value, label]) =>
            <Option key={value} label={label} selected={draft.type === value} onPress={() => setDraft(d => ({ ...d, type: value }))} />)}
        </View>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: isDefault }} disabled={isDefault} hitSlop={hitSlopFor(LINK_HEIGHT)}
          onPress={() => setDraft({ type: '', category: '' })} style={{ alignSelf: 'flex-start', marginTop: SPACE.sm, opacity: isDefault ? 0.45 : 1 }}>
          <Text style={s.link}>Reset</Text>
        </Pressable>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(SPACE.md, insets.bottom) }]}>
        <View style={{ opacity: counting ? 0.75 : 1 }}><Button title={title} onPress={() => onApply(draft)} /></View>
      </View>
    </Animated.View>
  </Modal>
}

function Option({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  // Drawn at 40pt (SIZE.chip); the slop reaches 44pt and stays inside the 8pt gap between wrapped rows
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress} hitSlop={hitSlopFor(SIZE.chip, 44)}
    style={[s.pill, styles.option, selected && s.pillActive]}>
    <Text style={[s.pillText, TYPE.label, selected && { color: C.white }]}>{label}</Text>
  </Pressable>
}

const styles = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: C.white, borderTopLeftRadius: RADIUS.card, borderTopRightRadius: RADIUS.card, overflow: 'hidden' },
  grabber: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: G.line, marginTop: SPACE.sm },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  option: { minHeight: SIZE.chip, justifyContent: 'center', paddingVertical: SPACE.sm, paddingHorizontal: SPACE.lg, backgroundColor: C.white, borderWidth: 1, borderColor: G.line },
  footer: { paddingHorizontal: SPACE.gutter, paddingTop: SPACE.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: G.line, backgroundColor: C.white },
})
