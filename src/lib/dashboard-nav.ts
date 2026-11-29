/**
 * The dashboard navigation, in one place, so the classic sidebar and the glass
 * dashboard's own sidebar always offer the same pages.
 */
export interface DashboardLink { href: string; label: string; icon: string }

const seekerLinks: DashboardLink[] = [
  { href: '/dashboard', label: 'Dashboard', icon: 'grid' },
  { href: '/profile', label: 'My Profile', icon: 'user' },
  { href: '/profile/cv', label: 'Resume Builder', icon: 'file-text' },
  { href: '/jobs', label: 'Browse Jobs', icon: 'search' },
  { href: '/applications', label: 'My Applications', icon: 'file-text' },
  { href: '/messages', label: 'Messages', icon: 'mail' },
  { href: '/saved', label: 'Saved Jobs', icon: 'bookmark' },
  { href: '/alerts', label: 'Job Alerts', icon: 'bell' },
  { href: '/settings', label: 'Settings', icon: 'settings' },
]

const employerLinks: DashboardLink[] = [
  { href: '/dashboard', label: 'Dashboard', icon: 'grid' },
  { href: '/my-listings', label: 'My Listings', icon: 'list' },
  { href: '/analytics', label: 'Analytics', icon: 'bar-chart' },
  { href: '/messages', label: 'Inbox', icon: 'mail' },
  { href: '/settings', label: 'Settings', icon: 'settings' },
]

const adminLinks: DashboardLink[] = [
  { href: '/dashboard', label: 'Dashboard', icon: 'grid' },
  { href: '/admin/inbox', label: 'Applicant Inbox', icon: 'mail' },
  { href: '/admin/applications', label: 'Applications', icon: 'file-text' },
  { href: '/admin/post-job', label: 'Post a Job', icon: 'plus-circle' },
  { href: '/admin/jobs', label: 'Company Claim Links', icon: 'building' },
  { href: '/admin/companies', label: 'Company Logos', icon: 'building' },
  { href: '/admin/users', label: 'Users', icon: 'users' },
  { href: '/admin/approvals', label: 'Job Approvals', icon: 'check-circle' },
  { href: '/admin/reports', label: 'Reports', icon: 'alert-triangle' },
  { href: '/admin/analytics', label: 'Analytics', icon: 'bar-chart' },
  { href: '/admin/featured', label: 'Featured Jobs', icon: 'star' },
  { href: '/admin/emails', label: 'Emails', icon: 'send' },
  { href: '/admin/testimonials', label: 'Hiring Stories', icon: 'star' },
  { href: '/admin/employer-enquiries', label: 'Employer Requests', icon: 'mail' },
  { href: '/admin/resume-writing', label: 'Résumé Orders', icon: 'file-text' },
]

export interface DashboardNavOptions {
  role: string
  isAdmin: boolean
  /** Employer pricing is on: Billing for employers, the billing queue for admins. */
  billing: boolean
  /** JobLink Verified is on. */
  verified: boolean
  /** The glass admin overview is available at /admin. */
  glassAdmin: boolean
}

/** The links for this account: its own section, plus the admin section for admins who are not role "admin". */
export function dashboardNav({ role, isAdmin, billing, verified, glassAdmin }: DashboardNavOptions) {
  const seeker = verified
    ? [...seekerLinks.slice(0, 5), { href: '/verification', label: 'Verified', icon: 'shield' }, ...seekerLinks.slice(5)]
    : seekerLinks
  const employer = billing
    ? [...employerLinks.slice(0, 3), { href: '/billing', label: 'Billing', icon: 'star' }, ...employerLinks.slice(3)]
    : employerLinks
  const admin: DashboardLink[] = [
    ...(glassAdmin && role !== 'admin' ? [{ href: '/admin', label: 'Admin overview', icon: 'grid' }] : []),
    ...adminLinks,
    ...(billing ? [{ href: '/admin/employer-billing', label: 'Employer billing', icon: 'star' }] : []),
    ...(verified ? [{ href: '/admin/verifications', label: 'Verifications', icon: 'shield' }] : []),
    { href: '/two-step', label: 'Two-step login', icon: 'shield' },
  ]
  const main = role === 'admin' ? admin : role === 'employer' ? employer : seeker
  return { main, admin: isAdmin && role !== 'admin' ? admin : undefined }
}
