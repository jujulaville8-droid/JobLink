import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { signupCountry } from '@/lib/geo-gate'

/** The DB only records the first capture for accounts created after the migration. */
export async function captureSignupCountry(db: SupabaseClient, userId: string, headers: Headers) {
  const { error } = await db.rpc('capture_geo_signup_country', { p_user_id: userId, p_country: signupCountry(headers) })
  if (error) throw new Error('Could not record signup country')
}
