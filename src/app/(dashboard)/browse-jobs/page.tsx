import JobsBrowser from "@/components/JobsBrowser";
import { getDashboardSession } from "@/lib/dashboard-session";
import { glassDashboardActive } from "@/lib/glass-dashboard/mode";
import type { JobSearchParams } from "@/lib/job-results";
import type { Metadata } from "next";
import JobResults from "@/components/JobResults";
import JobFilters from "@/components/JobFilters";
import { getSeekerFirstName } from "@/lib/seeker-first-name";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Browse Jobs",
  robots: { index: false, follow: true },
  alternates: { canonical: "/jobs" },
};

interface PageProps {
  searchParams: Promise<JobSearchParams>;
}

export default async function DashboardBrowseJobsPage({ searchParams }: PageProps) {
  const session = await getDashboardSession();
  // The seeker jobs view, and in the glass dashboard the same view for employers and admins too.
  if (session?.role === "seeker" || (session && await glassDashboardActive(session.role, session.isAdmin))) {
    return JobsBrowser({ searchParams, inDashboard: true });
  }
  const params = await searchParams;
  const firstName = await getSeekerFirstName();
  const heading = firstName ? `Welcome, ${firstName}` : "Browse Jobs";

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold font-display text-text">{heading}</h1>
        <p className="mt-1 text-sm text-text-light">
          Discover opportunities across Antigua and Barbuda
        </p>
      </div>

      {firstName && (
        <h2 className="mb-4 text-lg font-semibold font-display text-text">Jobs for you</h2>
      )}

      {params.q && (
        <div className="mb-4">
          <p className="text-sm text-text-light">
            Results for{" "}
            <span className="font-semibold text-text">
              &ldquo;{params.q}&rdquo;
            </span>
          </p>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-6">
        <Suspense fallback={null}>
          <JobFilters />
        </Suspense>

        <div className="flex-1 min-w-0">
          <Suspense
            fallback={
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="rounded-card border border-border bg-white p-5"
                  >
                    <div className="flex items-start gap-4">
                      <div className="h-12 w-12 rounded-lg skeleton" />
                      <div className="flex-1 space-y-2">
                        <div className="h-4 w-3/4 skeleton" />
                        <div className="h-3 w-1/2 skeleton" />
                        <div className="h-3 w-1/3 skeleton" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            }
          >
            <JobResults
              searchParams={params}
              gridClassName="grid grid-cols-1 lg:grid-cols-2 gap-4"
            />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
