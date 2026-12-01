import { NextRequest } from 'next/server'

type FetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>

/**
 * Since the geo gate, the signup page posts to /api/auth/signup and the server
 * calls Supabase signUp. Browser-side tests send that request through the real
 * route handler, so their signUp mock (behind '@/lib/supabase/server') still sees
 * exactly what Supabase would. Any other request goes to `fallback`.
 *
 * Each test file must mock '@/lib/supabase/server' (auth.signUp) and
 * '@/lib/supabase/admin' (rpc) for the route.
 */
export function signupApiFetch(fallback?: FetchFn): FetchFn {
  return async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, window.location.origin)
    if (url.pathname === '/api/auth/signup') {
      const { POST } = await import('@/app/api/auth/signup/route')
      return POST(new NextRequest(url, { method: init?.method ?? 'POST', headers: init?.headers, body: init?.body as BodyInit }))
    }
    if (fallback) return fallback(input, init)
    throw new Error(`Unexpected fetch in test: ${url.pathname}`)
  }
}
