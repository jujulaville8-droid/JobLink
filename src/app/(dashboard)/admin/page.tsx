import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireRole } from '@/lib/auth'
import { AdminGlassDashboard } from '@/components/dashboard/GlassDashboards'
import { glassDashboardFor } from '@/lib/glass-dashboard/shared'
import { loadAdminGlass } from '@/lib/glass-dashboard/admin'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

/** Admin home: the glass overview when GLASS_DASHBOARD allows it, otherwise the approvals queue as before. */
export default async function AdminPage({ searchParams }: { searchParams: Promise<{ classic?: string }> }) {
  await requireRole('admin')
  const { classic } = await searchParams
  // requireRole has confirmed is_admin.
  if (classic === '1' || !glassDashboardFor(true)) redirect('/admin/approvals')
  const data = await loadAdminGlass(createAdminClient())
  return (
    <AdminGlassDashboard
      data={data}
      actions={<>
        <Link href="/admin/approvals" className="gw-action gw-action-quiet">Classic view</Link>
        <Link href="/admin/employer-billing" className="gw-action gw-action-outline">Employer billing</Link>
        <Link href="/admin/approvals" className="gw-action gw-action-primary">Approvals</Link>
      </>}
    />
  )
}
