import { badgeIsValid } from '@/lib/verification/shared'

export const GEO_GATED_COUNTRIES = ['PK', 'PH', 'IN', 'BD', 'NP', 'LK'] as const
export const GEO_GATE_FEE_USD = 15
export const GEO_GATE_FEE_CURRENCY = 'usd'
// TODO: The owner supplies the live values from the dedicated Stripe Payment Link.
export const GEO_GATE_PAYMENT_LINK_URL = ''
export const GEO_GATE_PAYMENT_LINK_ID = ''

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
