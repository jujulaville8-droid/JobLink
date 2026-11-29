import { cookies } from 'next/headers'
import GlassLoading from '@/components/dashboard/GlassLoading'
import { DASHBOARD_MODE_COOKIE } from '@/components/dashboard/DashboardModeCookie'
import { ClassicDashboardLoading } from '../loading'

/** The glass loading screen when this browser was last shown the glass dashboard, else the classic one. */
export default async function DashboardHomeLoading() {
  const mode = (await cookies()).get(DASHBOARD_MODE_COOKIE)?.value
  return mode === 'glass' ? <GlassLoading /> : <ClassicDashboardLoading />
}
