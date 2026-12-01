// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
const state = vi.hoisted(() => ({ profile: {} as Record<string, unknown>, tables: [] as string[] }))
vi.mock('@/lib/api-auth', () => ({ requireVerifiedUser: async () => ({ user: { id: 'seeker' }, supabase: {
  from: (table: string) => {
    state.tables.push(table)
    const query = { select: () => query, eq: () => query, single: async () => ({ data: table === 'users' ? { role: 'seeker' } : table === 'seeker_profiles' ? state.profile : null, error: null }) }
    return query
  },
} }) }))
vi.mock('@/lib/rate-limit', () => ({ enforceRateLimit: async () => null, RateLimits: { apply: {} } }))
vi.mock('@/lib/email', () => ({ sendEmail: vi.fn(), BASE_URL: '' }))
vi.mock('@/lib/applicant-notifications', () => ({ applicantCvPath: vi.fn(), notifyNewApplicant: vi.fn() }))
vi.mock('@/lib/employer-screening/application', () => ({ applicationDependencies: vi.fn(), screeningApplicationEnabled: () => false, ScreeningSubmissionError: class extends Error {}, submitScreeningApplication: vi.fn() }))
vi.mock('@/lib/verification/server', () => ({ verificationEnabled: () => true }))
vi.mock('@/lib/verification/sharing', () => ({ recordShare: vi.fn() }))
import { POST } from '@/app/api/jobs/apply/route'
import { geoGatePaymentUrl } from '@/lib/geo-gate'
const request = () => new NextRequest('https://joblinkantigua.com/api/jobs/apply', { method: 'POST', body: JSON.stringify({ job_id: 'job' }) })
beforeEach(() => { state.profile = { id: 'profile', signup_country: 'PK' }; state.tables = [] })
it('rejects before any application or screening side effects', async () => {
  const response = await POST(request())
  expect(response.status).toBe(403)
  expect(await response.json()).toMatchObject({ code: 'GEO_GATE_PAYMENT_REQUIRED', payment_url: geoGatePaymentUrl('seeker'), verification_url: '/verification' })
  expect(state.tables).toEqual(['users', 'seeker_profiles'])
})
it.each([
  { signup_country: null }, { signup_country: 'AG' }, { signup_country: 'PK', geo_gate_paid_at: '2026-12-01' },
  { signup_country: 'PK', seeker_verifications: [{ status: 'approved', verified_until: '2099-01-01' }] },
])('lets unaffected seekers reach normal job validation', async profile => {
  state.profile = { id: 'profile', ...profile }
  const response = await POST(request())
  expect(response.status).toBe(404)
  expect(state.tables).toContain('job_listings')
})
