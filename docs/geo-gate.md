# Geographic application activation

Apply `supabase/migrations/20261201000000_geo_gate_applications.sql` before deploying the application changes. Existing users are not added to the private capture table and remain grandfathered, including those who create a seeker profile later.

Configuration lives in `src/lib/geo-gate.ts`. The owner must supply the dedicated live `GEO_GATE_PAYMENT_LINK_URL` and `GEO_GATE_PAYMENT_LINK_ID`. Until then, payment is hidden and the gate still offers work eligibility verification. Create a USD 15 one-time Payment Link with no discounts, tax or shipping adjustments. Use the Stripe account configured by `STRIPE_SECRET_KEY` and deliver `checkout.session.completed` (and `checkout.session.async_payment_succeeded` for delayed payments) to the existing `/api/webhooks/stripe` endpoint with its `STRIPE_WEBHOOK_SECRET`. There is no Checkout Sessions creation endpoint or success-redirect unlock.

The signed webhook retrieves the session and verifies the live mode, pinned link, USD 1500-cent totals, paid/complete status, successful payment intent and captured, non-refunded, undisputed charge. The client reference must identify a gated seeker profile. The receipt is recorded with the event time and unique session ID; retries preserve the original receipt.

Email signup captures `x-vercel-ip-country` server side; the Google OAuth callback captures it for new accounts. Missing or invalid headers capture null. The private capture is immutable after the first capture and supplies the country even when the seeker profile is created later. Capture failures return an error from signup rather than reporting success. Neither user metadata nor profile writes can supply country or payment fields.

Both application paths use `/api/jobs/apply`. A database insert trigger also protects direct inserts and service-role screening RPCs. Gate status is derived from country, payment and the existing approved, unexpired `seeker_verifications` record. Verification validity follows the Antigua date and does not depend on whether document sharing is selected. The admin users page displays that derived status.

When `VERIFICATION_ENABLED=true`, the notice links to `/verification`. Otherwise it offers a support email to request Antigua work eligibility verification, so the disabled verification feature does not lead to a 404. No new verification system is introduced. Existing upload availability and review settings still apply.

SQL necessarily contains the country predicate for independent enforcement. The parity test in `tests/geo-gate.spec.tsx` checks it against the central config; country changes require a matching migration.
