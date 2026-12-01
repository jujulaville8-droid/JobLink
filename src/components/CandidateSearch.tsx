"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

type Fields = { q: string; min_exp: string; max_exp: string; skills: string };
const KEYS = ["q", "min_exp", "max_exp", "skills"] as const;
const TYPING_PAUSE_MS = 450;

function fromParams(params: URLSearchParams): Fields {
  return { q: params.get("q") ?? "", min_exp: params.get("min_exp") ?? "", max_exp: params.get("max_exp") ?? "", skills: params.get("skills") ?? "" };
}

/**
 * Search and filters for Browse Candidates, built for phones:
 * - The boxes are local state, so typing is instant (they used to wait for a
 *   server round trip per keystroke, which dropped and lagged letters).
 * - Results follow after a short pause, in a transition, replacing the URL
 *   (no history spam, no full page reload) and keeping the current results on
 *   screen with an "Updating…" note meanwhile.
 * - Search and filters travel together; Enter or the Search button applies now.
 */
export default function CandidateSearch({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [fields, setFields] = useState<Fields>(() => fromParams(searchParams));
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const timer = useRef<number | null>(null);
  // The query this component last sent; anything else in the URL came from
  // back/forward or a link, so the boxes show what the URL now says.
  const current = searchParams.toString();
  const [applied, setApplied] = useState(current);
  const [seen, setSeen] = useState(current);
  if (seen !== current) {
    setSeen(current);
    if (current !== applied) { setApplied(current); setFields(fromParams(searchParams)); }
  }

  function apply(next: Fields) {
    if (timer.current !== null) { window.clearTimeout(timer.current); timer.current = null; }
    const params = new URLSearchParams(searchParams.toString());
    for (const key of KEYS) {
      const value = next[key].trim();
      if (value) params.set(key, value); else params.delete(key);
    }
    params.delete("page");
    const query = params.toString();
    if (query === applied) return;
    setApplied(query);
    startTransition(() => router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false }));
  }

  function change(key: keyof Fields, value: string) {
    const next = { ...fields, [key]: value };
    setFields(next);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => apply(next), TYPING_PAUSE_MS);
  }

  useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current); }, []);

  const filterCount = [fields.min_exp, fields.max_exp, fields.skills].filter((v) => v.trim()).length;
  const clearFilters = () => { const next = { ...fields, min_exp: "", max_exp: "", skills: "" }; setFields(next); apply(next); };

  const filters = (
    <div className="space-y-5">
      <div>
        <p className="mb-2 block text-sm font-semibold text-text">Experience (years)</p>
        <div className="flex gap-2">
          <label className="flex-1"><span className="sr-only">Minimum years</span>
            <input type="number" inputMode="numeric" min="0" placeholder="Min" value={fields.min_exp} onChange={(e) => change("min_exp", e.target.value)} className="input-base" />
          </label>
          <label className="flex-1"><span className="sr-only">Maximum years</span>
            <input type="number" inputMode="numeric" min="0" placeholder="Max" value={fields.max_exp} onChange={(e) => change("max_exp", e.target.value)} className="input-base" />
          </label>
        </div>
      </div>
      <label className="block">
        <span className="mb-2 block text-sm font-semibold text-text">Skills</span>
        <input type="text" placeholder="e.g. Cooking, Excel" value={fields.skills} onChange={(e) => change("skills", e.target.value)} className="input-base" autoCapitalize="none" />
        <span className="mt-1 block text-xs text-text-muted">Comma-separated. Matches candidates with any of these skills.</span>
      </label>
      {filterCount > 0 && (
        <button type="button" onClick={clearFilters} className="w-full rounded-button border border-border px-4 py-2.5 text-sm font-medium text-text-light transition-colors hover:border-primary/30 hover:text-text">
          Clear filters
        </button>
      )}
    </div>
  );

  return (
    <div>
      <form role="search" onSubmit={(e) => { e.preventDefault(); apply(fields); }} className="flex gap-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Search candidates</span>
          <svg className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-text-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input type="search" enterKeyHint="search" value={fields.q} onChange={(e) => change("q", e.target.value)} placeholder="Search by name, skills, or bio" className="input-base" style={{ paddingLeft: "2.75rem" }} />
        </label>
        <button type="submit" className="shrink-0 rounded-button bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-dark">Search</button>
      </form>

      <div className="mt-2 flex min-h-6 items-center justify-between gap-3">
        <p role="status" aria-live="polite" className="text-xs text-text-light">{isPending ? "Updating results…" : ""}</p>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="inline-flex min-h-11 items-center gap-2 rounded-button border border-border bg-white px-3.5 text-sm font-medium text-text lg:hidden">
          Filters
          {filterCount > 0 && <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-white">{filterCount}</span>}
        </button>
      </div>

      {open && <div className="mt-2 rounded-button border border-border bg-white p-4 lg:hidden">{filters}</div>}

      <div className="mt-4 flex flex-col gap-6 lg:flex-row">
        <aside className="hidden w-64 shrink-0 lg:block">
          <div className="sticky top-20 rounded-card border border-border bg-white p-5">
            <h2 className="mb-4 font-display text-base text-text">Filters</h2>
            {filters}
          </div>
        </aside>
        {/* Current results stay visible (slightly faded) while new ones load. */}
        <div className={`min-w-0 flex-1 transition-opacity duration-200 ${isPending ? "opacity-60" : ""}`}>{children}</div>
      </div>
    </div>
  );
}
