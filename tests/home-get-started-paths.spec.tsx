import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// The home hero offers two starting points: job seekers and employers.
it('sends job seekers to the seeker sign-in and employers to the employer sign-in', () => {
  const page = readFileSync('src/components/home/HomePage.tsx', 'utf8')
  const paths = page.match(/<nav className="home-paths"[\s\S]*?<\/nav>/)?.[0] ?? ''
  expect(paths).toMatch(/href="\/login"[\s\S]*Looking for a job/)
  expect(paths).toMatch(/href="\/employer\/login"[\s\S]*Looking to hire/)
})

it('opens the resume builder inside the dashboard frame', () => {
  expect(readFileSync('src/components/dashboard/GlassShell.tsx', 'utf8')).not.toContain("pathname === '/profile/cv'")
  expect(readFileSync('src/app/(dashboard)/profile/cv/page.tsx', 'utf8')).toContain('embedded={glass}')
})

it('gives the public jobs page the soft wash and frosted panel', () => {
  expect(readFileSync('src/components/JobsBrowser.tsx', 'utf8')).toContain('jobs-glass-page')
  expect(readFileSync('src/components/home/home.css', 'utf8')).toMatch(/\.jobs-glass-page::before\{[^}]*radial-gradient/)
})
