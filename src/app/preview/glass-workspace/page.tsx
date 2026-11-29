import { notFound } from 'next/navigation'
import type { CSSProperties } from 'react'
import GlassWorkspace, {
  type GlassWorkspaceProps,
  type WorkspaceCashFlowPeriod,
} from '@/components/ui/adjustable-glass-dashboard'
import { verifiedPreviewEnabled } from '@/lib/verification/preview'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Dashboard mockups', robots: { index: false, follow: false } }

/** JobLink's colours, mapped onto the workspace palette. */
const palette = {
  '--gw-ink': '#1a1a1a',
  '--gw-muted': '#5b5b65',
  '--gw-accent': '#0d7377',
  '--gw-line': '#0a2e2f1f',
  '--gw-background': '#f5f0ea',
  '--gw-shade': 'transparent',
  '--gw-surface': '#ffffff',
  '--gw-panel': '#ffffff',
  '--gw-brand': '#0d7377',
  '--gw-brand-ink': '#ffffff',
  '--gw-avatar': '#e6f4f5',
  '--gw-rail-active': '#ffffffcc',
  '--gw-positive-surface': '#e6f4f5',
  '--gw-account-surface': '#e6f4f5',
  '--gw-account-action': '#ffffffaa',
  '--gw-segment': '#0a2e2f10',
  '--gw-segment-active': '#ffffffe8',
  '--gw-transaction-surface': '#f5f0eacc',
  '--gw-income-surface': '#e6f4f5',
  '--gw-pending': '#b3641a',
  '--gw-goal-surface': '#e6f4f5',
  '--gw-dock': '#ffffff8c',
  '--gw-dock-active': '#ffffff',
  '--gw-button': '#0d7377',
  '--gw-button-ink': '#ffffff',
  '--gw-search': '#ffffff80',
  '--gw-savings-orb': '#e6f4f5',
  '--gw-popover': '#fffffff0',
  '--gw-notification': '#fffffff0',
  '--gw-fallback': '#ffffff',
  '--gw-mobile-dock': '#ffffff80',
  '--gw-shadow': '#0a2e2f40',
  '--gw-panel-shadow': '#0a2e2f33',
  '--gw-soft-shadow': '#0a2e2f12',
  '--gw-segment-shadow': '#0a2e2f10',
  '--gw-dock-shadow': '#0a2e2f12',
  '--gw-popover-shadow': '#0a2e2f33',
  '--gw-sample-shadow': '#0a2e2f80',
  '--gw-toast-shadow': '#0002',
  '--gw-toast': '#095355',
  '--gw-dock-ink': '#095355',
  '--gw-selection': '#0d737740',
  '--gw-scrollbar': '#8a9a9b',
  '--gw-hover': '#0a2e2f0d',
  '--gw-dock-hover': '#ffffff60',
  '--gw-control-hover': '#0a2e2f0d',
  '--gw-strong-edge': '#fff9',
  '--gw-soft-edge': '#fff8',
  '--gw-toast-ink': '#fff',
  '--gw-highlight': '#fff',
  fontFamily: 'var(--font-body), system-ui, sans-serif',
} as CSSProperties

/** Three backgrounds to compare. */
const backgrounds = {
  // Soft teal and sand light, the recommended option: gives the glass something to catch without a busy picture.
  soft: { style: { '--gw-background': 'radial-gradient(ellipse 60% 55% at 12% 8%, #bfe3e0 0%, transparent 60%), radial-gradient(ellipse 55% 50% at 92% 18%, #f6d7b0 0%, transparent 62%), radial-gradient(ellipse 70% 60% at 70% 100%, #cfe9e4 0%, transparent 60%), #f5f0ea' } as CSSProperties, image: undefined },
  plain: { style: { '--gw-background': '#f5f0ea' } as CSSProperties, image: undefined },
  photo: { style: { '--gw-shade': '#faf8f566' } as CSSProperties, image: '/images/home/hero-collage.png' },
}

const days = (values: [number, number][], labels: string[]) => values.map(([income, expenses], i) => ({ label: labels[i], income, expenses }))
const week = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const month = ['Nov 01', 'Nov 04', 'Nov 07', 'Nov 10', 'Nov 13', 'Nov 16', 'Nov 19', 'Nov 22', 'Nov 25', 'Nov 28']
const year = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const employerPeriods: WorkspaceCashFlowPeriod[] = [
  { id: 'week', label: 'Week', points: days([[64, 6], [88, 9], [71, 5], [102, 11], [95, 8], [40, 3], [33, 2]], week) },
  { id: 'month', label: 'Month', description: 'Sample data: views and applications across your live jobs.', points: days([[210, 14], [260, 19], [240, 16], [320, 25], [300, 21], [355, 28], [340, 24], [390, 31], [370, 27], [410, 33]], month) },
  { id: 'year', label: 'Year', points: days([[900, 60], [1100, 72], [1050, 70], [1300, 95], [1250, 88], [1500, 110], [1450, 102], [1700, 131], [1600, 120], [1900, 150], [2100, 166], [0, 0]], year) },
]
const adminPeriods: WorkspaceCashFlowPeriod[] = [
  { id: 'week', label: 'Week', points: days([[140, 9], [188, 12], [161, 8], [214, 15], [199, 11], [96, 4], [82, 3]], week) },
  { id: 'month', label: 'Month', description: 'Sample data: applications sent and jobs posted across JobLink.', points: days([[520, 31], [610, 38], [580, 35], [700, 44], [690, 40], [760, 47], [730, 45], [820, 52], [800, 49], [880, 56]], month) },
  { id: 'year', label: 'Year', points: days([[2100, 140], [2500, 160], [2400, 150], [2900, 190], [2800, 185], [3300, 210], [3200, 205], [3700, 240], [3500, 230], [4100, 260], [4600, 290], [0, 0]], year) },
]

const employer: GlassWorkspaceProps = {
  brand: 'JobLink',
  userName: 'Sandy',
  valueFormat: 'number',
  showGlassControls: false,
  labels: {
    workspace: 'Employer dashboard',
    tabs: ['Overview', 'Applicants', 'Live jobs', 'Reports'],
    headings: ['Overview', 'Applicants', 'Live jobs', 'Reports'],
    balance: 'Applicants this month',
    chart: 'Views and applications',
    moneyIn: 'Job views',
    moneyOut: 'Applications',
    net: 'Views without an application',
    activity: 'Latest applicants',
    activityAll: 'All applicants',
    searchPlaceholder: 'Search applicants or jobs',
    goals: 'Your live jobs',
    goalsAll: 'Live jobs',
    goalsTotal: 'Applicants across live jobs',
    goalsUnit: 'live jobs',
    categories: 'Applicants by job',
    exportName: 'applicants',
    emptyActivity: 'No applicants yet',
    emptyChart: 'No views yet',
  },
  balance: 47,
  balanceChange: { percent: 18, label: 'compared with last month' },
  account: { name: 'Free plan', detail: 'Spotlight a job from EC$125' },
  periodLabel: 'November 2026',
  cashFlowPeriods: employerPeriods,
  initialPeriodId: 'month',
  footerNote: 'Sample data for this mockup',
  transactions: [
    { id: '1', name: 'Kerisha J.', category: 'Applicant', date: 'Today', amount: 1, status: 'New', display: 'Front Desk Agent' },
    { id: '2', name: 'Marlon B.', category: 'Applicant', date: 'Today', amount: 1, status: 'New', display: 'Line Cook' },
    { id: '3', name: 'Tanisha R.', category: 'Applicant', date: 'Yesterday', amount: 1, status: 'Shortlisted', display: 'Front Desk Agent' },
    { id: '4', name: 'Devon S.', category: 'Applicant', date: 'Nov 26', amount: 1, status: 'Reviewed', display: 'Bartender' },
    { id: '5', name: 'Alicia P.', category: 'Applicant', date: 'Nov 25', amount: 1, status: 'Reviewed', display: 'Line Cook' },
  ],
  goals: [
    { id: 'fd', name: 'Front Desk Agent', saved: 21, target: 30 },
    { id: 'lc', name: 'Line Cook', saved: 14, target: 30, color: '#e8973e' },
    { id: 'bt', name: 'Bartender', saved: 12, target: 30, color: '#14919b' },
  ],
  breakdown: [
    { label: 'Front Desk Agent', value: 21, category: 'Job' },
    { label: 'Line Cook', value: 14, category: 'Job' },
    { label: 'Bartender', value: 12, category: 'Job' },
  ],
}

const admin: GlassWorkspaceProps = {
  brand: 'JobLink',
  userName: 'Admin',
  valueFormat: 'number',
  showGlassControls: false,
  labels: {
    workspace: 'Admin',
    tabs: ['Overview', 'Queue', 'Targets', 'Reports'],
    headings: ['Overview', 'Needs your attention', 'Monthly targets', 'Reports'],
    balance: 'New sign-ups this month',
    chart: 'Site activity',
    moneyIn: 'Applications sent',
    moneyOut: 'Jobs posted',
    net: 'Applications minus jobs',
    activity: 'Needs your attention',
    activityAll: 'Queue',
    searchPlaceholder: 'Search the queue',
    goals: 'Monthly targets',
    goalsAll: 'Targets',
    goalsTotal: 'Progress this month',
    goalsUnit: 'targets',
    categories: 'Live jobs by industry',
    exportName: 'admin-queue',
    emptyActivity: 'Nothing waiting',
    emptyChart: 'No activity yet',
  },
  balance: 312,
  balanceChange: { percent: 12, label: 'job seekers and employers, vs last month' },
  account: { name: 'Spotlight and Pro', detail: '3 Spotlights sold · 1 Pro employer' },
  periodLabel: 'November 2026',
  cashFlowPeriods: adminPeriods,
  initialPeriodId: 'month',
  footerNote: 'Sample data for this mockup',
  transactions: [
    { id: '1', name: 'Line Cook · Harbour Grill', category: 'Job', date: 'Today', amount: 1, status: 'Pending', display: 'Approve job' },
    { id: '2', name: 'Spotlight paid · Front Desk Agent', category: 'Spotlight', date: 'Today', amount: 1, status: 'Pending', display: 'Schedule' },
    { id: '3', name: 'New employer · Mount Joy Service Centre', category: 'Employer', date: 'Yesterday', amount: 1, status: 'Completed', display: 'Verified' },
    { id: '4', name: 'Pro subscription · St John’s Pharmacy', category: 'Pro', date: 'Nov 26', amount: 1, status: 'Completed', display: 'EC$200' },
    { id: '5', name: 'Accountant · Island Logistics', category: 'Job', date: 'Nov 25', amount: 1, status: 'Completed', display: 'Approved' },
  ],
  goals: [
    { id: 'jobs', name: 'Jobs posted', saved: 64, target: 100 },
    { id: 'spot', name: 'Spotlights sold', saved: 3, target: 10, color: '#e8973e' },
    { id: 'pro', name: 'Pro employers', saved: 1, target: 5, color: '#14919b' },
  ],
  breakdown: [
    { label: 'Hospitality', value: 42, category: 'Job' },
    { label: 'Retail', value: 18, category: 'Job' },
    { label: 'Healthcare', value: 11, category: 'Job' },
    { label: 'Construction', value: 9, category: 'Job' },
  ],
}

/** Employer and admin dashboard mockups. ?role=employer|admin&bg=soft|plain|photo. Preview only. */
export default async function DashboardMockupPage({ searchParams }: { searchParams: Promise<{ role?: string; bg?: string }> }) {
  if (!verifiedPreviewEnabled()) notFound()
  const query = await searchParams
  const props = query.role === 'admin' ? admin : employer
  const background = backgrounds[(query.bg as keyof typeof backgrounds) ?? 'soft'] ?? backgrounds.soft
  return (
    <GlassWorkspace
      {...props}
      useHostTheme={false}
      theme="light"
      style={{ ...palette, ...background.style }}
      glass={{ blur: 22, opacity: 0.55, saturation: 1.15, edge: 0.7, tint: '#ffffff' }}
      backgroundImage={background.image}
    />
  )
}
