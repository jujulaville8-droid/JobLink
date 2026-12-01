import { getDashboardSession } from '@/lib/dashboard-session';
import { glassDashboardActive } from '@/lib/glass-dashboard/mode';
import ResumeStudio from '@/components/cv/studio/ResumeStudio';
import { getApplicationReturnTo } from '@/lib/return-to';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Resume Builder', robots: { index: false, follow: false } };

export default async function ResumeBuilderPage({ searchParams }: { searchParams: Promise<{ returnTo?: string | string[] }> }) {
  const [{ returnTo }, session] = await Promise.all([searchParams, getDashboardSession()]);
  const applicationReturnTo = getApplicationReturnTo(typeof returnTo === 'string' ? returnTo : null);
  // In the new dashboard the builder opens inside the dashboard frame, not as a separate page.
  const glass = !!session && await glassDashboardActive(session.role, session.isAdmin);
  return <ResumeStudio applicationReturnTo={applicationReturnTo} brandHref={glass ? "/browse-jobs" : undefined} embedded={glass} />;
}
