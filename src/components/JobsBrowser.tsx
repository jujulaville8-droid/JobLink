import JobResults from "@/components/JobResults";
import JobFilters from "@/components/JobFilters";
import JobSearchBar from "@/components/JobSearchBar";
import JobIndustryShortcuts from "@/components/JobIndustryShortcuts";
import JobDetailPane from "@/components/JobDetailPane";
import { JobsIndexFaq, JobsIndexIntro } from "@/components/JobsIndexSeo";
import { RestoreListFocus } from "@/components/JobSplitNavigation";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getSeekerFirstName } from "@/lib/seeker-first-name";
import { knownJobCategory } from "@/lib/job-category";
import { getJobResults, isJobPageOutOfRange, parseJobPage, type JobSearchParams } from "@/lib/job-results";
import { JOBS_INDEX_H1, getJobsIndexFacts } from "@/lib/seo/jobs-index";
import { proCompanyFeatured } from "@/lib/featured";

/** The list query (search, filters, page) without the selected job. */
function listQuery(params: JobSearchParams): string {
  const query = new URLSearchParams();
  if (params.q) query.set("q", params.q);
  if (params.location) query.set("location", params.location);
  if (params.category) query.set("category", params.category);
  for (const type of [params.job_type ?? []].flat()) query.append("job_type", type);
  if (typeof params.page === "string" && params.page !== "1") query.set("page", params.page);
  return query.toString().replace(/\+/g, "%20");
}

/** With no ?job=, desktop shows the first listing in the results (featured first, as in the list). */
async function SelectedJob({ params, page, backHref, inDashboard }: { params: JobSearchParams; page: number; backHref: string; inDashboard: boolean }) {
  if (typeof params.job === "string") {
    return <JobDetailPane key={params.job} jobId={params.job} backHref={backHref} inDashboard={inDashboard} />;
  }
  const { jobs } = await getJobResults(params, page);
  const first = jobs?.find((job) => {
    const company = job.company as unknown as { is_pro?: boolean } | null;
    return job.is_featured || proCompanyFeatured(company);
  }) ?? jobs?.[0];
  if (!first) return null;
  return <JobDetailPane key={first.id} jobId={first.id} backHref={backHref} inDashboard={inDashboard} />;
}

function DetailSkeleton() {
  return (
    <div className="rounded-[var(--radius-card)] border border-border bg-white p-5 sm:p-7 skeleton-delayed" aria-hidden="true">
      <div className="h-8 w-2/3 skeleton" />
      <div className="mt-3 h-5 w-1/3 skeleton" />
      <div className="mt-5 flex gap-2"><div className="h-6 w-20 skeleton" /><div className="h-6 w-24 skeleton" /><div className="h-6 w-16 skeleton" /></div>
      <div className="mt-6 space-y-3">
        <div className="h-4 w-full skeleton" />
        <div className="h-4 w-full skeleton" />
        <div className="h-4 w-5/6 skeleton" />
      </div>
      <div className="mt-6 flex gap-3"><div className="h-11 w-28 skeleton" /><div className="h-11 w-28 skeleton" /><div className="h-11 w-28 skeleton" /></div>
    </div>
  );
}

export default async function JobsBrowser({ searchParams, inDashboard = false }: { searchParams: Promise<JobSearchParams>; inDashboard?: boolean }) {
  const params = await searchParams;
  const category = knownJobCategory(params.category);
  const page = parseJobPage(params.page);
  if (page === null) notFound();

  const showIndex = !inDashboard && !category && !params.category && !params.q && !params.location && !params.job_type;
  // Start the count before the page-2 existence check. Await that check before
  // any Suspense shell: a late notFound() can only send a streamed 200 + noindex.
  const factsPromise = showIndex ? getJobsIndexFacts() : null;
  const prefetchedResults = page > 1 ? await getJobResults(params, page) : undefined;
  if (prefetchedResults && isJobPageOutOfRange(prefetchedResults)) notFound();
  if (prefetchedResults?.error) throw new Error("Unable to load the requested jobs page");

  const [firstName, facts] = await Promise.all([
    category || inDashboard ? null : getSeekerFirstName(),
    factsPromise,
  ]);
  const heading = category ? `${category} Jobs` : inDashboard ? "Browse Jobs" : JOBS_INDEX_H1;

  const query = listQuery(params);
  const basePath = inDashboard ? "/browse-jobs" : "/jobs";
  const backHref = query ? `${basePath}?${query}` : basePath;
  const selectedId = typeof params.job === "string" ? params.job : undefined;
  // Mobile shows either the list or the selected job, never both.
  const listOnlyOnDesktop = selectedId ? "hidden lg:block" : "";
  const showDetail = !inDashboard || !!selectedId;

  return (
    // Signed-out visitors get the dashboard's soft wash and frosted panel, so the
    // public jobs page looks like the rest of the new JobLink.
    <div className={inDashboard ? "min-w-0" : "jobs-glass-page mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 py-4 sm:py-8"}>
      <div className={inDashboard ? "contents" : "jobs-glass-panel"}>
      <div className={listOnlyOnDesktop}>
        {/* Page header */}
        <div className="mb-6">
          <h1 className={inDashboard ? "font-display text-2xl font-semibold tracking-tight text-text sm:text-3xl" : "font-display text-[2.25rem] sm:text-5xl leading-[1.05] text-text"}>
            {heading}
          </h1>
          {firstName && (
            <p className="mt-2 text-base sm:text-lg text-text-light">Welcome, {firstName}</p>
          )}
          {showIndex ? (
            <JobsIndexIntro facts={facts} />
          ) : (
            <p className="mt-2 text-base sm:text-lg text-text-light">
              {category
                ? `Browse ${category} job listings in Antigua and Barbuda.`
                : "Discover opportunities across Antigua and Barbuda"}
            </p>
          )}
          <div className="mt-5">
            <JobSearchBar defaultValue={params.q} defaultLocation={params.location} basePath={basePath} />
          </div>
        </div>

        {!inDashboard && !params.q && !params.category && !params.location && !params.job_type && (
          <Suspense fallback={null}><JobIndustryShortcuts /></Suspense>
        )}

        <Suspense fallback={null}>
          <JobFilters layout="bar" />
        </Suspense>

        {/* Search query indicator */}
        {params.q && (
          <p className="mb-4 text-sm text-text-light">
            Results for{" "}
            <span className="font-semibold text-text">&ldquo;{params.q}&rdquo;</span>
          </p>
        )}
      </div>

      {firstName && (
        <h2 className={`mb-4 text-sm font-semibold text-text ${listOnlyOnDesktop}`}>Jobs for you</h2>
      )}

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* Results */}
        <div className={`${showDetail ? "lg:w-[42%] lg:shrink-0" : "w-full"} rounded-[var(--radius-card)] border border-border bg-white p-4 sm:p-5 ${listOnlyOnDesktop}`}>
          <Suspense
            fallback={
              <div role="status" className={showDetail ? "space-y-4" : "grid gap-3 sm:grid-cols-2"}>
                <span className="sr-only">Loading jobs</span>
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="rounded-[var(--radius-card)] border border-border bg-white p-5">
                    <div className="h-4 w-3/4 skeleton" />
                    <div className="mt-2 h-3 w-1/2 skeleton" />
                    <div className="mt-2 h-3 w-1/3 skeleton" />
                  </div>
                ))}
              </div>
            }
          >
            <JobResults
              searchParams={params}
              prefetchedResults={prefetchedResults}
              gridClassName={showDetail ? "grid grid-cols-1 gap-3" : "grid grid-cols-1 gap-3 sm:grid-cols-2"}
              split={{ query, selectedId, basePath }}
            />
          </Suspense>
          {!selectedId && <RestoreListFocus href={backHref} />}
        </div>

        {/* Selected job */}
        {showDetail && <div key={`${query}:${selectedId ?? "first"}`} className={`min-w-0 flex-1 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:rounded-[var(--radius-card)] ${selectedId ? "" : "hidden lg:block"}`}>
          <Suspense key={selectedId ?? "first"} fallback={<DetailSkeleton />}>
            <SelectedJob params={params} page={page} backHref={backHref} inDashboard={inDashboard} />
          </Suspense>
        </div>}
      </div>
      {showIndex && <JobsIndexFaq facts={facts} className={listOnlyOnDesktop} />}
      </div>
    </div>
  );
}
