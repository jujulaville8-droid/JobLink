import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SidebarNav from "@/components/SidebarNav";
import DashboardCanvas from "@/components/DashboardCanvas";
import PresenceHeartbeat from "@/components/messaging/PresenceHeartbeat";
import UnreadBadge from "@/components/messaging/UnreadBadge";
import PendingApprovalsBadge from "@/components/PendingApprovalsBadge";
import { verificationEnabled } from "@/lib/verification/server";
import { employerBillingEnabled } from "@/lib/employer-billing/config";
import { glassDashboardFor } from "@/lib/glass-dashboard/shared";
import { VerifiedFlagProvider } from "@/components/verification/VerifiedFlag";

const seekerLinks = [
  { href: "/dashboard", label: "Dashboard", icon: "grid" },
  { href: "/profile", label: "My Profile", icon: "user" },
  { href: "/profile/cv", label: "Resume Builder", icon: "file-text" },
  { href: "/jobs", label: "Browse Jobs", icon: "search" },
  { href: "/applications", label: "My Applications", icon: "file-text" },
  { href: "/messages", label: "Messages", icon: "mail" },
  { href: "/saved", label: "Saved Jobs", icon: "bookmark" },
  { href: "/alerts", label: "Job Alerts", icon: "bell" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

const employerLinks = [
  { href: "/dashboard", label: "Dashboard", icon: "grid" },
  { href: "/my-listings", label: "My Listings", icon: "list" },
  { href: "/analytics", label: "Analytics", icon: "bar-chart" },
  { href: "/messages", label: "Inbox", icon: "mail" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

const adminLinks = [
  { href: "/dashboard", label: "Dashboard", icon: "grid" },
  { href: "/admin/inbox", label: "Applicant Inbox", icon: "mail" },
  { href: "/admin/applications", label: "Applications", icon: "file-text" },
  { href: "/admin/post-job", label: "Post a Job", icon: "plus-circle" },
  { href: "/admin/jobs", label: "Company Claim Links", icon: "building" },
  { href: "/admin/companies", label: "Company Logos", icon: "building" },
  { href: "/admin/users", label: "Users", icon: "users" },
  { href: "/admin/approvals", label: "Job Approvals", icon: "check-circle" },
  { href: "/admin/reports", label: "Reports", icon: "alert-triangle" },
  { href: "/admin/analytics", label: "Analytics", icon: "bar-chart" },
  { href: "/admin/featured", label: "Featured Jobs", icon: "star" },
  { href: "/admin/emails", label: "Emails", icon: "send" },
  { href: "/admin/testimonials", label: "Hiring Stories", icon: "star" },
  { href: "/admin/employer-enquiries", label: "Employer Requests", icon: "mail" },
  { href: "/admin/resume-writing", label: "Résumé Orders", icon: "file-text" },
];

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Block unverified email accounts — check both auth-level and DB-level
  if (!user.email_confirmed_at) {
    redirect("/verify-email");
  }

  // Get user role and verification status from users table
  const { data: userData } = await supabase
    .from("users")
    .select("role, email_verified, is_admin")
    .eq("id", user.id)
    .single();

  if (!userData || userData.email_verified !== true) {
    redirect("/verify-email");
  }

  const role = (userData?.role as string) ?? (user.user_metadata?.role as string) ?? "seeker";

  // JobLink Verified adds one link each for job seekers and admins, and only
  // while it is switched on. Admins always get the two-step login page.
  const verified = verificationEnabled();
  const seekerNav = verified
    ? [...seekerLinks.slice(0, 5), { href: "/verification", label: "Verified", icon: "shield" }, ...seekerLinks.slice(5)]
    : seekerLinks;
  // Employer pricing adds Billing for employers and the billing queue for admins.
  const billing = employerBillingEnabled();
  const employerNav = billing
    ? [...employerLinks.slice(0, 3), { href: "/billing", label: "Billing", icon: "star" }, ...employerLinks.slice(3)]
    : employerLinks;
  // The glass admin overview lives at /admin while GLASS_DASHBOARD shows it to admins.
  const adminNav = [
    ...(glassDashboardFor(true) && role !== "admin" ? [{ href: "/admin", label: "Admin overview", icon: "grid" }] : []),
    ...adminLinks,
    ...(billing ? [{ href: "/admin/employer-billing", label: "Employer billing", icon: "star" }] : []),
    ...(verified ? [{ href: "/admin/verifications", label: "Verifications", icon: "shield" }] : []),
    { href: "/two-step", label: "Two-step login", icon: "shield" },
  ];

  const baseLinks =
    role === "admin"
      ? adminNav
      : role === "employer"
        ? employerNav
        : seekerNav;

  // Inject badges into sidebar links
  const decorateLink = (link: typeof adminLinks[number]) => {
    if (link.href === "/messages") return { ...link, badge: <UnreadBadge /> };
    if (link.href === "/admin/approvals") return { ...link, badge: <PendingApprovalsBadge /> };
    return link;
  };
  const navLinks = baseLinks.map(decorateLink);
  const applicationLinks = userData.is_admin === true ? adminNav.map(decorateLink) : undefined;

  return (
    <>
    <DashboardCanvas sidebar={
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 md:top-16 md:bottom-0 border-r border-border bg-surface z-30">
        <div className="flex flex-col flex-1 overflow-y-auto px-3 py-6">
          <SidebarNav links={navLinks} applicationLinks={applicationLinks} />

          {/* Sign out at bottom */}
          <div className="mt-auto pt-4 border-t border-border">
            <form action="/auth/signout" method="POST">
              <button
                type="submit"
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-red-500 hover:bg-red-500/10 transition-colors"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                Sign Out
              </button>
            </form>
          </div>
        </div>
      </aside>
    }><VerifiedFlagProvider enabled={verified}>{children}</VerifiedFlagProvider></DashboardCanvas>

      {/* Presence heartbeat */}
      <PresenceHeartbeat />
    </>
  );
}
