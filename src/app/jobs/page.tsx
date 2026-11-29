import JobsBrowser from "@/components/JobsBrowser";
import { closedJobIdFilter } from "@/lib/job-closures";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { knownJobCategory } from "@/lib/job-category";
import { getJobResults, isJobPageOutOfRange, parseJobPage, type JobSearchParams } from "@/lib/job-results";
import { getJobsIndexFacts, jobsIndexDescription, jobsIndexTitle } from "@/lib/seo/jobs-index";

interface PageProps {
  searchParams: Promise<JobSearchParams>;
}

const JOBS_URL = "https://joblinkantigua.com/jobs";

const baseMetadata: Metadata = {
  title: "Browse Jobs in Antigua and Barbuda",
  description:
    "Find the latest job opportunities in Antigua and Barbuda. Filter by industry, location, and job type. Apply in minutes on JobLink.",
  alternates: { canonical: JOBS_URL },
  openGraph: {
    title: "Browse Jobs in Antigua and Barbuda | JobLink",
    description:
      "Find the latest job opportunities in Antigua and Barbuda. Filter by industry, location, and job type.",
    url: JOBS_URL,
    siteName: "JobLink",
    images: [{ url: "/images/og-image.jpg", width: 1200, height: 630, alt: "JobLink — Browse Jobs" }],
  },
};

/** Keep category spelling/encoding stable, and give each real page its own URL. */
function jobsUrl(category: string | undefined, page: number): string {
  const query = [
    ...(category ? [`category=${encodeURIComponent(category)}`] : []),
    ...(page > 1 ? [`page=${page}`] : []),
  ];
  return `${JOBS_URL}${query.length ? `?${query.join("&")}` : ""}`;
}

const noindex = { index: false, follow: true };

// Clear the inherited root canonical as well as /jobs for invalid or failed
// pagination. An error response must not present itself as a copy of page one.
const unavailablePageMetadata: Metadata = {
  ...baseMetadata,
  alternates: { canonical: null },
  robots: noindex,
  openGraph: { ...baseMetadata.openGraph, url: undefined },
};

// Known categories and unfiltered browsing have one canonical per real page.
// Search / job type / location / unknown-category combinations remain noindex,
// follow and canonical to /jobs. A genuine empty first category page also stays
// noindex,follow; missing later pages are handled before the page starts streaming.
export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const params = await searchParams;
  const page = parseJobPage(params.page);
  if (page === null) return unavailablePageMetadata;

  const hasOtherFilters = !!(params.q || params.location || params.job_type);
  const category = knownJobCategory(params.category);
  const index = !category && !params.category && !hasOtherFilters;
  const [results, facts] = await Promise.all([
    page > 1 ? getJobResults(params, page) : undefined,
    index ? getJobsIndexFacts() : undefined,
  ]);
  if (results && (results.error || isJobPageOutOfRange(results))) return unavailablePageMetadata;

  if ((!category && params.category) || hasOtherFilters) {
    return { ...baseMetadata, robots: noindex };
  }

  const url = jobsUrl(category, page);
  if (!category) {
    const openJobs = facts ? facts.openJobs : null;
    const title = jobsIndexTitle(openJobs);
    const description = jobsIndexDescription(openJobs);
    return {
      ...baseMetadata,
      title,
      description,
      alternates: { canonical: url },
      openGraph: { ...baseMetadata.openGraph, title: `${title} | JobLink`, description, url },
    };
  }

  // First-page metadata keeps its inexpensive count query. Later pages reuse
  // the exact result already used for existence validation and rendering.
  let count = results?.count;
  if (!results) {
    const supabase = await createClient();
    const response = await supabase
      .from("job_listings")
      .select("id", { count: "exact", head: true })
      .eq("status", "active")
      .not("id", "in", closedJobIdFilter())
      .eq("category", category);
    count = response.count;
  }

  const title = `${category} Jobs in Antigua and Barbuda`;
  const description = count
    ? `${count} open ${category} ${count === 1 ? "job" : "jobs"} in Antigua and Barbuda. Apply in minutes on JobLink.`
    : `${category} jobs in Antigua and Barbuda. Get an email alert when one is posted on JobLink.`;

  return {
    title,
    description,
    alternates: { canonical: url },
    ...(count ? {} : { robots: noindex }),
    openGraph: { ...baseMetadata.openGraph, title: `${title} | JobLink`, description, url },
  };
}

export default function JobsPage({ searchParams }: PageProps) {
  return JobsBrowser({ searchParams });
}
