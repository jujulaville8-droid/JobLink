import { notFound } from 'next/navigation'
import type { CSSProperties } from 'react'
import GlassWorkspace, {
  type WorkspaceCashFlowPeriod,
  type WorkspaceGoal,
  type WorkspaceTransaction,
} from '@/components/ui/adjustable-glass-dashboard'
import { verifiedPreviewEnabled } from '@/lib/verification/preview'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Workspace style preview', robots: { index: false, follow: false } }

/** JobLink's colours, mapped onto the component's palette. */
const joblinkPalette = {
  '--gw-ink': '#1a1a1a',
  '--gw-muted': '#62626c',
  '--gw-accent': '#0d7377',
  '--gw-line': '#0a2e2f1f',
  '--gw-background': '#f5f0ea',
  '--gw-shade': '#faf8f540',
  '--gw-surface': '#ffffff',
  '--gw-panel': '#ffffff',
  '--gw-brand': '#0d7377',
  '--gw-brand-ink': '#ffffff',
  '--gw-avatar': '#e6f4f5',
  '--gw-rail-active': '#ffffffcc',
  '--gw-positive-surface': '#e6f4f5',
  '--gw-account-surface': '#e6f4f599',
  '--gw-account-action': '#ffffff99',
  '--gw-segment': '#0a2e2f10',
  '--gw-segment-active': '#ffffffe8',
  '--gw-transaction-surface': '#f5f0eacc',
  '--gw-income-surface': '#e6f4f5',
  '--gw-pending': '#b3641a',
  '--gw-goal-surface': '#e6f4f599',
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
  '--gw-hover': '#ffffff40',
  '--gw-dock-hover': '#ffffff50',
  '--gw-control-hover': '#ffffff60',
  '--gw-strong-edge': '#fff9',
  '--gw-soft-edge': '#fff8',
  '--gw-toast-ink': '#fff',
  '--gw-highlight': '#fff',
  fontFamily: 'var(--font-body), system-ui, sans-serif',
} as CSSProperties

const transactions: WorkspaceTransaction[] = [
  { id: '1', name: 'Studio retainer', category: 'Income', date: 'Today', amount: 4800, status: 'Completed' },
  { id: '2', name: 'Sunday Coffee', category: 'Dining', date: 'Today', amount: -18.5, status: 'Completed' },
  { id: '3', name: 'Aesop', category: 'Shopping', date: 'Yesterday', amount: -86, status: 'Completed' },
  { id: '4', name: 'Weekend in Sedona', category: 'Travel', date: 'Nov 03', amount: -320, status: 'Pending' },
  { id: '5', name: 'November rent', category: 'Home', date: 'Nov 01', amount: -1850, status: 'Completed' },
  { id: '6', name: 'Website project', category: 'Income', date: 'Nov 01', amount: 6250, status: 'Completed' },
  { id: '7', name: 'Whole Foods Market', category: 'Shopping', date: 'Oct 31', amount: -124.8, status: 'Completed' },
]
const goals: WorkspaceGoal[] = [
  { id: 'reserve', name: 'Emergency fund', saved: 8400, target: 12000 },
  { id: 'travel', name: 'Travel fund', saved: 2350, target: 5000, color: '#e8973e' },
]
const cashFlowPeriods: WorkspaceCashFlowPeriod[] = [
  { id: 'week', label: 'Week', description: 'Sample daily totals for the selected week.', points: [
    { label: 'Mon', income: 680, expenses: 112 }, { label: 'Tue', income: 940, expenses: 188 },
    { label: 'Wed', income: 720, expenses: 84 }, { label: 'Thu', income: 1120, expenses: 245 },
    { label: 'Fri', income: 760, expenses: 98 }, { label: 'Sat', income: 340, expenses: 174 },
    { label: 'Sun', income: 240, expenses: 65 },
  ] },
  { id: 'month', label: 'Month', description: 'Sample totals across November.', points: [
    { label: 'Nov 01', income: 560, expenses: 124 }, { label: 'Nov 03', income: 660, expenses: 168 },
    { label: 'Nov 06', income: 575, expenses: 149 }, { label: 'Nov 08', income: 840, expenses: 174 },
    { label: 'Nov 11', income: 785, expenses: 144 }, { label: 'Nov 13', income: 995, expenses: 223 },
    { label: 'Nov 16', income: 940, expenses: 193 }, { label: 'Nov 18', income: 1120, expenses: 238 },
    { label: 'Nov 21', income: 1010, expenses: 213 }, { label: 'Nov 23', income: 1205, expenses: 258 },
    { label: 'Nov 26', income: 1135, expenses: 223 }, { label: 'Nov 30', income: 1225, expenses: 292.3 },
  ] },
  { id: 'year', label: 'Year', description: 'Sample monthly totals for 2026.', points: [
    { label: 'Jan', income: 7300, expenses: 4200 }, { label: 'Feb', income: 8100, expenses: 3850 },
    { label: 'Mar', income: 7600, expenses: 4540 }, { label: 'Apr', income: 9200, expenses: 3900 },
    { label: 'May', income: 8500, expenses: 4720 }, { label: 'Jun', income: 10200, expenses: 4350 },
    { label: 'Jul', income: 9800, expenses: 5600 }, { label: 'Aug', income: 11700, expenses: 4800 },
    { label: 'Sep', income: 10800, expenses: 6200 }, { label: 'Oct', income: 12300, expenses: 5400 },
    { label: 'Nov', income: 11050, expenses: 2399.3 }, { label: 'Dec', income: 13900, expenses: 6100 },
  ] },
]

/** The 21st.dev adjustable glass workspace in JobLink colours, with its sample data. Preview only. */
export default function GlassWorkspacePreviewPage() {
  if (!verifiedPreviewEnabled()) notFound()
  return (
    <GlassWorkspace
      brand="JobLink"
      userName="Alex"
      balance={28430.6}
      balanceChange={{ percent: 8.2, label: 'compared with last month' }}
      account={{ name: 'Everyday account', lastFour: '4829' }}
      periodLabel="November 2026"
      cashFlowPeriods={cashFlowPeriods}
      initialPeriodId="month"
      footerNote="All figures are sample data"
      savingsNote="Progress is shown from the sample goals."
      useHostTheme={false}
      theme="light"
      style={joblinkPalette}
      glass={{ blur: 22, opacity: 0.35, saturation: 1.2, edge: 0.6, tint: '#e6f4f5' }}
      transactions={transactions}
      goals={goals}
      currency="XCD"
      backgroundImage="/images/home/hero-collage.png"
    />
  )
}
