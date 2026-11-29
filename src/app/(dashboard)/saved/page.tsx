import { listingEmployerName } from "@/lib/confidential-employer";
import { glassDashboardActive } from "@/lib/glass-dashboard/mode";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import UnsaveButton from "./UnsaveButton";
import Pagination from "@/components/Pagination";
import { publicVacancyDescription } from "@/lib/public-vacancy-description";

const ITEMS_PER_PAGE = 12;

interface PageProps {
  searchParams: Promise<{ page?: string }>;
}

export default async function SavedJobsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile, error: profileError } = await supabase
    .from("seeker_profiles")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (profileError) throw new Error("Unable to load seeker profile");
  if (!profile) {
    redirect("/profile");
  }

  const currentPage = Math.max(1, parseInt(params.page || "1", 10) || 1);
  const from = (currentPage - 1) * ITEMS_PER_PAGE;
  const to = from + ITEMS_PER_PAGE - 1;

  const { data: savedJobs, count, error } = await supabase
    .from("saved_jobs")
    .select(
      "id, saved_at, job_id, job_listings(id, company_id, title, description, location, job_type, salary_min, salary_max, salary_visible, created_at, is_confidential, companies(company_name, logo_url))",
      { count: "exact" }
    )
    .eq("seeker_id", profile.id)
    .order("saved_at", { ascending: false })
    .range(from, to);

  if (error) throw new Error("Unable to load saved jobs");
  const browseHref = await glassDashboardActive("seeker", false) ? "/browse-jobs" : "/jobs";
  const saved = (savedJobs as Record<string, unknown>[] | null) ?? [];
  const totalPages = Math.ceil((count ?? 0) / ITEMS_PER_PAGE);
  if (currentPage > Math.max(totalPages, 1)) redirect(totalPages > 1 ? `/saved?page=${totalPages}` : "/saved");

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight font-display text-text sm:text-3xl">Saved Jobs</h1>
      <p className="mt-1 text-text-light">
        Jobs you&apos;ve bookmarked for later.
      </p>

      {saved.length > 0 ? (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {saved.map((item) => {
              const job = item.job_listings as Record<string, unknown> | null;
              const company = job?.companies as Record<string, unknown> | null;

              if (!job) return (
                <div key={item.id as string} className="flex items-start justify-between gap-3 rounded-card border border-border bg-white p-5">
                  <div><h2 className="font-semibold text-text">Listing unavailable</h2><p className="text-sm text-text-light">This saved job is no longer visible.</p></div>
                  <UnsaveButton savedJobId={item.id as string} />
                </div>
              );

              const salaryMin = job.salary_min as number | null;
              const salaryMax = job.salary_max as number | null;
              const salaryVisible = job.salary_visible as boolean;
              const description = publicVacancyDescription({
                id: job.id as string,
                company_id: job.company_id as string | null,
                title: job.title as string,
                description: job.description as string | null,
              });

              return (
                <div
                  key={item.id as string}
                  className="relative rounded-card border border-border bg-white p-5 shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className="absolute top-3 right-3">
                    <UnsaveButton savedJobId={item.id as string} />
                  </div>

                  <Link href={browseHref === "/browse-jobs" ? `${browseHref}?job=${job.id}` : `/jobs/${job.id}`} className="block">
                    <h3 className="pr-8 font-semibold text-text hover:text-primary">
                      {job.title as string}
                    </h3>
                    <p className="mt-1 text-sm text-text-light">
                      {listingEmployerName(job.is_confidential as boolean | undefined, company, "Unknown Company")}
                    </p>

                    {description ? (
                      <p className="mt-2 text-sm text-text-light line-clamp-2">
                        {description.substring(0, 120)}
                        {description.length > 120 ? "..." : ""}
                      </p>
                    ) : null}

                    <div className="mt-3 flex flex-wrap gap-2">
                      {(job.location as string) ? (
                        <span className="inline-flex items-center rounded-full bg-bg-alt px-2.5 py-0.5 text-xs font-medium text-text-light">
                          {job.location as string}
                        </span>
                      ) : null}
                      {(job.job_type as string) ? (
                        <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700 capitalize">
                          {((job.job_type as string) ?? "").replace("_", " ")}
                        </span>
                      ) : null}
                      {salaryVisible && (salaryMin || salaryMax) && (
                        <span className="inline-flex items-center rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-700">
                          {salaryMin && salaryMax
                            ? `EC$${salaryMin.toLocaleString()} - EC$${salaryMax.toLocaleString()}`
                            : salaryMin
                              ? `From EC$${salaryMin.toLocaleString()}`
                              : `Up to EC$${salaryMax?.toLocaleString()}`}
                        </span>
                      )}
                    </div>
                  </Link>

                  <p className="mt-3 text-xs text-text-muted">
                    Saved{" "}
                    {new Date(item.saved_at as string).toLocaleDateString(
                      "en-US",
                      { month: "short", day: "numeric", year: "numeric" }
                    )}
                  </p>
                </div>
              );
            })}
          </div>
          <Pagination currentPage={currentPage} totalPages={totalPages} />
        </>
      ) : (
        <div className="mt-12 flex flex-col items-center justify-center rounded-card border-2 border-dashed border-border p-12 text-center">
          <svg
            className="h-16 w-16 text-text-light"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
          </svg>
          <h2 className="mt-4 text-lg font-semibold font-display text-text">
            No saved jobs yet
          </h2>
          <p className="mt-1 text-text-light">
            Browse jobs and bookmark the ones you&apos;re interested in.
          </p>
          <Link
            href={browseHref}
            className="mt-6 btn-primary text-sm"
          >
            Browse Jobs
          </Link>
        </div>
      )}
    </div>
  );
}
