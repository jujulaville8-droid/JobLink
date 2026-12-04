import { db } from './client'
export const PAGE_SIZE = 20
export const types: Record<string, string> = { full_time: 'Full time', part_time: 'Part time', contract: 'Contract', seasonal: 'Seasonal' }
export type Job = {
  id: string; title: string; description: string; category: string | null; location: string; job_type: string;
  created_at: string; expires_at: string | null; is_featured: boolean;
  salary_min: number | null; salary_max: number | null; salary_visible: boolean;
  company: { company_name: string; logo_url: string | null } | null;
}
export const fields = 'id,title,description,category,location,job_type,created_at,expires_at,is_featured,salary_min,salary_max,salary_visible,company:companies(company_name,logo_url)'
// Search, job type and category filters shared by the list and the filter sheet's live count, so both always agree
type Filterable<T> = { ilike(column: string, pattern: string): T; or(filters: string): T; eq(column: string, value: string): T }
function withFilters<T extends Filterable<T>>(request: T, query: string, type: string, category: string): T {
  if (query.trim()) {
    const pattern = `%${query.trim().replace(/[\\%_]/g, c => `\\${c}`)}%`
    const quoted = `"${pattern.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
    request = request.ilike('company_search.company_name', pattern).or(`title.ilike.${quoted},description.ilike.${quoted},company_search.not.is.null`)
  }
  if (type) request = request.eq('job_type', type)
  if (category) request = request.eq('category', category)
  return request
}
// Feed order. The list is server-paginated, so the sort is part of the query: every page continues the same order.
// recent: featured first, then newest (the original feed order). closing: soonest expires_at first, no expiry last.
export type JobSort = 'recent' | 'closing'
export const sorts: Record<JobSort, string> = { recent: 'Most recent', closing: 'Closing soon' }
export async function getJobs(query = '', type = '', page = 0, category = '', sort: JobSort = 'recent') {
  let request = db.from('job_listings').select(`${fields},company_search:companies()`, { count: 'exact' })
    .eq('status', 'active').or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
  request = sort === 'closing'
    ? request.order('expires_at', { ascending: true, nullsFirst: false })
    : request.order('is_featured', { ascending: false })
  request = withFilters(request.order('created_at', { ascending: false }).order('id')
    .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1), query, type, category)
  const { data, error, count } = await request
  if (error) throw new Error('Could not load jobs. Check your connection and try again.')
  return { jobs: data as unknown as Job[], count: count ?? 0 }
}
// Filter sheet "Show N jobs": the exact count the list header would show for these filters, fetching one id row at most
export async function countJobs(query = '', type = '', category = '') {
  const { error, count } = await withFilters(db.from('job_listings').select('id,company_search:companies()', { count: 'exact' })
    .eq('status', 'active').or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).limit(1), query, type, category)
  if (error) throw new Error('Could not load jobs. Check your connection and try again.')
  return count ?? 0
}
const notExpired = () => `expires_at.is.null,expires_at.gt.${new Date().toISOString()}`
// Home stat cards: active job count plus the number of distinct companies behind those jobs
export async function getJobCounts() {
  const { data, error, count } = await db.from('job_listings').select('company_id', { count: 'exact' })
    .eq('status', 'active').or(notExpired()).limit(1000)
  if (error) throw new Error('Could not load jobs. Check your connection and try again.')
  const rows = data as { company_id: string | null }[]
  return { jobs: count ?? rows.length, companies: new Set(rows.map(r => r.company_id).filter(Boolean)).size }
}
// Home "Categories": one query for the category of every active listing, grouped client side.
// Most jobs first, ties alphabetical; listings without a category are left out.
export type CategoryCount = { category: string; count: number }
export async function getJobCategories(): Promise<CategoryCount[]> {
  const { data, error } = await db.from('job_listings').select('category')
    .eq('status', 'active').or(notExpired()).limit(1000)
  if (error) throw new Error('Could not load categories.')
  const counts = new Map<string, number>()
  for (const { category } of data as { category: string | null }[]) {
    // Keep the stored value exactly so the Find jobs equality filter matches it
    if (category?.trim()) counts.set(category, (counts.get(category) ?? 0) + 1)
  }
  return [...counts].map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category))
}
// Home "Latest jobs": newest active listings, same shape as the jobs list
export async function getLatestJobs(limit = 5) {
  const { data, error } = await db.from('job_listings').select(fields)
    .eq('status', 'active').or(notExpired()).order('created_at', { ascending: false }).order('id').limit(limit)
  if (error) throw new Error('Could not load jobs. Check your connection and try again.')
  return data as unknown as Job[]
}
// Trimmed display value; '' means the row or segment is left out entirely
export const clean = (value?: string | null) => value?.trim() ?? ''
export function jobType(job: Job) {
  const type = clean(job.job_type)
  return clean(types[type]) || type
}
// Detail pill: relative posted label from created_at, by local calendar day. Weeks from 14 days (rounded down),
// the plain date beyond 8 weeks ('Posted 4 Nov', with the year when it is not this year). '' when the date is unusable.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export function postedLabel(createdAt?: string | null, now = new Date()) { return dateLabel('Posted', createdAt, now) }
// Same scale with another verb: application rows read 'Applied today', 'Applied 3 days ago', 'Applied 12 Nov'
export function dateLabel(verb: string, iso?: string | null, now = new Date()) {
  const date = new Date(clean(iso))
  if (!clean(iso) || Number.isNaN(date.getTime())) return ''
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.max(0, Math.round((day(now) - day(date)) / 86_400_000))
  if (days === 0) return `${verb} today`
  if (days === 1) return `${verb} yesterday`
  if (days < 14) return `${verb} ${days} days ago`
  if (days <= 56) return `${verb} ${Math.floor(days / 7)} weeks ago`
  const year = date.getFullYear() === now.getFullYear() ? '' : ` ${date.getFullYear()}`
  return `${verb} ${date.getDate()} ${MONTHS[date.getMonth()]}${year}`
}

// Description sections. A heading is a short line (6 words or fewer, no sentence punctuation) built from a recognised
// heading phrase, optionally with qualifiers ('Key responsibilities', 'Minimum requirements', 'Skills and experience').
// It must stand on its own line, and may end in a colon or be wrapped in markdown (#, **).
// Anything else is body text, so free text descriptions with no recognised heading parse to null and render as before.
export type DescriptionSection = { title: string; body: string }
export type DescriptionParts = { intro: string; sections: DescriptionSection[] }
const HEADING_CORE = String.raw`(?:qualifications?|requirements?|responsibilities|responsibility|duties|skills|experience|benefits|perks|education|competencies|criteria|tasks|what (?:you(?:'|’)?ll|you will) (?:do|need|bring|get)|what we(?:'|’)?re looking for|what we are looking for|what we offer|who you are|who we are|about (?:the|this) (?:role|job|position)|about you|about us|about the company|(?:the )?role|role (?:overview|summary)|(?:job|position) (?:description|summary|overview)|how to apply)`
const HEADING_QUALIFIER = String.raw`(?:key|main|core|minimum|required|preferred|essential|desirable|additional|general|other|your|our|job|daily|primary|basic)`
const HEADING = new RegExp(String.raw`^(?:${HEADING_QUALIFIER}\s+)*${HEADING_CORE}(?:\s+(?:and|&)\s+(?:${HEADING_QUALIFIER}\s+)*${HEADING_CORE})?$`, 'i')
// Strips markdown heading and bold markers around a line
const unwrap = (line: string) => line.trim().replace(/^#{1,6}\s*/, '').replace(/^(\*\*|__)(.*)\1$/, '$2').replace(/^(\*\*|__)/, '').trim()
function headingOf(line: string) {
  // The whole line must be the heading: 'Experience: 2 years' inside a free text list stays body text
  const head = unwrap(line).replace(/:\s*(\*\*|__)?$/, '').replace(/(\*\*|__)\s*:?$/, '').trim()
  if (!head || head.length > 48 || head.split(/\s+/).length > 6 || /[.!?,;:]/.test(head) || !HEADING.test(head)) return null
  return tabTitle(head)
}
// Keeps the listing's own words; only all-caps or all-lowercase headings are changed, to sentence case
function tabTitle(head: string) {
  const text = head.replace(/\s+/g, ' ')
  if (text !== text.toUpperCase() && text !== text.toLowerCase()) return text
  const lower = text.toLowerCase()
  return lower.charAt(0).toUpperCase() + lower.slice(1)
}
const trimLines = (lines: string[]) => lines.join('\n').trim()
export function parseDescription(description?: string | null): DescriptionParts | null {
  const text = clean(description)
  if (!text) return null
  const intro: string[] = []
  const sections: { title: string; lines: string[] }[] = []
  let current: string[] = intro // following lines land in the most recently named section
  for (const line of text.split(/\r?\n/)) {
    const title = headingOf(line)
    if (!title) { current.push(line); continue }
    // Repeated headings (same words, any case) gather into one section, kept at its first position
    const existing = sections.find(x => x.title.toLowerCase() === title.toLowerCase())
    const section = existing ?? { title, lines: [] }
    if (!existing) sections.push(section)
    else if (section.lines.length) section.lines.push('')
    current = section.lines
  }
  const filled = sections.map(x => ({ title: x.title, body: trimLines(x.lines) })).filter(x => x.body)
  return filled.length ? { intro: trimLines(intro), sections: filled } : null
}

// '' when the salary is hidden by the employer or both bounds are empty: callers skip the salary row
export function salary(job: Job) {
  if (!job.salary_visible || (!job.salary_min && !job.salary_max)) return ''
  const money = (n: number) => `EC$${n.toLocaleString()}`
  return job.salary_min && job.salary_max ? `${money(job.salary_min)}–${money(job.salary_max)} / month`
    : job.salary_min ? `From ${money(job.salary_min)} / month` : `Up to ${money(job.salary_max!)} / month`
}
