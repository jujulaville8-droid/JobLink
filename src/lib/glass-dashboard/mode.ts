import 'server-only'
import { cookies } from 'next/headers'
import { glassDashboardFor } from './shared'

/** Remembers a person's choice between the glass and the classic dashboard. */
export const DASHBOARD_STYLE_COOKIE = 'jl_dashboard'

/**
 * Whether this account sees the glass dashboard frame and home: GLASS_DASHBOARD
 * allows it, the account is working as an employer or admin, and the person has
 * not chosen the classic view in this browser.
 */
export async function glassDashboardActive(role: string, isAdmin: boolean): Promise<boolean> {
  if (role !== 'employer' && role !== 'admin') return false
  if (!glassDashboardFor(isAdmin)) return false
  return (await cookies()).get(DASHBOARD_STYLE_COOKIE)?.value !== 'classic'
}

/** Whether the "use the new dashboard" switch should be offered on the classic layout. */
export async function glassDashboardOffered(role: string, isAdmin: boolean): Promise<boolean> {
  return (role === 'employer' || role === 'admin') && glassDashboardFor(isAdmin) && !(await glassDashboardActive(role, isAdmin))
}
