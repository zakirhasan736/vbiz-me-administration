import { afterEach, describe, expect, it, vi } from 'vitest'

const cards = vi.hoisted(() => ({
  value: [
    {
      slug: 'ada-lovelace',
      url: 'https://app.vbizme.com/vCard/ada-lovelace',
      name: 'Ada & Co <Lovelace>',
      summary: 'Sales & Marketing, R&D',
      introVideoUrl: 'https://www.youtube.com/watch?v=abc123&t=5',
      image: 'https://cdn.example.com/a.jpg?w=1&h=2',
    },
  ],
}))
vi.mock('@/lib/seo/fetchPublicCardSitemapEntries', () => ({ fetchPublicCardSitemapEntries: async () => cards.value }))
vi.mock('@/lib/seo/siteOrigin', () => ({ getSiteOrigin: () => 'https://app.vbizme.com' }))

import sitemap from '@/app/sitemap'
import { xmlEscape } from '@/lib/seo/xmlEscape'
import { resolveRouteData } from 'next/dist/build/webpack/loaders/metadata/resolve-route-data'

afterEach(() => vi.clearAllMocks())

describe('sitemap.xml', () => {
  it('escapes &, <, > in every value so the XML is valid', async () => {
    const xml = resolveRouteData(await sitemap(), 'sitemap')
    // No bare & (every & starts an entity).
    expect(xml).not.toMatch(/&(?!amp;|lt;|gt;|quot;|apos;)/)
    expect(xml).toContain('Sales &amp; Marketing, R&amp;D')
    expect(xml).toContain('Ada &amp; Co &lt;Lovelace&gt;')
    expect(xml).toContain('<loc>https://app.vbizme.com/vCard/ada-lovelace</loc>')
    // A real XML parser accepts it (Google's "xmlParseEntityRef: no name" error is gone).
    const doc = new DOMParser().parseFromString(xml, 'application/xml')
    expect(doc.getElementsByTagName('parsererror')).toHaveLength(0)
    expect(doc.getElementsByTagName('url')).toHaveLength(2)
  })

  it('xmlEscape covers the five XML characters', () => {
    expect(xmlEscape(`a&b<c>d"e'f`)).toBe('a&amp;b&lt;c&gt;d&quot;e&apos;f')
  })
})
