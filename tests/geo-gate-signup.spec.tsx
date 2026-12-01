// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
const mocks = vi.hoisted(() => ({ signup: vi.fn(), rpc: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { signUp: mocks.signup } }) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ rpc: mocks.rpc }) }))
import { POST } from '@/app/api/auth/signup/route'
beforeEach(() => {
  mocks.signup.mockReset().mockResolvedValue({ data: { user: { id: 'new-user', identities: [{}] } }, error: null })
  mocks.rpc.mockReset().mockResolvedValue({ error: null })
})
it.each(['PK', null])('captures only the server country header (%s), never a body country', async country => {
  const headers: Record<string,string> = { 'content-type': 'application/json' }
  if (country) headers['x-vercel-ip-country'] = country
  const response = await POST(new NextRequest('https://joblinkantigua.com/api/auth/signup', { method: 'POST', headers,
    body: JSON.stringify({ email: 'seeker@example.test', password: 'example-password', role: 'seeker', signup_country: 'US' }),
  }))
  expect(response.status).toBe(200)
  expect(mocks.rpc).toHaveBeenCalledWith('capture_geo_signup_country', { p_user_id: 'new-user', p_country: country })
  expect(mocks.signup.mock.calls[0][0].options.data).not.toHaveProperty('signup_country')
})
it('does not recapture country for a duplicate-email signup', async () => {
  mocks.signup.mockResolvedValue({ data: { user: { id: 'existing-user', identities: [] } }, error: null })
  await POST(new NextRequest('https://joblinkantigua.com/api/auth/signup', { method: 'POST', body: JSON.stringify({ email: 'seeker@example.test', password: 'example-password', role: 'seeker' }) }))
  expect(mocks.rpc).not.toHaveBeenCalled()
})
