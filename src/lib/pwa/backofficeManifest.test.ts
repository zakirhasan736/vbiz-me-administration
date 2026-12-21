import { GET } from '@/app/backoffice.webmanifest/route'
import { backofficePwaMetadata } from '@/lib/pwa/backofficePwaMetadata'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('back-office Home Screen app (iPhone owner push)', () => {
  it('serves a standalone manifest covering the whole back office', async () => {
    const res = await GET()
    expect(res.headers.get('Content-Type')).toBe('application/manifest+json')
    const manifest = await res.json()
    expect(manifest).toMatchObject({ id: '/', start_url: '/', scope: '/', display: 'standalone' })
    const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes)
    expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']))
  })

  it('is linked from the dashboard and the sign-in pages', () => {
    expect(backofficePwaMetadata.manifest).toBe('/backoffice.webmanifest')
    expect(backofficePwaMetadata.appleWebApp).toMatchObject({ capable: true })
    for (const layout of ['src/app/(dashboard)/layout.tsx', 'src/app/(auth)/layout.tsx']) {
      expect(readFileSync(join(process.cwd(), layout), 'utf8')).toMatch(/backofficePwaMetadata/)
    }
  })
})
