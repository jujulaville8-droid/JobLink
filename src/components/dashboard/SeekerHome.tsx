import Link from 'next/link'
import Form from 'next/form'
import { SEEKER_JOBS_PATH } from '@/lib/post-sign-in'
import type { ReactNode } from 'react'
import { ArrowRight, Bell, Bookmark, Briefcase, CheckCircle2, ChevronRight, FileText, MapPin, MessageCircle, Search, Sparkles } from 'lucide-react'
import type { SeekerApplication, SeekerHomeData } from '@/lib/glass-dashboard/seeker'

const CATEGORIES = ['Tourism & Hospitality', 'Retail & Trade', 'Food & Beverage', 'Healthcare', 'Construction', 'Banking & Finance']

const TONE: Record<SeekerApplication['tone'], string> = {
  sent: 'bg-primary/10 text-primary',
  good: 'bg-emerald-100 text-emerald-800',
  wait: 'bg-amber-100 text-amber-800',
  closed: 'bg-stone-200 text-stone-700',
}

function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-3xl border border-white/70 bg-white/80 p-5 shadow-[0_10px_30px_-20px_rgba(10,46,47,0.35)] sm:p-6 ${className}`}>{children}</section>
}

function Shortcut({ href, icon, label, count }: { href: string; icon: ReactNode; label: string; count?: number }) {
  return (
    <Link href={href} className="group flex min-h-[88px] flex-col justify-between rounded-2xl border border-white/70 bg-white/80 p-4 transition hover:border-primary/30 hover:bg-white">
      <span className="flex items-center justify-between">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">{icon}</span>
        {!!count && <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-white">{count}</span>}
      </span>
      <span className="mt-3 flex items-center justify-between text-[15px] font-semibold text-text">
        {label}
        <ChevronRight className="h-4 w-4 text-text-muted transition group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden="true" />
      </span>
    </Link>
  )
}

export function SeekerSearch({ firstName }: { firstName?: string | null }) {
  return (
    <Card className="bg-gradient-to-br from-white/90 to-primary/[0.06]">
      <p className="text-sm font-medium text-text-light">{firstName ? `Hi ${firstName},` : 'Hi there,'}</p>
      <h1 className="mt-1 font-display text-[28px] font-semibold leading-tight tracking-tight text-text sm:text-4xl">Let&apos;s find your next job.</h1>
      <Form action={SEEKER_JOBS_PATH} scroll className="mt-5 flex flex-col gap-2 sm:flex-row">
        <label className="flex min-h-[52px] flex-1 items-center gap-3 rounded-2xl border border-border bg-white px-4 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
          <Search className="h-5 w-5 shrink-0 text-text-muted" aria-hidden="true" />
          <span className="sr-only">Job title or keyword</span>
          <input name="q" type="search" placeholder="What job are you looking for?" className="min-w-0 flex-1 bg-transparent text-base text-text outline-none placeholder:text-text-muted" />
        </label>
        <button type="submit" className="min-h-[52px] rounded-2xl bg-primary px-6 text-base font-semibold text-white transition hover:bg-primary-dark">Search jobs</button>
      </Form>
      <div className="mt-4 flex flex-wrap gap-2" aria-label="Popular categories">
        {CATEGORIES.map((category) => (
          <Link key={category} href={`${SEEKER_JOBS_PATH}?category=${encodeURIComponent(category)}`} className="rounded-full border border-border bg-white/80 px-3.5 py-2 text-sm text-text transition hover:border-primary/40 hover:text-primary">
            {category}
          </Link>
        ))}
      </div>
    </Card>
  )
}

/**
 * The job seeker home in the glass frame: search first, then the one next
 * step that helps most, where each application stands, new jobs, and big
 * shortcuts. Plain words and large tap targets throughout.
 */
export default function SeekerHome({ data, verified, showSearch = true }: { data: SeekerHomeData; verified?: ReactNode; showSearch?: boolean }) {
  const { nextStep } = data
  const done = data.missing.length === 0
  const jobsHref = SEEKER_JOBS_PATH
  return (
    <div className="space-y-5">
      {showSearch && <SeekerSearch firstName={data.firstName} />}

      {verified}

      {/* 2. The one next step */}
      <Card className={done ? '' : 'border-primary/20'}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${done ? 'bg-emerald-100 text-emerald-700' : 'bg-accent-warm/15 text-amber-700'}`}>
            {done ? <CheckCircle2 className="h-6 w-6" aria-hidden="true" /> : <Sparkles className="h-6 w-6" aria-hidden="true" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Your next step</p>
            <h2 className="mt-0.5 text-lg font-semibold text-text">{nextStep.title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-text-light">{nextStep.detail}</p>
            <div className="mt-3 flex items-center gap-3" role="progressbar" aria-label="Profile completion" aria-valuenow={data.completion} aria-valuemin={0} aria-valuemax={100}>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-primary/10"><span className="block h-full rounded-full bg-primary" style={{ width: `${data.completion}%` }} /></span>
              <span className="text-xs font-semibold text-text-light">Profile {data.completion}%</span>
            </div>
          </div>
          <Link href={nextStep.href === "/jobs" ? jobsHref : nextStep.href} className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-primary px-5 text-[15px] font-semibold text-white transition hover:bg-primary-dark">
            {nextStep.action}<ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* 3. Where each application stands */}
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-text">Your applications</h2>
            {data.totalApplications > 0 && <Link href="/applications" className="text-sm font-medium text-primary hover:underline">See all {data.totalApplications}</Link>}
          </div>
          {data.interviews > 0 && (
            <p className="mt-3 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
              Good news: {data.interviews === 1 ? 'an employer wants' : `${data.interviews} employers want`} to interview you.
            </p>
          )}
          {data.applicationsUnavailable ? (
            <p role="status" className="mt-4 text-sm text-text-light">Recent applications could not load. <Link className="text-primary underline" href="/applications">Open My Applications</Link></p>
          ) : data.applications.length ? (
            <ul className="mt-3 divide-y divide-border/70">
              {data.applications.map((application) => (
                <li key={application.id}>
                  <Link href={`/applications#application-${application.id}`} className="flex min-h-[60px] items-center gap-3 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold text-text">{application.title}</span>
                      <span className="block truncate text-sm text-text-light">{application.employer} · {application.date}</span>
                    </span>
                    <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${TONE[application.tone]}`}>{application.status}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4 rounded-2xl bg-bg-alt/70 p-5 text-center">
              <p className="text-[15px] font-semibold text-text">You haven&apos;t applied to a job yet</p>
              <p className="mt-1 text-sm text-text-light">When you apply, you can see here updates to its status.</p>
              <Link href={jobsHref} className="mt-4 inline-flex min-h-[44px] items-center rounded-2xl bg-primary px-5 text-sm font-semibold text-white">Find a job to apply to</Link>
            </div>
          )}
        </Card>

        {/* 4. New jobs */}
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-text">New jobs</h2>
            <Link href={jobsHref} className="text-sm font-medium text-primary hover:underline">See all jobs</Link>
          </div>
          <ul className="mt-3 space-y-2">
            {data.jobs.map((job) => (
              <li key={job.id}>
                <Link href={`${jobsHref}?job=${encodeURIComponent(job.id)}`} className="flex min-h-[64px] items-center gap-3 rounded-2xl border border-transparent p-2 transition hover:border-border hover:bg-white">
                  {job.logo
                    ? <img src={job.logo} alt="" loading="lazy" className="h-11 w-11 shrink-0 rounded-xl border border-border bg-white object-contain" />
                    : <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Briefcase className="h-5 w-5" aria-hidden="true" /></span>}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-text">{job.title}</span>
                    <span className="flex flex-wrap items-center gap-x-2 text-sm text-text-light">
                      <span className="truncate">{job.employer}</span>
                      {job.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" aria-hidden="true" />{job.location}</span>}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-text-muted">{job.jobType && <span className="block font-medium text-text-light">{job.jobType}</span>}{job.posted}</span>
                </Link>
              </li>
            ))}
            {!data.jobs.length && <li className="text-sm text-text-light">{data.jobsUnavailable ? "New jobs could not load. Open Browse Jobs to try again." : "No new jobs right now. Check back soon."}</li>}
          </ul>
        </Card>
      </div>

      {/* 5. Big shortcuts */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Shortcut href="/saved" icon={<Bookmark className="h-5 w-5" aria-hidden="true" />} label="Saved jobs" count={data.saved} />
        <Shortcut href="/messages" icon={<MessageCircle className="h-5 w-5" aria-hidden="true" />} label="Messages" count={data.unread} />
        <Shortcut href="/alerts" icon={<Bell className="h-5 w-5" aria-hidden="true" />} label="Job alerts" count={data.alerts} />
        <Shortcut href="/profile/cv" icon={<FileText className="h-5 w-5" aria-hidden="true" />} label="My resume" />
      </div>
    </div>
  )
}
