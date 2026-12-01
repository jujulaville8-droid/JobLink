import { badgeIsValid } from '@/lib/verification/shared'

export const GEO_GATED_COUNTRIES = ['PK', 'PH', 'IN', 'BD', 'NP', 'LK'] as const
export const GEO_GATE_FEE_USD = 15
export const GEO_GATE_FEE_CURRENCY = 'usd'
// Live Stripe Payment Link for the geo gate fee (Joblink account, created 2026-12-01).
export const GEO_GATE_PAYMENT_LINK_URL = 'https://buy.stripe.com/9B6cN4gUYecX01QgKqcV203'
export const GEO_GATE_PAYMENT_LINK_ID = 'plink_1UhtzOCucQcu2n8CBAgzJNg1'

export type GeoGateSeeker = {
  signup_country?: string | null
  geo_gate_paid_at?: string | null
  seeker_verifications?: { status: string; verified_until: string | null }[] | null
}
export function signupCountry(headers: Headers): string | null {
  const country = headers.get('x-vercel-ip-country')?.toUpperCase()
  return country && /^[A-Z]{2}$/.test(country) ? country : null
}
export function isWorkEligibilityVerified(seeker: GeoGateSeeker): boolean {
  return seeker.seeker_verifications?.some(row => badgeIsValid(row)) ?? false
}
export function geoGateStatus(seeker: GeoGateSeeker): 'unrestricted' | 'paid' | 'verified' | 'required' {
  if (!GEO_GATED_COUNTRIES.some(country => country === seeker.signup_country)) return 'unrestricted'
  if (seeker.geo_gate_paid_at) return 'paid'
  if (isWorkEligibilityVerified(seeker)) return 'verified'
  return 'required'
}
export function geoGatePaymentUrl(userId: string, paymentLinkUrl: string = GEO_GATE_PAYMENT_LINK_URL): string | null {
  if (!paymentLinkUrl) return null
  const url = new URL(paymentLinkUrl)
  url.searchParams.set('client_reference_id', userId)
  return url.toString()
}
export const GEO_GATE_MESSAGE = `To submit applications, pay a one time US$${GEO_GATE_FEE_USD} activation fee or verify your eligibility to work in Antigua. You can still browse and save jobs.`
