import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({}) }))

import { change, chartPeriods, glassDashboardFor, monthWindows, perDay, readPages, recentDays, relativeDay } from '@/lib/glass-dashboard/shared'
import { calculateCompanyCompletion } from '@/lib/glass-dashboard/completion'
import { applicantName, readViewCounts } from '@/lib/glass-dashboard/employer'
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

describe('job view counts', () => {
  const service = (pages: { data: unknown[] | null; error: unknown }[], calls: [number, number][]) => ({
    rpc: () => {
      const query = { order: () => query, range: (from: number, to: number) => { calls.push([from, to]); return Promise.resolve(pages[calls.length - 1]) } }
      return query
    },
  }) as never

  it('reads past the 1,000 row cap in a stable order', async () => {
    const calls: [number, number][] = []
    const full = Array.from({ length: 1000 }, (_, i) => ({ job_id: `j${i}`, day: '2026-11-01', views: 1 }))
    const result = await readViewCounts(service([{ data: full, error: null }, { data: full.slice(0, 5), error: null }], calls), 'c', 's', 'e')
    expect(result.data).toHaveLength(1005)
    expect(calls).toEqual([[0, 999], [1000, 1999]])
  })

  it('treats a failed page as no views rather than a partial count', async () => {
    const full = Array.from({ length: 1000 }, () => ({ job_id: 'j', day: '2026-11-01', views: 1 }))
    const result = await readViewCounts(service([{ data: full, error: null }, { data: null, error: new Error('down') }], []), 'c', 's', 'e')
    expect(result.data).toBeNull()
    expect(result.error).toBeTruthy()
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

  it('labels a small count chart with whole numbers', () => {
    const small = renderToStaticMarkup(
      <GlassWorkspace valueFormat="number" showGlassControls={false}
        cashFlowPeriods={[{ id: 'week', label: '7 days', points: [{ label: 'Mon', income: 0, expenses: 1 }, { label: 'Tue', income: 1, expenses: 0 }] }]} />,
    )
    const labels = [...small.matchAll(/<div class="gw-chart-labels">(.*?)<\/div>/g)][0]?.[1]
    expect(labels).toBe('<span>2</span><span>1</span><span>0</span>')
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
  it('job seekers, employers and admins, unless they chose the classic view', async () => {
    const { glassDashboardActive, glassDashboardOffered } = await import('@/lib/glass-dashboard/mode')
    cookieJar.value = undefined
    expect(await glassDashboardActive('employer', false)).toBe(true)
    expect(await glassDashboardActive('admin', true)).toBe(true)
    expect(await glassDashboardActive('seeker', false)).toBe(true)
    expect(await glassDashboardActive('guest', false)).toBe(false)
    cookieJar.value = 'classic'
    expect(await glassDashboardActive('employer', false)).toBe(false)
    expect(await glassDashboardOffered('employer', false)).toBe(true)
    expect(await glassDashboardOffered('seeker', false)).toBe(true)
  })
})

describe('glass frame', () => {
  it.each([
    { href: '/browse-jobs', label: 'Browse Jobs', icon: 'search' },
    { href: '/browse-candidates', label: 'Browse Candidates', icon: 'users' },
  ])('points the brand and primary action to $label', async action => {
    const { default: GlassShell } = await import('@/components/dashboard/GlassShell')
    route.path = action.href
    const html = renderToStaticMarkup(
      <GlassShell workspace="Dashboard" sections={[]} action={action}><p>Page body</p></GlassShell>,
    )
    expect(html).toContain(`aria-label="JobLink, ${action.label.toLowerCase()}"`)
    expect(html).toContain(`class="gw-primary-nav" aria-current="page" href="${action.href}"`)
  })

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

  it.each([
    ['/candidates/abc', '/browse-candidates'],
    ['/post-job', '/my-listings'],
  ])('lights up the parent link on %s', async (path, parent) => {
    const { activeHref } = await import('@/components/dashboard/GlassShell')
    const sections = [{ title: 'Employer', links: [
      { href: '/dashboard', label: 'Dashboard', icon: 'grid' },
      { href: '/browse-candidates', label: 'Browse Candidates', icon: 'users' },
      { href: '/my-listings', label: 'My Listings', icon: 'list' },
    ] }]
    expect(activeHref(path, sections)).toBe(parent)
    expect(activeHref(path, [{ title: 'Seeker', links: [{ href: '/dashboard', label: 'Dashboard', icon: 'grid' }] }])).toBeNull()
  })
})

describe('job seeker home', () => {
  it('suggests the one step that helps most', async () => {
    const { seekerNextStep } = await import('@/lib/glass-dashboard/seeker')
    expect(seekerNextStep({ missing: ['Phone', 'Skills'], hasResume: false, alerts: 0 })).toMatchObject({ title: 'Finish your profile: 2 things left', href: '/profile' })
    expect(seekerNextStep({ missing: [], hasResume: false, alerts: 0 }).href).toBe('/profile/cv')
    expect(seekerNextStep({ missing: [], hasResume: true, alerts: 0 }).href).toBe('/alerts')
    expect(seekerNextStep({ missing: [], hasResume: true, alerts: 2 }).href).toBe('/jobs')
  })

  it('puts search first and says where each application stands', async () => {
    const { default: SeekerHome } = await import('@/components/dashboard/SeekerHome')
    const html = renderToStaticMarkup(<SeekerHome data={{
      firstName: 'Kerisha', completion: 80, missing: ['Skills'],
      nextStep: { title: 'Finish your profile: 1 thing left', detail: 'Add skills.', href: '/profile', action: 'Finish my profile' },
      applications: [{ id: 'a', jobId: 'j1', title: 'Line Cook', employer: 'Harbour Grill', status: 'Interview', tone: 'good', date: 'Today' }],
      totalApplications: 1, interviews: 1,
      jobs: [{ id: 'j2', title: 'Cashier', employer: 'Island Mart', location: "St John's", jobType: 'Full time', posted: 'Today', logo: null }],
      saved: 2, unread: 0, alerts: 0,
    }} />)
    expect(html).toContain('action="/browse-jobs"')
    expect(html.indexOf('action="/browse-jobs"')).toBeLessThan(html.indexOf('Your next step'))
    expect(html).toContain('Hi Kerisha,')
    expect(html).toContain('an employer wants to interview you')
    expect(html).toContain('href="/applications#application-a"')
    expect(html).toContain('href="/browse-jobs?category=Healthcare"')
    expect(html).toContain('href="/browse-jobs?job=j2"')
    expect(html).toContain('Finish my profile')
  })
})
