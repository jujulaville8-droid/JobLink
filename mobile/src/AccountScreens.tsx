import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Linking, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native'
import * as WebBrowser from 'expo-web-browser'
import { api, db, SITE } from './client'
import { useAccount } from './Auth'
import { dateLabel, fields, type Job } from './jobs'
import { JobCard, RemoveSaved, StatusPill, UNAVAILABLE_NOTE, type StatusChip } from './JobScreens'
import { getJobState, jobStateKey, markFirstName, markSaved, useJobState } from './jobState'
import { useReconnectRetry } from './connectivity'
import { Button, C, Empty, Field, PressableScale, s, SkeletonCard, SPACE, useSkeletonGate } from './ui'

const validEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())
export async function website(path: string) {
  try { await WebBrowser.openBrowserAsync(`${SITE}${path}`, { toolbarColor: C.bg, controlsColor: C.teal }) }
  catch { Alert.alert('Could not open the website', 'Please try again.') }
}

// Saved and Applications rows. `job` is null when row level security hides the listing from seekers, which happens
// once it is no longer active (closed, paused, back in moderation); expired listings still return, with expires_at.
type LibraryJob = Job & { status?: string | null }
type LibraryItem = { id: string; job_id: string; job: LibraryJob | null; status?: string; applied_at?: string }
const libraryFields = `${fields},status`
export function isUnavailable(job: LibraryJob | null, now = Date.now()) {
  if (!job) return true
  if (job.status && job.status !== 'active') return true
  const expires = job.expires_at ? new Date(job.expires_at).getTime() : NaN
  return !Number.isNaN(expires) && expires <= now
}
// applications.status (enum application_status, set by the employer): applied (default), interview, rejected, hold.
// Legacy shortlisted and hired were migrated to interview and hold. An employer stage always wins; otherwise a listing
// that is no longer available reads Closed, and an application the employer has not acted on reads Applied.
export function applicationChip(status: string | undefined, unavailable: boolean): StatusChip {
  if (status === 'interview' || status === 'shortlisted') return { label: 'Interview', tone: 'teal' }
  if (status === 'rejected') return { label: 'Not selected', tone: 'muted' }
  if (unavailable) return { label: 'Closed', tone: 'muted' }
  // On hold: the employer has reviewed the application and kept it without a decision
  if (status === 'hold' || status === 'hired') return { label: 'Viewed', tone: 'teal' }
  return { label: 'Applied', tone: 'neutral' }
}
// Row whose listing the seeker can no longer read at all: only the status, date and (Saved) the unsave control remain
function UnavailableCard({ chip, date, onRemove }: { chip: StatusChip; date?: string; onRemove?: () => void }) {
  const [note, setNote] = useState(false)
  return <PressableScale accessibilityRole="button" accessibilityLabel={chip.label} onPress={() => setNote(x => !x)} style={({ pressed }) => [s.card, pressed && { backgroundColor: C.wash }]}>
    <View style={[s.row, { justifyContent: 'space-between' }]}><StatusPill chip={chip} />{onRemove && <RemoveSaved onRemove={onRemove} />}</View>
    {!!date && <Text style={s.meta}>{date}</Text>}
    {note && <Text accessibilityLiveRegion="polite" style={s.meta}>{UNAVAILABLE_NOTE}</Text>}
  </PressableScale>
}

export function LibraryScreen({ mode, active = true, open, signIn, revision, browseJobs }: { mode: 'saved' | 'applications'; active?: boolean; open: (job: Job) => void; signIn: () => void; revision: number; browseJobs?: () => void }) {
  const { session, account } = useAccount()
  const [items, setItems] = useState<LibraryItem[]>([])
  const [busy, setBusy] = useState(false)
  // loaded: a load for the current account has finished at least once, so later loads are refreshes (no skeleton)
  const [loaded, setLoaded] = useState(false)
  const [pulling, setPulling] = useState(false)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const owner = useRef('')
  // The shared store's ids for this list (saved or applied) and their fingerprint when the list last loaded
  const jobState = useJobState()
  const storeKey = jobStateKey(mode === 'saved' ? jobState.saved : jobState.applied)
  const loadedKey = useRef<string | null>(null)
  useEffect(() => {
    let active = true
    // Only clear the list when the account changes; refreshes keep the current items visible
    const key = `${mode}|${session?.user.id ?? ''}|${account?.role ?? ''}`
    if (owner.current !== key) { owner.current = key; setItems([]); setLoaded(false); loadedKey.current = null }
    setError('')
    if (!session || account?.role !== 'seeker') { setBusy(false); setPulling(false); return }
    setBusy(true)
    const current = getJobState()
    loadedKey.current = jobStateKey(mode === 'saved' ? current.saved : current.applied)
    void (async () => {
      try {
        const profile = await db.from('seeker_profiles').select('id').eq('user_id', session.user.id).maybeSingle()
        if (profile.error) throw new Error('Could not load your profile.')
        if (!profile.data) return
        const result = mode === 'saved'
          ? await db.from('saved_jobs').select(`id,job_id,job:job_listings(${libraryFields})`).eq('seeker_id', profile.data.id).order('saved_at', { ascending: false }).limit(100)
          : await db.from('applications').select(`id,job_id,status,applied_at,job:job_listings(${libraryFields})`).eq('seeker_id', profile.data.id).order('applied_at', { ascending: false }).limit(100)
        if (result.error) throw new Error('Could not load your list. Please try again.')
        // The embed is a left join, so rows whose listing is closed or hidden come back with job null and stay listed
        if (active) setItems(result.data as unknown as LibraryItem[])
      } catch (e) { if (active) setError((e as Error).message) }
      finally { if (active) { setBusy(false); setLoaded(true); setPulling(false) } }
    })()
    return () => { active = false }
  }, [mode, session?.user.id, account?.role, revision, reload])
  // Saved or applied changed anywhere (detail, a card, the store loading for this user) since this list last loaded:
  // refresh quietly as soon as the tab is in view, so it never shows a stale list until an app restart
  useEffect(() => {
    if (active && loaded && !busy && loadedKey.current !== null && loadedKey.current !== storeKey) setReload(x => x + 1)
  }, [active, loaded, busy, storeKey])
  // Back online: refetch once if the last load failed or nothing has loaded yet (signed-in seekers only)
  useReconnectRetry(active, () => !!session && account?.role === 'seeker' && (!!error || !items.length), () => setReload(x => x + 1))
  // Skeleton rows only on the first load for this account, gated so fast loads skip it and shown ones do not flicker
  const skeleton = useSkeletonGate(busy && !loaded && !pulling)
  const title = mode === 'saved' ? 'Your shortlist.' : 'Your next steps.'
  const now = Date.now()
  // Unsave from the row itself (closed listings cannot open their detail): drop it at once, restore by reloading on failure.
  // Clearing the id from the shared store also refreshes this list quietly through the store fingerprint above.
  async function removeSaved(item: LibraryItem) {
    const user = session?.user.id
    if (!user) return
    setItems(list => list.filter(x => x.id !== item.id))
    const { error } = await db.from('saved_jobs').delete().eq('id', item.id)
    if (error) { Alert.alert('Something went wrong. Please try again.'); setReload(x => x + 1); return }
    markSaved(item.job_id, false, user)
  }
  if (!session) return <Empty full title={title} body="Sign in with your JobLinks account to keep your hiring journey in one place."><Button title="Sign in" onPress={signIn} /></Empty>
  if (account?.role === 'employer') return <Empty full title="Your employer workspace" body="Review your vacancies and manage hiring from the Account tab." />
  return <ScrollView contentContainerStyle={s.content}
    refreshControl={<RefreshControl refreshing={pulling} tintColor={C.teal} colors={[C.teal]} onRefresh={() => { setPulling(true); setReload(x => x + 1) }} />}><Text style={[s.eyebrow, s.onWash]}>{mode === 'saved' ? 'SAVED JOBS' : 'APPLICATIONS'}</Text><Text style={s.h1}>{title}</Text>
    <Text style={s.body}>{mode === 'saved' ? 'The opportunities you want to come back to.' : 'Track the latest status shared by each employer.'}</Text>
    {skeleton && <View style={{ gap: SPACE.stack }}>{[0, 1, 2, 3].map(i => <SkeletonCard key={i} variant={mode === 'saved' ? 'saved' : 'application'} />)}</View>}{!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    {!skeleton && loaded && !error && !items.length && (mode === 'saved'
      ? <Empty icon="bookmark-outline" title="No saved jobs yet" body="Use Save for later on any job and it will appear here.">{browseJobs && <Button title="Browse jobs" onPress={browseJobs} />}</Empty>
      : <Empty icon="paper-plane-outline" title="You have not applied yet" body="Jobs you apply to will show here with their status.">{browseJobs && <Button title="Find jobs" onPress={browseJobs} />}</Empty>)}
    {!skeleton && items.map(item => {
      const unavailable = isUnavailable(item.job, now)
      if (mode === 'saved') {
        const onRemove = unavailable ? () => void removeSaved(item) : undefined
        return item.job
          ? <JobCard key={item.id} job={item.job} open={open} status={jobState.applied.has(item.job.id) ? 'Applied' : undefined} unavailable={unavailable} onRemove={onRemove} />
          : <UnavailableCard key={item.id} chip={{ label: 'No longer available', tone: 'muted' }} onRemove={onRemove} />
      }
      const chip = applicationChip(item.status, unavailable), date = dateLabel('Applied', item.applied_at)
      return item.job
        ? <JobCard key={item.id} job={item.job} open={open} chip={chip} date={date} unavailable={unavailable} />
        : <UnavailableCard key={item.id} chip={chip} date={date} />
    })}
    <Button secondary title="Refresh" busy={busy} onPress={() => setReload(x => x + 1)} />
    {items.length >= 100 && <Button secondary title="See full history on the website" onPress={() => website(mode === 'saved' ? '/saved' : '/applications')} />}
  </ScrollView>
}

type Profile = { id?: string; first_name: string; last_name: string; phone: string; location: string; bio: string; skills: string[]; experience_years: number | null; education: string; cv_url: string | null }
const blank: Profile = { first_name: '', last_name: '', phone: '', location: '', bio: '', skills: [], experience_years: null, education: '', cv_url: null }
export function AccountScreen() {
  const { session, account, loading, error: accountError, refresh } = useAccount()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [profile, setProfile] = useState<Profile>(blank)
  const [profileReady, setProfileReady] = useState(false)
  const [listings, setListings] = useState<{ id: string; title: string; status: string }[]>([])
  const [emailError, setEmailError] = useState('')
  const passwordRef = useRef<TextInput>(null)
  const lastNameRef = useRef<TextInput>(null)
  const phoneRef = useRef<TextInput>(null)
  const locationRef = useRef<TextInput>(null)
  const bioRef = useRef<TextInput>(null)
  const canSignIn = !!email.trim() && !!password && !busy
  const checkEmail = () => setEmailError(email.trim() && !validEmail(email) ? 'Enter a valid email address.' : '')
  useEffect(() => {
    let active = true
    setProfile(blank); setProfileReady(false); setListings([]); setError('')
    if (!session || !account) return
    void (async () => {
      if (account.role === 'employer') {
        const company = await db.from('companies').select('id').eq('user_id', session.user.id).maybeSingle()
        if (company.error) throw new Error('Could not load your company.')
        if (!company.data) return
        const result = await db.from('job_listings').select('id,title,status').eq('company_id', company.data.id).order('created_at', { ascending: false }).limit(50)
        if (result.error) throw new Error('Could not load your listings.')
        if (active) setListings(result.data)
      } else {
        const result = await db.from('seeker_profiles').select('id,first_name,last_name,phone,location,bio,skills,experience_years,education,cv_url').eq('user_id', session.user.id).maybeSingle()
        if (result.error) throw new Error('Could not load your profile. Reopen Account to try again.')
        if (active) { setProfile(result.data ? { ...blank, ...result.data } : blank); setProfileReady(true); markFirstName(result.data?.first_name, session.user.id) }
      }
    })().catch(e => { if (active) setError(e.message) })
    return () => { active = false }
  }, [session?.user.id, account?.role])
  async function signIn() {
    if (!validEmail(email)) { setEmailError('Enter a valid email address.'); return }
    setBusy(true); setError('')
    try {
      const { error } = await db.auth.signInWithPassword({ email: email.trim(), password })
      if (error) throw error
      setPassword('')
    } catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }
  async function saveProfile() {
    setBusy(true); setError('')
    try {
      const result = await api<{ profile_id: string }>('profile', { ...profile, profile_id: profile.id, first_name: profile.first_name.trim(), last_name: profile.last_name.trim() })
      if (session) markFirstName(profile.first_name, session.user.id)
      setProfile(p => ({ ...p, id: result.profile_id })); Alert.alert('Profile saved', 'Your updated profile is available on JobLinks and ready for applications.')
    } catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }
  return <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
    <Text style={[s.eyebrow, s.onWash]}>YOUR JOBLINKS</Text><Text style={s.h1}>{session ? account?.role === 'employer' ? 'Your hiring hub.' : 'Make it yours.' : 'Welcome back.'}</Text>
    {loading && <ActivityIndicator color={C.teal} />}
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    {!!accountError && <><Text accessibilityRole="alert" style={s.error}>{accountError}</Text><Button secondary title="Check account again" onPress={() => refresh().catch(e => setError(e.message))} /></>}
    {!session ? <>
      <Text style={s.body}>Your existing JobLinks account works here too.</Text>
      <Field label="Email address" value={email} error={emailError} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress"
        onChangeText={v => { setEmail(v); if (emailError && validEmail(v)) setEmailError('') }} onBlur={checkEmail}
        returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => passwordRef.current?.focus()} />
      <Field ref={passwordRef} label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="current-password" textContentType="password"
        returnKeyType="done" onSubmitEditing={() => { if (canSignIn) void signIn() }} />
      <Button title="Sign in" busy={busy} disabled={!canSignIn} onPress={signIn} />
      <Button secondary title="Create an account on JobLinks" onPress={() => website('/signup')} />
      <Button secondary title="Forgot your password?" onPress={() => website('/forgot-password')} />
      <Text style={s.meta}>Account creation and password recovery open the secure JobLinks website. After verifying your email, return here to sign in.</Text>
    </> : <>
      <Text style={s.body}>{session.user.email}</Text>
      {account?.role === 'employer' ? <>
        <Text style={s.body}>Your vacancies, connected to the same employer account you use on the website.</Text>
        {listings.map(item => <View key={item.id} style={s.card}><Text style={s.cardTitle}>{item.title}</Text><Text style={s.pillText}>{item.status.replaceAll('_', ' ')}</Text></View>)}
        <Button title="Manage vacancies and applicants" onPress={() => website('/my-listings')} />
        <Button secondary title="Send us a vacancy" onPress={() => website('/employers/hiring-help')} />
        <Text style={s.meta}>Hiring tools open on the website. You may need to sign in there separately.</Text>
      </> : profileReady ? <>
        <Text style={[s.h2, s.section]}>Your candidate profile</Text>
        <Field label="First name" value={profile.first_name || ''} onChangeText={v => setProfile(p => ({ ...p, first_name: v }))} autoComplete="given-name" textContentType="givenName"
          returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => lastNameRef.current?.focus()} />
        <Field ref={lastNameRef} label="Last name" value={profile.last_name || ''} onChangeText={v => setProfile(p => ({ ...p, last_name: v }))} autoComplete="family-name" textContentType="familyName"
          returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => phoneRef.current?.focus()} />
        <Field ref={phoneRef} label="Phone" value={profile.phone || ''} onChangeText={v => setProfile(p => ({ ...p, phone: v }))} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber"
          returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => locationRef.current?.focus()} />
        <Field ref={locationRef} label="Location" value={profile.location || ''} onChangeText={v => setProfile(p => ({ ...p, location: v }))} placeholder="St. John's, Antigua"
          returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => bioRef.current?.focus()} />
        {/* Multiline: return inserts a new line, so the form is submitted with Save profile */}
        <Field ref={bioRef} label="About you" value={profile.bio || ''} onChangeText={v => setProfile(p => ({ ...p, bio: v }))} multiline maxLength={2000} />
        <Button title="Save profile" busy={busy} disabled={!profile.first_name.trim() || !profile.last_name.trim()} onPress={saveProfile} />
        <Button secondary title="Manage your CV on the website" onPress={() => website('/profile')} />
      </> : !accountError && <ActivityIndicator color={C.teal} />}
      <Button secondary title="Open messages on the website" onPress={() => website('/messages')} />
      <Button secondary title="Sign out" onPress={() => { void db.auth.signOut().then(({ error }) => { if (error) setError(error.message) }) }} />
    </>}
    <View style={{ height: 1, backgroundColor: C.line }} /><Button secondary title="Privacy policy" onPress={() => website('/privacy')} />
    <Button secondary title="Terms of use" onPress={() => website('/terms')} />
    <Button secondary title="Contact JobLinks" onPress={() => { void Linking.openURL('mailto:jujulaville8@gmail.com?subject=JobLinks%20app%20support').catch(() => Alert.alert('Contact JobLinks', 'Email jujulaville8@gmail.com')) }} />
    <Text style={[s.caption, { textAlign: 'center' }]}>JobLinks · Made for Antigua & Barbuda</Text>
  </ScrollView>
}
