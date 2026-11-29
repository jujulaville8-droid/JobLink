# Glass dashboards (employer and admin)

A redesigned employer dashboard (`/dashboard`) and admin overview (`/admin`), on
the 21st.dev "adjustable glass workspace" in JobLink's teal, over a soft teal and
sand background.

## Switching it on

`GLASS_DASHBOARD` (Vercel, Production):

| Value | Who sees it |
| --- | --- |
| unset / `all` | everyone (the default) |
| `admins` | only accounts with `is_admin` |
| `off` | nobody; the classic dashboards come back |

With the glass dashboard on, **every employer and admin page** sits in the
glass frame (`src/components/dashboard/GlassShell.tsx`, used by the dashboard
layout): the soft background, a top bar with the account menu (switch between
job seeker, employer and admin; profile; settings; sign out), a sidebar with
every dashboard page, and a crossfade between pages. The site header, footer and
mobile tab bar are hidden on those pages. Page content keeps its own styles.

**Classic view** on the dashboard home sets the `jl_dashboard=classic` cookie in
that browser; the classic sidebar then offers **Use the new dashboard** to switch
back.

Job seekers get it too, with their own home (`src/components/dashboard/SeekerHome.tsx`,
data from `src/lib/glass-dashboard/seeker.ts`): job search first, the one next
step that helps most (finish the profile, add a resume, turn on alerts), where
each application stands in plain words, new jobs and large shortcuts. On phones
every account gets a glass tab bar along the bottom with its five most used pages.

## What it shows

Employer (`src/lib/glass-dashboard/employer.ts`):
- Applicants this month, against the same days of last month (Antigua time).
- Recorded job views and applications per day, 7 or 30 days. Each line has its
  own scale so applications stay readable next to views.
- Latest applicants (first name and initial, the job, the status), each linking
  to that job's applicants.
- Live jobs with applicant counts and the Spotlight end date.
- The plan (Free or Pro) linking to Billing.
- Bell: new applicants per job, unread messages, jobs waiting for approval and
  what the company profile is missing (what the classic dashboard showed).

Admin (`src/lib/glass-dashboard/admin.ts`):
- Total users (with job seekers, employers and new sign-ups this month), and sign-ups against the same days of last month.
- Applications sent and jobs posted per day.
- Needs your attention: jobs to approve, Spotlights to schedule, payments to
  review, reported listings and the newest employers.
- This month so far against the same days of last month: jobs, applications,
  new employers.
- Spotlight and Pro sales; live jobs by industry.

Any part that cannot load shows as empty rather than breaking the page.

## Preview

`/preview/glass-workspace?role=employer|admin` shows both with sample data. It
needs `VERIFIED_PREVIEW=true` and is never served in production.
