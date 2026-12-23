import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const ROOT = process.cwd()

function read(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8')
}

function collectFiles(dir: string, exts: string[]): string[] {
  const results: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, exts))
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full)
    }
  }
  return results
}

describe('Technical SEO audit invariants', () => {
  it('removes static public/robots.txt and uses app/robots.ts as single source', () => {
    expect(fs.existsSync(path.join(ROOT, 'public', 'robots.txt'))).toBe(false)
    const robotsSrc = read('app/robots.ts')
    expect(robotsSrc).toContain("'/api/feed/'")
    for (const disallowed of ["'/odeme'", "'/favoriler'", "'/teklif/'", "'/arama'"]) {
      expect(robotsSrc).toContain(disallowed)
    }
  })

  it('has a valid 1200x630 public/og-default.png image', async () => {
    const ogPath = path.join(ROOT, 'public', 'og-default.png')
    expect(fs.existsSync(ogPath)).toBe(true)
    const meta = await sharp(ogPath).metadata()
    expect(meta.width).toBe(1200)
    expect(meta.height).toBe(630)
  })

  it('renders a semantic <h1> element on the homepage', () => {
    const homeSrc = read('app/page.tsx')
    expect(homeSrc).toMatch(/<h1\b/)
  })

  it('avoids duplicate brand suffixes in child route metadata titles', () => {
    const appDir = path.join(ROOT, 'app')
    const files = collectFiles(appDir, ['.ts', '.tsx']).filter(
      (f) =>
        path.basename(f) === 'page.tsx' ||
        path.basename(f) === 'layout.tsx'
    )
    const rootLayout = path.join(appDir, 'layout.tsx')

    const offenders: string[] = []
    for (const file of files) {
      if (file === rootLayout) continue
      const content = fs.readFileSync(file, 'utf8')
      if (!content.includes('export const metadata') && !content.includes('generateMetadata')) {
        continue
      }
      // Check title / rawTitle lines (excluding openGraph / twitter lines which don't inherit layout template)
      const lines = content.split(/\r?\n/)
      let inOgOrTwitter = false
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i]
        if (/\b(openGraph|twitter)\s*:\s*\{/.test(line)) {
          inOgOrTwitter = true
          continue
        }
        if (inOgOrTwitter && /^\s*\},?\s*$/.test(line)) {
          inOgOrTwitter = false
          continue
        }
        if (inOgOrTwitter) continue

        if (/\b(rawTitle|title)\s*[:=]\s*/.test(line)) {
          // Check this line and next 2 lines for ternary titles
          const snippet = lines.slice(i, i + 3).join(' ')
          if (/(?:\|\s*sescim(?:\.com)?|-\s*sescim(?:\.com)?)/i.test(snippet)) {
            offenders.push(`${path.relative(ROOT, file)}:${i + 1}: ${line.trim()}`)
          }
        }
      }
    }

    expect(offenders).toEqual([])
  })

  it('sets noindex on private/transactional route layouts', () => {
    for (const rel of [
      'app/favoriler/layout.tsx',
      'app/odeme/layout.tsx',
      'app/uye/layout.tsx',
      'app/teklif/layout.tsx',
      'app/admin/layout.tsx',
      'app/sepet/layout.tsx',
      'app/hesabim/layout.tsx',
      'app/siparis-takip/layout.tsx',
    ]) {
      const src = read(rel)
      expect(src, rel).toContain('index: false')
    }
  })

  it('passes ad and fiyat_acik to isQuoteOnlyProduct in all 3 XML feeds', () => {
    for (const rel of [
      'app/api/feed/google-merchant/route.ts',
      'app/api/feed/akakce/route.ts',
      'app/api/feed/cimri/route.ts',
    ]) {
      const src = read(rel)
      expect(src, rel).toContain('ad: p.ad')
      expect(src, rel).toContain('fiyat_acik:')
    }
  })

  it('uses dynamic priceValidUntil instead of hardcoded 2027-12-31', () => {
    const productSrc = read('app/urun/[slug]/page.tsx')
    expect(productSrc).not.toContain('2027-12-31')
    expect(productSrc).toContain('priceValidUntil: priceValidUntilDate')
  })
})
