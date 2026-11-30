import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const auth = vi.hoisted(() => ({ user: null as null | Record<string, unknown> }))
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: { getUser: async () => ({ data: { user: auth.user } }) },
    from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { email_verified: true, is_banned: false, is_admin: false } }) }) }) }),
  }),
}))

import { updateSession } from '@/lib/supabase/middleware'

const visit = (path: string) => updateSession(new NextRequest(`https://joblinkantigua.com${path}`))

describe('the public jobs list for signed-in accounts', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon')
    auth.user = null
  })

  it('sends a signed-in, verified account to the dashboard jobs list, keeping the search', async () => {
    auth.user = { id: 'u1', email_confirmed_at: '2026-01-01T00:00:00Z' }
    const res = await visit('/jobs?q=chef&location=English+Harbour')
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('https://joblinkantigua.com/browse-jobs?q=chef&location=English+Harbour')
  })

  it('keeps the public page for signed-out visitors and crawlers', async () => {
    const res = await visit('/jobs?q=chef')
    expect(res.headers.get('location')).toBeNull()
  })

  it('keeps single job pages shareable and leaves unverified accounts alone', async () => {
    auth.user = { id: 'u1', email_confirmed_at: '2026-01-01T00:00:00Z' }
    expect((await visit('/jobs/123e4567-e89b-42d3-a456-426614174000')).headers.get('location')).toBeNull()
    auth.user = { id: 'u2', email_confirmed_at: null }
    expect((await visit('/jobs')).headers.get('location')).toBeNull()
  })
})
