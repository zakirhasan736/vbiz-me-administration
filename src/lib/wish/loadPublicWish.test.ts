import { afterEach, describe, expect, it, vi } from 'vitest'

const fetchMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api/serverApi', () => ({
  fetchPublicCardResponse: fetchMock,
  getApiBaseUrl: () => 'https://api.example.com/api/v1/public',
}))

import { isWishToken, loadPublicWish } from '@/lib/wish/loadPublicWish'

const token = 'cmabc123.abcdefghijklmnop'

describe('loadPublicWish', () => {
  afterEach(() => fetchMock.mockReset())

  it('accepts only signed wish tokens', () => {
    expect(isWishToken(token)).toBe(true)
    expect(isWishToken('cmabc123')).toBe(false)
    expect(isWishToken('../x.abcdefghijklmnop')).toBe(false)
  })

  it('never calls the API for a malformed link', async () => {
    expect(await loadPublicWish('nope')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('returns the wish and drops non-https media', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            type: 'Birthday Wish',
            from: 'MC',
            message: 'Happy birthday',
            date: '2026-12-22',
            time: '10:00 AM',
            timezone: 'America/New_York',
            files: [
              { url: 'https://cdn.example.com/v.mp4', fileName: 'v.mp4', mimeType: 'video/mp4', kind: 'video' },
              { url: 'javascript:alert(1)', fileName: 'x', mimeType: null, kind: 'file' },
            ],
            card: { name: 'MC', slug: 'mc', photo: 'http://insecure/p.jpg' },
          },
        }),
        { status: 200 }
      )
    )
    const wish = await loadPublicWish(token)
    expect(fetchMock).toHaveBeenCalledWith(`https://api.example.com/api/v1/public/wishes/${token}`)
    expect(wish?.files).toHaveLength(1)
    expect(wish?.files[0]?.kind).toBe('video')
    expect(wish?.card?.photo).toBeNull()
  })

  it('returns null when the wish is not available', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 404 }))
    expect(await loadPublicWish(token)).toBeNull()
  })
})
