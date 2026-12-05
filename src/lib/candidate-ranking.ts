/**
 * Ordering for Browse Candidates: most complete, most capable profiles first.
 *
 * Sort keys, in priority order:
 *   1. profile_complete_pct, descending.
 *   2. Capability score, descending (only breaks ties in completeness).
 *   3. updated_at, descending.
 *
 * Capability score weights (tune here; the score is never shown in the UI):
 *   - CV parsed (cv_parse_status === 'parsed')  WEIGHT_CV_PARSED
 *   - Has a CV (cv_url non-empty)               WEIGHT_HAS_CV
 *   - Per skill, up to MAX_SKILLS               WEIGHT_PER_SKILL
 *   - Per year of experience, up to MAX_YEARS   WEIGHT_PER_YEAR
 *   - Valid work-eligibility verified badge     WEIGHT_VERIFIED
 */
export const WEIGHT_CV_PARSED = 40;
export const WEIGHT_HAS_CV = 25;
export const WEIGHT_PER_SKILL = 2;
export const MAX_SKILLS = 10;
export const WEIGHT_PER_YEAR = 1;
export const MAX_YEARS = 10;
export const WEIGHT_VERIFIED = 5;

export interface RankableProfile {
  profile_complete_pct?: number | null;
  cv_parse_status?: string | null;
  cv_url?: string | null;
  skills?: string[] | null;
  experience_years?: number | null;
  updated_at?: string | null;
}

export function capabilityScore(profile: RankableProfile, verified: boolean): number {
  let score = 0;
  if (profile.cv_parse_status === "parsed") score += WEIGHT_CV_PARSED;
  if (typeof profile.cv_url === "string" && profile.cv_url.trim().length > 0) score += WEIGHT_HAS_CV;
  const skillCount = Array.isArray(profile.skills) ? profile.skills.length : 0;
  score += Math.min(skillCount, MAX_SKILLS) * WEIGHT_PER_SKILL;
  const years = typeof profile.experience_years === "number" && profile.experience_years > 0
    ? profile.experience_years
    : 0;
  score += Math.min(years, MAX_YEARS) * WEIGHT_PER_YEAR;
  if (verified) score += WEIGHT_VERIFIED;
  return score;
}

function timestamp(value: string | null | undefined): number {
  const ms = value ? Date.parse(value) : NaN;
  return Number.isNaN(ms) ? 0 : ms;
}

/**
 * Returns a new array ordered for display. Does not mutate the input.
 * `isVerified` reports whether a profile holds a valid verified badge.
 */
export function rankCandidates<T extends RankableProfile>(
  profiles: readonly T[],
  isVerified: (profile: T) => boolean = () => false,
): T[] {
  return profiles
    .map((profile) => ({
      profile,
      pct: profile.profile_complete_pct ?? 0,
      score: capabilityScore(profile, isVerified(profile)),
      updated: timestamp(profile.updated_at),
    }))
    .sort((a, b) => b.pct - a.pct || b.score - a.score || b.updated - a.updated)
    .map((entry) => entry.profile);
}
