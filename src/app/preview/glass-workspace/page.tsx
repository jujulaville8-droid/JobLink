import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AdminGlassDashboard, EmployerGlassDashboard } from '@/components/dashboard/GlassDashboards'
import type { AdminGlassData } from '@/lib/glass-dashboard/admin'
import type { EmployerGlassData } from '@/lib/glass-dashboard/employer'
import { chartPeriods, recentDays } from '@/lib/glass-dashboard/shared'
import { dashboardNav } from '@/lib/dashboard-nav'
import GlassShell from '@/components/dashboard/GlassShell'
import SeekerHome from '@/components/dashboard/SeekerHome'
import { verifiedPreviewEnabled } from '@/lib/verification/preview'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Dashboard preview', robots: { index: false, follow: false } }

const wave = (base: number, step: number, n = 30) => Array.from({ length: n }, (_, i) => Math.round(base + step * i + (i % 3) * step * 2))

function employerSample(): EmployerGlassData {
  const { dates } = recentDays(30)
  return {
    companyName: 'Harbour Grill',
    greetingName: 'Harbour Grill',
    monthLabel: 'November 2026',
    applicantsThisMonth: 47,
    applicantsChange: 18,
    periods: chartPeriods(dates, wave(60, 3), wave(2, 0.2), 'Sample data.'),
    viewsRecorded: true,
    applicants: [
      { id: '1', name: 'Kerisha J.', category: 'Applicant', date: 'Today', status: 'New', display: 'Front Desk Agent', href: '#' },
      { id: '2', name: 'Marlon B.', category: 'Applicant', date: 'Today', status: 'New', display: 'Line Cook', href: '#' },
      { id: '3', name: 'Tanisha R.', category: 'Applicant', date: 'Yesterday', status: 'Interview', display: 'Front Desk Agent', href: '#' },
      { id: '4', name: 'Devon S.', category: 'Applicant', date: 'Nov 26', status: 'On hold', display: 'Bartender', href: '#' },
      { id: '5', name: 'Alicia P.', category: 'Applicant', date: 'Nov 25', status: 'Not selected', display: 'Line Cook', href: '#' },
    ],
    jobs: [
      { id: 'a', name: 'Front Desk Agent', saved: 21, target: 21, note: '21 applicants', caption: 'Spotlight until Dec 3', href: '#', color: '#e8973e' },
      { id: 'b', name: 'Line Cook', saved: 14, target: 21, note: '14 applicants', caption: 'Posted Nov 4', href: '#' },
      { id: 'c', name: 'Bartender', saved: 12, target: 21, note: '12 applicants', caption: 'Posted Nov 11', href: '#' },
    ],
    breakdown: [
      { label: 'Front Desk Agent', value: 21, category: 'Job' },
      { label: 'Line Cook', value: 14, category: 'Job' },
      { label: 'Bartender', value: 12, category: 'Job' },
    ],
    plan: { name: 'Free plan', detail: 'Spotlight a job from EC$125', href: '#' },
    notifications: [
      { id: 'n1', title: '2 new applicants', detail: 'Front Desk Agent', href: '#' },
      { id: 'n2', title: '1 unread message', href: '#' },
      { id: 'n3', title: 'Your company profile is 67% complete', detail: 'Add: Logo, Website', href: '#' },
    ],
    unreadMessages: 1,
  }
}

function adminSample(): AdminGlassData {
  const { dates } = recentDays(30)
  return {
    monthLabel: 'November 2026',
    totalUsers: 6318,
    totalSeekers: 5874,
    totalEmployers: 412,
    signupsThisMonth: 447,
    signupsChange: 12,
    periods: chartPeriods(dates, wave(18, 0.6), wave(1, 0.1), 'Sample data.'),
    queue: [
      { id: 'q1', name: 'Line Cook · Harbour Grill', category: 'Job', date: 'Today', status: 'Pending', display: 'Approve', href: '#' },
      { id: 'q2', name: '1 Spotlight to schedule or put live', category: 'Spotlight', date: 'Now', status: 'Pending', display: 'Open', href: '#' },
      { id: 'q3', name: 'New employer · Mount Joy Service Centre', category: 'Employer', date: 'Yesterday', status: 'Completed', display: 'View', href: '#' },
      { id: 'q4', name: 'New employer · Island Logistics', category: 'Employer', date: 'Nov 26', status: 'Completed', display: 'View', href: '#' },
    ],
    targets: [
      { id: 'jobs', name: 'Jobs posted', saved: 64, target: 80, note: '64', caption: 'Same days last month: 80' },
      { id: 'applications', name: 'Applications sent', saved: 690, target: 690, note: '690', caption: 'Same days last month: 610', color: '#14919b' },
      { id: 'employers', name: 'New employers', saved: 9, target: 12, note: '9', caption: 'Same days last month: 12', color: '#e8973e' },
    ],
    breakdown: [
      { label: 'Hospitality', value: 42, category: 'Job' },
      { label: 'Retail', value: 18, category: 'Job' },
      { label: 'Healthcare', value: 11, category: 'Job' },
      { label: 'Other', value: 9, category: 'Job' },
    ],
    sales: { name: 'Spotlight and Pro', detail: '3 Spotlights this month · 1 Pro employer', href: '#' },
    notifications: [{ id: 'a1', title: '1 Spotlight to schedule or put live', href: '#' }],
    pendingApprovals: 1,
  }
}


/** The glass dashboards with sample data. ?role=employer|admin. Preview only; never in production. */
export default async function DashboardPreviewPage({ searchParams }: { searchParams: Promise<{ role?: string; page?: string }> }) {
  if (!verifiedPreviewEnabled()) notFound()
  const { role, page } = await searchParams
  const hideSite = <style>{'[data-site-chrome]{display:none!important}#main-content{padding-bottom:0!important}'}</style>
  const options = { isAdmin: true, billing: true, verified: false, glassAdmin: true }
  if (role === 'seeker') {
    const nav = dashboardNav({ ...options, isAdmin: false, role: 'seeker' })
    const seekerLinks = nav.main.map(link => link.href === '/jobs' ? { ...link, href: '/browse-jobs' } : link)
    const tabs = [
      { href: '/dashboard', label: 'Home', icon: 'home' }, { href: '/browse-jobs', label: 'Jobs', icon: 'search' },
      { href: '/applications', label: 'Applied', icon: 'briefcase' }, { href: '/messages', label: 'Messages', icon: 'message-circle' },
      { href: '/profile', label: 'Profile', icon: 'user' },
    ]
    return <>{hideSite}<GlassShell workspace="Job seeker" action={{ href: "/browse-jobs", label: "Browse Jobs", icon: "search" }} sections={[{ title: 'Job search', links: seekerLinks }]} tabs={tabs}>
      <SeekerHome data={{
        firstName: 'Kerisha', completion: 71, missing: ['Skills', 'Phone number'],
        nextStep: { title: 'Finish your profile: 2 things left', detail: 'Add skills, phone number. Employers look at your profile first.', href: '#', action: 'Finish my profile' },
        applications: [
          { id: 'a1', jobId: null, title: 'Front Desk Agent', employer: 'Harbour Grill', status: 'Interview', tone: 'good', date: 'Today' },
          { id: 'a2', jobId: null, title: 'Cashier', employer: 'Island Mart', status: 'Sent', tone: 'sent', date: 'Yesterday' },
          { id: 'a3', jobId: null, title: 'Bartender', employer: 'Sea Breeze Resort', status: 'On hold', tone: 'wait', date: 'Nov 24' },
          { id: 'a4', jobId: null, title: 'Receptionist', employer: 'A confidential employer', status: 'Not selected', tone: 'closed', date: 'Nov 18' },
        ],
        totalApplications: 6, interviews: 1,
        jobs: [
          { id: 'j1', title: 'Line Cook', employer: 'Harbour Grill', location: "St John's", jobType: 'Full time', posted: 'Today', logo: null },
          { id: 'j2', title: 'Sales Associate', employer: 'Island Mart', location: 'Jolly Harbour', jobType: 'Part time', posted: 'Today', logo: null },
          { id: 'j3', title: 'Housekeeper', employer: 'Sea Breeze Resort', location: 'Dickenson Bay', jobType: 'Seasonal', posted: 'Yesterday', logo: null },
          { id: 'j4', title: 'Bank Teller', employer: 'Eastern Caribbean Bank', location: "St John's", jobType: 'Full time', posted: 'Nov 27', logo: null },
        ],
        saved: 3, unread: 1, alerts: 0,
      }} />
    </GlassShell></>
  }
  if (role === 'admin') {
    const nav = dashboardNav({ ...options, role: 'admin' })
    return <>{hideSite}<GlassShell workspace="Admin" sections={[{ title: 'Admin', links: nav.main }]}><AdminGlassDashboard data={adminSample()} actions={<>
      <Link href="#" className="gw-action gw-action-quiet">Classic view</Link>
      <Link href="#" className="gw-action gw-action-outline">Employer billing</Link>
      <Link href="#" className="gw-action gw-action-primary">Approvals</Link>
    </>} /></GlassShell></>
  }
  const nav = dashboardNav({ ...options, role: 'employer' })
  if (page === 'listings') {
    // A page built from the site's ordinary classes, to check it keeps its look inside the frame.
    return <>{hideSite}<GlassShell workspace="Employer dashboard" sections={[{ title: 'Employer', links: nav.main }]}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><h1 className="font-display text-2xl font-semibold text-text sm:text-3xl">My Listings</h1><p className="mt-1 text-sm text-text-light">Manage your job postings and review applicants.</p></div>
        <Link href="#" className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white">+ Post a Job</Link>
      </div>
      <div className="mt-6 space-y-3">
        {['Front Desk Agent', 'Line Cook', 'Bartender'].map((title, i) => (
          <div key={title} className="flex items-center justify-between rounded-2xl border border-border bg-white p-4">
            <div><p className="font-semibold text-text">{title}</p><p className="text-sm text-text-light">Posted Nov {4 + i * 3} · {21 - i * 4} applicants</p></div>
            <div className="flex gap-2"><button className="rounded-full border border-border px-4 py-2 text-sm text-text">Edit</button><button className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white">Applicants</button></div>
          </div>
        ))}
      </div>
    </GlassShell></>
  }
  return <>{hideSite}<GlassShell workspace="Employer dashboard" sections={[{ title: 'Employer', links: nav.main }, ...(nav.admin ? [{ title: 'Admin tools', links: nav.admin.filter((link) => link.href !== '/dashboard') }] : [])]}><EmployerGlassDashboard data={employerSample()} actions={<>
    <Link href="#" className="gw-action gw-action-quiet">Classic view</Link>
    <Link href="#" className="gw-action gw-action-outline">Browse candidates</Link>
    <Link href="#" className="gw-action gw-action-primary">+ Post a job</Link>
  </>} /></GlassShell></>
}
