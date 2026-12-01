import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const route = vi.hoisted(() => ({ path: '/', search: '' }))
vi.mock('next/navigation', () => ({ usePathname: () => route.path, useSearchParams: () => new URLSearchParams(route.search) }))
import NavigationProgress from '@/components/NavigationProgress'

afterEach(() => { cleanup(); route.path = '/'; route.search = '' })

// Like next/link: handle the click in-page instead of letting the browser load the URL.
const InPageLink = ({ href, children, target }: { href: string; children: string; target?: string }) =>
  <a href={href} target={target} onClick={(e) => e.preventDefault()}>{children}</a>

describe('site-wide navigation progress bar', () => {
  it('starts on a link click and finishes when the URL changes', () => {
    const { container, rerender } = render(<><NavigationProgress /><InPageLink href="/jobs">Find jobs</InPageLink></>)
    fireEvent.click(container.querySelector('a')!)
    expect(container.querySelector('.nav-progress')?.getAttribute('data-state')).toBe('loading')
    route.path = '/jobs'
    act(() => rerender(<><NavigationProgress /><InPageLink href="/jobs">Find jobs</InPageLink></>))
    expect(container.querySelector('.nav-progress')?.getAttribute('data-state')).toBe('done')
  })

  it('ignores same-page anchors, new tabs and other sites', () => {
    const { container } = render(<><NavigationProgress /><InPageLink href="#main">Skip</InPageLink><InPageLink href="/jobs" target="_blank">New tab</InPageLink><InPageLink href="https://example.com/">Away</InPageLink></>)
    container.querySelectorAll('a').forEach((a) => fireEvent.click(a))
    expect(container.querySelector('.nav-progress')).toBeNull()
  })
})
