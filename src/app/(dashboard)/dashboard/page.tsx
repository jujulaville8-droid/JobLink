import { Suspense } from "react";
import SeekerHome, { SeekerSearch } from "@/components/dashboard/SeekerHome";
import { loadSeekerHome } from "@/lib/glass-dashboard/seeker";
import { getDashboardSession } from "@/lib/dashboard-session";
import VerifiedDashboardCard from "@/components/verification/DashboardCard";
import { dashboardCard } from "@/lib/verification/seeker";
import { verificationEnabled } from "@/lib/verification/server";
import { listingEmployerName } from "@/lib/confidential-employer";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { calculateProfileCompletion } from "@/lib/profile-completion";
import type { ApplicationStatus } from "@/lib/types";
import AdminBentoDashboard from "@/components/AdminBentoDashboard";
import DashboardNudge from "@/components/cv/DashboardNudge";
import { loadHiringQueue } from "@/lib/shortlist/load";
import { AdminGlassDashboard, EmployerGlassDashboard } from "@/components/dashboard/GlassDashboards";
import { glassDashboardActive } from "@/lib/glass-dashboard/mode";
import DashboardStyleButton from "@/components/dashboard/DashboardStyleButton";

const STATUS_COLORS: Record<ApplicationStatus, string> = {
  applied: "bg-primary/10 text-primary",
  interview: "bg-emerald-50 text-emerald-700",
  rejected: "bg-red-50 text-red-600",
  hold: "bg-accent-warm/10 text-amber-700",
};

const STATUS_LABELS: Record<ApplicationStatus, string> = {
  applied: "Applied",
  interview: "Interview",
  rejected: "Rejected",
  hold: "On Hold",
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function StatCard({
  label,
  value,
  icon,
  color = "primary",
  href,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  color?: string;
  href?: string;
}) {
  const colors: Record<string, { border: string; iconBg: string; iconText: string }> = {
    primary: { border: "border-l-primary", iconBg: "bg-primary/10", iconText: "text-primary" },
    accent: { border: "border-l-primary-light", iconBg: "bg-blue-50", iconText: "text-blue-600" },
    green: { border: "border-l-emerald-500", iconBg: "bg-emerald-50", iconText: "text-emerald-600" },
    purple: { border: "border-l-purple-500", iconBg: "bg-purple-50", iconText: "text-purple-600" },
    amber: { border: "border-l-amber-500", iconBg: "bg-amber-50", iconText: "text-amber-600" },
  };

  const c = colors[color] ?? colors.primary;
  const content = (
    <div className={`rounded-card border border-border bg-white p-5 shadow-sm border-l-4 ${c.border} ${href ? 'hover:shadow-md hover:border-primary/20 transition-all cursor-pointer' : ''}`}>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-text-light">{label}</p>
          <p className="mt-1 text-3xl font-bold text-text">{value}</p>
        </div>
        <div className={`w-10 h-10 rounded-xl ${c.iconBg} flex items-center justify-center ${c.iconText}`}>
          {icon}
        </div>
      </div>
    </div>
  );

  if (href) {
    return <Link href={href}>{content}</Link>;
  }
  return content;
}

// ----- Seeker Dashboard -----
async function SeekerDashboard({ userId }: { userId: string }) {
  const supabase = await createClient();

  const { data: profile, error: profileError } = await supabase
    .from("seeker_profiles")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (!profile && !profileError) {
    redirect("/profile");
  }

  if (!profile) {
    redirect("/profile");
  }

  // Check if user has a built CV
  const { data: cvProfile } = await supabase
    .from("cv_profiles")
    .select("id, completion_percentage")
    .eq("user_id", userId)
    .maybeSingle();

  const hasCvProfile = !!cvProfile;
  const profileWithCv = { ...profile, has_cv_profile: hasCvProfile };
  const { percentage: completePct, missing } = calculateProfileCompletion(profileWithCv);
  const firstName = profile.first_name?.trim();

  const [
    { data: applications },
    { data: recommendedJobs },
    { count: totalApplications },
    { count: savedCount },
  ] = await Promise.all([
    supabase
      .from("applications")
      .select("id, status, applied_at, job_listings(id, title, is_confidential, companies(company_name, logo_url))")
      .eq("seeker_id", profile.id)
      .order("applied_at", { ascending: false })
      .limit(5),
    supabase
      .from("job_listings")
      .select("id, title, location, job_type, created_at, is_confidential, companies(company_name, logo_url)")
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(4),
    supabase
      .from("applications")
      .select("id", { count: "exact", head: true })
      .eq("seeker_id", profile.id),
    supabase
      .from("saved_jobs")
      .select("id", { count: "exact", head: true })
      .eq("seeker_id", profile.id),
  ]);

  const interviewCount = (applications ?? []).filter((a: Record<string, unknown>) => a.status === "interview").length;

  // JobLink Verified: one line of status. Null while Verified is switched off.
  let verifiedCard: Awaited<ReturnType<typeof dashboardCard>> = null;
  if (verificationEnabled()) {
    const { createAdminClient } = await import("@/lib/supabase/admin");
    verifiedCard = await dashboardCard(createAdminClient(), userId);
  }

  return (
    <div className="animate-fade-up">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display font-semibold tracking-tight text-2xl text-text sm:text-3xl">
            {firstName ? `Welcome, ${firstName}` : "Welcome"}
          </h1>
          <p className="mt-1 text-text-light text-sm">
            Here&apos;s what&apos;s happening with your job search.
          </p>
        </div>
        <Link
          href="/jobs"
          className="hidden sm:inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark transition-colors"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          Find Jobs
        </Link>
      </div>

      {verifiedCard && <VerifiedDashboardCard {...verifiedCard} />}

      {/* Quick Stats */}
      <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Link href="/profile" className="rounded-2xl border border-border bg-white p-4 hover:border-primary/20 hover:shadow-md transition-all group">
          <div className="flex items-center justify-between mb-2">
            <div className="w-9 h-9 rounded-xl bg-primary/8 flex items-center justify-center">
              <svg className="h-4.5 w-4.5 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" /><circle cx="12" cy="7" r="4" />
              </svg>
            </div>
            <span className="text-2xl font-bold text-text">{completePct}%</span>
          </div>
          <p className="text-xs font-medium text-text-muted">Profile</p>
        </Link>

        <Link href="/applications" className="rounded-2xl border border-border bg-white p-4 hover:border-primary/20 hover:shadow-md transition-all group">
          <div className="flex items-center justify-between mb-2">
            <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center">
              <svg className="h-4.5 w-4.5 text-blue-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" /><polyline points="14 2 14 8 20 8" />
              </svg>
            </div>
            <span className="text-2xl font-bold text-text">{totalApplications ?? 0}</span>
          </div>
          <p className="text-xs font-medium text-text-muted">Applications</p>
        </Link>

        <div className="rounded-2xl border border-border bg-white p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 flex items-center justify-center">
              <svg className="h-4.5 w-4.5 text-emerald-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 11.08V12a10 10 0 11-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            </div>
            <span className="text-2xl font-bold text-text">{interviewCount}</span>
          </div>
          <p className="text-xs font-medium text-text-muted">Interviews</p>
        </div>

        <Link href="/saved" className="rounded-2xl border border-border bg-white p-4 hover:border-primary/20 hover:shadow-md transition-all group">
          <div className="flex items-center justify-between mb-2">
            <div className="w-9 h-9 rounded-xl bg-amber-50 flex items-center justify-center">
              <svg className="h-4.5 w-4.5 text-amber-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 21l-7-5-7 5V5a2 2 0 012-2h10a2 2 0 012 2z" />
              </svg>
            </div>
            <span className="text-2xl font-bold text-text">{savedCount ?? 0}</span>
          </div>
          <p className="text-xs font-medium text-text-muted">Saved Jobs</p>
        </Link>
      </div>

      {/* Profile Completion - hidden when 100% */}
      {completePct < 100 && (
        <div className="mt-5 rounded-2xl border border-primary/15 bg-primary/[0.03] p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                <svg className="h-4 w-4 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
              </div>
              <div>
                <p className="text-sm font-semibold text-text">Complete your profile</p>
                <p className="text-xs text-text-muted">{completePct}% done — {missing.length} {missing.length === 1 ? "item" : "items"} left</p>
              </div>
            </div>
            <Link href="/profile" className="btn-primary btn-primary-sm">
              Complete
            </Link>
          </div>
          <div className="h-2 w-full rounded-full bg-primary/10">
            <div className="h-2 rounded-full bg-primary transition-all duration-500" style={{ width: `${completePct}%` }} />
          </div>
          {missing.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {missing.map((item) => (
                <span key={item} className="text-[11px] font-medium text-text-light bg-bg-alt px-2 py-0.5 rounded-full">
                  {item}
                </span>
              ))}
            </div>
          )}
          <p className="mt-3 text-xs text-text-muted">
            The more complete your profile, the higher you appear when employers browse candidates.
          </p>
        </div>
      )}

      {/* Resume Nudge */}
      {(!hasCvProfile || (cvProfile && cvProfile.completion_percentage < 80)) && (
        <div className="mt-4">
          <DashboardNudge
            hasBuiltCv={hasCvProfile}
            hasUploadedCv={!!profile.cv_url}
            completionPercentage={cvProfile?.completion_percentage}
          />
        </div>
      )}

      {/* Two-column layout: Applications + Recommended */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Applications */}
        <div className="rounded-2xl border border-border bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border/40">
            <h2 className="text-sm font-semibold text-text">Recent Applications</h2>
            <Link href="/applications" className="text-xs font-medium text-primary hover:text-primary-dark transition-colors">
              View all →
            </Link>
          </div>
          {applications && applications.length > 0 ? (
            <div className="divide-y divide-border/30">
              {applications.map((app: Record<string, unknown>) => {
                const job = app.job_listings as Record<string, unknown> | null;
                const company = job?.companies as Record<string, unknown> | null;
                const companyName = listingEmployerName(job?.is_confidential as boolean | undefined, company, "Unknown");
                const logoUrl = company?.logo_url as string | null;
                const status = app.status as ApplicationStatus;

                return (
                  <Link
                    key={app.id as string}
                    href={`/jobs/${job?.id ?? ""}`}
                    className="flex items-center gap-3 px-5 py-3.5 hover:bg-bg-alt/30 transition-colors"
                  >
                    {logoUrl ? (
                      <img src={logoUrl} alt="" className="shrink-0 h-9 w-9 rounded-lg object-cover border border-border" />
                    ) : (
                      <img src="/logo-icon.png" alt="" className="shrink-0 h-9 w-9 rounded-lg object-contain border border-border bg-white p-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-text truncate">
                        {(job?.title as string) ?? "Untitled"}
                      </p>
                      <p className="text-xs text-text-muted">
                        {companyName} · {new Date(app.applied_at as string).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      </p>
                    </div>
                    <span className={`shrink-0 inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${STATUS_COLORS[status] ?? STATUS_COLORS.applied}`}>
                      {STATUS_LABELS[status] ?? status}
                    </span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="p-8 text-center">
              <div className="mx-auto w-12 h-12 rounded-xl bg-bg-alt flex items-center justify-center mb-3">
                <svg className="h-5 w-5 text-text-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" /><polyline points="14 2 14 8 20 8" />
                </svg>
              </div>
              <p className="text-sm font-medium text-text">No applications yet</p>
              <p className="text-xs text-text-muted mt-1">Start applying to jobs to track them here.</p>
              <Link href="/jobs" className="inline-block mt-4 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-dark transition-colors">
                Browse Jobs
              </Link>
            </div>
          )}
        </div>

        {/* Recommended Jobs */}
        <div className="rounded-2xl border border-border bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border/40">
            <h2 className="text-sm font-semibold text-text">Latest Opportunities</h2>
            <Link href="/jobs" className="text-xs font-medium text-primary hover:text-primary-dark transition-colors">
              See all →
            </Link>
          </div>
          {recommendedJobs && recommendedJobs.length > 0 ? (
            <div className="divide-y divide-border/30">
              {recommendedJobs.map((job: Record<string, unknown>) => {
                const company = job.companies as Record<string, unknown> | null;
                const companyName = listingEmployerName(job.is_confidential as boolean | undefined, company, "Unknown Company");
                const logoUrl = company?.logo_url as string | null;

                return (
                  <Link
                    key={job.id as string}
                    href={`/jobs/${job.id}`}
                    className="flex items-center gap-3 px-5 py-3.5 hover:bg-bg-alt/30 transition-colors"
                  >
                    {logoUrl ? (
                      <img src={logoUrl} alt="" className="shrink-0 h-9 w-9 rounded-lg object-cover border border-border" />
                    ) : (
                      <img src="/logo-icon.png" alt="" className="shrink-0 h-9 w-9 rounded-lg object-contain border border-border bg-white p-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-text truncate">{job.title as string}</p>
                      <p className="text-xs text-text-muted">{companyName}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="inline-flex items-center rounded-full bg-primary/5 px-2 py-0.5 text-[10px] font-medium text-primary">
                        {((job.job_type as string) ?? "").replace("_", " ")}
                      </span>
                      <p className="text-[10px] text-text-muted mt-0.5">{job.location as string}</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="p-8 text-center">
              <div className="mx-auto w-12 h-12 rounded-xl bg-bg-alt flex items-center justify-center mb-3">
                <svg className="h-5 w-5 text-text-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </div>
              <p className="text-sm font-medium text-text">No jobs available</p>
              <p className="text-xs text-text-muted mt-1">Check back soon for new opportunities.</p>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Find Jobs button */}
      <div className="mt-6 sm:hidden">
        <Link
          href="/jobs"
          className="flex items-center justify-center gap-2 w-full rounded-full bg-primary py-3 text-sm font-semibold text-white hover:bg-primary-dark transition-colors"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          Find Jobs
        </Link>
      </div>
    </div>
  );
}

// ----- Employer Dashboard -----
// ----- Glass dashboards (GLASS_DASHBOARD) -----
async function GlassEmployer({ userId, claimedId }: { userId: string; claimedId?: string }) {
  const supabase = await createClient();
  const { data: company } = await supabase.from("companies").select("*").eq("user_id", userId).single();
  if (!company) redirect("/company-profile");
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const { loadEmployerGlass } = await import("@/lib/glass-dashboard/employer");
  const data = await loadEmployerGlass(supabase, createAdminClient(), company, userId);
  const claimed = claimedId === company.id && company.claimed_at;
  return (
    <EmployerGlassDashboard
      data={data}
      banner={claimed ? <p role="status" className="rounded-xl bg-emerald-50 p-3 text-emerald-800">You now manage {data.companyName}. Your existing jobs and applications are ready.</p> : undefined}
      actions={<>
        <DashboardStyleButton style="classic" className="gw-action gw-action-quiet">Classic view</DashboardStyleButton>
        <Link href="/browse-candidates" className="gw-action gw-action-outline">Browse candidates</Link>
        <Link href="/post-job" className="gw-action gw-action-primary">+ Post a job</Link>
      </>}
    />
  );
}

function GlassSeeker({ userId, firstName, supabase }: {
  userId: string;
  firstName: string | null;
  supabase: Awaited<ReturnType<typeof createClient>>;
}) {
  return (
    <div className="space-y-5">
      <SeekerSearch firstName={firstName} />
      <Suspense fallback={(
        <div role="status" className="rounded-3xl border border-white/70 bg-white/80 p-5">
          <p className="text-sm text-text-light">Loading your dashboard activity…</p>
          <div className="mt-3 space-y-3" aria-hidden="true">
            <div className="skeleton h-5 w-2/5" />
            <div className="skeleton h-4 w-3/5" />
          </div>
        </div>
      )}>
        <GlassSeekerActivity userId={userId} supabase={supabase} />
      </Suspense>
      <p className="text-center text-sm text-text-muted">
        <DashboardStyleButton style="classic" className="font-medium text-primary underline">Switch to Classic view</DashboardStyleButton>
      </p>
    </div>
  );
}

async function loadGlassSeekerActivity(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const { data: profile, error } = await supabase.from("seeker_profiles")
    .select("id, first_name, last_name, phone, bio, skills, experience_years, education, cv_url")
    .eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (!profile) return null;

  const [data, verifiedCard] = await Promise.all([
    loadSeekerHome(supabase, userId, profile),
    verificationEnabled()
      ? import("@/lib/supabase/admin")
        .then(({ createAdminClient }) => dashboardCard(createAdminClient(), userId))
        .catch(() => null)
      : null,
  ]);
  return { data, verifiedCard };
}

async function GlassSeekerActivity({ userId, supabase }: { userId: string; supabase: Awaited<ReturnType<typeof createClient>> }) {
  const activity = await loadGlassSeekerActivity(supabase, userId).catch(() => undefined);
  if (activity === undefined) return (
    <section className="rounded-3xl border border-white/70 bg-white/80 p-5" role="status">
      <h2 className="text-lg font-semibold text-text">Dashboard activity could not load</h2>
      <p className="mt-1 text-sm text-text-light">You can still search for jobs or open My Applications.</p>
      <Link href="/applications" className="mt-4 inline-flex min-h-11 items-center font-medium text-primary underline">Open My Applications</Link>
    </section>
  );

  if (!activity) return (
    <section className="rounded-3xl border border-white/70 bg-white/80 p-5">
      <h2 className="text-lg font-semibold text-text">Set up your profile</h2>
      <p className="mt-1 text-sm text-text-light">Add your contact details and résumé when you’re ready to apply.</p>
      <Link href="/profile" className="btn-primary mt-4 inline-flex min-h-11 items-center">Set up my profile</Link>
    </section>
  );

  const { data, verifiedCard } = activity;
  return <SeekerHome showSearch={false} data={data} verified={verifiedCard ? <VerifiedDashboardCard {...verifiedCard} /> : undefined} />;
}

async function GlassAdmin() {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const { loadAdminGlass } = await import("@/lib/glass-dashboard/admin");
  const data = await loadAdminGlass(createAdminClient());
  return (
    <AdminGlassDashboard
      data={data}
      actions={<>
        <DashboardStyleButton style="classic" className="gw-action gw-action-quiet">Classic view</DashboardStyleButton>
        <Link href="/admin/employer-billing" className="gw-action gw-action-outline">Employer billing</Link>
        <Link href="/admin/approvals" className="gw-action gw-action-primary">Approvals</Link>
      </>}
    />
  );
}

async function EmployerDashboard({ userId, claimedId }: { userId: string; claimedId?: string }) {
  const supabase = await createClient();

  const { data: company } = await supabase
    .from("companies")
    .select("*")
    .eq("user_id", userId)
    .single();

  if (!company) {
    redirect("/company-profile");
  }

  // Hiring queue: jobs ranked by attention needed. Degrades to empty on any error.
  const hiringQueueAll = (await loadHiringQueue(supabase, company.id, userId)).filter((job) => job.applicationCount > 0);
  const hiringQueue = hiringQueueAll.slice(0, 8);

  const companyName = company.company_name || "your company";
  const greetingCompanyName = company.company_name?.trim();

  // Company profile completion
  const companyFields = [
    company.company_name,
    company.description,
    company.logo_url,
    company.industry,
    company.website,
    company.location,
  ];
  const companyFilledFields = companyFields.filter(Boolean).length;
  const companyCompletePct = Math.round(
    (companyFilledFields / companyFields.length) * 100
  );
  const companyMissing: string[] = [];
  if (!company.description) companyMissing.push("Description");
  if (!company.logo_url) companyMissing.push("Logo");
  if (!company.industry) companyMissing.push("Industry");
  if (!company.website) companyMissing.push("Website");
  if (!company.location) companyMissing.push("Location");

  // Fetch all listing counts in parallel
  const [
    { count: activeListings },
    { count: pendingListings },
  ] = await Promise.all([
    supabase
      .from("job_listings")
      .select("id", { count: "exact", head: true })
      .eq("company_id", company.id)
      .eq("status", "active"),
    supabase
      .from("job_listings")
      .select("id", { count: "exact", head: true })
      .eq("company_id", company.id)
      .eq("status", "pending_approval"),
  ]);

  // Active listings with applicant counts
  const { data: activeJobsWithCounts } = await supabase
    .from("job_listings")
    .select("id, title, status, created_at, applications(count)")
    .eq("company_id", company.id)
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(5);

  // Pending listings
  const { data: pendingJobs } = await supabase
    .from("job_listings")
    .select("id, title, created_at")
    .eq("company_id", company.id)
    .eq("status", "pending_approval")
    .order("created_at", { ascending: false })
    .limit(3);

  const { data: companyJobs } = await supabase
    .from("job_listings")
    .select("id")
    .eq("company_id", company.id);

  const jobIds = (companyJobs ?? []).map((j: { id: string }) => j.id);

  let totalApplicants = 0;
  let recentApplicants: Record<string, unknown>[] = [];

  // Count unread messages
  const { data: unreadData } = await supabase.rpc("get_total_unread_count", {
    p_user_id: userId,
  });
  const unreadMessages = (unreadData as number | null) ?? 0;

  if (jobIds.length > 0) {
    const [
      { count: total },
      { data: recent },
    ] = await Promise.all([
      supabase
        .from("applications")
        .select("id", { count: "exact", head: true })
        .in("job_id", jobIds),
      supabase
        .from("applications")
        .select("id, status, applied_at, job_id, job_listings(id, title), seeker_profiles:seeker_id(first_name, last_name)")
        .in("job_id", jobIds)
        .order("applied_at", { ascending: false })
        .limit(5),
    ]);

    totalApplicants = total ?? 0;
    recentApplicants = (recent as Record<string, unknown>[] | null) ?? [];
  }

  function formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
  }

  return (
    <div className="animate-fade-up">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-semibold tracking-tight text-2xl text-text sm:text-3xl">
            {greetingCompanyName ? `Welcome, ${greetingCompanyName}` : "Welcome"}
          </h1>
          {claimedId === company.id && company.claimed_at && <p role="status" className="mt-3 rounded-xl bg-emerald-50 p-4 text-emerald-800">You now manage {companyName}. Your existing jobs and applications are ready.</p>}
          <p className="mt-1 text-text-light text-sm">Manage your listings, review applicants, and find talent.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/browse-candidates" className="rounded-full border border-border px-4 py-2.5 text-sm font-medium text-text hover:border-primary/30 hover:text-primary transition-colors">
            Browse Candidates
          </Link>
          <Link href="/post-job" className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark transition-colors">
            + Post a Job
          </Link>
        </div>
      </div>

      <nav aria-label="Employer actions" className="mt-4 flex flex-wrap gap-4 text-sm text-primary">
        <Link href="/company-profile">Company Profile</Link>
        <Link href="/analytics">Analytics</Link>
      </nav>

      {/* Hiring Queue */}
      {hiringQueue.length > 0 && (
        <section aria-labelledby="hiring-queue-heading" className="mt-8">
          <h2 id="hiring-queue-heading" className="font-display text-xl font-semibold tracking-tight text-text sm:text-2xl">
            Your hiring queue
          </h2>
          <p className="mt-1 text-sm text-text-light">Focus on the roles that need your attention.</p>
          <ul className="mt-4 space-y-3">
            {hiringQueue.map((job, index) => {
              const highlighted = index === 0 && (job.newCount > 0 || job.strongFitCount > 0);
              return (
                <li
                  key={job.jobId}
                  className={`flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:gap-5 ${
                    highlighted ? "border-primary/50 bg-primary/[0.06]" : "border-border bg-white"
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10" aria-hidden="true">
                      <svg className="h-5 w-5 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="2" y="7" width="20" height="14" rx="2" ry="2" /><path d="M16 21V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v16" />
                      </svg>
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold text-text">{job.title}</p>
                      {highlighted && (
                        <span className="mt-1 inline-flex rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-semibold text-primary-dark">
                          Needs attention
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <span className="text-sm text-text-light">
                      {job.applicationCount} {job.applicationCount === 1 ? "application" : "applications"}
                    </span>
                    {job.strongFitCount > 0 && (
                      <span className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white">
                        {job.strongFitCount} strong {job.strongFitCount === 1 ? "fit" : "fits"}
                      </span>
                    )}
                    {job.newCount > 0 && (
                      <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                        {job.newCount} new
                      </span>
                    )}
                  </div>
                  <Link
                    href={`/my-listings/${job.jobId}/shortlist`}
                    className={`shrink-0 rounded-xl px-4 py-2 text-center text-sm font-semibold transition-colors ${
                      highlighted
                        ? "bg-primary text-white hover:bg-primary-dark"
                        : "border border-primary text-primary hover:bg-primary hover:text-white"
                    }`}
                  >
                    Review applications
                  </Link>
                </li>
              );
            })}
          </ul>
          {hiringQueueAll.length > hiringQueue.length && (
            <Link href="/my-listings" className="mt-3 inline-block text-sm font-medium text-primary hover:text-primary-dark">
              See all {hiringQueueAll.length} roles in My Listings →
            </Link>
          )}
        </section>
      )}

      {/* Quick Stats */}
      <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Link href="/my-listings" className="rounded-2xl border border-border bg-white p-4 hover:border-primary/20 hover:shadow-md transition-all">
          <div className="flex items-center justify-between mb-2">
            <div className="w-9 h-9 rounded-xl bg-primary/8 flex items-center justify-center">
              <svg className="h-4.5 w-4.5 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="7" width="20" height="14" rx="2" ry="2" /><path d="M16 21V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v16" />
              </svg>
            </div>
            <span className="text-2xl font-bold text-text">{activeListings ?? 0}</span>
          </div>
          <p className="text-xs font-medium text-text-muted">Active Listings</p>
        </Link>

        <Link href="/my-listings" className="rounded-2xl border border-border bg-white p-4 hover:border-primary/20 hover:shadow-md transition-all">
          <div className="flex items-center justify-between mb-2">
            <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center">
              <svg className="h-4.5 w-4.5 text-blue-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 00-3-3.87" /><path d="M16 3.13a4 4 0 010 7.75" />
              </svg>
            </div>
            <span className="text-2xl font-bold text-text">{totalApplicants}</span>
          </div>
          <p className="text-xs font-medium text-text-muted">Total Applicants</p>
        </Link>

        <Link href="/my-listings?filter=pending" className="rounded-2xl border border-border bg-white p-4 hover:border-primary/20 hover:shadow-md transition-all">
          <div className="flex items-center justify-between mb-2">
            <div className="w-9 h-9 rounded-xl bg-amber-50 flex items-center justify-center">
              <svg className="h-4.5 w-4.5 text-amber-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
              </svg>
            </div>
            <span className="text-2xl font-bold text-text">{pendingListings ?? 0}</span>
          </div>
          <p className="text-xs font-medium text-text-muted">Pending Review</p>
        </Link>

        <Link href="/messages" className="rounded-2xl border border-border bg-white p-4 hover:border-primary/20 hover:shadow-md transition-all">
          <div className="flex items-center justify-between mb-2">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 flex items-center justify-center">
              <svg className="h-4.5 w-4.5 text-emerald-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
              </svg>
            </div>
            <span className="text-2xl font-bold text-text">{unreadMessages}</span>
          </div>
          <p className="text-xs font-medium text-text-muted">Unread Messages</p>
        </Link>
      </div>

      {/* Alerts Row */}
      {(pendingListings ?? 0) > 0 && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {(pendingListings ?? 0) > 0 && (
            <div className="rounded-2xl border border-amber-200/60 bg-amber-50/50 p-4">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center shrink-0">
                  <svg className="h-4 w-4 text-amber-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-amber-800">{pendingListings} listing{(pendingListings ?? 0) !== 1 ? 's' : ''} pending review</p>
                  {/* Without a timeframe this alert only says "something is
                      wrong", which is the opposite of what is happening. */}
                  <p className="mt-1 text-xs text-amber-700">
                    Usually reviewed within one business day. You will get an
                    email when {(pendingListings ?? 0) !== 1 ? 'they go' : 'it goes'} live.
                  </p>
                  {pendingJobs && pendingJobs.length > 0 && (
                    <div className="mt-1.5 space-y-0.5">
                      {pendingJobs.map((job: Record<string, unknown>) => (
                        <p key={job.id as string} className="text-xs text-amber-700 truncate">{job.title as string}</p>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Company Profile Completion */}
      {companyCompletePct < 100 && (
        <div className="mt-4 rounded-2xl border border-primary/15 bg-primary/[0.03] p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                <svg className="h-4 w-4 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" /><polyline points="9 22 9 12 15 12 15 22" />
                </svg>
              </div>
              <div>
                <p className="text-sm font-semibold text-text">Complete your company profile</p>
                <p className="text-xs text-text-muted">{companyCompletePct}% done — {companyMissing.length} {companyMissing.length === 1 ? "item" : "items"} left</p>
              </div>
            </div>
            <Link href="/company-profile" className="btn-primary btn-primary-sm">
              Complete
            </Link>
          </div>
          <div className="h-2 w-full rounded-full bg-primary/10">
            <div className="h-2 rounded-full bg-primary transition-all duration-500" style={{ width: `${companyCompletePct}%` }} />
          </div>
          {companyMissing.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {companyMissing.map((item) => (
                <span key={item} className="text-[11px] font-medium text-text-light bg-bg-alt px-2 py-0.5 rounded-full">{item}</span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Two-column: Active Listings + Recent Applicants */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Active Listings */}
        <div className="rounded-2xl border border-border bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border/40">
            <h2 className="text-sm font-semibold text-text">Active Listings</h2>
            <Link href="/my-listings" className="text-xs font-medium text-primary hover:text-primary-dark transition-colors">View all →</Link>
          </div>
          {activeJobsWithCounts && activeJobsWithCounts.length > 0 ? (
            <div className="divide-y divide-border/30">
              {activeJobsWithCounts.map((job: Record<string, unknown>) => {
                const apps = job.applications as { count: number }[] | null;
                const appCount = apps?.[0]?.count ?? 0;
                return (
                  <Link
                    key={job.id as string}
                    href={`/my-listings/${job.id}/applicants`}
                    className="flex items-center gap-3 px-5 py-3.5 hover:bg-bg-alt/30 transition-colors"
                  >
                    <div className="w-9 h-9 shrink-0 rounded-lg bg-primary/8 flex items-center justify-center">
                      <svg className="h-4 w-4 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="2" y="7" width="20" height="14" rx="2" ry="2" /><path d="M16 21V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v16" />
                      </svg>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-text truncate">{job.title as string}</p>
                      <p className="text-xs text-text-muted">
                        Posted {formatDate(job.created_at as string)}
                      </p>
                    </div>
                    <span className="shrink-0 inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 text-[10px] font-semibold text-primary">
                      {appCount} {appCount === 1 ? "applicant" : "applicants"}
                    </span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="p-8 text-center">
              <div className="mx-auto w-12 h-12 rounded-xl bg-bg-alt flex items-center justify-center mb-3">
                <svg className="h-5 w-5 text-text-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="7" width="20" height="14" rx="2" ry="2" /><path d="M16 21V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v16" />
                </svg>
              </div>
              <p className="text-sm font-medium text-text">No active listings</p>
              <p className="text-xs text-text-muted mt-1">Post a job to start receiving applicants.</p>
              <Link href="/post-job" className="inline-block mt-4 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-dark transition-colors">
                Post a Job
              </Link>
            </div>
          )}
        </div>

        {/* Recent Applicants */}
        <div className="rounded-2xl border border-border bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border/40">
            <h2 className="text-sm font-semibold text-text">Recent Applicants</h2>
            {recentApplicants.length > 0 && (
              <Link href="/my-listings" className="text-xs font-medium text-primary hover:text-primary-dark transition-colors">View all →</Link>
            )}
          </div>
          {recentApplicants.length > 0 ? (
            <div className="divide-y divide-border/30">
              {recentApplicants.map((app) => {
                const seeker = app.seeker_profiles as Record<string, unknown> | null;
                const job = app.job_listings as Record<string, unknown> | null;
                const status = app.status as ApplicationStatus;
                const initials = `${((seeker?.first_name as string) ?? "?").charAt(0)}${((seeker?.last_name as string) ?? "").charAt(0)}`;

                return (
                  <Link
                    key={app.id as string}
                    href={`/my-listings/${(job?.id as string) ?? ""}/applicants`}
                    className="flex items-center gap-3 px-5 py-3.5 hover:bg-bg-alt/30 transition-colors"
                  >
                    <div className="w-9 h-9 shrink-0 rounded-full bg-primary flex items-center justify-center text-white text-xs font-bold">
                      {initials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-text truncate">
                        {(seeker?.first_name as string) ?? ""} {(seeker?.last_name as string) ?? ""}
                      </p>
                      <p className="text-xs text-text-muted truncate">
                        {(job?.title as string) ?? "Untitled"} · {formatDate(app.applied_at as string)}
                      </p>
                    </div>
                    <span className={`shrink-0 inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${STATUS_COLORS[status] ?? STATUS_COLORS.applied}`}>
                      {STATUS_LABELS[status] ?? status}
                    </span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="p-8 text-center">
              <div className="mx-auto w-12 h-12 rounded-xl bg-bg-alt flex items-center justify-center mb-3">
                <svg className="h-5 w-5 text-text-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" />
                </svg>
              </div>
              <p className="text-sm font-medium text-text">No applicants yet</p>
              <p className="text-xs text-text-muted mt-1">Post a job to start receiving applications.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ----- Admin Dashboard -----
async function AdminDashboard() {
  const supabase = await createClient();

  const [
    { count: totalUsers },
    { count: totalSeekers },
    { count: totalEmployers },
    { count: totalJobs },
    { count: activeJobs },
    { count: pendingApprovals },
    { count: totalApplications },
    { count: totalReports },
    { count: proSubscribers },
  ] = await Promise.all([
    supabase.from("users").select("id", { count: "exact", head: true }),
    supabase.from("users").select("id", { count: "exact", head: true }).eq("role", "seeker"),
    supabase.from("users").select("id", { count: "exact", head: true }).eq("role", "employer"),
    supabase.from("job_listings").select("id", { count: "exact", head: true }),
    supabase.from("job_listings").select("id", { count: "exact", head: true }).eq("status", "active"),
    supabase.from("job_listings").select("id", { count: "exact", head: true }).eq("status", "pending_approval"),
    supabase.from("applications").select("id", { count: "exact", head: true }),
    supabase.from("reported_listings").select("id", { count: "exact", head: true }),
    supabase.from("companies").select("id", { count: "exact", head: true }).eq("is_pro", true),
  ]);

  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  const [
    { count: newUsersThisWeek },
    { count: newSeekersThisWeek },
    { count: newEmployersThisWeek },
  ] = await Promise.all([
    supabase.from("users").select("id", { count: "exact", head: true }).gte("created_at", weekAgo.toISOString()),
    supabase.from("users").select("id", { count: "exact", head: true }).gte("created_at", weekAgo.toISOString()).eq("role", "seeker"),
    supabase.from("users").select("id", { count: "exact", head: true }).gte("created_at", weekAgo.toISOString()).eq("role", "employer"),
  ]);

  const { data: recentUsers } = await supabase
    .from("users")
    .select("id, email, role, created_at")
    .order("created_at", { ascending: false })
    .limit(5);

  const { data: pendingJobs } = await supabase
    .from("job_listings")
    .select("id, title, created_at, companies(company_name)")
    .eq("status", "pending_approval")
    .order("created_at", { ascending: false })
    .limit(5);

  const { data: activeJobsForShare } = await supabase
    .from("job_listings")
    .select("id, title, location, job_type, salary_min, salary_max, salary_visible, created_at, is_confidential, companies(company_name)")
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(10);

  const stats = {
    totalUsers: totalUsers ?? 0,
    totalSeekers: totalSeekers ?? 0,
    totalEmployers: totalEmployers ?? 0,
    totalJobs: totalJobs ?? 0,
    activeJobs: activeJobs ?? 0,
    pendingApprovals: pendingApprovals ?? 0,
    totalApplications: totalApplications ?? 0,
    totalReports: totalReports ?? 0,
    proSubscribers: proSubscribers ?? 0,
    newUsersThisWeek: newUsersThisWeek ?? 0,
    newSeekersThisWeek: newSeekersThisWeek ?? 0,
    newEmployersThisWeek: newEmployersThisWeek ?? 0,
  };

  const formattedUsers = (recentUsers || []).map((u: Record<string, unknown>) => ({
    id: u.id as string,
    email: u.email as string,
    role: u.role as string,
    created_at: u.created_at as string,
  }));

  const formattedJobs = (pendingJobs || []).map((j: Record<string, unknown>) => {
    const company = j.companies as Record<string, unknown> | null;
    return {
      id: j.id as string,
      title: j.title as string,
      created_at: j.created_at as string,
      company_name: (company?.company_name as string) ?? "Unknown",
    };
  });

  const JOB_TYPE_DISPLAY: Record<string, string> = {
    full_time: "Full Time",
    part_time: "Part Time",
    seasonal: "Seasonal",
    contract: "Contract",
  };

  const shareableJobs = (activeJobsForShare || []).map((j: Record<string, unknown>) => {
    const company = j.companies as Record<string, unknown> | null;
    return {
      id: j.id as string,
      title: j.title as string,
      // These are posted to Facebook, so a confidential employer stays unnamed
      // even though an admin's session can read the real name.
      company_name: listingEmployerName(j.is_confidential as boolean | undefined, company, "Unknown"),
      location: (j.location as string) ?? "Antigua",
      job_type: JOB_TYPE_DISPLAY[(j.job_type as string)] ?? (j.job_type as string),
      salary_min: j.salary_min as number | null,
      salary_max: j.salary_max as number | null,
      salary_visible: (j.salary_visible as boolean) ?? false,
      created_at: j.created_at as string,
    };
  });

  return (
    <div>
      <h1 className="font-display text-2xl text-text sm:text-3xl">Admin Dashboard</h1>
      <p className="mt-1 text-text-light mb-6">Platform overview and management.</p>

      <AdminBentoDashboard
        stats={stats}
        recentUsers={formattedUsers}
        pendingJobs={formattedJobs}
        shareableJobs={shareableJobs}
      />
    </div>
  );
}

// ----- Main Page -----
export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ claimed?: string }> }) {
  const [{ claimed }, session] = await Promise.all([searchParams, getDashboardSession()]);
  if (!session) redirect("/login");
  const { supabase, user, role, isAdmin } = session;
  const glass = await glassDashboardActive(role, isAdmin);

  if (role === "admin") {
    return glass ? <GlassAdmin /> : <AdminDashboard />;
  }

  if (role === "employer") {
    return glass ? <GlassEmployer userId={user.id} claimedId={claimed} /> : <EmployerDashboard userId={user.id} claimedId={claimed} />;
  }

  const firstName = typeof user.user_metadata?.first_name === "string" ? user.user_metadata.first_name.trim() : null;
  return glass ? <GlassSeeker userId={user.id} firstName={firstName} supabase={supabase} /> : <SeekerDashboard userId={user.id} />;
}
