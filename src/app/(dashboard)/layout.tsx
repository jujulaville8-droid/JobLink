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
import { dashboardNav, type DashboardLink } from "@/lib/dashboard-nav";
import { glassDashboardActive, glassDashboardOffered } from "@/lib/glass-dashboard/mode";
import GlassShell from "@/components/dashboard/GlassShell";
import DashboardStyleButton from "@/components/dashboard/DashboardStyleButton";
import { VerifiedFlagProvider } from "@/components/verification/VerifiedFlag";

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

  // The links live in lib/dashboard-nav, shared with the glass dashboard's own sidebar.
  const nav = dashboardNav({
    role,
    isAdmin: userData.is_admin === true,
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
  const navLinks = nav.main.map(decorateLink);
  const applicationLinks = userData.is_admin === true ? (nav.admin ?? nav.main).map(decorateLink) : undefined;

  // Employers and admins get the glass frame around every dashboard page (GLASS_DASHBOARD),
  // unless they chose the classic view in this browser.
  const isAdmin = userData.is_admin === true;
  if (await glassDashboardActive(role, isAdmin)) {
    const sections = [
      { title: role === "admin" ? "Admin" : "Employer", links: navLinks },
      ...(nav.admin ? [{ title: "Admin tools", links: nav.admin.filter((link) => link.href !== "/dashboard").map(decorateLink) }] : []),
    ];
    return (
      <>
        {/* The site header, footer and mobile tab bar give way to the dashboard's own top bar and sidebar. */}
        <style>{"[data-site-chrome]{display:none!important}#main-content{padding-bottom:0!important}"}</style>
        <GlassShell sections={sections} workspace={role === "admin" ? "Admin" : "Employer dashboard"}>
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
    }><VerifiedFlagProvider enabled={verified}>{children}</VerifiedFlagProvider></DashboardCanvas>

      {/* Presence heartbeat */}
      <PresenceHeartbeat />
    </>
  );
}
