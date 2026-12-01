import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const nav = vi.hoisted(() => ({ replace: vi.fn(), search: '' }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: nav.replace, push: vi.fn(), prefetch: vi.fn(), refresh: vi.fn(), back: vi.fn(), forward: vi.fn() }),
  usePathname: () => '/browse-candidates',
  useSearchParams: () => new URLSearchParams(nav.search),
}))
import CandidateSearch from '@/components/CandidateSearch'

beforeEach(() => { vi.useFakeTimers(); nav.replace.mockReset(); nav.search = 'skills=Cooking' })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('Browse Candidates search on phones', () => {
  it('shows every keystroke at once and asks the server only after a pause', () => {
    render(<CandidateSearch><p>results</p></CandidateSearch>)
    const box = screen.getByRole('searchbox', { name: 'Search candidates' }) as HTMLInputElement
    for (const value of ['k', 'ke', 'ker', 'keri']) fireEvent.change(box, { target: { value } })
    expect(box.value).toBe('keri')
    expect(nav.replace).not.toHaveBeenCalled()
    act(() => { vi.advanceTimersByTime(500) })
    expect(nav.replace).toHaveBeenCalledTimes(1)
    // Search and filters travel together; no scroll jump, no history entry per keystroke.
    expect(nav.replace).toHaveBeenCalledWith('/browse-candidates?skills=Cooking&q=keri', { scroll: false })
  })

  it('applies right away on Search, with a real button and a search keyboard', () => {
    render(<CandidateSearch><p>results</p></CandidateSearch>)
    const box = screen.getByRole('searchbox', { name: 'Search candidates' })
    expect(box.getAttribute('enterkeyhint')).toBe('search')
    fireEvent.change(box, { target: { value: 'chef' } })
    fireEvent.click(screen.getByRole('button', { name: 'Search' }))
    expect(nav.replace).toHaveBeenCalledWith('/browse-candidates?skills=Cooking&q=chef', { scroll: false })
  })
})
