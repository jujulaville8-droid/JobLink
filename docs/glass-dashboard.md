# Glass dashboards (employer and admin)

A redesigned employer dashboard (`/dashboard`) and admin overview (`/admin`), on
the 21st.dev "adjustable glass workspace" in JobLink's teal, over a soft teal and
sand background.

## Switching it on

`GLASS_DASHBOARD` (Vercel, Production):

| Value | Who sees it |
| --- | --- |
| unset / `off` | nobody; the classic dashboards stay |
| `admins` | only accounts with `is_admin` (try it on real data first) |
| `all` | every employer, and the admin overview for admins |

Every glass dashboard has a **Classic view** link (`/dashboard?classic=1`; for
admins, `/admin/approvals`). With the switch on for admins, the admin sidebar
gains **Admin overview** (`/admin`).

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
- New sign-ups this month against the same days of last month.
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
