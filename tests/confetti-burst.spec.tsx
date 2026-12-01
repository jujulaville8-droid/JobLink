import { cleanup, render, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'

const confetti = vi.hoisted(() => ({ fire: vi.fn(async () => undefined), create: vi.fn() }))
vi.mock('canvas-confetti', () => ({ default: { create: confetti.create } }))
import ConfettiBurst from '@/components/ConfettiBurst'

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('job submitted confetti', () => {
  it('fires on its own canvas without a worker (the CSP blocks blob workers)', async () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as never
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as never)
    confetti.create.mockReturnValue(Object.assign(confetti.fire, { reset: vi.fn() }))
    const { container } = render(<ConfettiBurst />)
    await waitFor(() => expect(confetti.fire).toHaveBeenCalled())
    expect(confetti.create).toHaveBeenCalledWith(container.querySelector('canvas'), { resize: true, useWorker: false })
    getContext.mockRestore()
  })

  it('does nothing where there is no 2D canvas (e.g. the test environment)', async () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as never
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    render(<ConfettiBurst />)
    await new Promise((r) => setTimeout(r, 20))
    expect(confetti.create).not.toHaveBeenCalled()
    vi.restoreAllMocks()
  })

  it('stays still for people who ask for reduced motion', async () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as never
    render(<ConfettiBurst />)
    await new Promise((r) => setTimeout(r, 20))
    expect(confetti.create).not.toHaveBeenCalled()
  })

  it('celebrates new jobs on the post-job success screen, not edits', () => {
    expect(readFileSync('src/app/(dashboard)/post-job/page.tsx', 'utf8')).toContain('{!editing && <ConfettiBurst />}')
  })
})

it('dashboard workspace links navigate in-app, never as full page reloads', () => {
  const src = readFileSync('src/components/ui/adjustable-glass-dashboard.tsx', 'utf8')
  expect(src).toContain('import Link from "next/link"')
  expect(src).not.toMatch(/<a\s[^>]*href=\{/)
})
