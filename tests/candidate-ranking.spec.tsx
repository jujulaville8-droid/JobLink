import { describe, expect, it } from 'vitest';
import { capabilityScore, rankCandidates, type RankableProfile } from '@/lib/candidate-ranking';

type P = RankableProfile & { id: string };

const base: Omit<P, 'id'> = {
  profile_complete_pct: 75,
  cv_parse_status: null,
  cv_url: null,
  skills: [],
  experience_years: 0,
  updated_at: '2026-01-01T00:00:00Z',
};

const p = (id: string, overrides: Partial<P> = {}): P => ({ ...base, id, ...overrides });
const ids = (list: P[]) => list.map((x) => x.id);

describe('candidate ranking', () => {
  it('orders by profile_complete_pct first, regardless of capability or recency', () => {
    const ranked = rankCandidates([
      p('low', { profile_complete_pct: 38, cv_parse_status: 'parsed', cv_url: 'cv.pdf', skills: Array(10).fill('x'), experience_years: 20, updated_at: '2026-12-01T00:00:00Z' }),
      p('high', { profile_complete_pct: 100 }),
      p('mid', { profile_complete_pct: 63 }),
    ], () => true);
    expect(ids(ranked)).toEqual(['high', 'mid', 'low']);
  });

  it('puts a parsed CV above an unparsed CV at equal pct', () => {
    const ranked = rankCandidates([
      p('unparsed', { cv_url: 'a.pdf', cv_parse_status: 'unreadable', updated_at: '2026-12-01T00:00:00Z' }),
      p('parsed', { cv_url: 'b.pdf', cv_parse_status: 'parsed' }),
    ]);
    expect(ids(ranked)).toEqual(['parsed', 'unparsed']);
  });

  it('puts having a CV above having none at equal pct', () => {
    const ranked = rankCandidates([p('none', { cv_url: '  ' }), p('cv', { cv_url: 'cv.pdf' })]);
    expect(ids(ranked)).toEqual(['cv', 'none']);
  });

  it('ranks more skills and more experience higher', () => {
    expect(ids(rankCandidates([p('one', { skills: ['a'] }), p('three', { skills: ['a', 'b', 'c'] })])))
      .toEqual(['three', 'one']);
    expect(ids(rankCandidates([p('junior', { experience_years: 1 }), p('senior', { experience_years: 6 })])))
      .toEqual(['senior', 'junior']);
  });

  it('caps skills and experience at 10', () => {
    expect(capabilityScore(p('a', { skills: Array(25).fill('x') }), false))
      .toBe(capabilityScore(p('b', { skills: Array(10).fill('x') }), false));
    expect(capabilityScore(p('a', { experience_years: 30 }), false))
      .toBe(capabilityScore(p('b', { experience_years: 10 }), false));
  });

  it('puts verified above unverified when everything else is equal', () => {
    const ranked = rankCandidates([p('plain'), p('verified')], (x) => x.id === 'verified');
    expect(ids(ranked)).toEqual(['verified', 'plain']);
  });

  it('falls back to most recently updated, with missing dates last', () => {
    const ranked = rankCandidates([
      p('old', { updated_at: '2025-06-01T00:00:00Z' }),
      p('missing', { updated_at: null }),
      p('new', { updated_at: '2026-11-30T00:00:00Z' }),
    ]);
    expect(ids(ranked)).toEqual(['new', 'old', 'missing']);
  });

  it('does not mutate the input', () => {
    const input = [p('a', { profile_complete_pct: 50 }), p('b', { profile_complete_pct: 100 })];
    rankCandidates(input);
    expect(ids(input)).toEqual(['a', 'b']);
  });
});
