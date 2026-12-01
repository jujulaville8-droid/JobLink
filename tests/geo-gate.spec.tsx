// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { GEO_GATED_COUNTRIES, geoGateStatus, geoGatePaymentUrl, signupCountry } from '@/lib/geo-gate'

describe('geographic application gate', () => {
  it.each(GEO_GATED_COUNTRIES)('gates new seekers from %s', signup_country => {
    expect(geoGateStatus({ signup_country })).toBe('required')
  })
  it('preserves non-gated and grandfathered accounts', () => {
    for (const signup_country of ['AG', 'US', null]) expect(geoGateStatus({ signup_country })).toBe('unrestricted')
  })
  it('unlocks paid seekers', () => {
    expect(geoGateStatus({ signup_country: 'PK', geo_gate_paid_at: '2026-12-01' })).toBe('paid')
  })
  it('uses only approved, in-date work eligibility', () => {
    const seeker = { signup_country: 'PK', seeker_verifications: [{ status: 'approved', verified_until: '2099-01-01' }] }
    expect(geoGateStatus(seeker)).toBe('verified')
    seeker.seeker_verifications[0].status = 'submitted'
    expect(geoGateStatus(seeker)).toBe('required')
    seeker.seeker_verifications[0] = { status: 'approved', verified_until: '2000-01-01' }
    expect(geoGateStatus(seeker)).toBe('required')
  })
  it('normalizes the server header and defaults to no country', () => {
    expect(signupCountry(new Headers({ 'x-vercel-ip-country': 'pk' }))).toBe('PK')
    expect(signupCountry(new Headers())).toBeNull()
    expect(signupCountry(new Headers({ 'x-vercel-ip-country': 'unknown' }))).toBeNull()
  })
  it('hides payment when no payment link URL is configured', () => expect(geoGatePaymentUrl('user', '')).toBeNull())
  it('keeps the SQL country backstop aligned with config', () => {
    const sql = readFileSync('supabase/migrations/20261201000000_geo_gate_applications.sql', 'utf8')
    expect(sql).toContain(`ARRAY[${GEO_GATED_COUNTRIES.map(c => `'${c}'`).join(',')}]`)
  })
})
