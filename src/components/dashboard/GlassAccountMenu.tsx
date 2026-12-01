'use client'

import { useProgressRouter } from "@/lib/progress-router";
import { useEffect, useRef, useState } from 'react'

import { ArrowRightLeft, Building, ChevronDown, Home, LayoutGrid, LogOut, Search, Settings, Shield, User } from 'lucide-react'
import { useAuth } from '@/components/AuthProvider'

const ROLE_LABEL: Record<string, string> = { employer: 'Employer', seeker: 'Job seeker', admin: 'Admin' }

/**
 * The account menu for the glass dashboard's top bar: the same choices as the
 * site header's avatar menu (switch between job seeker, employer and admin,
 * profile, settings, sign out), plus the way back to the main site.
 */
/**
 * `role` and `isAdmin` come from the server session, so the menu is right on
 * first paint instead of showing "Job seeker" until the browser session loads.
 */
export default function GlassAccountMenu({ jobsHref = "/jobs", role: serverRole, isAdmin = false }: { jobsHref?: string; role?: string; isAdmin?: boolean }) {
  const { user, userRole, isAdminUser, avatarUrl, logout, setUserRole } = useAuth()
  const router = useProgressRouter()
  const [open, setOpen] = useState(false)
  const [switchError, setSwitchError] = useState(false)
  const [switching, setSwitching] = useState<string | null>(null)
  const [failedAvatar, setFailedAvatar] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false) }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', escape) }
  }, [open])

  const role = userRole ?? serverRole ?? 'seeker'
  const initial = user?.email?.charAt(0).toUpperCase() ?? 'U'
  const name = user?.email?.split('@')[0] ?? 'Account'

  async function switchTo(target: string) {
    if (switching) return
    setSwitchError(false)
    setSwitching(target)
    try {
      const res = await fetch('/api/switch-role', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: target }) })
      if (res.ok) {
        setUserRole(target)
        setOpen(false)
        router.push('/dashboard')
        router.refresh()
      } else {
        setSwitchError(true)
      }
    } catch {
      setSwitchError(true)
    } finally {
      setSwitching(null)
    }
  }

  const go = (href: string) => { setOpen(false); router.push(href) }
  const switches = (['seeker', 'employer', ...(isAdminUser || isAdmin ? ['admin'] : [])] as string[]).filter((target) => target !== role)

  return (
    <div className="gw-account-menu" ref={box}>
      <button type="button" className="gw-account-trigger" aria-label={`Account menu for ${name}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        {avatarUrl && !failedAvatar
          ? <img src={avatarUrl} alt="" onError={() => setFailedAvatar(true)} />
          : <span className="gw-account-initial">{initial}</span>}
        <span className="gw-account-text">
          <strong>{name}</strong>
          <small>{ROLE_LABEL[role] ?? role}</small>
        </span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div className="gw-account-popover" role="menu">
          <p className="gw-account-heading">Signed in as {user?.email}</p>
          <button role="menuitem" type="button" onClick={() => go('/dashboard')}><LayoutGrid size={16} aria-hidden="true" />Dashboard</button>
          {role === 'employer' && <button role="menuitem" type="button" onClick={() => go('/company-profile')}><Building size={16} aria-hidden="true" />Company profile</button>}
          {role === 'seeker' && <button role="menuitem" type="button" onClick={() => go('/profile')}><User size={16} aria-hidden="true" />My profile</button>}
          <button role="menuitem" type="button" onClick={() => go('/settings')}><Settings size={16} aria-hidden="true" />Settings</button>
          <div className="gw-account-divider" />
          <p className="gw-account-heading">Switch account</p>
          {switchError && <p role="alert" className="px-3 py-2 text-sm text-red-700">Could not switch accounts. Try again.</p>}
          {switches.map((target) => (
            <button role="menuitem" type="button" key={target} disabled={!!switching} onClick={() => switchTo(target)}>
              {target === 'admin' ? <Shield size={16} aria-hidden="true" /> : <ArrowRightLeft size={16} aria-hidden="true" />}
              {switching === target ? 'Switching…' : `Switch to ${ROLE_LABEL[target]}`}
            </button>
          ))}
          <div className="gw-account-divider" />
          <button role="menuitem" type="button" onClick={() => go(jobsHref)}><Search size={16} aria-hidden="true" />Find jobs</button>
          <button role="menuitem" type="button" onClick={() => go('/')}><Home size={16} aria-hidden="true" />JobLink home</button>
          <button role="menuitem" type="button" className="gw-account-signout" onClick={() => logout()}><LogOut size={16} aria-hidden="true" />Sign out</button>
        </div>
      )}
    </div>
  )
}
