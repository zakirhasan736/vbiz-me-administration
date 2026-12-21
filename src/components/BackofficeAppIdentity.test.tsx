import { GET } from '@/app/backoffice.webmanifest/route'
import { pickOwnerCard } from '@/components/BackofficeAppIdentity'
import { backofficeShortName, buildBackofficeManifest } from '@/lib/pwa/backofficeManifest'
import type { ApiProfile } from '@/redux/features/profiles/profiles.api'
import { describe, expect, it } from 'vitest'

const row = (over: Partial<ApiProfile>) => ({ id: 'x', slug: 's', name: 'N', ...over }) as ApiProfile

describe('back-office app named after the owner', () => {
  it('saves as "Backoffice - <card name>"; icon = profile photo, card photo as fallback', () => {
    const m = buildBackofficeManifest({
      slug: 'michaelangelo',
      ownerName: 'Michaelangelo',
      photo: 'https://cdn.example.com/me.jpg',
      iconToken: 'abc',
    })
    expect(m.short_name).toBe('Backoffice - Michaelangelo')
    expect(m.name).toBe('Backoffice - Michaelangelo')
    expect(m.icons[0].src).toBe(
      '/backoffice-icon/192?card=michaelangelo&photo=https%3A%2F%2Fcdn.example.com%2Fme.jpg&v=abc'
    )
    const noPhoto = buildBackofficeManifest({
      slug: 'michaelangelo',
      ownerName: 'Michaelangelo',
      photo: 'http://x/a.jpg',
    })
    expect(noPhoto.icons[0].src).toBe('/backoffice-icon/192?card=michaelangelo&v=0')
    expect(m).toMatchObject({ id: '/', start_url: '/', scope: '/', display: 'standalone' })
  })

  it('falls back to the vBiz Me logo and name without an owner', async () => {
    expect(backofficeShortName()).toBe('vBiz Me Backoffice')
    const res = await GET(new Request('https://app.vbizme.com/backoffice.webmanifest?card=../../etc'))
    const m = await res.json()
    expect(m.short_name).toBe('vBiz Me Backoffice')
    expect(m.icons[0].src).toBe('/icon-vbizme-192.png')
  })

  it("picks the owner's own card, then the company card they own, never a member's", () => {
    const items = [
      row({ id: 'member', slug: 'member', userId: 'u2', companyUserId: 'u1' }),
      row({ id: 'hq', slug: 'hq', name: 'Acme', userId: null, companyUserId: 'u1' }),
      row({ id: 'own', slug: 'mine', name: 'Michaelangelo', userId: 'u1' }),
    ]
    expect(pickOwnerCard(items, 'u1')?.slug).toBe('mine')
    expect(pickOwnerCard(items.slice(0, 2), 'u1')?.slug).toBe('hq')
    expect(pickOwnerCard(items.slice(0, 1), 'u1')).toBeNull()
  })
})
