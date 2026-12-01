// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest'
import type Stripe from 'stripe'
import type { SupabaseClient } from '@supabase/supabase-js'
vi.mock('@/lib/geo-gate', async original => ({ ...await original<typeof import('@/lib/geo-gate')>(), GEO_GATE_PAYMENT_LINK_ID: 'plink_geo', GEO_GATE_PAYMENT_LINK_URL: 'https://buy.stripe.com/geo' }))
import { handleGeoGateStripeEvent } from '@/lib/geo-gate-payment'
import { geoGatePaymentUrl } from '@/lib/geo-gate'
const reference = '11111111-1111-4111-8111-111111111111'
let session: Record<string, unknown>
let account: Record<string, unknown>
let profile: Record<string, unknown>
let writes: unknown[]
let failure: boolean
const stripe = { checkout: { sessions: { retrieve: vi.fn(async () => session) } } } as unknown as Pick<Stripe, 'checkout'>
const db = { from: (table: string) => {
  const query = {
    select: () => query, eq: () => query,
    maybeSingle: async () => ({ data: table === 'users' ? account : profile, error: null }),
    update: (value: unknown) => { writes.push(value); return query },
    is: async () => ({ error: failure ? { message: 'failed' } : null }),
  }
  return query
} } as unknown as SupabaseClient
const event = () => ({ type: 'checkout.session.completed', created: 1700000000, livemode: true, data: { object: { ...session } } }) as unknown as Stripe.Event
beforeEach(() => {
  writes = []; failure = false
  account = { role: 'seeker' }
  profile = { id: 'profile', signup_country: 'PK', geo_gate_payment_session_id: null }
  session = { id: 'cs_live_geo', payment_link: 'plink_geo', mode: 'payment', livemode: true, status: 'complete', payment_status: 'paid',
    client_reference_id: reference, amount_total: 1500, amount_subtotal: 1500, currency: 'usd',
    total_details: { amount_discount: 0, amount_tax: 0, amount_shipping: 0 },
    payment_intent: { status: 'succeeded', currency: 'usd', amount_received: 1500, latest_charge: {
      paid: true, captured: true, status: 'succeeded', currency: 'usd', amount_captured: 1500, disputed: false, refunded: false, amount_refunded: 0,
    } },
  }
})
it('records only a verified paid receipt and preserves its original timestamp on retry', async () => {
  expect(await handleGeoGateStripeEvent(stripe, db, event())).toBe(true)
  expect(writes).toEqual([{ geo_gate_paid_at: '2023-11-14T22:13:20.000Z', geo_gate_payment_session_id: 'cs_live_geo' }])
  profile.geo_gate_payment_session_id = session.id
  await handleGeoGateStripeEvent(stripe, db, event())
  expect(writes).toHaveLength(1)
})
it.each([
  ['payment_link', 'plink_other'], ['amount_total', 1400], ['amount_subtotal', 1400], ['currency', 'xcd'],
  ['client_reference_id', 'not-a-user'], ['livemode', false], ['status', 'open'], ['payment_status', 'no_payment_required'], ['mode', 'subscription'],
])('rejects retrieved session mismatch: %s', async (field, value) => {
  const signed = event()
  session[field] = value
  await expect(handleGeoGateStripeEvent(stripe, db, signed)).rejects.toThrow()
  expect(writes).toHaveLength(0)
})
it('ignores unrelated links and unpaid completion events', async () => {
  session.payment_link = 'plink_other'
  expect(await handleGeoGateStripeEvent(stripe, db, event())).toBe(false)
  session.payment_link = 'plink_geo'; session.payment_status = 'unpaid'
  expect(await handleGeoGateStripeEvent(stripe, db, event())).toBe(true)
  expect(writes).toHaveLength(0)
})
it('requires a gated seeker account', async () => {
  account.role = 'employer'
  await expect(handleGeoGateStripeEvent(stripe, db, event())).rejects.toThrow()
  account.role = 'seeker'; profile.signup_country = null
  await expect(handleGeoGateStripeEvent(stripe, db, event())).rejects.toThrow()
  expect(writes).toHaveLength(0)
})
it('rejects refunded or disputed charges', async () => {
  const intent = session.payment_intent as { latest_charge: { refunded: boolean; disputed: boolean } }
  intent.latest_charge.refunded = true
  await expect(handleGeoGateStripeEvent(stripe, db, event())).rejects.toThrow()
  intent.latest_charge.refunded = false; intent.latest_charge.disputed = true
  await expect(handleGeoGateStripeEvent(stripe, db, event())).rejects.toThrow()
})
it('propagates storage failures for webhook retry', async () => {
  failure = true
  await expect(handleGeoGateStripeEvent(stripe, db, event())).rejects.toThrow('storage unavailable')
})
it('adds the user identity to the configured Payment Link', () => {
  expect(new URL(geoGatePaymentUrl(reference, 'https://buy.stripe.com/geo')!).searchParams.get('client_reference_id')).toBe(reference)
})
