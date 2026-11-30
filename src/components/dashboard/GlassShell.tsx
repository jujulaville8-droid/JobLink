'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import {
  AlertTriangle, BarChart3, Bookmark, Briefcase, Home, MessageCircle, Building2, CheckCircle2, FileText, Inbox, LayoutGrid, List, LogOut,
  Mail, Menu, PlusCircle, Search, Send, Settings, Shield, Star, User, Users, X, type LucideIcon,
} from 'lucide-react'
import '@/components/ui/glass-workspace.css'
import './glass-shell.css'
import { useNavigationFeedback } from '@/components/useNavigationFeedback'
import type { DashboardLink } from '@/lib/dashboard-nav'
import { isRouteActive } from '@/lib/navigation-state'
import applicationStyles from '@/components/admin-applications/AdminApplicationsShell.module.css'
import GlassAccountMenu from './GlassAccountMenu'
import { glassTheme } from './glass-theme'

const ICONS: Record<string, LucideIcon> = {
  grid: LayoutGrid, home: Home, briefcase: Briefcase, 'message-circle': MessageCircle, list: List, 'bar-chart': BarChart3, mail: Mail, settings: Settings, star: Star, user: User,
  'file-text': FileText, search: Search, bookmark: Bookmark, bell: Inbox, shield: Shield, users: Users,
  building: Building2, 'check-circle': CheckCircle2, 'alert-triangle': AlertTriangle, send: Send, 'plus-circle': PlusCircle,
}

export interface ShellSection { title: string; links: (DashboardLink & { badge?: ReactNode })[] }
/** The phone tab bar: up to five of the most used pages. */
export interface ShellTab { href: string; label: string; icon: string }

/** Pages with no sidebar link of their own, and the link they belong under. */
const PARENT_LINKS: [page: string, link: string][] = [
  ['/candidates', '/browse-candidates'],
  ['/post-job', '/my-listings'],
]

/** Which link is the page you are on: the longest matching href wins, so /admin never lights up on /admin/users. */
export function activeHref(pathname: string, sections: ShellSection[]): string | null {
  const links = sections.flatMap((section) => section.links)
  let best: string | null = null
  for (const link of links) {
    const match = link.href === '/admin' || link.href === '/dashboard' ? pathname === link.href : isRouteActive(pathname, link.href)
    if (match && (!best || link.href.length > best.length)) best = link.href
  }
  if (best) return best
  const parent = PARENT_LINKS.find(([page]) => isRouteActive(pathname, page))?.[1]
  return parent && links.some((link) => link.href === parent) ? parent : null
}

/**
 * The frame every employer and admin page sits in when the glass dashboard is
 * on: the soft teal and sand background, a glass top bar with the account
 * menu, a glass sidebar with every dashboard page, and a crossfade between
 * pages. Page content scrolls with the window as before, so sticky headers and
 * dialogs inside pages keep working.
 */
export default function GlassShell({ sections, workspace, tabs = [], action, jobsHref, role, isAdmin, children }: { sections: ShellSection[]; workspace: string; tabs?: ShellTab[]; action?: DashboardLink; jobsHref?: string; role?: string; isAdmin?: boolean; children: ReactNode }) {
  const ActionIcon = action ? ICONS[action.icon] ?? Search : null
  const pathname = usePathname()
  const { isPending, pendingHref, beginNavigation, prefetch } = useNavigationFeedback()
  const [menuOpen, setMenuOpen] = useState(false)
  const drawerRef = useRef<HTMLDialogElement>(null)
  const drawerId = useId()
  const current = activeHref(pathname, sections)
  const currentTab = activeHref(pathname, [{ title: 'tabs', links: tabs }])

  useEffect(() => { drawerRef.current?.close() }, [pathname])

  // Start loading a page as soon as the pointer rests on its link (or a finger
  // touches it), so it is usually ready by the time the click lands.
  const warm = (href: string) => { if (href !== pathname) prefetch(href) }
  const navigationProps = (href: string) => ({
    'aria-busy': isPending(href) || undefined,
    onClick: (event: React.MouseEvent<HTMLAnchorElement>) => beginNavigation(event, href),
    onMouseEnter: () => warm(href),
    onFocus: () => warm(href),
    onTouchStart: () => warm(href),
  })

  const nav = (drawer: boolean) => (
    <nav className={drawer ? 'gw-drawer gw-glass' : 'gw-sidebar gw-glass'} aria-label={drawer ? 'Menu' : 'Dashboard navigation'}>
      {drawer && (
        <button type="button" className="gw-icon-button gw-drawer-close" aria-label="Close menu" onClick={() => drawerRef.current?.close()}>
          <X size={18} aria-hidden="true" />
        </button>
      )}
      {sections.map((section, i) => (
        <div className={i ? 'gw-side-section' : 'gw-side-first'} key={section.title}>
          <p className="gw-sidebar-title">{section.title}</p>
          {section.links.map((link) => {
            const Icon = ICONS[link.icon] ?? LayoutGrid
            return (
              <Link
                key={`${section.title}-${link.href}`}
                href={link.href}
                className="gw-side-link"
                aria-current={link.href === current ? 'page' : undefined}
                {...navigationProps(link.href)}
                onNavigate={() => { if (drawer) drawerRef.current?.close() }}
              >
                <Icon size={17} strokeWidth={1.7} aria-hidden="true" />
                <span>{link.label}</span>
                {link.badge && (!drawer || menuOpen) && <span className="gw-side-badge-slot">{link.badge}</span>}
              </Link>
            )
          })}
        </div>
      ))}
      <form action="/auth/signout" method="POST" className="gw-side-signout">
        <button type="submit" className="gw-side-link">
          <LogOut size={17} strokeWidth={1.7} aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </form>
    </nav>
  )

  // The glass styles reset buttons and links, so they wrap only the chrome (top bar,
  // sidebar, menu). Page content sits outside them and keeps the site's own styles.
  const chrome = { ...glassTheme, '--gw-blur': '22px', '--gw-opacity': 0.55, '--gw-saturation': 1.15, '--gw-tint': '#ffffff', '--gw-edge': 0.7 } as React.CSSProperties

  // The resume builder is a full-screen editor of its own.
  if (pathname === '/profile/cv') return <div className="w-full min-w-0">{children}</div>

  return (
    <div className="gw-shell">
      <div className="gw-shell-wash" aria-hidden="true" />
      {/* A thin bar the moment a link is clicked, until the next page shows. */}
      <div className="gw-progress" data-active={pendingHref ? true : undefined} aria-hidden="true" />
      <div className="gw-root gw-chrome gw-chrome-top" data-theme="light" style={chrome}>
        <header className="gw-topbar gw-glass">
          <button type="button" className="gw-icon-button gw-menu-button" aria-label="Open menu" aria-expanded={menuOpen} aria-controls={drawerId} aria-haspopup="dialog" onClick={() => { drawerRef.current?.showModal(); setMenuOpen(true) }}>
            <Menu size={19} aria-hidden="true" />
          </button>
          <Link className="gw-brand" href={action?.href ?? "/"} aria-label={action ? `JobLink, ${action.label.toLowerCase()}` : undefined} {...navigationProps(action?.href ?? "/")}>
            <span className="gw-brand-icon gw-brand-logo"><Image src="/logo-icon.png" alt="" width={32} height={32} priority /></span>
            <strong>JobLink</strong>
            <span className="gw-brand-divider" />
            <span className="gw-personal">{workspace}</span>
          </Link>
          <div className="gw-toolbar">
            {action && ActionIcon && (
              <Link className="gw-primary-nav" href={action.href}
                aria-current={isRouteActive(pathname, action.href) ? 'page' : undefined}
                {...navigationProps(action.href)}>
                <ActionIcon size={16} aria-hidden="true" />
                <span>{action.label}</span>
              </Link>
            )}
            <GlassAccountMenu jobsHref={jobsHref ?? (action?.href === "/browse-jobs" ? action.href : undefined)} role={role} isAdmin={isAdmin} />
          </div>
        </header>
        <dialog ref={drawerRef} id={drawerId} aria-label="Dashboard menu" className="gw-menu-dialog"
          onClose={() => setMenuOpen(false)}
          onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close() }}>
          {nav(true)}
        </dialog>
      </div>
      <div className="gw-shell-stage">
        <div className="gw-root gw-chrome gw-chrome-side" data-theme="light" style={chrome}>{nav(false)}</div>
        <div className={`gw-shell-main ${isRouteActive(pathname, '/admin/applications') ? applicationStyles.applicationsShell : ''}`}>
          {/* A plain CSS fade on each new page. View Transitions were tried here, but a page that
              streams in parts (like the job seeker home) started a second transition before the
              first ended, and the browser could leave the page frozen mid-fade, nearly blank. */}
          <div key={pathname} className="gw-shell-page gw-page-enter">{children}</div>
        </div>
      </div>
      {tabs.length > 0 && (
        <div className="gw-root gw-chrome gw-chrome-tabs" data-theme="light" style={chrome}>
          <nav className="gw-tabbar gw-glass" data-support-obstruction aria-label="Quick links">
            {tabs.map((tab) => {
              const Icon = ICONS[tab.icon] ?? LayoutGrid
              return (
                <Link key={tab.href} href={tab.href} className="gw-tab" aria-current={tab.href === currentTab ? 'page' : undefined} {...navigationProps(tab.href)}>
                  <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
                  <span>{tab.label}</span>
                </Link>
              )
            })}
          </nav>
        </div>
      )}
    </div>
  )
}
