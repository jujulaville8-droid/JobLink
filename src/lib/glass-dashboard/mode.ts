import 'server-only'
import { cookies } from 'next/headers'
import { glassDashboardFor } from './shared'

/** Remembers a person's choice between the glass and the classic dashboard. */
export const DASHBOARD_STYLE_COOKIE = 'jl_dashboard'

/**
 * Whether this account sees the glass dashboard frame and home: GLASS_DASHBOARD
 * allows it and the person has not chosen the classic view in this browser.
 * Job seekers, employers and admins all get it.
 */
export async function glassDashboardActive(role: string, isAdmin: boolean): Promise<boolean> {
  if (!['seeker', 'employer', 'admin'].includes(role)) return false
  if (!glassDashboardFor(isAdmin)) return false
  return (await cookies()).get(DASHBOARD_STYLE_COOKIE)?.value !== 'classic'
}

/** Whether the "use the new dashboard" switch should be offered on the classic layout. */
export async function glassDashboardOffered(role: string, isAdmin: boolean): Promise<boolean> {
  return ['seeker', 'employer', 'admin'].includes(role) && glassDashboardFor(isAdmin) && !(await glassDashboardActive(role, isAdmin))
}
