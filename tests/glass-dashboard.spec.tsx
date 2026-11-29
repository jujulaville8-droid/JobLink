import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({}) }))

import { change, chartPeriods, glassDashboardFor, monthWindows, perDay, readPages, recentDays, relativeDay } from '@/lib/glass-dashboard/shared'
import { calculateCompanyCompletion } from '@/lib/glass-dashboard/completion'
import { applicantName } from '@/lib/glass-dashboard/employer'
import GlassWorkspace from '@/components/ui/adjustable-glass-dashboard'

describe('glass dashboard switch', () => {
  it('is on for everyone unless GLASS_DASHBOARD says otherwise', () => {
    expect(glassDashboardFor(false, undefined)).toBe(true)
    expect(glassDashboardFor(false, '')).toBe(true)
    expect(glassDashboardFor(true, 'off')).toBe(false)
    expect(glassDashboardFor(false, ' OFF ')).toBe(false)
    expect(glassDashboardFor(true, 'admins')).toBe(true)
    expect(glassDashboardFor(false, 'admins')).toBe(false)
    expect(glassDashboardFor(false, 'all')).toBe(true)
  })
})

describe('Antigua dates', () => {
  it('compares this month so far with the same days of last month', () => {
    // 15 Nov 2026, 10:00 in Antigua
    const w = monthWindows(new Date('2026-11-15T14:00:00Z'))
    expect(w.thisStart).toBe('2026-11-01T04:00:00.000Z')
    expect(w.lastStart).toBe('2026-10-01T04:00:00.000Z')
    expect(w.lastSame).toBe('2026-10-15T14:00:00.000Z')
    expect(w.label).toBe('November 2026')
  })

  it('handles January and a longer previous month', () => {
    const w = monthWindows(new Date('2027-01-31T20:00:00Z'))
    expect(w.lastStart).toBe('2026-12-01T04:00:00.000Z')
    // March 31 compares with the whole of February, never beyond it.
    const march = monthWindows(new Date('2027-03-31T20:00:00Z'))
    expect(march.lastSame).toBe('2027-03-01T04:00:00.000Z')
  })

  it('uses the Antigua day, not UTC', () => {
    // 02:00 UTC on 16 Nov is still 15 Nov in Antigua
    const now = new Date('2026-11-16T02:00:00Z')
    const days = recentDays(7, now)
    expect(days.dates.at(-1)).toBe('2026-11-15')
    expect(days.dates).toHaveLength(7)
    expect(perDay(days.dates, ['2026-11-16T01:00:00Z', '2026-11-15T05:00:00Z', '2026-11-01T12:00:00Z', null]))
      .toEqual([0, 0, 0, 0, 0, 0, 2])
    expect(relativeDay('2026-11-15T13:00:00Z', now)).toBe('Today')
    expect(relativeDay('2026-11-14T13:00:00Z', now)).toBe('Yesterday')
    expect(relativeDay('2026-11-02T13:00:00Z', now)).toBe('Nov 2')
  })

  it('builds a 7 day and a 30 day chart from one series', () => {
    const { dates } = recentDays(30, new Date('2026-11-30T15:00:00Z'))
    const periods = chartPeriods(dates, dates.map((_, i) => i), dates.map(() => 1))
    expect(periods.map((p) => p.points.length)).toEqual([7, 30])
    expect(periods[0].points[6]).toEqual({ label: 'Mon', income: 29, expenses: 1 })
    expect(periods[1].points[0].label).toBe('Nov 1')
  })

  it('shows no change when there is nothing to compare with', () => {
    expect(change(12, 0)).toBeNull()
    expect(change(12, 10)).toBe(20)
    expect(change(5, 10)).toBe(-50)
  })
})

describe('reading past the 1,000 row cap', () => {
  it('reads every page and stops at a short page', async () => {
    const all = Array.from({ length: 2345 }, (_, i) => i)
    const calls: [number, number][] = []
    const rows = await readPages((from, to) => { calls.push([from, to]); return Promise.resolve({ data: all.slice(from, to + 1), error: null }) })
    expect(rows).toHaveLength(2345)
    expect(calls).toEqual([[0, 999], [1000, 1999], [2000, 2999]])
  })

  it('stops on an error with what it has', async () => {
    const rows = await readPages((from) => Promise.resolve(from ? { data: null, error: new Error('down') } : { data: Array(1000).fill(1), error: null }))
    expect(rows).toHaveLength(1000)
  })
})

describe('employer details', () => {
  it('shows only a first name and an initial', () => {
    expect(applicantName({ first_name: 'Kerisha', last_name: 'james' })).toBe('Kerisha J.')
    expect(applicantName({ first_name: ' Marlon ', last_name: null })).toBe('Marlon')
    expect(applicantName(null)).toBe('Applicant')
  })

  it('lists what the company profile is missing', () => {
    expect(calculateCompanyCompletion({ company_name: 'Harbour Grill', location: 'St John’s' }))
      .toEqual({ percentage: 33, missing: ['Description', 'Logo', 'Industry', 'Website'] })
  })
})

describe('glass workspace', () => {
  const page = renderToStaticMarkup(
    <GlassWorkspace
      valueFormat="number"
      showGlassControls={false}
      labels={{ balance: 'Applicants this month', moneyIn: 'Job views', moneyOut: 'Applications' }}
      balance={47}
      account={{ name: 'Free plan', detail: 'Spotlight a job from EC$125', href: '/billing' }}
      transactions={[{ id: '1', name: 'Kerisha J.', category: 'Applicant', date: 'Today', amount: 1, status: 'New', display: 'Line Cook', href: '/my-listings/j1/applicants' }]}
      goals={[{ id: 'j1', name: 'Line Cook', saved: 4, target: 8, note: '4 applicants', caption: 'Posted Nov 2', href: '/my-listings/j1/applicants' }]}
      cashFlowPeriods={[{ id: 'week', label: '7 days', points: [{ label: 'Mon', income: 40, expenses: 2 }, { label: 'Tue', income: 60, expenses: 3 }] }]}
    />,
  )

  it('shows counts, not money, and the words it was given', () => {
    expect(page).toContain('Applicants this month')
    expect(page).toContain('>47<')
    expect(page).not.toContain('$47')
    expect(page).toContain('Job views')
    expect(page).not.toContain('Adjust glass')
  })

  it('links rows, jobs and the plan', () => {
    expect(page).toContain('href="/my-listings/j1/applicants"')
    expect(page).toContain('href="/billing"')
    expect(page).toContain('4 applicants')
    expect(page).toContain('Posted Nov 2')
    expect(page).toContain('Line Cook')
  })
})

describe('dashboard navigation', () => {
  it('gives employers their pages and admins the admin tools', async () => {
    const { dashboardNav } = await import('@/lib/dashboard-nav')
    const employer = dashboardNav({ role: 'employer', isAdmin: false, billing: true, verified: false, glassAdmin: true })
    expect(employer.main.map((l) => l.href)).toEqual(['/dashboard', '/my-listings', '/analytics', '/billing', '/messages', '/settings'])
    expect(employer.admin).toBeUndefined()
    const owner = dashboardNav({ role: 'employer', isAdmin: true, billing: true, verified: false, glassAdmin: true })
    expect(owner.admin?.[0]).toEqual({ href: '/admin', label: 'Admin overview', icon: 'grid' })
    expect(owner.admin?.map((l) => l.href)).toContain('/admin/employer-billing')
    const admin = dashboardNav({ role: 'admin', isAdmin: true, billing: false, verified: false, glassAdmin: false })
    expect(admin.main.map((l) => l.href)).not.toContain('/admin')
    expect(admin.admin).toBeUndefined()
  })
})

describe('full-screen glass dashboard', () => {
  const page = renderToStaticMarkup(
    <GlassWorkspace
      fullscreen
      signOutAction="/auth/signout"
      navSections={[{ title: 'Employer', links: [{ href: '/my-listings', label: 'My Listings' }, { href: '/messages', label: 'Inbox', badge: 3 }] }]}
    />,
  )
  it('covers the page and carries the site navigation', () => {
    expect(page).toContain('data-fullscreen="true"')
    expect(page).toContain('href="/my-listings"')
    expect(page).toContain('>3</b>')
    expect(page).toContain('action="/auth/signout"')
    expect(page).toContain('aria-label="Open menu"')
  })
})

const cookieJar = vi.hoisted(() => ({ value: undefined as string | undefined }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => (cookieJar.value ? { value: cookieJar.value } : undefined) }) }))
const route = vi.hoisted(() => ({ path: '/my-listings' }))
vi.mock('next/navigation', () => ({ usePathname: () => route.path, useRouter: () => ({ push: () => {}, refresh: () => {} }) }))
vi.mock('@/components/AuthProvider', () => ({ useAuth: () => ({ user: { email: 'owner@example.com' }, userRole: 'employer', isAdminUser: false, avatarUrl: null, logout: () => {}, setUserRole: () => {} }) }))

describe('who gets the glass frame', () => {
  it('employers and admins, unless they chose the classic view', async () => {
    const { glassDashboardActive, glassDashboardOffered } = await import('@/lib/glass-dashboard/mode')
    cookieJar.value = undefined
    expect(await glassDashboardActive('employer', false)).toBe(true)
    expect(await glassDashboardActive('admin', true)).toBe(true)
    expect(await glassDashboardActive('seeker', true)).toBe(false)
    cookieJar.value = 'classic'
    expect(await glassDashboardActive('employer', false)).toBe(false)
    expect(await glassDashboardOffered('employer', false)).toBe(true)
    expect(await glassDashboardOffered('seeker', false)).toBe(false)
  })
})

describe('glass frame', () => {
  it('wraps the page and marks the page you are on', async () => {
    const { default: GlassShell } = await import('@/components/dashboard/GlassShell')
    route.path = '/my-listings/abc/applicants'
    const html = renderToStaticMarkup(
      <GlassShell workspace="Employer dashboard" sections={[{ title: 'Employer', links: [
        { href: '/dashboard', label: 'Dashboard', icon: 'grid' },
        { href: '/my-listings', label: 'My Listings', icon: 'list' },
      ] }]}>
        <p>Page body</p>
      </GlassShell>,
    )
    expect(html).toContain('Page body')
    expect(html).toMatch(/aria-current="page"[^>]*href="\/my-listings"|href="\/my-listings"[^>]*aria-current="page"/)
    expect(html).not.toMatch(/href="\/dashboard"[^>]*aria-current/)
    expect(html).toContain('action="/auth/signout"')
    expect(html).toContain('owner')
  })
})
