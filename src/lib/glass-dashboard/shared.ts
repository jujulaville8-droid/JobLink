/**
 * The new "glass" employer and admin dashboards.
 *
 * GLASS_DASHBOARD decides who sees them:
 *   unset / "all"  everyone (the default)
 *   "admins"       only accounts with is_admin
 *   "off"          nobody; the classic dashboards come back
 * Anyone can go back to the classic dashboard with ?classic=1.
 */
export function glassDashboardFor(isAdmin: boolean, env: string | undefined = process.env.GLASS_DASHBOARD): boolean {
  const mode = env?.trim().toLowerCase() || 'all'
  if (mode === 'off') return false
  if (mode === 'admins') return isAdmin
  return true
}

const DAY = 86_400_000
/** Antigua is UTC-04:00 all year. */
export const antiguaDate = (date: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Antigua', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)

/**
 * This calendar month so far, and the same stretch of last month, in Antigua
 * time. Comparing "1st to today" with "1st to the same day last month" is fair
 * in the middle of a month, where a whole last month would not be.
 */
export function monthWindows(now = new Date()) {
  const [year, month] = antiguaDate(now).split('-').map(Number)
  const at = (y: number, m: number) => new Date(`${y}-${String(m).padStart(2, '0')}-01T00:00:00-04:00`)
  const thisStart = at(year, month)
  const lastStart = month === 1 ? at(year - 1, 12) : at(year, month - 1)
  const lastSame = new Date(Math.min(lastStart.getTime() + (now.getTime() - thisStart.getTime()), thisStart.getTime()))
  const label = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Antigua', month: 'long', year: 'numeric' }).format(now)
  return { thisStart: thisStart.toISOString(), lastStart: lastStart.toISOString(), lastSame: lastSame.toISOString(), now: now.toISOString(), label }
}

/** The last `days` Antigua calendar days, oldest first, ending today. */
export function recentDays(days: number, now = new Date()) {
  const today = new Date(`${antiguaDate(now)}T00:00:00-04:00`)
  const start = new Date(today.getTime() - (days - 1) * DAY)
  const dates = Array.from({ length: days }, (_, i) => antiguaDate(new Date(start.getTime() + i * DAY + DAY / 2)))
  return { start: start.toISOString(), end: now.toISOString(), dates }
}

/** Count timestamps per Antigua day. Days outside the list are ignored. */
export function perDay(dates: string[], timestamps: (string | null | undefined)[]): number[] {
  const index = new Map(dates.map((date, i) => [date, i]))
  const counts = dates.map(() => 0)
  for (const stamp of timestamps) {
    if (!stamp) continue
    const at = index.get(antiguaDate(new Date(stamp)))
    if (at !== undefined) counts[at]++
  }
  return counts
}

/** Percentage change, or null when there is nothing to compare with. */
export function change(current: number, previous: number): number | null {
  if (!previous) return null
  return Math.round(((current - previous) / previous) * 100)
}

const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' })
const monthDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
export const dayLabel = (date: string, style: 'weekday' | 'date') =>
  (style === 'weekday' ? weekday : monthDay).format(new Date(`${date}T12:00:00Z`))

export const shortDate = (iso: string) =>
  new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Antigua' }).format(new Date(iso))

/** "Today", "Yesterday" or a short date, in Antigua time. */
export function relativeDay(iso: string, now = new Date()): string {
  const day = antiguaDate(new Date(iso))
  if (day === antiguaDate(now)) return 'Today'
  if (day === antiguaDate(new Date(now.getTime() - DAY))) return 'Yesterday'
  return shortDate(iso)
}

/** Two chart periods (last 7 and last 30 days) from two daily series. */
export function chartPeriods(dates: string[], first: number[], second: number[], description?: string) {
  const points = (from: number, style: 'weekday' | 'date') =>
    dates.slice(from).map((date, i) => ({ label: dayLabel(date, style), income: first[from + i] ?? 0, expenses: second[from + i] ?? 0 }))
  return [
    { id: 'week', label: '7 days', points: points(Math.max(0, dates.length - 7), 'weekday') },
    { id: 'month', label: '30 days', points: points(0, 'date'), description },
  ]
}

/**
 * Read every row of a query, 1,000 at a time (Supabase's row cap per request),
 * up to `max` rows. `page(from, to)` must apply a stable order.
 */
export async function readPages<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>, max = 20_000): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; from < max; from += 1000) {
    const { data, error } = await page(from, from + 999)
    if (error || !data) break
    rows.push(...data)
    if (data.length < 1000) break
  }
  return rows
}
