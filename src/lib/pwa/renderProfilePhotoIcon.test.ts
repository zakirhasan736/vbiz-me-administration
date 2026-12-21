import { renderProfilePhotoIcon } from '@/lib/pwa/renderPublicCardIcon'
import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => vi.unstubAllGlobals())

describe('renderProfilePhotoIcon safety', () => {
  it('never fetches non-https, localhost, IP or unknown hosts', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    for (const url of [
      'http://cdn.example.com/a.jpg',
      'https://localhost/a.jpg',
      'https://127.0.0.1/a.jpg',
      'https://169.254.169.254/latest',
      'https://evil.example.com/a.jpg',
      'not a url',
    ]) {
      expect(await renderProfilePhotoIcon(url, 192)).toBeNull()
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('fetches allowed media hosts without following redirects', async () => {
    const fetchMock = vi.fn(async () => new Response('nope', { status: 404 }))
    vi.stubGlobal('fetch', fetchMock)
    expect(await renderProfilePhotoIcon('https://bucket.s3.amazonaws.com/me.jpg', 192)).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect((fetchMock.mock.calls[0] as unknown as [URL, RequestInit])[1]).toMatchObject({ redirect: 'error' })
  })
})
