import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react'
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { Image } from 'expo-image'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import type { Ionicons } from '@expo/vector-icons'
import { website } from './AccountScreens'
import { JobCard } from './JobScreens'
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated'
import { clean, getJobCategories, getJobCounts, getLatestJobs, jobType, type CategoryCount, type Job } from './jobs'
import { requestJobsIntent, useFirstName, useJobState } from './jobState'
import { useIsOffline, useReconnectRetry } from './connectivity'
import { useAccount } from './Auth'
import { bone, Button, C, CompanyLogo, F, G, glassShadow, hitSlopFor, Icon, ICON, LINK_HEIGHT, MOTION, PressableScale, RADIUS, s, SIZE, SkeletonCard, SPACE, TYPE, usePulse } from './ui'

export type HomeTarget = 'jobs' | 'saved' | 'applications' | 'account'
type IconName = ComponentProps<typeof Ionicons>['name']
const STALE_MS = 60_000 // coming back to Home refreshes quietly if the data is older than this
const LATEST_COUNT = 5, LISTING_POOL = 30 // Latest jobs shows the newest 5; Popular jobs ranks from the wider pool of the same fetch

const today = () => new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
// Device-local time of day: morning until noon, afternoon until 6pm, evening after
const greetingNow = () => { const hour = new Date().getHours(); return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening' }

// Fades in once on mount with the standard enter curve (skipped under Reduce Motion). Home stays mounted across tab
// switches, so it never replays; later text changes (the name arriving, the time of day moving on) just update in place.
function Greeting({ greeting, name }: { greeting: string; name: string }) {
  return <Animated.View entering={FadeIn.duration(220).easing(MOTION.enter).reduceMotion(ReduceMotion.System)} style={{ marginBottom: -SPACE.xs }}>
    <Text numberOfLines={1} style={{ fontFamily: F.heading, fontSize: 20, lineHeight: 26, letterSpacing: -.2, color: C.ink }}>{name ? `${greeting}, ${name}` : greeting}</Text>
  </Animated.View>
}

// Harbour photo card with a dark teal wash from the left so the white type stays legible
function Hero({ date }: { date: string }) {
  return <View style={{ height: 210, borderRadius: RADIUS.card, overflow: 'hidden', backgroundColor: C.bgDark, ...glassShadow }}>
    <Image source={require('../assets/home-hero.jpg')} contentFit="cover" transition={200} style={StyleSheet.absoluteFill}
      accessibilityLabel="St. John's harbour, Antigua" accessibilityIgnoresInvertColors />
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs><LinearGradient id="heroFade" x1="0" y1="0" x2="1" y2="0">
          <Stop offset={0} stopColor={C.bgDark} stopOpacity={0.88} />
          <Stop offset={0.65} stopColor={C.bgDark} stopOpacity={0} />
        </LinearGradient>
        <LinearGradient id="heroScrim" x1="0" y1="0" x2="0" y2="1">
          <Stop offset={0.45} stopColor={C.bgDark} stopOpacity={0} />
          <Stop offset={1} stopColor={C.bgDark} stopOpacity={0.55} />
        </LinearGradient>
        {/* Soft top scrim so the amber date reads on any part of the photo: strongest at the very top, gone by 40% */}
        <LinearGradient id="heroTopScrim" x1="0" y1="0" x2="0" y2="1">
          <Stop offset={0} stopColor={C.bgDark} stopOpacity={0.5} />
          <Stop offset={0.4} stopColor={C.bgDark} stopOpacity={0} />
        </LinearGradient></Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#heroFade)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#heroScrim)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#heroTopScrim)" />
      </Svg>
    </View>
    <View style={{ flex: 1, justifyContent: 'flex-end', padding: SPACE.card, gap: SPACE.sm, maxWidth: '78%' }}>
      <Text style={{ fontFamily: F.semibold, fontSize: TYPE.caption.fontSize, letterSpacing: .6, color: C.amber }}>{date}</Text>
      <Text accessibilityRole="header" style={{ fontFamily: F.headingBold, fontSize: 27, lineHeight: 32, letterSpacing: -.4, color: C.white }}>Good work.{'\n'}Closer to home.</Text>
      <Text style={{ fontFamily: F.body, ...TYPE.meta, color: 'rgba(255,255,255,0.8)' }}>Find your next opportunity in Antigua & Barbuda.</Text>
    </View>
  </View>
}

// Looks like a search field, acts as a shortcut to the Find jobs search
function SearchBar({ onPress }: { onPress: () => void }) {
  return <PressableScale accessibilityRole="search" accessibilityLabel="Search jobs" accessibilityHint="Opens Find jobs with the search field ready" onPress={onPress}
    style={({ pressed }) => [styles.glass, { borderRadius: RADIUS.tile, minHeight: SIZE.control, paddingHorizontal: SPACE.lg, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }, pressed && { backgroundColor: G.active }]}>
    <Icon name="search" color={C.muted} size={ICON.md} />
    <Text style={{ flex: 1, fontFamily: F.body, fontSize: TYPE.body.fontSize, color: C.muted }} numberOfLines={1}>Search jobs, companies...</Text>
    <View style={{ width: StyleSheet.hairlineWidth, alignSelf: 'stretch', marginVertical: SPACE.md, backgroundColor: G.line }} />
    <View style={[s.row, { gap: SPACE.xs }]}><Icon name="options-outline" size={ICON.sm} /><Text style={{ fontFamily: F.semibold, fontSize: TYPE.meta.fontSize, color: C.teal }}>Filter</Text></View>
  </PressableScale>
}

function Tile({ icon, tint, color }: { icon: IconName; tint: string; color: string }) {
  return <View style={{ width: SIZE.tile, height: SIZE.tile, borderRadius: RADIUS.control, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} color={color} size={ICON.md} /></View>
}

function StatCard({ label, icon, tint, color, value, onPress }: { label: string; icon: IconName; tint: string; color: string; value: number | null; onPress: () => void }) {
  return <PressableScale containerStyle={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={value === null ? label : `${value} ${label}`} onPress={onPress}
    style={({ pressed }) => [styles.glass, styles.tile, pressed && { backgroundColor: G.active }]}>
    <View style={[s.row, { justifyContent: 'space-between' }]}><Tile icon={icon} tint={tint} color={color} /><Icon name="arrow-forward" size={ICON.sm} color={C.muted} /></View>
    <View style={{ gap: 2 }}>
      {/* Subtle placeholder dash while loading (or if the count could not be fetched) */}
      <View style={{ height: 34, justifyContent: 'center' }}>{value === null
        ? <View style={{ width: 22, height: 3, borderRadius: 2, backgroundColor: 'rgba(10,46,47,0.18)' }} />
        : <Text style={{ fontFamily: F.headingBold, fontSize: 28, lineHeight: 34, color: C.ink }}>{value.toLocaleString()}</Text>}</View>
      <Text style={[s.meta, { fontFamily: F.medium }]}>{label}</Text>
    </View>
  </PressableScale>
}

function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return <View style={[s.row, s.section, { justifyContent: 'space-between' }]}>
    <Text accessibilityRole="header" style={s.h2}>{title}</Text>
    {action && onAction && <Pressable accessibilityRole="link" onPress={onAction} hitSlop={hitSlopFor(LINK_HEIGHT)} style={[s.row, { gap: SPACE.xs }]}>
      <Text style={[s.link, s.onWash, { fontSize: TYPE.label.fontSize }]}>{action}</Text><Icon name="arrow-forward" size={ICON.sm} />
    </Pressable>}
  </View>
}

type ExploreItem = { label: string; icon: IconName; tint: string; color: string; onPress: () => void }
function ExploreGrid({ items }: { items: ExploreItem[] }) {
  const rows: ExploreItem[][] = []
  for (let i = 0; i < items.length; i += 3) rows.push(items.slice(i, i + 3))
  return <View style={{ gap: SPACE.md }}>{rows.map((row, r) => <View key={r} style={{ flexDirection: 'row', gap: SPACE.md }}>
    {row.map(item => <PressableScale key={item.label} containerStyle={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={item.label} onPress={item.onPress}
      style={({ pressed }) => [styles.glass, { borderRadius: RADIUS.tile, paddingVertical: SPACE.tile, paddingHorizontal: SPACE.sm, alignItems: 'center', gap: SPACE.inner, minHeight: 112 }, pressed && { backgroundColor: G.active }]}>
      <Tile icon={item.icon} tint={item.tint} color={item.color} />
      <Text style={{ fontFamily: F.semibold, ...TYPE.caption, color: C.ink, textAlign: 'center' }} numberOfLines={2}>{item.label}</Text>
    </PressableScale>)}
    {/* Keep tiles the same width when the last row is short */}
    {Array.from({ length: 3 - row.length }, (_, i) => <View key={`pad${i}`} style={{ flex: 1 }} />)}
  </View>)}</View>
}

const TEAL_TINT = C.wash, AMBER_TINT = '#FFF1DD', CORAL_TINT = 'rgba(231,111,81,0.12)'
const TINTS = [{ tint: TEAL_TINT, color: C.teal }, { tint: AMBER_TINT, color: C.warmHover }, { tint: CORAL_TINT, color: C.coral }]

const CATEGORY_ICONS: Record<string, IconName> = {
  'Food & Beverage': 'restaurant', 'Tourism & Hospitality': 'bed', 'Cleaning & Maintenance': 'sparkles', 'Retail & Trade': 'cart',
  'Administrative & Office': 'clipboard', Healthcare: 'medical', Construction: 'hammer', 'Transportation & Logistics': 'car',
  'Customer Service': 'headset', 'Marketing & Media': 'megaphone', 'Real Estate & Property': 'home', Accounting: 'calculator',
  'Government & Civil Service': 'flag', Other: 'grid',
}

function CategorySkeleton() {
  const pulse = usePulse()
  return <Animated.View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.glass, styles.tile, styles.categoryTile, pulse]}>
    <View style={[bone, { width: SIZE.tile, height: SIZE.tile, borderRadius: RADIUS.control }]} />
    <View style={{ gap: SPACE.sm }}><View style={[bone, { width: '75%', height: 12 }]} /><View style={[bone, { width: '40%', height: 10 }]} /></View>
  </Animated.View>
}

// Two tiles per row; null while loading shows four skeleton tiles
function CategoryGrid({ items, onPick }: { items: CategoryCount[] | null; onPick: (category: string) => void }) {
  const cells: (CategoryCount | null)[] = items ?? [null, null, null, null]
  const rows: (CategoryCount | null)[][] = []
  for (let i = 0; i < cells.length; i += 2) rows.push(cells.slice(i, i + 2))
  return <View style={{ gap: SPACE.md }}>{rows.map((row, r) => <View key={r} style={{ flexDirection: 'row', gap: SPACE.md }}>
    {row.map((item, c) => {
      if (!item) return <View key={`skeleton${c}`} style={{ flex: 1 }}><CategorySkeleton /></View>
      const { tint, color } = TINTS[(r * 2 + c) % TINTS.length]
      const jobs = `${item.count} ${item.count === 1 ? 'job' : 'jobs'}`
      return <PressableScale key={item.category} containerStyle={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={`${item.category}, ${jobs}`} onPress={() => onPick(item.category)}
        style={({ pressed }) => [styles.glass, styles.tile, styles.categoryTile, pressed && { backgroundColor: G.active }]}>
        <Tile icon={CATEGORY_ICONS[item.category] ?? 'briefcase'} tint={tint} color={color} />
        <View style={{ gap: 2 }}>
          <Text style={s.label} numberOfLines={2}>{item.category}</Text>
          <Text style={[s.meta, { fontFamily: F.medium }]}>{jobs}</Text>
        </View>
      </PressableScale>
    })}
    {row.length < 2 && <View style={{ flex: 1 }} />}
  </View>)}</View>
}

// Popular jobs (v1, public data only): featured first, then companies with a logo, then newest; up to 8.
// Fewer than 3 candidates hides the section.
const POPULAR_MAX = 8, POPULAR_MIN = 3
function rankPopular(jobs: Job[]): Job[] {
  const ranked = [...jobs].sort((a, b) =>
    Number(b.is_featured) - Number(a.is_featured)
    || Number(!!clean(b.company?.logo_url)) - Number(!!clean(a.company?.logo_url))
    || (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0)).slice(0, POPULAR_MAX)
  return ranked.length < POPULAR_MIN ? [] : ranked
}

// Display only: many employers type titles in ALL CAPS. When at least 70% of the letters are uppercase, title-case it:
// each word capitalised with the rest lowercase, short connectors lowercase unless first, and words of 2 letters or
// fewer left as typed (so AC or IT survive). Normally cased titles come back unchanged; stored data never changes.
const TITLE_CONNECTORS = new Set(['and', 'of', 'the', 'in', 'for', 'to', 'at', 'on', 'or', 'with'])
function displayTitle(title: string): string {
  const letters = title.match(/\p{L}/gu) ?? []
  const upper = letters.filter(ch => ch !== ch.toLowerCase() && ch === ch.toUpperCase()).length
  if (!letters.length || upper / letters.length < 0.7) return title
  let first = true
  return title.replace(/\S+/g, word => {
    const bare = (word.match(/\p{L}/gu) ?? []).join('').toLowerCase()
    if (!bare) return word
    const isFirst = first
    first = false
    if (!isFirst && TITLE_CONNECTORS.has(bare)) return word.toLowerCase()
    if (bare.length <= 2) return word
    const lower = word.toLowerCase(), at = lower.search(/\p{L}/u)
    return lower.slice(0, at) + lower.charAt(at).toUpperCase() + lower.slice(at + 1)
  })
}

const POPULAR_GAP = SPACE.md, POPULAR_PEEK = 24, POPULAR_LOGO = 64
// About 248 wide; on wider phones it grows a little (to 272) so the next card peeks by roughly 24pt rather than a third of a card
const popularWidth = (screen: number) => Math.round(Math.max(248, Math.min(screen - SPACE.gutter - POPULAR_GAP - POPULAR_PEEK, 272)))

function PopularCard({ job, width, filled, open }: { job: Job; width: number; filled: boolean; open: (job: Job) => void }) {
  const company = clean(job.company?.company_name) || 'Employer', location = clean(job.location), title = displayTitle(clean(job.title)), type = jobType(job)
  const ink = filled ? C.white : C.ink, soft = filled ? 'rgba(255,255,255,0.82)' : C.muted
  return <PressableScale containerStyle={{ width, flexGrow: 1 }} accessibilityRole="button" accessibilityLabel={`View ${title || job.title} at ${company}`} onPress={() => open(job)}
    style={({ pressed }) => [filled ? styles.popularFilled : styles.glass, styles.popular, pressed && { backgroundColor: filled ? C.dark : C.wash }]}>
    {filled
      ? <View style={{ width: POPULAR_LOGO, height: POPULAR_LOGO, borderRadius: RADIUS.control, backgroundColor: C.white, overflow: 'hidden' }}><CompanyLogo name={company} uri={job.company?.logo_url} size={POPULAR_LOGO} /></View>
      : <CompanyLogo name={company} uri={job.company?.logo_url} size={POPULAR_LOGO} />}
    <View style={{ gap: SPACE.xs }}>
      <Text style={[styles.popularEyebrow, { color: filled ? 'rgba(255,255,255,0.8)' : C.muted }]} numberOfLines={1}>{company}</Text>
      {!!title && <Text style={{ fontFamily: F.heading, fontSize: 17, lineHeight: 21, letterSpacing: -.2, color: ink }} numberOfLines={3}>{title}</Text>}
    </View>
    {(!!type || !!location) && <View style={[s.row, { marginTop: 'auto', gap: SPACE.sm }]}>
      {!!type && <View style={[s.pill, filled && { backgroundColor: 'rgba(255,255,255,0.18)' }]}><Text style={[s.pillText, filled && { color: C.white }]}>{type}</Text></View>}
      {!!location && <View style={[s.row, { gap: 2, flexShrink: 1 }]}>
        <Icon name="location-outline" size={ICON.sm} color={filled ? C.white : C.teal} />
        <Text style={[s.meta, { color: soft, flexShrink: 1 }]} numberOfLines={1}>{location}</Text>
      </View>}
    </View>}
  </PressableScale>
}

// Bleeds to the screen edges so cards scroll under the gutter; one card settles per swipe with the next one peeking
function PopularRow({ jobs, open }: { jobs: Job[]; open: (job: Job) => void }) {
  const { width: screen } = useWindowDimensions()
  const width = popularWidth(screen)
  return <FlatList horizontal data={jobs} keyExtractor={job => job.id} showsHorizontalScrollIndicator={false}
    snapToInterval={width + POPULAR_GAP} snapToAlignment="start" decelerationRate="fast" disableIntervalMomentum
    style={styles.popularRow} contentContainerStyle={styles.popularContent}
    renderItem={({ item, index }) => <PopularCard job={item} width={width} filled={index === 0} open={open} />} />
}

export function HomeScreen({ active, go }: { active: boolean; go: (tab: HomeTarget) => void }) {
  const jobState = useJobState()
  const [date, setDate] = useState(today)
  const [greeting, setGreeting] = useState(greetingNow)
  const { session } = useAccount()
  const storedName = useFirstName()
  const firstName = session ? storedName : ''
  const [counts, setCounts] = useState<{ jobs: number; companies: number } | null>(null)
  const [latest, setLatest] = useState<Job[] | null>(null)
  const [categories, setCategories] = useState<CategoryCount[] | null>(null)
  const [error, setError] = useState('')
  const [pulling, setPulling] = useState(false)
  const loadedAt = useRef(0)
  const generation = useRef(0)
  const failed = useRef(false) // any section of the last load failed (counts, latest or categories)
  const isOffline = useIsOffline()
  const load = useCallback(async () => {
    const version = ++generation.current
    setError('')
    loadedAt.current = Date.now()
    // One listings request feeds both Latest jobs (its first LATEST_COUNT rows) and the Popular jobs ranking pool
    const [countResult, latestResult, categoryResult] = await Promise.allSettled([getJobCounts(), getLatestJobs(LISTING_POOL), getJobCategories()])
    if (version !== generation.current) return
    failed.current = [countResult, latestResult, categoryResult].some(r => r.status === 'rejected')
    // Counts failing just leaves the quiet dash; the latest list shows a retry
    if (countResult.status === 'fulfilled') setCounts(countResult.value)
    // Categories failing hides the section quietly (an empty list renders nothing); a failed refresh keeps what is shown
    if (categoryResult.status === 'fulfilled') setCategories(categoryResult.value)
    else setCategories(old => old ?? [])
    if (latestResult.status === 'fulfilled') setLatest(latestResult.value)
    else { setError(latestResult.reason instanceof Error ? latestResult.reason.message : 'Could not load jobs. Check your connection and try again.'); loadedAt.current = 0 }
  }, [])
  useEffect(() => () => { generation.current++ }, [])
  // First load on mount, then a quiet refresh (and a fresh date) whenever Home comes back into view with stale data
  useEffect(() => {
    if (!active) return
    setDate(today()); setGreeting(greetingNow())
    if (Date.now() - loadedAt.current > STALE_MS) void load()
  }, [active, load])
  // Back online: reload once if any section failed, nothing has loaded yet, or the data has gone stale
  useReconnectRetry(active, () => failed.current || latest === null || Date.now() - loadedAt.current > STALE_MS, () => { void load() })

  const popular = useMemo(() => latest ? rankPopular(latest) : [], [latest])
  const findJobs = useCallback(() => go('jobs'), [go])
  const search = useCallback(() => { requestJobsIntent({ kind: 'search' }); go('jobs') }, [go])
  const open = useCallback((job: Job) => { requestJobsIntent({ kind: 'open', job }); go('jobs') }, [go])
  const pickCategory = useCallback((category: string) => { requestJobsIntent({ kind: 'category', category }); go('jobs') }, [go])
  // "All jobs" / "See all jobs": clear any active filters so the list really shows everything
  const allJobs = useCallback(() => { requestJobsIntent({ kind: 'all' }); go('jobs') }, [go])
  const explore: ExploreItem[] = [
    { label: 'Saved jobs', icon: 'bookmark-outline', tint: TEAL_TINT, color: C.teal, onPress: () => go('saved') },
    { label: 'My applications', icon: 'paper-plane-outline', tint: AMBER_TINT, color: C.warmHover, onPress: () => go('applications') },
    // The Account tab has no dedicated alerts area yet, so this lands on Account
    { label: 'Job alerts', icon: 'notifications-outline', tint: CORAL_TINT, color: C.coral, onPress: () => go('account') },
    { label: 'For employers', icon: 'people-outline', tint: AMBER_TINT, color: C.warmHover, onPress: () => { void website('/employers') } },
    { label: 'Browse all jobs', icon: 'compass-outline', tint: TEAL_TINT, color: C.teal, onPress: findJobs },
    { label: 'About JobLink', icon: 'information-circle-outline', tint: CORAL_TINT, color: C.coral, onPress: () => { void website('/about') } },
  ]

  return <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}
    refreshControl={<RefreshControl refreshing={pulling} tintColor={C.teal} colors={[C.teal]} onRefresh={() => { setPulling(true); void load().finally(() => setPulling(false)) }} />}>
    <Greeting greeting={greeting} name={firstName} />
    <Hero date={date} />
    <SearchBar onPress={search} />
    <View style={{ flexDirection: 'row', gap: SPACE.md }}>
      <StatCard label="Jobs" icon="briefcase-outline" tint={TEAL_TINT} color={C.teal} value={counts?.jobs ?? null} onPress={findJobs} />
      <StatCard label="Companies" icon="business-outline" tint={AMBER_TINT} color={C.warmHover} value={counts?.companies ?? null} onPress={findJobs} />
    </View>

    {(categories === null || categories.length > 0) && <>
      <SectionHeader title="Categories" action="All jobs" onAction={allJobs} />
      <CategoryGrid items={categories} onPick={pickCategory} />
    </>}

    {/* Nothing while loading or on error; hidden quietly when fewer than 3 listings qualify */}
    {popular.length > 0 && <>
      <SectionHeader title="Popular jobs" action="Show all" onAction={allJobs} />
      <PopularRow jobs={popular} open={open} />
    </>}

    {/* Offline with nothing loaded: the section steps aside quietly (like Categories) and returns on reconnect */}
    {!(isOffline && !!error && latest === null) && <SectionHeader title="Latest jobs" action="See all jobs" onAction={allJobs} />}
    {/* Rendered straight into this ScrollView (no nested list) so the page scrolls as one */}
    {latest === null && !error && <View style={{ gap: SPACE.stack }}>{[0, 1, 2].map(i => <SkeletonCard key={i} />)}</View>}
    {!!error && latest === null && !isOffline && <><Text accessibilityRole="alert" style={s.error}>{error}</Text><Button secondary title="Try again" onPress={() => { void load() }} /></>}
    {latest !== null && !latest.length && <Text style={s.body}>New opportunities will appear here as employers post them.</Text>}
    {latest?.slice(0, LATEST_COUNT).map(job => <JobCard key={job.id} job={job} open={open} status={jobState.applied.has(job.id) ? 'Applied' : undefined} />)}

    <SectionHeader title="Explore JobLink" />
    <ExploreGrid items={explore} />
  </ScrollView>
}

const styles = StyleSheet.create({
  glass: { backgroundColor: G.panel, borderWidth: 1, borderColor: G.ring, borderTopColor: G.edge, ...glassShadow },
  // Half-width tiles (stats, categories): site card radius, compact tile padding
  tile: { borderRadius: RADIUS.card, padding: SPACE.tile, gap: SPACE.inner },
  categoryTile: { minHeight: 132 },
  // Taller than the feed cards, sized for a 3-line title; cards stretch to the tallest in the row and the pill row
  // sits at the bottom, so every card stays the same height and lines up
  popular: { flexGrow: 1, minHeight: 244, borderRadius: RADIUS.card, padding: SPACE.card, gap: SPACE.inner },
  popularEyebrow: { fontFamily: F.semibold, ...TYPE.eyebrow, lineHeight: 14, letterSpacing: 1.2, textTransform: 'uppercase' },
  popularFilled: { backgroundColor: C.teal, borderWidth: 1, borderColor: C.teal, ...glassShadow },
  // Vertical padding keeps the iOS glass shadow from being clipped by the row; the negative margins give that space back to the page
  popularRow: { marginHorizontal: -SPACE.gutter, marginTop: -SPACE.sm, marginBottom: -SPACE.xxl },
  popularContent: { paddingHorizontal: SPACE.gutter, paddingTop: SPACE.sm, paddingBottom: SPACE.xxl, gap: POPULAR_GAP },
})
