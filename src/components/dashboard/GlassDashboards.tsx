'use client'

import type { ReactNode } from 'react'
import {
  AlertTriangle, BarChart3, Bookmark, Briefcase, Building2, CheckCircle2, FileText, Home, Inbox, LayoutGrid,
  List, Mail, PlusCircle, Search, Send, Settings, Shield, Star, Target, User, Users, type LucideIcon,
} from 'lucide-react'
import GlassWorkspace, { type WorkspaceNavSection } from '@/components/ui/adjustable-glass-dashboard'
import type { DashboardLink } from '@/lib/dashboard-nav'
import type { AdminGlassData } from '@/lib/glass-dashboard/admin'
import type { EmployerGlassData } from '@/lib/glass-dashboard/employer'
import { glassMaterial, glassTheme } from './glass-theme'
import DashboardModeCookie from './DashboardModeCookie'
import GlassAccountMenu from './GlassAccountMenu'

const ICONS: Record<string, LucideIcon> = {
  grid: LayoutGrid, list: List, 'bar-chart': BarChart3, mail: Mail, settings: Settings, star: Star, user: User,
  'file-text': FileText, search: Search, bookmark: Bookmark, bell: Inbox, shield: Shield, users: Users,
  building: Building2, 'check-circle': CheckCircle2, 'alert-triangle': AlertTriangle, send: Send, 'plus-circle': PlusCircle,
}

/** The site navigation for the glass sidebar. The current page and the dashboard itself are left out. */
export interface GlassNav { sections: { title: string; links: DashboardLink[] }[]; current: string }

function navSections(nav: GlassNav, badges: Record<string, number>): WorkspaceNavSection[] {
  return nav.sections
    .map((section) => ({
      title: section.title,
      links: section.links
        .filter((link) => link.href !== '/dashboard' && link.href !== nav.current)
        .map((link) => ({ href: link.href, label: link.label, icon: ICONS[link.icon], badge: badges[link.href] })),
    }))
    .filter((section) => section.links.length)
}

const frame = { fullscreen: true, signOutAction: '/auth/signout', brandHref: '/', accountMenu: <GlassAccountMenu /> }

/** The employer dashboard on the glass workspace. Data comes from loadEmployerGlass. */
export function EmployerGlassDashboard({ data, actions, banner, nav }: { data: EmployerGlassData; actions?: ReactNode; banner?: ReactNode; nav?: GlassNav }) {
  return (
    <>
    <DashboardModeCookie mode="glass" />
    <GlassWorkspace
      {...(nav ? { ...frame, navSections: navSections(nav, { '/messages': data.unreadMessages }) } : {})}
      brand="JobLink"
      userName={data.greetingName ?? undefined}
      valueFormat="number"
      showGlassControls={false}
      showThemeToggle={false}
      useHostTheme={false}
      theme="light"
      style={glassTheme}
      glass={glassMaterial}
      chartScale="separate"
      tabIcons={[Home, Users, Briefcase, BarChart3]}
      actions={actions}
      banner={banner}
      labels={{
        workspace: 'Employer dashboard',
        tabs: ['Overview', 'Applicants', 'Live jobs', 'Reports'],
        headings: ['Overview', 'Applicants', 'Live jobs', 'Reports'],
        balance: 'Applicants this month',
        chart: 'Views and applications',
        moneyIn: 'Job views',
        moneyOut: 'Applications',
        net: 'Views without an application',
        activity: 'Latest applicants',
        activityAll: 'Applicants',
        searchPlaceholder: 'Search applicants or jobs',
        goals: 'Your live jobs',
        goalsAll: 'Live jobs',
        goalsTotal: 'Applicants on live jobs',
        goalsUnit: 'live jobs',
        categories: 'Applicants by job',
        exportName: 'applicants',
        emptyActivity: 'No applicants yet',
        emptyChart: 'No activity yet',
      }}
      balance={data.applicantsThisMonth}
      balanceChange={data.applicantsChange === null ? undefined : { percent: data.applicantsChange, label: 'vs the same days last month' }}
      account={data.plan}
      periodLabel={data.monthLabel}
      cashFlowPeriods={data.periods}
      initialPeriodId="month"
      transactions={data.applicants.map((row) => ({ ...row, amount: 1 }))}
      goals={data.jobs}
      breakdown={data.breakdown}
      notifications={data.notifications}
    />
    </>
  )
}

/** The admin overview on the glass workspace. Data comes from loadAdminGlass. */
export function AdminGlassDashboard({ data, actions, nav }: { data: AdminGlassData; actions?: ReactNode; nav?: GlassNav }) {
  return (
    <>
    <DashboardModeCookie mode="glass" />
    <GlassWorkspace
      {...(nav ? { ...frame, navSections: navSections(nav, { '/admin/approvals': data.pendingApprovals }) } : {})}
      brand="JobLink"
      userName="Admin"
      valueFormat="number"
      showGlassControls={false}
      showThemeToggle={false}
      useHostTheme={false}
      theme="light"
      style={glassTheme}
      glass={glassMaterial}
      chartScale="separate"
      tabIcons={[Home, Inbox, Target, BarChart3]}
      netMode="ratio"
      showGoalsTotal={false}
      actions={actions}
      labels={{
        workspace: 'Admin',
        tabs: ['Overview', 'Queue', 'This month', 'Reports'],
        headings: ['Overview', 'Needs your attention', 'This month', 'Reports'],
        balance: 'New sign-ups this month',
        chart: 'Site activity',
        moneyIn: 'Applications sent',
        moneyOut: 'Jobs posted',
        net: 'Applications per job posted',
        activity: 'Needs your attention',
        activityAll: 'Queue',
        searchPlaceholder: 'Search the queue',
        goals: 'This month so far',
        goalsAll: 'This month so far',
        goalsTotal: 'Activity this month',
        goalsUnit: 'measures',
        categories: 'Live jobs by industry',
        exportName: 'admin-queue',
        emptyActivity: 'Nothing is waiting',
        emptyChart: 'No activity yet',
      }}
      balance={data.signupsThisMonth}
      balanceChange={data.signupsChange === null ? undefined : { percent: data.signupsChange, label: 'vs the same days last month' }}
      account={data.sales}
      periodLabel={data.monthLabel}
      cashFlowPeriods={data.periods}
      initialPeriodId="month"
      transactions={data.queue.map((row) => ({ ...row, amount: 1 }))}
      goals={data.targets}
      breakdown={data.breakdown}
      notifications={data.notifications}
    />
    </>
  )
}
