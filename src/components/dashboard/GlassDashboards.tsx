'use client'

import type { ReactNode } from 'react'
import { BarChart3, Briefcase, Home, Inbox, Target, Users } from 'lucide-react'
import GlassWorkspace from '@/components/ui/adjustable-glass-dashboard'
import type { AdminGlassData } from '@/lib/glass-dashboard/admin'
import type { EmployerGlassData } from '@/lib/glass-dashboard/employer'
import { glassMaterial, glassTheme } from './glass-theme'

/** The employer dashboard on the glass workspace. Data comes from loadEmployerGlass. */
export function EmployerGlassDashboard({ data, actions, banner }: { data: EmployerGlassData; actions?: ReactNode; banner?: ReactNode }) {
  return (
    <GlassWorkspace
      embedded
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
  )
}

/** The admin overview on the glass workspace. Data comes from loadAdminGlass. */
export function AdminGlassDashboard({ data, actions }: { data: AdminGlassData; actions?: ReactNode }) {
  return (
    <GlassWorkspace
      embedded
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
        balance: 'Total users',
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
      balance={data.totalUsers}
      balanceChange={data.signupsChange === null ? undefined : { percent: data.signupsChange, label: 'sign-ups vs the same days last month' }}
      balanceDetail={`${data.signupsThisMonth.toLocaleString('en-US')} new this month · ${data.totalSeekers.toLocaleString('en-US')} job seekers · ${data.totalEmployers.toLocaleString('en-US')} employers`}
      account={data.sales}
      periodLabel={data.monthLabel}
      cashFlowPeriods={data.periods}
      initialPeriodId="month"
      transactions={data.queue.map((row) => ({ ...row, amount: 1 }))}
      goals={data.targets}
      breakdown={data.breakdown}
      notifications={data.notifications}
    />
  )
}
