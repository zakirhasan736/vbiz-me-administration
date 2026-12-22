import { afterEach, describe, expect, it, vi } from 'vitest'

const endpoint = vi.hoisted(() => ({ value: 'https://fcm.googleapis.com/fcm/send/abc' as string | null }))
vi.mock('@/profile-app/lib/pushNotifications', () => ({
  resolveVisitorPushEndpoint: vi.fn(async () => endpoint.value),
}))
vi.mock('@/profile-app/lib/guestId', () => ({ getOrCreateGuestId: () => 'guest_123' }))

import { saveGuestUser } from '@/profile-app/lib/saveGuestUser'

describe('saveGuestUser', () => {
  afterEach(() => vi.unstubAllGlobals())

  it("sends this phone's push address, so wishes can reach the saved contact by push", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: { id: 'lead_1' } }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await saveGuestUser({
      fullName: 'Ada',
      phone: '+12035550101',
      email: 'ada@example.com',
      profileId: 'card_1',
    }).catch(() => undefined)
    const body = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as FormData
    const meta = JSON.parse(String(body.get('meta')))
    expect(meta.guestId).toBe('guest_123')
    expect(meta.pushEndpoint).toBe('https://fcm.googleapis.com/fcm/send/abc')
  })

  it('leaves the push address out when this phone has not allowed notifications', async () => {
    endpoint.value = null
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: { id: 'lead_1' } }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await saveGuestUser({ fullName: 'Ada', phone: '', email: 'ada@example.com', profileId: 'card_1' }).catch(
      () => undefined
    )
    const body = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as FormData
    expect(JSON.parse(String(body.get('meta'))).pushEndpoint).toBeUndefined()
  })
})
