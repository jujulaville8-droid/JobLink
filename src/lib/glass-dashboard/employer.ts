import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { calculateCompanyCompletion } from './completion'
import { employerBillingEnabled } from '@/lib/employer-billing/config'
import { companyEntitlement } from '@/lib/employer-billing/entitlement'
import { jobViewsLaunch } from '@/lib/job-views-config'
import { loadHiringQueue } from '@/lib/shortlist/load'
import { change, chartPeriods, monthWindows, perDay, readPages, recentDays, relativeDay, shortDate } from './shared'

export interface GlassRow { id: string; name: string; category: string; date: string; status: string; display?: string; href?: string }
export interface GlassGoal { id: string; name: string; saved: number; target: number; note?: string; caption?: string; href?: string; color?: string }
export interface GlassNotice { id: string; title: string; detail?: string; href?: string }
export interface GlassPeriod { id: string; label: string; description?: string; points: { label: string; income: number; expenses: number }[] }

export interface EmployerGlassData {
  companyName: string
  /** The trimmed company name for the greeting, or null to show no name. */
  greetingName: string | null
  monthLabel: string
  applicantsThisMonth: number
  applicantsChange: number | null
  periods: GlassPeriod[]
  viewsRecorded: boolean
  applicants: GlassRow[]
  jobs: GlassGoal[]
  breakdown: { label: string; value: number; category: string }[]
  plan: { name: string; detail: string; href: string }
  notifications: GlassNotice[]
  unreadMessages: number
}

export interface EmployerCompany {
  id: string
  company_name: string | null
  description?: string | null
  logo_url?: string | null
  industry?: string | null
  website?: string | null
  location?: string | null
  is_pro?: boolean | null
  pro_expires_at?: string | null
}

const STATUS: Record<string, string> = { applied: 'New', interview: 'Interview', hold: 'On hold', rejected: 'Not selected' }
type Nested<T> = T | T[] | null | undefined
const one = <T,>(value: Nested<T>): T | null => (Array.isArray(value) ? value[0] ?? null : value ?? null)
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

type ViewCount = { job_id: string; day: string; views: number }

/** Every row of employer_job_view_counts, 1,000 at a time; an error on any page fails the whole read. */
export async function readViewCounts(service: SupabaseClient, companyId: string, start: string, end: string): Promise<{ data: ViewCount[] | null; error: unknown }> {
  const rows: ViewCount[] = []
  for (let from = 0; from < 20_000; from += 1000) {
    const { data, error } = await service.rpc('employer_job_view_counts', { p_company_id: companyId, p_start: start, p_end: end })
      .order('day').order('job_id').range(from, from + 999)
    if (error || !data) return { data: null, error: error ?? 'no data' }
    rows.push(...(data as ViewCount[]))
    if (data.length < 1000) break
  }
  return { data: rows, error: null }
}

/** "Kerisha J." from a profile, never more than a first name and an initial. */
export function applicantName(profile: { first_name?: string | null; last_name?: string | null } | null): string {
  const first = profile?.first_name?.trim()
  const initial = profile?.last_name?.trim()?.[0]
  if (!first) return 'Applicant'
  return initial ? `${first} ${initial.toUpperCase()}.` : first
}

/**
 * Everything the employer glass dashboard shows, from the employer's own
 * session (applications, listings) plus the service client for the two things
 * owners cannot read directly: recorded job views and the paid Pro periods.
 * Any single part that fails shows as empty rather than breaking the page.
 */
export async function loadEmployerGlass(
  db: SupabaseClient,
  service: SupabaseClient,
  company: EmployerCompany,
  userId: string,
  now = new Date(),
): Promise<EmployerGlassData> {
  const month = monthWindows(now)
  const window = recentDays(30, now)

  const { data: listingRows } = await db.from('job_listings')
    .select('id, title, status, created_at, spotlight_until, applications(count)')
    .eq('company_id', company.id).order('created_at', { ascending: false }).limit(500)
  const listings = (listingRows ?? []) as { id: string; title: string; status: string; created_at: string; spotlight_until?: string | null; applications?: { count: number }[] }[]
  const jobIds = listings.map((job) => job.id)
  const titles = new Map(listings.map((job) => [job.id, job.title]))
  const none = { data: null, count: 0, error: null }

  const launch = jobViewsLaunch(now)
  const viewsFrom = launch ? new Date(Math.max(Date.parse(window.start), launch.getTime())).toISOString() : null

  const [thisMonth, lastMonth, windowApps, recent, views, unread, queue, entitlement] = await Promise.all([
    jobIds.length ? db.from('applications').select('id', { count: 'exact', head: true }).in('job_id', jobIds).gte('applied_at', month.thisStart) : none,
    jobIds.length ? db.from('applications').select('id', { count: 'exact', head: true }).in('job_id', jobIds).gte('applied_at', month.lastStart).lt('applied_at', month.lastSame) : none,
    jobIds.length
      ? readPages<{ applied_at: string }>((from, to) => db.from('applications').select('applied_at').in('job_id', jobIds)
        .gte('applied_at', window.start).order('applied_at').order('id').range(from, to)).then((data) => ({ data }))
      : { data: [] },
    jobIds.length
      ? db.from('applications').select('id, status, applied_at, job_id, seeker_profiles:seeker_id(first_name, last_name)')
        .in('job_id', jobIds).order('applied_at', { ascending: false }).limit(40)
      : none,
    // One row per job per day, so a company with 34+ live jobs passes Supabase's 1,000-row cap.
    viewsFrom && viewsFrom < window.end
      ? readViewCounts(service, company.id, viewsFrom, window.end)
      : { data: null, error: 'not recorded' },
    db.rpc('get_total_unread_count', { p_user_id: userId }),
    loadHiringQueue(db, company.id, userId).catch(() => []),
    companyEntitlement(service, company.id, company),
  ])

  // Chart: recorded job views against applications, per Antigua day.
  const appsPerDay = perDay(window.dates, ((windowApps.data ?? []) as { applied_at: string }[]).map((row) => row.applied_at))
  const viewsRecorded = !views.error && Array.isArray(views.data)
  const viewsPerDay = window.dates.map(() => 0)
  if (viewsRecorded) {
    const index = new Map(window.dates.map((date, i) => [date, i]))
    for (const row of views.data as { day: string; views: number }[]) {
      const at = index.get(String(row.day).slice(0, 10))
      if (at !== undefined) viewsPerDay[at] += Number(row.views) || 0
    }
  }

  const applicants: GlassRow[] = ((recent.data ?? []) as { id: string; status: string; applied_at: string; job_id: string; seeker_profiles: Nested<{ first_name: string | null; last_name: string | null }> }[])
    .map((row) => ({
      id: row.id,
      name: applicantName(one(row.seeker_profiles)),
      category: 'Applicant',
      date: relativeDay(row.applied_at, now),
      status: STATUS[row.status] ?? 'New',
      display: titles.get(row.job_id) ?? 'Job',
      href: `/my-listings/${row.job_id}/applicants`,
    }))

  const live = listings.filter((job) => job.status === 'active')
  const counts = live.map((job) => job.applications?.[0]?.count ?? 0)
  const most = Math.max(1, ...counts)
  const jobs: GlassGoal[] = live.slice(0, 6).map((job, i) => {
    const spotlight = job.spotlight_until && Date.parse(job.spotlight_until) > now.getTime()
    return {
      id: job.id,
      name: job.title,
      saved: counts[i],
      target: most,
      note: plural(counts[i], 'applicant'),
      caption: spotlight ? `Spotlight until ${shortDate(job.spotlight_until!)}` : `Posted ${shortDate(job.created_at)}`,
      href: `/my-listings/${job.id}/applicants`,
      color: spotlight ? '#e8973e' : undefined,
    }
  })
  const breakdown = live
    .map((job, i) => ({ label: job.title, value: counts[i], category: 'Job' }))
    .filter((row) => row.value > 0).sort((a, b) => b.value - a.value).slice(0, 6)

  const billing = employerBillingEnabled()
  const plan = entitlement.pro
    ? { name: 'Employer Pro', detail: entitlement.paidThrough ? `Paid through ${shortDate(entitlement.paidThrough)}` : 'Candidate directory and invitations', href: billing ? '/billing' : '/browse-candidates' }
    : { name: 'Free plan', detail: billing ? 'Spotlight a job from EC$125' : 'Posting jobs is free', href: billing ? '/billing' : '/post-job' }

  const notifications: GlassNotice[] = []
  for (const job of (queue as { jobId: string; title: string; newCount: number }[]).filter((item) => item.newCount > 0).slice(0, 3)) {
    notifications.push({ id: `new-${job.jobId}`, title: `${plural(job.newCount, 'new applicant')}`, detail: job.title, href: `/my-listings/${job.jobId}/shortlist` })
  }
  const unreadCount = typeof unread.data === 'number' ? unread.data : 0
  if (unreadCount > 0) notifications.push({ id: 'messages', title: plural(unreadCount, 'unread message'), href: '/messages' })
  const pending = listings.filter((job) => job.status === 'pending_approval').length
  if (pending > 0) notifications.push({ id: 'pending', title: `${plural(pending, 'job')} waiting for approval`, detail: 'We review new listings before they go live.', href: '/my-listings?filter=pending' })
  const profile = calculateCompanyCompletion(company)
  if (profile.missing.length) notifications.push({ id: 'profile', title: `Your company profile is ${profile.percentage}% complete`, detail: `Add: ${profile.missing.join(', ')}`, href: '/company-profile' })

  const applicantsThisMonth = thisMonth.count ?? 0
  return {
    companyName: company.company_name?.trim() || 'your company',
    greetingName: company.company_name?.trim() || null,
    monthLabel: month.label,
    applicantsThisMonth,
    applicantsChange: change(applicantsThisMonth, lastMonth.count ?? 0),
    periods: chartPeriods(window.dates, viewsPerDay, appsPerDay,
      viewsRecorded ? 'Job views are counted once per listing per browser session; they are not unique visitors.' : 'Job views are not recorded for this period yet.'),
    viewsRecorded,
    applicants,
    jobs,
    breakdown,
    plan,
    notifications,
    unreadMessages: unreadCount,
  }
}
