import { memo, useCallback, useEffect, useMemo, useRef, useState, type Ref } from 'react'
import Animated, { FadeIn } from 'react-native-reanimated'
import { Alert, Keyboard, Modal, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View, type TextInput } from 'react-native'
import { FlashList, type FlashListRef, type ListRenderItem } from '@shopify/flash-list'
import * as Haptics from 'expo-haptics'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { api, db, SITE } from './client'
import { useAccount } from './Auth'
import { clean, getJobCategories, getJobs, jobType, parseDescription, postedLabel, salary, sorts, types, type CategoryCount, type DescriptionParts, type Job, type JobSort } from './jobs'
import { markApplied, markSaved, useJobState } from './jobState'
import { useReconnectRetry } from './connectivity'
import { clearRecentSearches, loadRecentSearches, recordSearch, removeRecentSearch, useRecentSearches } from './recentSearches'
import { FilterSheet, type JobFilters } from './FilterSheet'
import { SortSheet } from './SortSheet'
import { Button, C, CompanyLogo, Empty, F, Field, G, glassShadow, hitSlopFor, Icon, ICON, LINK_HEIGHT, MOTION, PressableScale, s, SIZE, SkeletonCard, SPACE, TYPE, useSkeletonGate, Wash } from './ui'

// Saved and Applications status pills: one restrained treatment per tone, on the shared small pill shape.
// neutral: glass (Applied); teal: light teal tint (Viewed, Interview); muted: quiet grey (Not selected, Closed, No longer available)
export type ChipTone = 'neutral' | 'teal' | 'muted'
export type StatusChip = { label: string; tone: ChipTone }
const chipTone: Record<ChipTone, { box: object; text: object }> = {
  neutral: { box: s.chip, text: { color: C.ink } },
  teal: { box: { backgroundColor: 'rgba(13,115,119,0.12)' }, text: { color: C.dark } },
  muted: { box: { backgroundColor: 'rgba(10,46,47,0.06)' }, text: { color: C.muted } },
}
export function StatusPill({ chip }: { chip: StatusChip }) {
  const tone = chipTone[chip.tone]
  return <View style={[s.pill, tone.box]}><Text style={[s.pillText, tone.text]}>{chip.label}</Text></View>
}
export const UNAVAILABLE_NOTE = 'This job is no longer available.'
// Unsave control for rows that cannot open their detail (where the in-page save button lives)
export function RemoveSaved({ onRemove }: { onRemove: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Remove from saved jobs" hitSlop={hitSlopFor(ICON.md)} onPress={onRemove}
    style={({ pressed }) => pressed && { opacity: .5 }}><Icon name="bookmark" size={ICON.md} /></Pressable>
}

// `unavailable`: the listing is closed or expired. The card renders muted, a tap shows a short inline note instead of
// opening the detail, and `onRemove` (Saved only) keeps an unsave control on the row. `chip` and `date` are the
// Applications status pill and applied date; `status` stays the warm Applied pill used by the feed and Saved.
export const JobCard = memo(function JobCard({ job, open, status, chip, date, unavailable, onRemove }: {
  job: Job; open: (job: Job) => void; status?: string; chip?: StatusChip; date?: string; unavailable?: boolean; onRemove?: () => void
}) {
  const [note, setNote] = useState(false)
  const onPress = useCallback(() => unavailable ? setNote(x => !x) : open(job), [open, job, unavailable])
  // Every line renders only when its trimmed value is non-empty; the card's gap closes up around hidden lines
  const company = clean(job.company?.company_name) || 'Employer', location = clean(job.location), title = clean(job.title)
  const type = jobType(job), pay = salary(job)
  const dim = unavailable && { color: C.muted }
  return <PressableScale accessibilityRole="button" accessibilityLabel={unavailable ? `${job.title} at ${company}, no longer available` : `View ${job.title} at ${company}`} onPress={onPress} style={({ pressed }) => [s.card, pressed && { backgroundColor: C.wash }]}>
    <View style={s.row}>
      <View style={unavailable && { opacity: .55 }}><CompanyLogo name={company} uri={job.company?.logo_url} /></View>
      <View style={{ flex: 1 }}><Text style={[s.label, dim]}>{company}</Text>{!!location && <Text style={s.meta}>{location}</Text>}</View>
      {onRemove ? <RemoveSaved onRemove={onRemove} /> : !unavailable && <Icon name="arrow-up-right-box-outline" size={ICON.md} />}
    </View>
    {!!title && <Text style={[s.cardTitle, dim]}>{title}</Text>}
    {(!!type || !!status || !!chip || unavailable || job.is_featured) && <View style={[s.row, { flexWrap: 'wrap' }]}>
      {!!type && <View style={[s.pill, unavailable && { opacity: .7 }]}><Text style={s.pillText}>{type}</Text></View>}
      {!!chip && <StatusPill chip={chip} />}
      {!!status && <View style={[s.pill, { backgroundColor: '#FFF1DD' }]}><Text style={s.pillText}>{status}</Text></View>}
      {unavailable && !chip && <StatusPill chip={{ label: 'No longer available', tone: 'muted' }} />}
      {job.is_featured && !unavailable && <Text style={s.eyebrow}>FEATURED</Text>}
    </View>}
    {!!pay && <Text style={s.meta}>{pay}</Text>}
    {!!date && <Text style={s.meta}>{date}</Text>}
    {unavailable && note && <Text accessibilityLiveRegion="polite" style={s.meta}>{UNAVAILABLE_NOTE}</Text>}
  </PressableScale>
})
const skeletons = <View style={{ gap: SPACE.stack }}>{[0, 1, 2, 3, 4].map(i => <SkeletonCard key={i} />)}</View>
const Separator = () => <View style={{ height: SPACE.stack }} />
const SEARCH_DEBOUNCE = 250

// A category picked on Home (empty category = "All jobs", a full filter reset). `id` changes on every tap so each request is applied once.
export type CategoryRequest = { id: number; category: string }

export function JobsScreen({ open, searchRef, categoryRequest, active = true }: { open: (job: Job) => void; searchRef?: Ref<TextInput>; categoryRequest?: CategoryRequest | null; active?: boolean }) {
  const jobState = useJobState()
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [type, setType] = useState('')
  const [category, setCategory] = useState(() => categoryRequest?.category ?? '')
  // Sort lives beside the filters: same screen state (survives feed -> detail -> back), same query, same reset to the top
  const [sort, setSort] = useState<JobSort>('recent')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sortOpen, setSortOpen] = useState(false)
  const [focused, setFocused] = useState(false)
  const listRef = useRef<FlashListRef<Job>>(null)
  const handledRequest = useRef(categoryRequest?.id ?? 0)
  const [jobs, setJobs] = useState<Job[]>([])
  const [count, setCount] = useState(0)
  const [page, setPage] = useState(0)
  const [busy, setBusy] = useState(false)
  const [pulling, setPulling] = useState(false)
  const [error, setError] = useState('')
  // Request sequence number: only the newest request may write results, so a slow older search never overwrites a newer one
  const generation = useRef(0)
  const lastFilter = useRef(`${type}|${category}|${sort}`)
  async function load(next = 0) {
    const version = ++generation.current
    setBusy(true); setError('')
    try {
      const result = await getJobs(query, type, next, category, sort)
      if (version !== generation.current) return
      setJobs(old => next ? [...old, ...result.jobs] : result.jobs); setCount(result.count); setPage(next)
    } catch (e) { if (version === generation.current) setError((e as Error).message) }
    finally { if (version === generation.current) setBusy(false) }
  }
  useEffect(() => {
    // Filter changes reset to skeletons as before; live search keeps current results on screen until the new ones land
    const filter = `${type}|${category}|${sort}`
    if (lastFilter.current !== filter) { lastFilter.current = filter; setJobs([]); setCount(0) }
    void load()
    return () => { generation.current++ }
  }, [query, type, category, sort])
  // Category from Home: show only that category (or all categories when empty), drop the type filter and search text, back to the top
  useEffect(() => {
    if (!categoryRequest || categoryRequest.id === handledRequest.current) return
    handledRequest.current = categoryRequest.id
    setCategory(categoryRequest.category); setType(''); setText(''); setQuery('')
    setSheetOpen(false); setSortOpen(false)
    listRef.current?.scrollToOffset({ offset: 0, animated: false })
  }, [categoryRequest])
  // Filter sheet "Show N jobs": apply the draft as-is and go back to the top of the list
  const applyFilters = useCallback((next: JobFilters) => {
    setSheetOpen(false); setType(next.type); setCategory(next.category)
    listRef.current?.scrollToOffset({ offset: 0, animated: false })
  }, [])
  const closeSheet = useCallback(() => setSheetOpen(false), [])
  // Sort menu: a new order reloads from page 0 (the feed is server-paginated) and goes back to the top
  const pickSort = useCallback((next: JobSort) => {
    setSortOpen(false); setSort(next)
    listRef.current?.scrollToOffset({ offset: 0, animated: false })
  }, [])
  const closeSort = useCallback(() => setSortOpen(false), [])
  const activeFilters = (type ? 1 : 0) + (category ? 1 : 0)
  // Live search: typing settles for 250ms before searching. The search button / return key submit immediately.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), SEARCH_DEBOUNCE)
    return () => clearTimeout(timer)
  }, [text])
  const submit = () => setQuery(text.trim())
  // Recent searches: a settled query of 2+ characters that runs is stored silently (this screen does not subscribe)
  useEffect(() => { void loadRecentSearches() }, [])
  useEffect(() => { if (query.length >= 2) recordSearch(query) }, [query])
  // Search landing: field focused, nothing typed and no filter applied. Typing, a filter or blur brings the feed back.
  const landing = focused && !text && !type && !category
  const pickRecent = useCallback((term: string) => {
    recordSearch(term); setText(term); setQuery(term); Keyboard.dismiss()
    listRef.current?.scrollToOffset({ offset: 0, animated: false })
  }, [])
  const pickCategory = useCallback((next: string) => {
    recordSearch(next); Keyboard.dismiss(); applyFilters({ type: '', category: next })
  }, [applyFilters])
  // Back online: rerun the first page once if the last load failed or nothing has loaded yet
  useReconnectRetry(active, () => !!error || !jobs.length, () => { void load() })
  const renderItem = useCallback<ListRenderItem<Job>>(({ item }) => <JobCard job={item} open={open} status={jobState.applied.has(item.id) ? 'Applied' : undefined} />, [open, jobState.applied])
  // First load (nothing to show yet): skeleton cards instead of spinner + status text. Refreshes keep the list on screen.
  // A pull on an empty result keeps the empty state instead of flashing skeletons.
  // The gate skips skeletons for loads under 250ms and holds shown ones for at least 450ms (results wait behind it).
  const firstLoad = busy && !jobs.length && !error && !pulling
  const skeleton = useSkeletonGate(firstLoad)
  const clearFilters = () => { setText(''); setQuery(''); setType(''); setCategory('') }
  const filtered = !!(query || type || category)
  const blockers = [query && `"${query}"`, type && (types[type] || type), category].filter(Boolean).join(', ')
  const empty = filtered
    ? <Empty icon="search-outline" title={query ? 'No jobs match your search' : 'No jobs match these filters'} body={`Nothing found for ${blockers}. Try changing or clearing them.`}><Button title="Clear filters" onPress={clearFilters} /></Empty>
    : <Empty icon="briefcase-outline" title="No jobs posted yet" body="New opportunities will appear here as employers post them." />
  return <><FlashList ref={listRef} data={landing || skeleton ? [] : jobs} keyExtractor={j => j.id} renderItem={renderItem} extraData={jobState.applied}
    contentContainerStyle={{ padding: SPACE.gutter, paddingBottom: SPACE.huge }} ItemSeparatorComponent={Separator}
    refreshControl={<RefreshControl refreshing={pulling} tintColor={C.teal} colors={[C.teal]} onRefresh={() => { setPulling(true); void load().finally(() => setPulling(false)) }} />}
    keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
    ListHeaderComponent={<View style={{ gap: SPACE.stack, marginBottom: SPACE.stack }}>
      <Text style={[s.eyebrow, s.onWash]}>YOUR NEXT CHAPTER</Text><Text style={s.h1}>Good work.{'\n'}Closer to home.</Text>
      <Text style={s.body}>Find your next opportunity in Antigua & Barbuda.</Text>
      <View style={[s.row, { alignItems: 'flex-end', gap: SPACE.sm }]}><View style={{ flex: 1 }}><Field ref={searchRef} label="Search jobs" value={text} onChangeText={setText} placeholder="Role, company or keyword" returnKeyType="search" onSubmitEditing={submit} autoCorrect={false}
          clearButtonMode="while-editing" onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} /></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Search" onPress={submit} style={[s.button, { width: SIZE.control, paddingHorizontal: 0 }]}><Icon name="search" color={C.white} size={ICON.md} /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={activeFilters ? `Filter, ${activeFilters}` : 'Filter'} onPress={() => setSheetOpen(true)}
          style={({ pressed }) => [s.button, s.chip, styles.filterButton, pressed && { backgroundColor: G.active }]}>
          <Icon name="options-outline" size={ICON.md} /><Text style={[s.buttonText, { color: C.teal }]}>Filter</Text>
          {activeFilters > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{activeFilters}</Text></View>}
        </Pressable></View>
      {activeFilters > 0 && <View style={[s.row, { flexWrap: 'wrap', gap: SPACE.sm }]}>
        {!!category && <FilterChip label={`Category: ${category}`} onRemove={() => setCategory('')} />}
        {!!type && <FilterChip label={`Job type: ${types[type] || type}`} onRemove={() => setType('')} />}
      </View>}
      {!landing && <><View style={[s.row, { justifyContent: 'space-between', minHeight: 20 }]}>{firstLoad || skeleton ? <View style={{ flex: 1 }} /> : <Text style={[s.label, { flexShrink: 1 }]} numberOfLines={1}>{busy ? 'Finding opportunities…' : `${count} ${count === 1 ? 'opportunity' : 'opportunities'}`}</Text>}
        <View style={[s.row, { gap: SPACE.lg }]}>
          {filtered && <Pressable accessibilityRole="button" onPress={clearFilters} hitSlop={hitSlopFor(LINK_HEIGHT)}><Text style={[s.link, s.onWash]}>Clear filters</Text></Pressable>}
          <Pressable accessibilityRole="button" accessibilityLabel={`Sort, ${sorts[sort]}`} onPress={() => setSortOpen(true)} hitSlop={hitSlopFor(LINK_HEIGHT)}
            style={({ pressed }) => [s.row, { gap: 2 }, pressed && { opacity: .6 }]}>
            <Text style={[s.meta, { color: C.ink }]}>{sorts[sort]}</Text><Icon name="chevron-down" size={ICON.sm} color={C.muted} />
          </Pressable>
        </View></View>
      {!!error && <><Text accessibilityRole="alert" style={s.error}>{error}</Text><Button secondary title="Try again" onPress={() => load()} /></>}</>}
    </View>}
    ListEmptyComponent={landing ? <SearchLanding onRecent={pickRecent} onCategory={pickCategory} /> : skeleton ? skeletons : !firstLoad && !error ? empty : null}
    ListFooterComponent={landing || skeleton || !count ? null : jobs.length < count ? <Button secondary busy={busy} title="Load more jobs" onPress={() => load(page + 1)} />
      : error ? null : <Text style={[s.caption, styles.endOfList]}>{`You have seen ${count === 1 ? '' : 'all '}${count} ${filtered ? 'matching ' : ''}${count === 1 ? 'job' : 'jobs'}`}</Text>}
    ListFooterComponentStyle={{ paddingTop: SPACE.stack }}
  />
    <SortSheet visible={sortOpen} value={sort} onPick={pickSort} onClose={closeSort} />
    <FilterSheet visible={sheetOpen} applied={{ type, category }} query={query} appliedCount={busy || error ? null : count} onApply={applyFilters} onClose={closeSheet} />
  </>
}
// Removable chip for one active filter; the x clears just that filter
function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`${label}. Remove filter`} onPress={onRemove} hitSlop={6}
    style={[s.pill, s.pillActive, s.row, { gap: SPACE.xs, paddingVertical: SPACE.sm, maxWidth: '100%' }]}>
    <Text style={[s.pillText, { color: C.white, flexShrink: 1 }]} numberOfLines={1}>{label}</Text><Icon name="close" color={C.white} size={ICON.sm} />
  </Pressable>
}
// Popular categories survive between landings so a reopened landing shows them at once, then refreshes quietly
let categoryCache: CategoryCount[] | null = null
// Search landing (focused, empty search): the user's recent searches and the top 6 categories by live job count.
// A section with nothing to show is left out entirely, so with no recents and no categories the area stays empty.
const SearchLanding = memo(function SearchLanding({ onRecent, onCategory }: { onRecent: (term: string) => void; onCategory: (category: string) => void }) {
  const recents = useRecentSearches()
  const [categories, setCategories] = useState(categoryCache)
  useEffect(() => {
    let live = true
    getJobCategories().then(list => { categoryCache = list; if (live) setCategories(list) }).catch(() => {})
    return () => { live = false }
  }, [])
  const popular = (categories ?? []).slice(0, 6)
  return <View style={{ gap: SPACE.stack }}>
    {recents.length > 0 && <>
      <View style={[s.row, s.section, { justifyContent: 'space-between' }]}>
        <Text accessibilityRole="header" style={s.h2}>Recent searches</Text>
        <Pressable accessibilityRole="button" onPress={clearRecentSearches} hitSlop={hitSlopFor(LINK_HEIGHT)}><Text style={[s.link, s.onWash, { fontSize: TYPE.label.fontSize }]}>Clear all</Text></Pressable>
      </View>
      <View style={[s.card, styles.recentCard]}>
        {recents.map((term, i) => <View key={term.toLowerCase()} style={[s.row, styles.recentRow, i > 0 && styles.recentDivider]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Search ${term}`} onPress={() => onRecent(term)}
            style={({ pressed }) => [s.row, styles.recentHit, pressed && { opacity: .6 }]}>
            <Icon name="time-outline" size={ICON.md} color={C.muted} />
            <Text style={[s.body, { color: C.ink, flex: 1 }]} numberOfLines={1}>{term}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${term}`} onPress={() => removeRecentSearch(term)} hitSlop={hitSlopFor(ICON.md)}>
            <Icon name="close" size={ICON.md} color={C.muted} />
          </Pressable>
        </View>)}
      </View>
    </>}
    {popular.length > 0 && <>
      <View style={[s.row, s.section]}><Text accessibilityRole="header" style={s.h2}>Popular categories</Text></View>
      <View style={[s.row, { flexWrap: 'wrap', gap: SPACE.sm }]}>
        {popular.map(item => <Pressable key={item.category} accessibilityRole="button" accessibilityLabel={`${item.category}, ${item.count} ${item.count === 1 ? 'job' : 'jobs'}`}
          onPress={() => onCategory(item.category)} hitSlop={hitSlopFor(CHIP_HEIGHT, 44)}
          style={({ pressed }) => [s.pill, s.chip, s.row, { gap: SPACE.sm, paddingVertical: SPACE.sm, maxWidth: '100%' }, pressed && { backgroundColor: G.active }]}>
          <Text style={[s.pillText, { fontFamily: F.semibold, flexShrink: 1 }]} numberOfLines={1}>{item.category}</Text>
          <Text style={[s.caption, { color: C.muted }]}>{item.count}</Text>
        </Pressable>)}
      </View>
    </>}
  </View>
})
// Category chip height: 8pt padding either side of the 16pt caption line plus the 1pt chip border
const CHIP_HEIGHT = SPACE.sm * 2 + TYPE.caption.lineHeight + 2
// Sectioned description: About (the intro, when there is one) plus one tab per listing heading. The bar scrolls
// sideways when the labels outgrow the row; switching swaps the content with the standard enter fade, and onSwitch
// gets this block's offset in the scroll content so the screen can return to the top of it.
function DescriptionTabs({ parts, onSwitch }: { parts: DescriptionParts; onSwitch: (y: number) => void }) {
  const tabs = useMemo(() => [...(parts.intro ? [{ title: 'About', body: parts.intro }] : []), ...parts.sections], [parts])
  const [selected, setSelected] = useState(0)
  const y = useRef(0)
  const switched = useRef(false) // no fade on first render, only when the reader changes tab
  const tab = tabs[Math.min(selected, tabs.length - 1)]
  return <View style={{ gap: SPACE.stack }} onLayout={e => { y.current = e.nativeEvent.layout.y }}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist"
      style={{ marginHorizontal: -SPACE.gutter }} contentContainerStyle={{ paddingHorizontal: SPACE.gutter, gap: SPACE.sm }}>
      {tabs.map((t, i) => {
        const active = t === tab
        return <Pressable key={i} accessibilityRole="tab" accessibilityState={{ selected: active }} hitSlop={hitSlopFor(TAB_HEIGHT, 44)}
          onPress={() => { if (active) return; switched.current = true; setSelected(i); onSwitch(y.current) }}
          style={({ pressed }) => [s.pill, s.chip, active && s.pillActive, { paddingVertical: SPACE.sm }, pressed && !active && { backgroundColor: C.wash }]}>
          <Text style={[s.pillText, { fontFamily: F.semibold }, active && { color: C.white }]} numberOfLines={1}>{t.title}</Text>
        </Pressable>
      })}
    </ScrollView>
    <Animated.View key={tab.title} entering={switched.current ? FadeIn.duration(220).easing(MOTION.enter) : undefined}>
      <Text selectable style={[s.body, { color: C.ink }]}>{tab.body}</Text>
    </Animated.View>
  </View>
}
// Tab pill height: 8pt padding either side of the 16pt caption line plus the 1pt chip border
const TAB_HEIGHT = SPACE.sm * 2 + TYPE.caption.lineHeight + 2

const styles = StyleSheet.create({
  filterButton: { flexDirection: 'row', gap: SPACE.sm },
  badge: { position: 'absolute', top: -6, right: -6, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: C.amber, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.white },
  badgeText: { fontFamily: F.bold, fontSize: TYPE.eyebrow.fontSize, color: C.white },
  recentCard: { paddingVertical: SPACE.xs, gap: 0 },
  recentRow: { minHeight: 48 },
  recentHit: { flex: 1, minHeight: 48 },
  recentDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: G.line },
  // End of feed: one quiet centred line once every result is loaded
  endOfList: { textAlign: 'center', paddingTop: SPACE.xl, paddingBottom: SPACE.sm },
})

type DetailProps = { job: Job; close: () => void; signIn: () => void; onChanged: () => void }
// The job detail itself: header, scrolling body and a sticky Apply bar. Renders immediately from the job it is given;
// the saved/applied check runs in the background and reconciles quietly.
// Saved and applied come straight from the shared store, so the detail, the feed and Home cards and the Saved tab
// all read the same truth; the optimistic flip, the server's answer and any revert are all store writes.
function JobDetailBody({ job, close, signIn, onChanged, closeIcon, bottomInset }: DetailProps & { closeIcon: 'close' | 'chevron-back'; bottomInset: number }) {
  const { session, account } = useAccount()
  const jobState = useJobState()
  const saved = jobState.saved.has(job.id), applied = jobState.applied.has(job.id)
  const [letter, setLetter] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const scrollRef = useRef<ScrollView>(null)
  const scrollY = useRef(0)
  const saveTouched = useRef(false) // user toggled save before the status fetch returned: don't overwrite their choice
  const saving = useRef(false)
  const mounted = useRef(true)
  useEffect(() => () => { mounted.current = false }, [])
  useEffect(() => {
    let active = true
    const user = session?.user.id
    if (user) void (async () => {
      const { data: profile } = await db.from('seeker_profiles').select('id').eq('user_id', user).maybeSingle()
      if (!profile) return
      const [save, application] = await Promise.all([
        db.from('saved_jobs').select('id').eq('job_id', job.id).eq('seeker_id', profile.id).maybeSingle(),
        db.from('applications').select('id').eq('job_id', job.id).eq('seeker_id', profile.id).maybeSingle(),
      ])
      if (!active) return
      if (!save.error && !saveTouched.current) markSaved(job.id, !!save.data, user)
      if (!application.error && application.data) markApplied(job.id, user)
    })().catch(() => {})
    return () => { active = false }
  }, [job.id, session?.user.id])
  async function apply() {
    if (!session) { close(); signIn(); return }
    const user = session.user.id
    setBusy('apply'); setError('')
    try {
      await api<{ saved?: boolean }>('jobs/apply', { job_id: job.id, cover_letter_text: letter.trim() })
      markApplied(job.id, user)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
      Alert.alert('Application sent', 'You can track its progress in Applications.')
      onChanged()
    } catch (e) { if (mounted.current) setError((e as Error).message) }
    finally { if (mounted.current) setBusy('') }
  }
  // Optimistic save: flip immediately with a light haptic, reconcile with the server's answer, revert on failure
  async function toggleSave() {
    if (!session) { close(); signIn(); return }
    if (saving.current) return
    const id = job.id, previous = saved, user = session.user.id
    saving.current = true; saveTouched.current = true
    markSaved(id, !previous, user); setError('')
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
    try {
      const result = await api<{ saved?: boolean }>('jobs/save', { job_id: id })
      markSaved(id, !!result.saved, user)
      onChanged()
    } catch (e) { markSaved(id, previous, user); if (mounted.current) setError((e as Error).message) }
    finally { saving.current = false }
  }
  const canApply = account?.role !== 'employer'
  // Each row renders only when its trimmed value is non-empty; content's gap closes up around hidden rows.
  // Inline meta joins only the non-empty parts, so there is never a leading, trailing or doubled separator.
  const company = clean(job.company?.company_name), title = clean(job.title), description = clean(job.description)
  // One pill per value that exists; these replace the old inline location · type line and the salary line
  const pills = [jobType(job), clean(job.category), clean(job.location), salary(job), postedLabel(job.created_at)].filter(Boolean)
  const parts = useMemo(() => parseDescription(job.description), [job.description])
  return <>
    <View style={[s.row, { paddingHorizontal: SPACE.gutter, paddingVertical: SPACE.xl, justifyContent: 'space-between' }]}>
      {/* 8pt padding around a 22pt icon draws 38pt; the slop takes the hit area to 44pt */}
      <Pressable accessibilityRole="button" accessibilityLabel="Close job details" onPress={close} hitSlop={hitSlopFor(SPACE.sm * 2 + ICON.lg)} style={{ padding: SPACE.sm }}><Icon name={closeIcon} /></Pressable><Text style={s.label}>Opportunity</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Share job" hitSlop={hitSlopFor(SPACE.sm * 2 + ICON.lg)} style={{ padding: SPACE.sm }} onPress={() => Share.share({ message: `${job.title} at ${company || 'JobLinks'}, ${SITE}/jobs/${job.id}`, url: `${SITE}/jobs/${job.id}` }).catch(() => setError('Could not open sharing.'))}><Icon name="share-outline" /></Pressable>
    </View>
    <ScrollView ref={scrollRef} onScroll={e => { scrollY.current = e.nativeEvent.contentOffset.y }} scrollEventThrottle={32}
      style={{ flex: 1 }} contentContainerStyle={[s.content, canApply && { paddingBottom: SPACE.huge + APPLY_BAR_SPACE }]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      {!!company && <Text style={[s.eyebrow, s.onWash]}>{company}</Text>}{!!title && <Text style={s.h1}>{title}</Text>}
      {pills.length > 0 && <View style={[s.row, { flexWrap: 'wrap', gap: SPACE.sm }]}>
        {pills.map((label, i) => <View key={i} style={[s.pill, s.chip]}><Text style={s.pillText}>{label}</Text></View>)}
      </View>}
      <View style={{ height: 1, backgroundColor: C.line }} />
      {parts ? <DescriptionTabs parts={parts} onSwitch={tabsY => {
        // Bring the top of the tab content back into view when the reader had scrolled past it
        if (scrollY.current > tabsY) scrollRef.current?.scrollTo({ y: tabsY, animated: false })
      }} />
        : !!description && <><Text style={[s.h2, s.section]}>About the role</Text><Text selectable style={[s.body, { color: C.ink }]}>{description}</Text></>}
      {!!clean(job.expires_at) && <Text style={s.body}>Closing date: {new Date(job.expires_at!).toLocaleDateString(undefined, { timeZone: 'UTC' })}</Text>}
      {!canApply ? <Text style={s.body}>You’re signed in as an employer. Use a job-seeker account to apply.</Text> : <>
        {!applied && session && <Field label="Introduce yourself (optional)" multiline maxLength={5000} value={letter} onChangeText={setLetter} placeholder="Tell the employer why this role interests you." />}
        {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
        <Button secondary title={saved ? 'Remove from saved jobs' : 'Save for later'} disabled={!!busy} onPress={toggleSave} />
      </>}
    </ScrollView>
    {canApply && <View style={[s.row, barStyles.bar, { paddingBottom: Math.max(SPACE.md, bottomInset) }]}>
      {/* Same toggleSave and store as the in-page button, so both always agree */}
      <PressableScale accessibilityRole="button" accessibilityLabel={saved ? 'Remove from saved jobs' : 'Save for later'} accessibilityState={{ selected: saved, disabled: !!busy }} disabled={!!busy} onPress={toggleSave}
        containerStyle={[barStyles.saveCircle, !!busy && { opacity: .65 }]}
        style={({ pressed }) => [barStyles.saveHit, pressed && { backgroundColor: C.wash }]}>
        <Icon name={saved ? 'bookmark' : 'bookmark-outline'} size={ICON.md} />
      </PressableScale>
      <View style={{ flex: 1 }}><Button title={applied ? 'Application submitted' : session ? 'Apply for this job' : 'Sign in to apply'} icon={applied ? 'checkmark-circle' : undefined} busy={busy === 'apply'} disabled={applied || !!busy} onPress={() => {
        if (!session) { close(); signIn(); return }
        Alert.alert('Send your application?', 'Your profile and introduction will be shared with the employer or JobLinks hiring team.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Send application', onPress: () => { void apply() } }])
      }} /></View>
    </View>}
  </>
}
const SAVE_SIZE = 44
const barStyles = StyleSheet.create({
  // Opaque warm base so scrolled content never shows through behind any part of the row (circle included)
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: SPACE.md, paddingHorizontal: SPACE.gutter, paddingTop: SPACE.md, backgroundColor: C.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: G.line },
  // 44pt glass circle beside Apply, drawn on the row item itself (the PressableScale wrapper). Bright glass fill,
  // teal-tinted ring with the white top edge and the chrome shadow, like the tab dock, so it reads against the bar.
  saveCircle: { width: SAVE_SIZE, height: SAVE_SIZE, flexShrink: 0, borderRadius: SAVE_SIZE / 2, backgroundColor: G.active, borderWidth: 1, borderColor: G.line, borderTopColor: G.edge, ...glassShadow },
  saveHit: { flex: 1, borderRadius: SAVE_SIZE / 2, alignItems: 'center', justifyContent: 'center' },
})
// Bar height (12 top + 52 button + 12 bottom); the safe-area part is added on top where it applies
const APPLY_BAR_SPACE = SPACE.md + SIZE.control + SPACE.md

// Stack screen variant (Find jobs tab). Lives inside the tab shell, above the tab dock, which already owns the
// home-indicator inset, so the bar uses its 12pt minimum here instead of adding the inset a second time.
export function JobDetailScreen(props: DetailProps) {
  return <View style={{ flex: 1 }}><Wash /><JobDetailBody {...props} closeIcon="chevron-back" bottomInset={0} /></View>
}

// Modal variant, kept for the Saved and Applications tabs exactly as before (full-height sheet, so the bar takes the bottom inset)
export function JobDetail({ job, close, signIn, onChanged }: { job: Job | null; close: () => void; signIn: () => void; onChanged: () => void }) {
  const insets = useSafeAreaInsets()
  if (!job) return null
  return <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
    <View style={{ flex: 1, backgroundColor: C.bg }}><Wash />
      <SafeAreaView style={s.screen} edges={['top']}>
        <JobDetailBody key={job.id} job={job} close={close} signIn={signIn} onChanged={onChanged} closeIcon="close" bottomInset={insets.bottom} />
      </SafeAreaView></View>
  </Modal>
}
