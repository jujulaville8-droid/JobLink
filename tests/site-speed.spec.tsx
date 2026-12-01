import { readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import SmallLogo, { isOptimizableLogo } from '@/components/SmallLogo'
import TesterBanner, { TESTER_BANNER_DISMISSED_KEY, testerBannerScript } from '@/components/TesterBanner'

describe('site speed', () => {
  it('keeps zod and the animation library out of components on every page', () => {
    expect(readFileSync('src/components/SupportButton.tsx', 'utf8')).not.toMatch(/from ['"]@\/lib\/support['"]/)
    expect(readFileSync('src/components/ui/dropdown-menu.tsx', 'utf8')).not.toContain('framer-motion')
    expect(readFileSync('src/components/Navbar.tsx', 'utf8')).not.toMatch(/import \{ FloatingNav \}/)
  })

  it('ships a small logo icon, not the 2000px original', () => {
    expect(statSync('public/logo-icon.png').size).toBeLessThan(60 * 1024)
  })

  it('sends uploaded company logos through the image optimizer at their shown size', () => {
    const uploaded = 'https://hfcfuvbyqxkvnenfykex.supabase.co/storage/v1/object/public/company-logos/acme.png'
    expect(isOptimizableLogo(uploaded)).toBe(true)
    expect(renderToStaticMarkup(<SmallLogo src={uploaded} alt="Acme" />)).toContain('/_next/image?url=')
    const other = renderToStaticMarkup(<SmallLogo src="/logo-icon.png" alt="" />)
    expect(other).toContain('loading="lazy"')
    expect(other).not.toContain('/_next/image')
  })

  it('puts the tester banner in the server HTML and hides it before paint once dismissed', () => {
    expect(renderToStaticMarkup(<TesterBanner />)).toContain('data-tester-banner')
    expect(testerBannerScript).toContain(TESTER_BANNER_DISMISSED_KEY)
    expect(readFileSync('src/app/layout.tsx', 'utf8')).toContain('__html: testerBannerScript')
    expect(readFileSync('src/app/globals.css', 'utf8')).toContain('html[data-tester-dismissed] [data-tester-banner] { display: none; }')
  })
})
