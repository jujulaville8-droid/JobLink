import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const mocks = vi.hoisted(() => ({ openAccess: false, pro: false, requireRole: vi.fn() }))
vi.mock('@/lib/employer-billing/config', () => ({
  get CANDIDATE_RESUME_OPEN_ACCESS() { return mocks.openAccess },
  employerBillingEnabled: () => false,
}))
vi.mock('@/lib/auth', () => ({ requireRole: mocks.requireRole }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: vi.fn() }))
vi.mock('@/lib/employer-billing/entitlement', () => ({
  companyEntitlement: async () => ({ pro: mocks.pro }), directoryAccess: async () => true,
}))
vi.mock('@/lib/verification/sharing', () => ({ badgesFor: async () => new Map() }))
vi.mock('@/components/InviteToApplyButton', () => ({ default: () => <button>Invite candidate</button> }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: (table: string) => {
      const data = table === 'seeker_profiles'
        ? { id: 'candidate', user_id: 'candidate-user', first_name: 'Jane', last_name: 'Smith', cv_url: 'resume.pdf', visibility: 'actively_looking' }
        : { id: table }
      const query = {
        select: () => query, eq: () => query,
        single: async () => ({ data }), maybeSingle: async () => ({ data }),
      }
      return query
    },
  }),
}))
import CandidatePage from '@/app/(dashboard)/candidates/[id]/page'

beforeEach(() => { mocks.requireRole.mockResolvedValue({ id: 'employer' }) })
afterEach(cleanup)

it.each([
  [false, false], [false, true], [true, false], [true, true],
])('renders resume access with open=%s and Pro=%s', async (openAccess, pro) => {
  mocks.openAccess = openAccess
  mocks.pro = pro
  const { container } = render(await CandidatePage({ params: Promise.resolve({ id: 'candidate' }) }))
  expect(mocks.requireRole).toHaveBeenCalledWith('employer')
  const allowed = openAccess || pro
  expect(container.querySelectorAll('a[href^="/api/cv-download"]').length).toBe(allowed ? 2 : 0)
  expect(container.querySelectorAll('a[href^="/api/cv/export"]').length).toBe(allowed ? 1 : 0)
  expect(screen.queryByText('Resume unavailable') !== null).toBe(!allowed)
  expect(container.querySelector('.select-none') !== null).toBe(!allowed)
  const resume = screen.getByText('JobLink Built Resume').closest('.flex.flex-wrap')!
  expect(resume.getAttribute('aria-hidden')).toBe(allowed ? null : 'true')
  expect((resume as HTMLElement).style.filter).toBe(allowed ? '' : 'blur(5px)')
  expect((resume as HTMLElement).style.pointerEvents).toBe(allowed ? '' : 'none')
  expect(screen.queryByText('Invite candidate') !== null).toBe(pro)
})
