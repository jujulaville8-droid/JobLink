import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

// Like supabase-js: channel(name) returns the existing channel for a reused name,
// and adding a listener after subscribe() throws. That crashed the admin phone
// menu, which mounts a second badge next to the (hidden) desktop sidebar one.
const fake = vi.hoisted(() => {
  const channels = new Map<string, { subscribed: boolean }>()
  const query = { select: () => query, eq: async () => ({ count: 3 }) }
  return {
    channels,
    client: {
      from: () => query,
      channel(name: string) {
        const state = channels.get(name) ?? { subscribed: false }
        channels.set(name, state)
        const ch = {
          on() { if (state.subscribed) throw new Error('cannot add postgres_changes callbacks after subscribe()'); return ch },
          unsubscribe() {},
          subscribe() { state.subscribed = true; return ch },
        }
        return ch
      },
      removeChannel: vi.fn(),
    },
  }
})
vi.mock('@/lib/supabase/client', () => ({ createClient: () => fake.client }))
vi.mock('@/components/AuthProvider', () => ({ useAuth: () => ({ isAuthenticated: true, user: { id: 'u1' } }) }))
import PendingApprovalsBadge from '@/components/PendingApprovalsBadge'
import UnreadBadge from '@/components/messaging/UnreadBadge'
import BadgeBoundary from '@/components/BadgeBoundary'

afterEach(() => { cleanup(); fake.channels.clear() })

describe('dashboard badges in the phone menu (every account type)', () => {
  it('unread messages (seekers, employers, admins) can be on screen twice without crashing', () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ count: 1 }) })))
    expect(() => render(<><UnreadBadge /><UnreadBadge /></>)).not.toThrow()
    vi.unstubAllGlobals()
  })

  it('a badge that throws disappears instead of crashing the page', () => {
    const Broken = () => { throw new Error('badge failed') }
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { container } = render(<p>Page <BadgeBoundary><Broken /></BadgeBoundary></p>)
    expect(container.textContent).toBe('Page ')
    quiet.mockRestore()
  })
})

describe('pending approvals badge', () => {
  it('can be on screen twice (desktop sidebar and phone menu) without crashing', () => {
    expect(() => render(<><PendingApprovalsBadge /><PendingApprovalsBadge /></>)).not.toThrow()
    expect(fake.channels.size).toBe(2)
  })
})
