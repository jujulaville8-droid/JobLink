import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { closedJobIdFilter } from '@/lib/job-closures'
import { listingEmployerName, publicListingLogo } from '@/lib/confidential-employer'
import { calculateProfileCompletion } from '@/lib/profile-completion'
import { relativeDay } from './shared'

export interface SeekerApplication { id: string; jobId: string | null; title: string; employer: string; status: string; tone: 'sent' | 'good' | 'wait' | 'closed'; date: string }
export interface SeekerJob { id: string; title: string; employer: string; location: string | null; jobType: string | null; posted: string; logo: string | null }
export interface SeekerNextStep { title: string; detail: string; href: string; action: string }

export interface SeekerHomeData {
  firstName: string | null
  completion: number
  missing: string[]
  nextStep: SeekerNextStep
  applications: SeekerApplication[]
  totalApplications: number
  interviews: number
  jobs: SeekerJob[]
  saved: number
  unread: number
  alerts: number
  applicationsUnavailable?: boolean
  jobsUnavailable?: boolean
}

/** The application states in the words a job seeker would use. */
export const SEEKER_STATUS: Record<string, { label: string; tone: SeekerApplication['tone'] }> = {
  applied: { label: 'Sent', tone: 'sent' },
  interview: { label: 'Interview', tone: 'good' },
  hold: { label: 'On hold', tone: 'wait' },
  rejected: { label: 'Not selected', tone: 'closed' },
}

const JOB_TYPE: Record<string, string> = { full_time: 'Full time', part_time: 'Part time', seasonal: 'Seasonal', contract: 'Contract' }
type Nested<T> = T | T[] | null | undefined
const one = <T,>(value: Nested<T>): T | null => (Array.isArray(value) ? value[0] ?? null : value ?? null)

/**
 * The one thing that would help most right now, in order: finish the profile,
 * add a resume, turn on job alerts, then simply look at new jobs.
 */
export function seekerNextStep(input: { missing: string[]; hasResume: boolean; alerts: number }): SeekerNextStep {
  if (input.missing.length) {
    const left = input.missing.length
    return {
      title: `Finish your profile: ${left} ${left === 1 ? 'thing' : 'things'} left`,
      detail: `Add ${input.missing.slice(0, 3).join(', ').toLowerCase()}${left > 3 ? ' and more' : ''}. The more complete your profile, the higher you appear when employers browse candidates.`,
      href: '/profile',
      action: 'Finish my profile',
    }
  }
  if (!input.hasResume) {
    return { title: 'Add your resume', detail: 'Build one in a few minutes, or upload the one you have. Many employers ask for it.', href: '/profile/cv', action: 'Add my resume' }
  }
  if (!input.alerts) {
    return { title: 'Get new jobs sent to you', detail: 'Turn on a job alert and we will email you when a job like yours is posted.', href: '/alerts', action: 'Turn on job alerts' }
  }
  return { title: 'You are all set', detail: 'Your profile is complete. Keep an eye on new jobs below.', href: '/jobs', action: 'Browse all jobs' }
}

/** Everything the job seeker home shows, from the seeker's own session. Parts that fail show as empty. */
export async function loadSeekerHome(db: SupabaseClient, userId: string, profile: Record<string, unknown> & { id: string }, now = new Date()): Promise<SeekerHomeData> {
  const [cv, recent, total, interviews, jobs, saved, unread, alerts] = await Promise.all([
    db.from('cv_profiles').select('id').eq('user_id', userId).maybeSingle(),
    db.from('applications')
      .select('id, status, applied_at, job_listings(id, title, is_confidential, companies(company_name, is_confidential))')
      .eq('seeker_id', profile.id).order('applied_at', { ascending: false }).limit(5),
    db.from('applications').select('id', { count: 'exact', head: true }).eq('seeker_id', profile.id),
    db.from('applications').select('id', { count: 'exact', head: true }).eq('seeker_id', profile.id).eq('status', 'interview'),
    db.from('job_listings')
      .select('id, title, location, job_type, created_at, is_confidential, companies(company_name, logo_url, is_confidential)')
      .eq('status', 'active').not('id', 'in', closedJobIdFilter(now)).order('created_at', { ascending: false }).limit(6),
    db.from('saved_jobs').select('id', { count: 'exact', head: true }).eq('seeker_id', profile.id),
    db.rpc('get_total_unread_count', { p_user_id: userId }),
    db.from('job_alerts').select('id', { count: 'exact', head: true }).eq('seeker_id', profile.id),
  ])

  const hasResume = !!cv.data || !!profile.cv_url
  const { percentage, missing } = calculateProfileCompletion({ ...profile, has_cv_profile: !!cv.data })
  const alertCount = alerts.count ?? 0

  const applications = ((recent.data ?? []) as { id: string; status: string; applied_at: string; job_listings: Nested<{ id: string; title: string; is_confidential?: boolean; companies: Nested<{ company_name: string | null }> }> }[])
    .map((row) => {
      const job = one(row.job_listings)
      const state = SEEKER_STATUS[row.status] ?? SEEKER_STATUS.applied
      return {
        id: row.id,
        jobId: job?.id ?? null,
        title: job?.title ?? 'Job',
        employer: listingEmployerName(job?.is_confidential, one(job?.companies ?? null), 'Employer'),
        status: state.label,
        tone: state.tone,
        date: relativeDay(row.applied_at, now),
      }
    })

  return {
    firstName: (profile.first_name as string | null | undefined)?.trim() || null,
    completion: percentage,
    missing,
    nextStep: seekerNextStep({ missing, hasResume, alerts: alerts.error ? 1 : alertCount }),
    applications,
    applicationsUnavailable: !!recent.error,
    jobsUnavailable: !!jobs.error,
    totalApplications: total.count ?? 0,
    interviews: interviews.count ?? 0,
    jobs: ((jobs.data ?? []) as { id: string; title: string; location: string | null; job_type: string | null; created_at: string; is_confidential?: boolean; companies: Nested<{ company_name: string | null; logo_url: string | null }> }[])
      .map((job) => {
        const company = one(job.companies)
        return {
          id: job.id,
          title: job.title,
          employer: listingEmployerName(job.is_confidential, company, 'Employer'),
          location: job.location,
          jobType: job.job_type ? JOB_TYPE[job.job_type] ?? null : null,
          posted: relativeDay(job.created_at, now),
          logo: publicListingLogo(job.is_confidential, company),
        }
      }),
    saved: saved.count ?? 0,
    unread: typeof unread.data === 'number' ? unread.data : 0,
    alerts: alertCount,
  }
}
