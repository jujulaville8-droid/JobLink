import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { employerBillingEnabled } from '@/lib/employer-billing/config'
import type { GlassGoal, GlassNotice, GlassPeriod, GlassRow } from './employer'
import { change, chartPeriods, monthWindows, perDay, readPages, recentDays, relativeDay } from './shared'

export interface AdminGlassData {
  monthLabel: string
  totalUsers: number
  totalSeekers: number
  totalEmployers: number
  signupsThisMonth: number
  signupsChange: number | null
  periods: GlassPeriod[]
  queue: GlassRow[]
  targets: GlassGoal[]
  breakdown: { label: string; value: number; category: string }[]
  sales: { name: string; detail: string; href: string }
  notifications: GlassNotice[]
  pendingApprovals: number
}

type Nested<T> = T | T[] | null | undefined
const one = <T,>(value: Nested<T>): T | null => (Array.isArray(value) ? value[0] ?? null : value ?? null)
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const count = (result: { count: number | null; error: unknown }) => (result.error ? 0 : result.count ?? 0)

/**
 * The admin glass dashboard. The caller has already confirmed an admin
 * session; this reads with the service client because the billing tables are
 * server-only. Any part that fails shows as empty rather than breaking the page.
 */
export async function loadAdminGlass(db: SupabaseClient, now = new Date()): Promise<AdminGlassData> {
  const month = monthWindows(now)
  const window = recentDays(30, now)
  const billing = employerBillingEnabled()
  const head = { count: 'exact' as const, head: true }
  const skip = Promise.resolve({ data: null, count: 0, error: null })

  const [
    signupsNow, signupsBefore,
    jobsNow, jobsBefore, appsNow, appsBefore, employersNow, employersBefore,
    windowApps, windowJobs, pendingJobs, pendingCount, reports, newEmployers, liveJobs,
    spotlightsSold, proCompanies, ordersReview, campaignsWaiting,
    usersTotal, seekersTotal, employersTotal,
  ] = await Promise.all([
    db.from('users').select('id', head).gte('created_at', month.thisStart),
    db.from('users').select('id', head).gte('created_at', month.lastStart).lt('created_at', month.lastSame),
    db.from('job_listings').select('id', head).gte('created_at', month.thisStart),
    db.from('job_listings').select('id', head).gte('created_at', month.lastStart).lt('created_at', month.lastSame),
    db.from('applications').select('id', head).gte('applied_at', month.thisStart),
    db.from('applications').select('id', head).gte('applied_at', month.lastStart).lt('applied_at', month.lastSame),
    db.from('users').select('id', head).eq('role', 'employer').gte('created_at', month.thisStart),
    db.from('users').select('id', head).eq('role', 'employer').gte('created_at', month.lastStart).lt('created_at', month.lastSame),
    readPages<{ applied_at: string }>((from, to) => db.from('applications').select('applied_at').gte('applied_at', window.start).order('applied_at').order('id').range(from, to)),
    readPages<{ created_at: string }>((from, to) => db.from('job_listings').select('created_at').gte('created_at', window.start).order('created_at').order('id').range(from, to)),
    db.from('job_listings').select('id, title, created_at, companies(company_name)').eq('status', 'pending_approval').order('created_at', { ascending: false }).limit(5),
    db.from('job_listings').select('id', head).eq('status', 'pending_approval'),
    db.from('reported_listings').select('id', head),
    db.from('companies').select('id, company_name, created_at').order('created_at', { ascending: false }).limit(3),
    readPages<{ companies: Nested<{ industry: string | null }> }>((from, to) => db.from('job_listings').select('id, companies(industry)').eq('status', 'active').order('id').range(from, to)),
    billing ? db.from('employer_orders').select('id', head).eq('offer', 'spotlight').eq('status', 'paid').gte('paid_at', month.thisStart) : skip,
    db.from('companies').select('id', head).eq('is_pro', true),
    billing ? db.from('employer_orders').select('id', head).eq('needs_review', true) : skip,
    billing ? db.from('spotlight_campaigns').select('id', head).in('status', ['requested', 'scheduled']) : skip,
    db.from('users').select('id', head),
    db.from('users').select('id', head).eq('role', 'seeker'),
    db.from('users').select('id', head).eq('role', 'employer'),
  ])

  const queue: GlassRow[] = []
  for (const job of (pendingJobs.data ?? []) as { id: string; title: string; created_at: string; companies: Nested<{ company_name: string | null }> }[]) {
    queue.push({ id: `job-${job.id}`, name: `${job.title} · ${one(job.companies)?.company_name ?? 'Employer'}`, category: 'Job', date: relativeDay(job.created_at, now), status: 'Pending', display: 'Approve', href: '/admin/approvals' })
  }
  const waiting = count(campaignsWaiting)
  if (waiting) queue.push({ id: 'spotlights', name: `${plural(waiting, 'Spotlight')} to schedule or put live`, category: 'Spotlight', date: 'Now', status: 'Pending', display: 'Open', href: '/admin/employer-billing' })
  const review = count(ordersReview)
  if (review) queue.push({ id: 'orders', name: `${plural(review, 'payment')} to match or review`, category: 'Payment', date: 'Now', status: 'Pending', display: 'Open', href: '/admin/employer-billing' })
  const reported = count(reports)
  if (reported) queue.push({ id: 'reports', name: `${plural(reported, 'reported listing')}`, category: 'Job', date: 'Now', status: 'Pending', display: 'Review', href: '/admin/reports' })
  for (const company of (newEmployers.data ?? []) as { id: string; company_name: string | null; created_at: string }[]) {
    queue.push({ id: `company-${company.id}`, name: `New employer · ${company.company_name || 'Unnamed company'}`, category: 'Employer', date: relativeDay(company.created_at, now), status: 'Completed', display: 'View', href: '/admin/companies' })
  }

  const target = (id: string, name: string, current: number, previous: number, color?: string): GlassGoal => ({
    id, name, saved: current, target: Math.max(previous, current, 1), color,
    note: String(current), caption: `Same days last month: ${previous}`,
  })
  const targets = [
    target('jobs', 'Jobs posted', count(jobsNow), count(jobsBefore)),
    target('applications', 'Applications sent', count(appsNow), count(appsBefore), '#14919b'),
    target('employers', 'New employers', count(employersNow), count(employersBefore), '#e8973e'),
  ]

  const industries = new Map<string, number>()
  for (const job of liveJobs) {
    const name = one(job.companies)?.industry?.trim() || 'Other'
    industries.set(name, (industries.get(name) ?? 0) + 1)
  }
  const breakdown = [...industries].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([label, value]) => ({ label, value, category: 'Job' }))

  const sold = count(spotlightsSold)
  const pro = count(proCompanies)
  const sales = {
    name: billing ? 'Spotlight and Pro' : 'Employer Pro',
    detail: billing ? `${plural(sold, 'Spotlight')} this month · ${plural(pro, 'Pro employer')}` : plural(pro, 'Pro employer'),
    href: billing ? '/admin/employer-billing' : '/admin/companies',
  }

  const notifications: GlassNotice[] = []
  const pending = count(pendingCount)
  if (pending) notifications.push({ id: 'approvals', title: `${plural(pending, 'job')} waiting for approval`, href: '/admin/approvals' })
  if (waiting) notifications.push({ id: 'spotlights', title: `${plural(waiting, 'Spotlight')} to schedule or put live`, href: '/admin/employer-billing' })
  if (review) notifications.push({ id: 'orders', title: `${plural(review, 'payment')} to review`, href: '/admin/employer-billing' })
  if (reported) notifications.push({ id: 'reports', title: plural(reported, 'reported listing'), href: '/admin/reports' })

  const signupsThisMonth = count(signupsNow)
  return {
    monthLabel: month.label,
    totalUsers: count(usersTotal),
    totalSeekers: count(seekersTotal),
    totalEmployers: count(employersTotal),
    signupsThisMonth,
    signupsChange: change(signupsThisMonth, count(signupsBefore)),
    periods: chartPeriods(
      window.dates,
      perDay(window.dates, windowApps.map((row) => row.applied_at)),
      perDay(window.dates, windowJobs.map((row) => row.created_at)),
      'Applications sent and jobs posted on JobLink, per Antigua day.',
    ),
    queue,
    targets,
    breakdown,
    sales,
    notifications,
    pendingApprovals: pending,
  }
}
