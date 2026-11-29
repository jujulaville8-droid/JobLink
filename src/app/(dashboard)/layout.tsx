import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getDashboardSession } from "@/lib/dashboard-session";
import SidebarNav from "@/components/SidebarNav";
import DashboardCanvas from "@/components/DashboardCanvas";
import PresenceHeartbeat from "@/components/messaging/PresenceHeartbeat";
import UnreadBadge from "@/components/messaging/UnreadBadge";
import PendingApprovalsBadge from "@/components/PendingApprovalsBadge";
import { verificationEnabled } from "@/lib/verification/server";
import { employerBillingEnabled } from "@/lib/employer-billing/config";
import { glassDashboardFor } from "@/lib/glass-dashboard/shared";
import { dashboardNav, type DashboardLink } from "@/lib/dashboard-nav";
import { glassDashboardActive, glassDashboardOffered } from "@/lib/glass-dashboard/mode";
import GlassShell from "@/components/dashboard/GlassShell";
import DashboardStyleButton from "@/components/dashboard/DashboardStyleButton";
import { VerifiedFlagProvider } from "@/components/verification/VerifiedFlag";
import DashboardLoading from "./loading";

/** The phone tab bar in the glass frame: the five pages each kind of account uses most. */
function shellTabs(role: string) {
  if (role === "admin") return [
    { href: "/dashboard", label: "Home", icon: "home" },
    { href: "/admin/approvals", label: "Approvals", icon: "check-circle" },
    { href: "/admin/applications", label: "Applications", icon: "file-text" },
    { href: "/admin/users", label: "Users", icon: "users" },
    { href: "/admin/inbox", label: "Inbox", icon: "mail" },
  ];
  if (role === "employer") return [
    { href: "/dashboard", label: "Home", icon: "home" },
    { href: "/my-listings", label: "Listings", icon: "list" },
    { href: "/post-job", label: "Post a job", icon: "plus-circle" },
    { href: "/messages", label: "Inbox", icon: "mail" },
    { href: "/settings", label: "Settings", icon: "settings" },
  ];
  return [
    { href: "/dashboard", label: "Home", icon: "home" },
    { href: "/browse-jobs", label: "Jobs", icon: "search" },
    { href: "/applications", label: "Applied", icon: "briefcase" },
    { href: "/messages", label: "Messages", icon: "message-circle" },
    { href: "/profile", label: "Profile", icon: "user" },
  ];
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <AuthenticatedDashboard>{children}</AuthenticatedDashboard>
    </Suspense>
  );
}

async function AuthenticatedDashboard({ children }: { children: React.ReactNode }) {
  const session = await getDashboardSession();
  if (!session) redirect("/login");
  if (!session.verified) redirect("/verify-email");
  const { role, isAdmin } = session;
  const useGlass = await glassDashboardActive(role, isAdmin);
  const seekerGlass = useGlass && role === "seeker";
  const browseJobs = { href: "/browse-jobs", label: "Browse Jobs", icon: "search" };
  const browseCandidates = { href: "/browse-candidates", label: "Browse Candidates", icon: "users" };
  const action = seekerGlass ? browseJobs : role === "employer" ? browseCandidates : undefined;
  const workspace = role === "admin" ? "Admin" : role === "employer" ? "Employer dashboard" : "Job seeker";

  // The links live in lib/dashboard-nav, shared with the glass dashboard's own sidebar.
  const nav = dashboardNav({
    role,
    isAdmin,
    billing: employerBillingEnabled(),
    verified: verificationEnabled(),
    glassAdmin: glassDashboardFor(true),
  });
  const verified = verificationEnabled();

  // Inject badges into sidebar links
  const decorateLink = (link: DashboardLink) => {
    if (link.href === "/messages") return { ...link, badge: <UnreadBadge /> };
    if (link.href === "/admin/approvals") return { ...link, badge: <PendingApprovalsBadge /> };
    return link;
  };
  // In the glass dashboard every account browses jobs inside the dashboard, not on the public /jobs page.
  const mainLinks = !useGlass ? nav.main
    : role === "employer" ? [...nav.main.slice(0, 1), browseCandidates, browseJobs, ...nav.main.slice(1)]
    : role === "admin" ? [...nav.main.slice(0, 1), browseJobs, ...nav.main.slice(1)]
    : nav.main;
  const navLinks = mainLinks.map(link => decorateLink(
    useGlass && link.href === "/jobs" ? browseJobs : link,
  ));
  const applicationLinks = isAdmin ? (nav.admin ?? nav.main).map(decorateLink) : undefined;

  if (useGlass) {
    const sections = [
      { title: role === "admin" ? "Admin" : role === "employer" ? "Employer" : "Job search", links: navLinks },
      ...(nav.admin ? [{ title: "Admin tools", links: nav.admin.filter((link) => link.href !== "/dashboard").map(decorateLink) }] : []),
    ];
    return (
      <>
        {/* The site header, footer and mobile tab bar give way to the dashboard's own top bar and sidebar. */}
        <style>{"[data-site-chrome]{display:none!important}#main-content{padding-bottom:0!important}"}</style>
        <GlassShell sections={sections} tabs={shellTabs(role)} action={action} workspace={workspace} jobsHref={browseJobs.href} role={role} isAdmin={isAdmin}>
          <VerifiedFlagProvider enabled={verified}>{children}</VerifiedFlagProvider>
        </GlassShell>
        <PresenceHeartbeat />
      </>
    );
  }
  const offerGlass = await glassDashboardOffered(role, isAdmin);

  return (
    <>
    <DashboardCanvas sidebar={
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 md:top-16 md:bottom-0 border-r border-border bg-surface z-30">
        <div className="flex flex-col flex-1 overflow-y-auto px-3 py-6">
          <SidebarNav links={navLinks} applicationLinks={applicationLinks} />

          {offerGlass && (
            <DashboardStyleButton style="glass" className="mt-4 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2.5 text-left text-sm font-medium text-primary hover:bg-primary/10">
              Use the new dashboard
            </DashboardStyleButton>
          )}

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
    }>
      {/* The sidebar, and its switch, is hidden on phones; keep a way back to the new dashboard there. */}
      {offerGlass && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm md:hidden">
          <span className="text-text">You are on the classic dashboard.</span>
          <DashboardStyleButton style="glass" className="shrink-0 font-semibold text-primary underline">
            Use the new dashboard
          </DashboardStyleButton>
        </div>
      )}
      <VerifiedFlagProvider enabled={verified}>{children}</VerifiedFlagProvider></DashboardCanvas>

      {/* Presence heartbeat */}
      <PresenceHeartbeat />
    </>
  );
}
