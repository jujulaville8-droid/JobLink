import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// `control` sets bg-surface; adding bg-primary to it let the white background win,
// so "Post a Job" was white text on a white button.
it('gives the analytics Post a Job button its own solid style', () => {
  const page = readFileSync('src/app/(dashboard)/analytics/page.tsx', 'utf8')
  const button = page.match(/<Link href="\/post-job" className="([^"]+)">Post a Job<\/Link>/)
  expect(button?.[1]).toContain('bg-primary')
  expect(button?.[1]).not.toContain('bg-surface')
  expect(page).not.toMatch(/\$\{control\} bg-primary/)
})
