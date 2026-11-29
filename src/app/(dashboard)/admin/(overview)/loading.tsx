import GlassLoading from '@/components/dashboard/GlassLoading'
import { glassDashboardFor } from '@/lib/glass-dashboard/shared'
import { ClassicDashboardLoading } from '../../loading'

/** The admin overview is glass whenever GLASS_DASHBOARD shows it to admins; otherwise /admin redirects. */
export default function AdminOverviewLoading() {
  return glassDashboardFor(true) ? <GlassLoading /> : <ClassicDashboardLoading />
}
