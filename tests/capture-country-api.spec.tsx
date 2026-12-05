// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({ user: null as null | { id: string }, rpc: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: mocks.user } }) } }) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ rpc: mocks.rpc }) }))
import { POST } from '@/app/api/auth/capture-country/route'

const request = (headers: Record<string, string> = {}, body = {}) =>
  new NextRequest('https://joblinkantigua.com/api/auth/capture-country', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })

beforeEach(() => { mocks.user = { id: 'app-user' }; mocks.rpc.mockReset().mockResolvedValue({ error: null }) })

it('records an app sign-up country from the server header only, never the body', async () => {
  const response = await POST(request({ 'x-vercel-ip-country': 'PK' }, { country: 'US' }))
  expect(response.status).toBe(200)
  expect(mocks.rpc).toHaveBeenCalledWith('capture_geo_signup_country', { p_user_id: 'app-user', p_country: 'PK' })
})

it('requires a signed-in user', async () => {
  mocks.user = null
  expect((await POST(request({ 'x-vercel-ip-country': 'PK' }))).status).toBe(401)
  expect(mocks.rpc).not.toHaveBeenCalled()
})

it('reports a failed capture instead of claiming success', async () => {
  mocks.rpc.mockResolvedValue({ error: { message: 'down' } })
  expect((await POST(request({ 'x-vercel-ip-country': 'IN' }))).status).toBe(503)
})
