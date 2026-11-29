import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireRole } from '@/lib/auth'
import { AdminGlassDashboard } from '@/components/dashboard/GlassDashboards'
import { glassDashboardFor } from '@/lib/glass-dashboard/shared'
import { loadAdminGlass } from '@/lib/glass-dashboard/admin'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { dashboardNav } from '@/lib/dashboard-nav'
import { employerBillingEnabled } from '@/lib/employer-billing/config'
import { verificationEnabled } from '@/lib/verification/server'

export const dynamic = 'force-dynamic'

/** Admin home: the glass overview when GLASS_DASHBOARD allows it, otherwise the approvals queue as before. */
export default async function AdminPage({ searchParams }: { searchParams: Promise<{ classic?: string }> }) {
  const user = await requireRole('admin')
  const { classic } = await searchParams
  // requireRole has confirmed is_admin.
  if (classic === '1' || !glassDashboardFor(true)) redirect('/admin/approvals')
  const data = await loadAdminGlass(createAdminClient())
  const { data: account } = await (await createClient()).from('users').select('role').eq('id', user.id).maybeSingle()
  const role = (account?.role as string) ?? 'admin'
  const nav = dashboardNav({ role, isAdmin: true, billing: employerBillingEnabled(), verified: verificationEnabled(), glassAdmin: true })
  const sections = role === 'admin'
    ? [{ title: 'Admin tools', links: nav.main }]
    : [{ title: 'Admin tools', links: nav.admin ?? [] }, { title: role === 'employer' ? 'Employer' : 'Account', links: nav.main }]
  return (
    <AdminGlassDashboard
      data={data}
      nav={{ current: '/admin', sections }}
      actions={<>
        <Link href="/admin/approvals" className="gw-action gw-action-quiet">Classic view</Link>
        <Link href="/admin/employer-billing" className="gw-action gw-action-outline">Employer billing</Link>
        <Link href="/admin/approvals" className="gw-action gw-action-primary">Approvals</Link>
      </>}
    />
  )
}
