import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireRole } from '@/lib/auth'
import { AdminGlassDashboard } from '@/components/dashboard/GlassDashboards'
import DashboardStyleButton from '@/components/dashboard/DashboardStyleButton'
import { loadAdminGlass } from '@/lib/glass-dashboard/admin'
import { glassDashboardActive } from '@/lib/glass-dashboard/mode'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

/** Admin home: the glass overview when the glass dashboard is on for this account, otherwise the approvals queue as before. */
export default async function AdminPage() {
  const user = await requireRole('admin')
  const { data: account } = await (await createClient()).from('users').select('role').eq('id', user.id).maybeSingle()
  // requireRole has confirmed is_admin. An admin working as an employer sees it too.
  const role = account?.role === 'employer' ? 'employer' : 'admin'
  if (!(await glassDashboardActive(role, true))) redirect('/admin/approvals')
  const data = await loadAdminGlass(createAdminClient())
  return (
    <AdminGlassDashboard
      data={data}
      actions={<>
        <DashboardStyleButton style="classic" className="gw-action gw-action-quiet">Classic view</DashboardStyleButton>
        <Link href="/admin/employer-billing" className="gw-action gw-action-outline">Employer billing</Link>
        <Link href="/admin/approvals" className="gw-action gw-action-primary">Approvals</Link>
      </>}
    />
  )
}
