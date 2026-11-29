import { notFound } from 'next/navigation'
import GlassyDashboard from '@/components/ui/glassy-dashboard'
import { verifiedPreviewEnabled } from '@/lib/verification/preview'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Dashboard style preview', robots: { index: false, follow: false } }

/** The 21st.dev glassy dashboard with its sample data. Preview only; never served in production. */
export default function GlassyDashboardPreviewPage() {
  if (!verifiedPreviewEnabled()) notFound()
  return <GlassyDashboard workspaceName="JOBLINK" panelFrost={12} />
}
