import { cvExtension } from '@/lib/cv-upload'
import { resumeFilename } from '@/lib/resume-filename'
import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/api-auth'

export async function GET(request: NextRequest) {
  const profileId = request.nextUrl.searchParams.get('profileId')

  if (!profileId) {
    return NextResponse.json({ error: 'Missing profileId' }, { status: 400 })
  }

  const auth = await requireUser()
  if ('error' in auth) return auth.error
  const { user } = auth

  const { createAdminClient } = await import('@/lib/supabase/admin')
  const adminClient = createAdminClient()

  const { data: caller, error: callerError } = await adminClient
    .from('users')
    .select('role, is_admin')
    .eq('id', user.id)
    .single()

  if (callerError || !caller) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // Only the server-managed flag grants admin access, never the account role.
  const isAdmin = caller.is_admin === true
  if (!isAdmin && caller.role !== 'seeker' && caller.role !== 'employer') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { data: profile, error: profileError } = await adminClient
    .from('seeker_profiles')
    .select('id, user_id, cv_url, first_name, last_name, profile_complete_pct')
    .eq('id', profileId)
    .single()

  if (profileError || !profile?.cv_url) {
    return NextResponse.json({ error: 'CV not found' }, { status: 404 })
  }

  if (!isAdmin) {
    if (caller.role === 'seeker') {
      if (profile.user_id !== user.id) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }
    } else if (caller.role === 'employer') {
      const { data: company, error: companyError } = await adminClient
        .from('companies')
        .select('id, is_pro, pro_expires_at')
        .eq('user_id', user.id)
        .maybeSingle()

      if (companyError || !company) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }

      // Premium employers can browse/export candidate resumes.
      // Without open access, non-premium employers need an application relationship.
      // One server-side Pro check (paid month or manual grant). With employer
      // pricing on, Pro reaches only candidates who chose to be discoverable.
      const { companyEntitlement } = await import('@/lib/employer-billing/entitlement')
      const { CANDIDATE_RESUME_OPEN_ACCESS, employerBillingEnabled } = await import('@/lib/employer-billing/config')
      const discoverable = !employerBillingEnabled() || ['actively_looking', 'open'].includes(
        (await adminClient.from('seeker_profiles').select('visibility').eq('id', profile.id).maybeSingle()).data?.visibility ?? '')
      const isProActive = discoverable && (await companyEntitlement(adminClient, company.id, company)).pro

      // Match the Browse Candidates completeness threshold.
      const hasOpenAccess = CANDIDATE_RESUME_OPEN_ACCESS && profile.profile_complete_pct >= 30

      if (!isProActive && !hasOpenAccess) {
        const { data: hasRelationship, error: relationshipError } = await adminClient
          .from('applications')
          .select('id, job_listings!inner(company_id)')
          .eq('seeker_id', profile.id)
          .eq('job_listings.company_id', company.id)
          .limit(1)
          .maybeSingle()

        if (relationshipError || !hasRelationship) {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }
      }
    } else {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
  }

  const { data: signedUrlData, error: signError } = await adminClient.storage
    .from('cvs')
    .createSignedUrl(profile.cv_url, 3600, { download: resumeFilename(profile.first_name, profile.last_name, cvExtension(profile.cv_url) || 'pdf') })

  if (signError || !signedUrlData?.signedUrl) {
    return NextResponse.json(
      { error: 'Failed to generate download link' },
      { status: 500 }
    )
  }

  return NextResponse.redirect(signedUrlData.signedUrl)
}
