import { useSyncExternalStore } from 'react'
import { db } from './client'
import type { Job } from './jobs'

// Lightweight shared store of the signed-in seeker's saved and applied job ids.
// Lets the jobs list, the detail screen and its route params agree without refetching.
type Snapshot = { saved: ReadonlySet<string>; applied: ReadonlySet<string> }
let state: Snapshot = { saved: new Set(), applied: new Set() }
let owner = '' // user id the current ids belong to
const listeners = new Set<() => void>()
function emit(next: Snapshot) { state = next; listeners.forEach(l => l()) }
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

export const getJobState = () => state
export const useJobState = () => useSyncExternalStore(subscribe, getJobState)

// `forUser` (optional): the signed-in user the change was made for. If the store has since moved to another user
// (signed out, or signed in as someone else while a request was in flight) the write is dropped so it cannot leak.
const stale = (forUser?: string) => forUser !== undefined && forUser !== owner
export function markSaved(id: string, on: boolean, forUser?: string) {
  if (stale(forUser) || state.saved.has(id) === on) return
  const saved = new Set(state.saved)
  if (on) saved.add(id); else saved.delete(id)
  emit({ ...state, saved })
}
export function markApplied(id: string, forUser?: string) {
  if (stale(forUser) || state.applied.has(id)) return
  emit({ ...state, applied: new Set(state.applied).add(id) })
}
// Order-independent fingerprint of one id set, so a screen can tell whether it changed since it last loaded
export const jobStateKey = (ids: ReadonlySet<string>) => [...ids].sort().join(',')

// Load the ids once per signed-in user; clears on sign-out. Called from Auth whenever the session's user changes, so every
// screen (Home included) sees the right user's ids even before Find jobs is opened. Failures are quiet: the detail screen still checks per job.
let generation = 0
export async function hydrateJobState(userId: string | undefined) {
  const version = ++generation
  if (!userId) { owner = ''; setFirstName(''); emit({ saved: new Set(), applied: new Set() }); return }
  if (owner !== userId) { owner = userId; setFirstName(''); emit({ saved: new Set(), applied: new Set() }) }
  // The same profile lookup also yields the first name for Home's greeting, so the greeting costs no extra request
  const { data: profile } = await db.from('seeker_profiles').select('id,first_name').eq('user_id', userId).maybeSingle()
  if (!profile || version !== generation) return
  markFirstName(profile.first_name, userId)
  const [saved, applied] = await Promise.all([
    db.from('saved_jobs').select('job_id').eq('seeker_id', profile.id).limit(1000),
    db.from('applications').select('job_id').eq('seeker_id', profile.id).limit(1000),
  ])
  if (version !== generation || saved.error || applied.error) return
  // Merge rather than replace so a save/apply made while this was in flight is not lost
  emit({
    saved: new Set([...state.saved, ...(saved.data as { job_id: string }[]).map(r => r.job_id)]),
    applied: new Set([...state.applied, ...(applied.data as { job_id: string }[]).map(r => r.job_id)]),
  })
}

// Signed-in seeker's first name (empty when signed out or not set). Filled by hydrateJobState's profile lookup and
// kept current by the Account screen's own profile load and save; scoped to the same owner as the saved/applied ids.
let firstName = ''
const nameListeners = new Set<() => void>()
function setFirstName(next: string) { if (next === firstName) return; firstName = next; nameListeners.forEach(l => l()) }
const subscribeName = (l: () => void) => { nameListeners.add(l); return () => { nameListeners.delete(l) } }
export const useFirstName = () => useSyncExternalStore(subscribeName, () => firstName)
export function markFirstName(name: string | null | undefined, forUser: string) {
  if (forUser !== owner) return
  setFirstName((name ?? '').trim())
}

// One-shot hand-off from Home to the Find jobs tab: focus its search field, open a job's detail in its stack,
// show one category, or show all jobs (clear category, job type and search, back to the top).
// Single slot (latest request wins); JobsStack takes it when the tab becomes active, so it fires once only.
export type JobsIntent = { kind: 'search' } | { kind: 'open'; job: Job } | { kind: 'category'; category: string } | { kind: 'all' }
let intent: JobsIntent | null = null
export function requestJobsIntent(next: JobsIntent) { intent = next }
export function takeJobsIntent() { const next = intent; intent = null; return next }
