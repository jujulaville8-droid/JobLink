import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { captureSignupCountry } from '@/lib/geo-gate-server'

/**
 * The mobile app signs people up and in with Supabase directly (Google, Apple),
 * so the website's signup route and OAuth callback never see those requests.
 * The app calls this once a session exists. The country still comes only from
 * the server-side x-vercel-ip-country header, never the request body, and the
 * database records only the first capture of a new account (existing accounts
 * are grandfathered), so repeat calls are harmless.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  try {
    await captureSignupCountry(createAdminClient(), user.id, request.headers)
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Could not record signup country.' }, { status: 503 })
  }
}
