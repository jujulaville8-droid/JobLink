import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
const layout = readFileSync('src/app/(dashboard)/layout.tsx', 'utf8');
// The link lists live in lib/dashboard-nav, shared by the classic sidebar and the glass dashboard.
const nav = readFileSync('src/lib/dashboard-nav.ts', 'utf8');
const section = (source: string, name: string) => source.split(new RegExp(`const ${name}(?:: DashboardLink\\[\\])? = \\[`))[1].split(/\]\s*\n/)[0];
it('has exact employer order and preserves seeker/admin arrays and unread badges', () => {
  expect([...section(nav, 'employerLinks').matchAll(/label: '([^']+)'/g)].map(m => m[1])).toEqual(['Dashboard', 'My Listings', 'Analytics', 'Inbox', 'Settings']);
  expect([...section(nav, 'seekerLinks').matchAll(/href: '([^']+)'/g)].map(m => m[1])).toEqual(["/dashboard", "/profile", "/profile/cv", "/jobs", "/applications", "/messages", "/saved", "/alerts", "/settings"]);
  expect([...section(nav, 'adminLinks').matchAll(/href: '([^']+)'/g)].map(m => m[1])).toEqual(["/dashboard", "/admin/inbox", "/admin/applications", "/admin/post-job", "/admin/jobs", "/admin/companies", "/admin/users", "/admin/approvals", "/admin/reports", "/admin/analytics", "/admin/featured", "/admin/emails", "/admin/testimonials", "/admin/employer-enquiries", "/admin/resume-writing"]);
  expect(layout).toContain('badge: <UnreadBadge />');
  // Admins get adminLinks plus the Verified review queue (when on) and two-step login.
  expect(layout).toContain('userData.is_admin === true ? (nav.admin ?? nav.main).map(decorateLink)');
  expect(nav).toContain('...adminLinks,');
  expect(nav).toContain("label: 'Analytics', icon: 'bar-chart'");
});
it('keeps persistent top home actions and mobile Explore destinations', () => {
  const home = readFileSync('src/app/(dashboard)/dashboard/page.tsx', 'utf8');
  const employer = home.split('async function EmployerDashboard')[1];
  const top = employer.split('{/* Quick Stats */}')[0];
  for (const path of ['/company-profile', '/post-job', '/browse-candidates', '/analytics']) expect(top).toContain(`href="${path}"`);
  expect(home.split('async function EmployerDashboard')[0]).not.toContain('Employer actions');
  const explore = section(readFileSync('src/app/explore/page.tsx', 'utf8'), 'employerLinks');
  for (const path of ['/analytics', '/company-profile', '/browse-candidates', '/post-job']) expect(explore).toContain(`href: "${path}"`);
});
it('retains the separate admin analytics route and chart import', () => {
  expect(section(nav, 'adminLinks')).toContain('/admin/analytics');
  expect(readFileSync('src/app/(dashboard)/admin/analytics/page.tsx', 'utf8')).toContain('@/components/AnalyticsCharts');
});
