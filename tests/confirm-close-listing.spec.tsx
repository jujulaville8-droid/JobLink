import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import ConfirmSubmitButton from '@/components/ConfirmSubmitButton'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('Close Listing asks first', () => {
  it('does not submit when the employer cancels', () => {
    window.confirm = vi.fn(() => false)
    const submit = vi.fn((event: Event) => event.preventDefault())
    render(<form onSubmit={(e) => submit(e.nativeEvent)}><ConfirmSubmitButton message="Close this listing?">Close Listing</ConfirmSubmitButton></form>)
    fireEvent.click(screen.getByRole('button', { name: 'Close Listing' }))
    expect(window.confirm).toHaveBeenCalledWith('Close this listing?')
    expect(submit).not.toHaveBeenCalled()
  })

  it('submits when the employer confirms', () => {
    window.confirm = vi.fn(() => true)
    const submit = vi.fn((event: Event) => event.preventDefault())
    render(<form onSubmit={(e) => submit(e.nativeEvent)}><ConfirmSubmitButton message="Close this listing?">Close Listing</ConfirmSubmitButton></form>)
    fireEvent.click(screen.getByRole('button', { name: 'Close Listing' }))
    expect(submit).toHaveBeenCalledTimes(1)
  })

  it('is the button My Listings uses', () => {
    const page = readFileSync('src/app/(dashboard)/my-listings/page.tsx', 'utf8')
    expect(page).toMatch(/<ConfirmSubmitButton\s+message="Close this listing\?/)
  })
})
