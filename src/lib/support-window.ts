// Kept apart from the zod schema so the support button on every page can read it
// without loading zod.
// Stay inside Resend's 24-hour deduplication window, including uncertain retries.
export const SUPPORT_RETRY_WINDOW_MS = 23 * 3600000
