import 'server-only'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'

// The layout and its page can share one validated session within a request.
export const getDashboardSession = cache(async () => {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (!user) {
    if (error?.name === "AuthRetryableFetchError" || (error?.status ?? 0) >= 500) throw new Error('Unable to load dashboard session')
    return null
  }

  const { data, error: accountError } = await supabase.from('users')
    .select('role, email_verified, is_admin')
    .eq('id', user.id)
    .maybeSingle()
  if (accountError) throw new Error('Unable to load dashboard account')

  return {
    supabase,
    user,
    role: (data?.role as string) ?? (user.user_metadata?.role as string) ?? 'seeker',
    isAdmin: data?.is_admin === true,
    verified: !!user.email_confirmed_at && data?.email_verified === true,
  }
})
