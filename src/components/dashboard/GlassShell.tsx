'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ViewTransition, useEffect, useState, type ReactNode } from 'react'
import {
  AlertTriangle, BarChart3, Bookmark, Briefcase, Home, MessageCircle, Building2, CheckCircle2, FileText, Inbox, Layers, LayoutGrid, List, LogOut,
  Mail, Menu, PlusCircle, Search, Send, Settings, Shield, Star, User, Users, X, type LucideIcon,
} from 'lucide-react'
import { glassWorkspaceStyles } from '@/components/ui/adjustable-glass-dashboard'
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

/** Which link is the page you are on: the longest matching href wins, so /admin never lights up on /admin/users. */
function activeHref(pathname: string, sections: ShellSection[]): string | null {
  let best: string | null = null
  for (const link of sections.flatMap((section) => section.links)) {
    const match = link.href === '/admin' || link.href === '/dashboard' ? pathname === link.href : isRouteActive(pathname, link.href)
    if (match && (!best || link.href.length > best.length)) best = link.href
  }
  return best
}

/**
 * The frame every employer and admin page sits in when the glass dashboard is
 * on: the soft teal and sand background, a glass top bar with the account
 * menu, a glass sidebar with every dashboard page, and a crossfade between
 * pages. Page content scrolls with the window as before, so sticky headers and
 * dialogs inside pages keep working.
 */
export default function GlassShell({ sections, workspace, tabs = [], children }: { sections: ShellSection[]; workspace: string; tabs?: ShellTab[]; children: ReactNode }) {
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)
  const current = activeHref(pathname, sections)
  const currentTab = activeHref(pathname, [{ title: 'tabs', links: tabs }])

  useEffect(() => setMenuOpen(false), [pathname])
  useEffect(() => {
    if (!menuOpen) return
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false) }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [menuOpen])

  const nav = (drawer: boolean) => (
    <nav className={drawer ? 'gw-drawer gw-glass' : 'gw-sidebar gw-glass'} aria-label={drawer ? 'Menu' : 'Dashboard navigation'}>
      {drawer && (
        <button type="button" className="gw-icon-button gw-drawer-close" aria-label="Close menu" onClick={() => setMenuOpen(false)}>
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
                onClick={() => setMenuOpen(false)}
              >
                <Icon size={17} strokeWidth={1.7} aria-hidden="true" />
                <span>{link.label}</span>
                {link.badge && <span className="gw-side-badge-slot">{link.badge}</span>}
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
      <style>{glassWorkspaceStyles + shellStyles}</style>
      <div className="gw-shell-wash" aria-hidden="true" />
      <div className="gw-root gw-chrome gw-chrome-top" data-theme="light" style={chrome}>
        <header className="gw-topbar gw-glass">
          <button type="button" className="gw-icon-button gw-menu-button" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
            <Menu size={19} aria-hidden="true" />
          </button>
          <Link className="gw-brand" href="/">
            <span className="gw-brand-icon"><Layers size={18} strokeWidth={1.7} aria-hidden="true" /></span>
            <strong>JobLink</strong>
            <span className="gw-brand-divider" />
            <span className="gw-personal">{workspace}</span>
          </Link>
          <div className="gw-toolbar">
            <GlassAccountMenu />
          </div>
        </header>
        {menuOpen && (
          <>
            <button type="button" className="gw-drawer-backdrop" aria-label="Close menu" onClick={() => setMenuOpen(false)} />
            {nav(true)}
          </>
        )}
      </div>
      <div className="gw-shell-stage">
        <div className="gw-root gw-chrome gw-chrome-side" data-theme="light" style={chrome}>{nav(false)}</div>
        <main className={`gw-shell-main ${isRouteActive(pathname, '/admin/applications') ? applicationStyles.applicationsShell : ''}`}>
          <ViewTransition default="gw-page">
            <div className="gw-shell-page">{children}</div>
          </ViewTransition>
        </main>
      </div>
      {tabs.length > 0 && (
        <div className="gw-root gw-chrome gw-chrome-tabs" data-theme="light" style={chrome}>
          <nav className="gw-tabbar gw-glass" aria-label="Quick links">
            {tabs.map((tab) => {
              const Icon = ICONS[tab.icon] ?? LayoutGrid
              return (
                <Link key={tab.href} href={tab.href} className="gw-tab" aria-current={tab.href === currentTab ? 'page' : undefined}>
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

const shellStyles = `
.gw-shell {
  --gw-shadow: #0a2e2f40;
  position: relative;
  min-height: 100svh;
  padding: 20px 24px 32px;
  max-width: 1528px;
  margin: 0 auto;
}
.gw-shell-wash {
  position: fixed;
  inset: 0;
  z-index: -1;
  background:
    radial-gradient(ellipse 60% 55% at 12% 8%, #bfe3e0 0%, transparent 60%),
    radial-gradient(ellipse 55% 50% at 92% 18%, #f6d7b0 0%, transparent 62%),
    radial-gradient(ellipse 70% 60% at 70% 100%, #cfe9e4 0%, transparent 60%),
    #f5f0ea;
  pointer-events: none;
}
.gw-root.gw-chrome {
  min-height: 0;
  padding: 0;
  background: none;
  overflow: visible;
  isolation: auto;
}
.gw-root.gw-chrome-top {
  position: sticky;
  top: 12px;
  z-index: 40;
}
.gw-chrome-top .gw-topbar {
  margin-bottom: 18px;
}
.gw-shell-stage {
  display: flex;
  gap: 16px;
  align-items: flex-start;
}
.gw-root.gw-chrome-side {
  position: sticky;
  top: 92px;
  flex: none;
}
.gw-chrome-side .gw-sidebar {
  position: static;
  max-height: calc(100svh - 112px);
}
.gw-shell-main {
  flex: 1;
  min-width: 0;
  border-radius: 27px;
  /* No backdrop-filter here: it would trap the pages' own fixed dialogs inside the panel. */
  background: color-mix(in srgb, #ffffff 72%, transparent);
  box-shadow: inset 0 1px 0 #ffffffcc, inset 0 0 0 1px #ffffff80, 0 20px 52px -25px var(--gw-shadow);
  padding: 28px 30px 36px;
}
.gw-shell-page {
  min-height: 60vh;
}
.gw-side-first {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.gw-side-badge-slot {
  margin-left: auto;
}
.gw-drawer-close {
  align-self: flex-end;
  margin-bottom: 4px;
}
::view-transition-old(.gw-page) {
  animation: 120ms ease-out both gw-page-out;
}
::view-transition-new(.gw-page) {
  animation: 220ms cubic-bezier(.22, 1, .36, 1) 60ms both gw-page-in;
}
@keyframes gw-page-out {
  to { opacity: 0; }
}
@keyframes gw-page-in {
  from { opacity: 0; transform: translateY(6px); }
}
::view-transition-old(root),
::view-transition-new(root) {
  animation: none;
}
@media (prefers-reduced-motion: reduce) {
  ::view-transition-old(.gw-page),
  ::view-transition-new(.gw-page) {
    animation: none;
  }
}
.gw-root.gw-chrome-tabs {
  display: none;
}
.gw-tabbar {
  display: flex;
  justify-content: space-around;
  gap: 2px;
  padding: 6px;
  border-radius: 22px;
}
.gw-tab {
  flex: 1;
  display: flex !important;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 7px 2px;
  border-radius: 16px;
  font-size: 11px !important;
  font-weight: 500;
  text-decoration: none;
  color: var(--gw-muted) !important;
  min-width: 0;
}
.gw-tab span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.gw-tab[aria-current] {
  color: var(--gw-accent) !important;
  background: var(--gw-rail-active);
  font-weight: 600;
}
@media (max-width: 1050px) {
  .gw-root.gw-chrome-tabs {
    display: block;
    position: fixed;
    left: 10px;
    right: 10px;
    bottom: calc(10px + env(safe-area-inset-bottom));
    z-index: 45;
  }
  .gw-shell {
    padding: 12px 12px 90px;
  }
  .gw-root.gw-chrome-side {
    display: none;
  }
  .gw-shell-main {
    padding: 22px 16px 28px;
    border-radius: 22px;
  }
}
`
