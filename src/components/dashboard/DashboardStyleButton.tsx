'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'

/** Switches this browser between the glass and the classic dashboard, then reloads the current page in that style. */
export default function DashboardStyleButton({ style, className, children }: { style: 'glass' | 'classic'; className?: string; children: React.ReactNode }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  return (
    <button
      type="button"
      className={className}
      disabled={pending}
      onClick={() => {
        document.cookie = `jl_dashboard=${style}; path=/; max-age=31536000; samesite=lax`
        start(() => router.refresh())
      }}
    >
      {pending ? 'Switching…' : children}
    </button>
  )
}
