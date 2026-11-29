'use client'

import { useEffect } from 'react'

/** The cookie that tells the dashboard loading screen which style is coming. */
export const DASHBOARD_MODE_COOKIE = 'jl_dashboard'

/** Remembers which dashboard style this browser was last shown, so the next load matches it. */
export default function DashboardModeCookie({ mode }: { mode: 'glass' | 'classic' }) {
  useEffect(() => {
    document.cookie = `${DASHBOARD_MODE_COOKIE}=${mode}; path=/; max-age=31536000; samesite=lax`
  }, [mode])
  return null
}
