import 'server-only'
import type Stripe from 'stripe'
import type { SupabaseClient } from '@supabase/supabase-js'
import { GEO_GATE_PAYMENT_LINK_ID, GEO_GATE_FEE_USD, GEO_GATE_FEE_CURRENCY, GEO_GATED_COUNTRIES } from '@/lib/geo-gate'

const objectId = (value: string | { id: string } | null) => typeof value === 'string' ? value : value?.id
const reject = (): never => { throw new Error('Unverified geo gate payment') }

/** Only called from the signature-verified webhook, never a return URL. */
export async function handleGeoGateStripeEvent(stripe: Pick<Stripe, 'checkout'>, db: SupabaseClient, event: Stripe.Event) {
  const checkoutEvents = ['checkout.session.completed', 'checkout.session.async_payment_succeeded']
  if (!checkoutEvents.includes(event.type)) return false
  const eventSession = event.data.object as Stripe.Checkout.Session
  if (!GEO_GATE_PAYMENT_LINK_ID || objectId(eventSession.payment_link) !== GEO_GATE_PAYMENT_LINK_ID) return false
  // A completed delayed-payment session is not proof of payment yet.
  if (eventSession.payment_status === 'unpaid') return true
  const session = await stripe.checkout.sessions.retrieve(eventSession.id, { expand: ['payment_intent.latest_charge'] })
  const amount = GEO_GATE_FEE_USD * 100
  const currency = GEO_GATE_FEE_CURRENCY
  const reference = session.client_reference_id
  const intent = session.payment_intent
  if (!/^cs_live_[A-Za-z0-9]+$/.test(session.id) || eventSession.payment_status !== 'paid' || session.id !== eventSession.id || !session.livemode || !event.livemode || session.mode !== 'payment'
    || objectId(session.payment_link) !== GEO_GATE_PAYMENT_LINK_ID || session.status !== 'complete' || session.payment_status !== 'paid'
    || session.amount_total !== amount || session.amount_subtotal !== amount || session.currency !== currency
    || !session.total_details || session.total_details.amount_discount !== 0 || session.total_details.amount_tax !== 0 || session.total_details.amount_shipping !== 0
    || !reference || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(reference)
    || eventSession.client_reference_id !== reference || eventSession.amount_total !== amount || eventSession.currency !== currency
    || !intent || typeof intent === 'string' || intent.status !== 'succeeded' || intent.currency !== currency || intent.amount_received !== amount) return reject()
  const charge = intent.latest_charge
  if (!charge || typeof charge === 'string' || !charge.paid || !charge.captured || charge.status !== 'succeeded'
    || charge.currency !== currency || charge.amount_captured !== amount || charge.disputed || charge.refunded || charge.amount_refunded > 0) return reject()
  if (!Number.isSafeInteger(event.created) || event.created <= 0 || event.created * 1000 > Date.now() + 300000) return reject()
  const account = await db.from('users').select('role').eq('id', reference).maybeSingle()
  if (account.error) throw new Error('Geo gate payment storage unavailable')
  if (account.data?.role !== 'seeker') return reject()
  const profile = await db.from('seeker_profiles').select('id, signup_country, geo_gate_payment_session_id').eq('user_id', reference).maybeSingle()
  if (profile.error) throw new Error('Geo gate payment storage unavailable')
  const seeker = profile.data
  if (!seeker || !GEO_GATED_COUNTRIES.some(country => country === seeker.signup_country)) return reject()
  // Conditional write and a unique session reference make webhook retries safe.
  if (seeker.geo_gate_payment_session_id) return true
  const saved = await db.from('seeker_profiles').update({ geo_gate_paid_at: new Date(event.created * 1000).toISOString(), geo_gate_payment_session_id: session.id })
    .eq('id', seeker.id).is('geo_gate_payment_session_id', null)
  if (saved.error) throw new Error('Geo gate payment storage unavailable')
  return true
}
