import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { captureSignupCountry } from '@/lib/geo-gate-server'
import { getSafeReturnTo } from '@/lib/return-to'
import { claimReturnTo } from '@/lib/claim-links'

const input = z.object({ email: z.string().trim().email(), password: z.string().min(8).max(1024), role: z.enum(['seeker', 'employer']), returnTo: z.string().nullable().optional() })
export async function POST(request: NextRequest) {
  try {
    const parsed = input.safeParse(await request.json())
    if (!parsed.success) return NextResponse.json({ error: { message: 'Invalid signup details.' } }, { status: 400 })
    const { email, password, role } = parsed.data
    const returnTo = getSafeReturnTo(parsed.data.returnTo ?? null)
    const query = returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ''
    const supabase = await createClient()
    const { data, error } = await supabase.auth.signUp({ email, password, options: {
      data: { role, ...(claimReturnTo(returnTo) ? { claim_return_to: returnTo } : {}),
        ...(returnTo && returnTo !== '/members' && !claimReturnTo(returnTo) ? { onboarding_return_to: returnTo } : {}) },
      emailRedirectTo: `${request.nextUrl.origin}/auth/verify-confirm?type=signup${query}`,
    } })
    if (error) return NextResponse.json({ error: { message: error.message } }, { status: 400 })
    if (data.user && data.user.identities?.length !== 0) await captureSignupCountry(createAdminClient(), data.user.id, request.headers)
    return NextResponse.json({ data: { user: data.user ? { identities: data.user.identities?.map(() => ({})) } : null }, error: null })
  } catch {
    return NextResponse.json({ error: { message: 'Signup could not be completed. Please try again.' } }, { status: 503 })
  }
}
