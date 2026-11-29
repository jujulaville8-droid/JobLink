import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, refresh: () => {} }) }))
// The browser session has not loaded yet: no role from AuthProvider.
vi.mock('@/components/AuthProvider', () => ({ useAuth: () => ({ user: null, userRole: null, isAdminUser: false, avatarUrl: null, logout: () => {}, setUserRole: () => {} }) }))

import GlassAccountMenu from '@/components/dashboard/GlassAccountMenu'

describe('glass account menu before the browser session loads', () => {
  it('labels the account from the server role, not as a job seeker', () => {
    const html = renderToStaticMarkup(<GlassAccountMenu role="employer" />)
    expect(html).toContain('Employer')
    expect(html).not.toContain('Job seeker')
  })
})
