import { resumeFilename, resumeContentDisposition } from '@/lib/resume-filename'
import { NextRequest, NextResponse } from 'next/server'
import { fetchFullCv } from '@/lib/cv-helpers'
import { renderToBuffer } from '@react-pdf/renderer'
import { createCvDocument, type ThemeId, THEME_LIST } from '@/lib/cv-pdf'
import { requireUser } from '@/lib/api-auth'

// Bulk work needs more than the default function timeout.
export const maxDuration = 300

export async function GET(request: NextRequest) {
  try {
    const auth = await requireUser()
    if ('error' in auth) return auth.error
    const { user } = auth

    const { searchParams } = new URL(request.url)
    const targetUserId = searchParams.get('userId') || user.id

    if (targetUserId !== user.id) {
      const { createAdminClient } = await import('@/lib/supabase/admin')
      const admin = createAdminClient()

      const { data: caller, error: callerError } = await admin
        .from('users')
        .select('role, is_admin')
        .eq('id', user.id)
        .single()

      if (callerError || !caller) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }

      // Only the server-managed flag grants admin access, never the account role.
      const isAdmin = caller.is_admin === true

      if (!isAdmin) {
        if (caller.role !== 'employer') {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }

        const { data: company, error: companyError } = await admin
          .from('companies')
          .select('id, is_pro, pro_expires_at')
          .eq('user_id', user.id)
          .maybeSingle()

        if (companyError || !company) {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }

        // Premium employers can export any candidate CV from browse-candidates.
        // Without open access, non-premium employers need an application relationship.
        // One server-side Pro check (paid month or manual grant). With employer
        // pricing on, Pro reaches only candidates who chose to be discoverable.
        const { companyEntitlement } = await import('@/lib/employer-billing/entitlement')
        const { CANDIDATE_RESUME_OPEN_ACCESS, employerBillingEnabled } = await import('@/lib/employer-billing/config')
        const discoverable = !employerBillingEnabled() || ['actively_looking', 'open'].includes(
          (await admin.from('seeker_profiles').select('visibility').eq('user_id', targetUserId).maybeSingle()).data?.visibility ?? '')
        const isProActive = discoverable && (await companyEntitlement(admin, company.id, company)).pro

        // Match the Browse Candidates completeness threshold.
        const { data: browseProfile, error: browseError } = CANDIDATE_RESUME_OPEN_ACCESS
          ? await admin.from('seeker_profiles').select('profile_complete_pct').eq('user_id', targetUserId).maybeSingle()
          : { data: null, error: null }
        const hasOpenAccess = CANDIDATE_RESUME_OPEN_ACCESS && !browseError && (browseProfile?.profile_complete_pct ?? 0) >= 30

        if (!isProActive && !hasOpenAccess) {
          const { data: hasRelationship, error: relationshipError } = await admin
            .from('applications')
            .select('id, seeker_profiles!inner(user_id), job_listings!inner(company_id)')
            .eq('seeker_profiles.user_id', targetUserId)
            .eq('job_listings.company_id', company.id)
            .limit(1)
            .maybeSingle()

          if (relationshipError || !hasRelationship) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
          }
        }
      }
    }

    const cv = await fetchFullCv(targetUserId, targetUserId !== user.id)
    if (!cv) return NextResponse.json({ error: 'No resume found' }, { status: 404 })

    const themeParam = searchParams.get('theme') || 'classic'
    const theme = THEME_LIST.some((t) => t.id === themeParam)
      ? (themeParam as ThemeId)
      : 'classic'

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const buffer = await renderToBuffer(createCvDocument(cv, theme) as any)
    const bytes = new Uint8Array(buffer)

    const fileName = resumeFilename(cv.contact.first_name, cv.contact.last_name)

    return new Response(bytes, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': resumeContentDisposition(fileName),
      },
    })
  } catch (err) {
    console.error('[cv-export] PDF generation failed:', err)
    return NextResponse.json({ error: 'Failed to generate PDF' }, { status: 500 })
  }
}
