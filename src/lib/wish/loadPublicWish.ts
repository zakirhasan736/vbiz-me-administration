import { fetchPublicCardResponse, getApiBaseUrl } from '@/lib/api/serverApi'

export type PublicWishFile = {
  url: string
  fileName: string
  mimeType: string | null
  kind: 'image' | 'video' | 'audio' | 'file'
}

export type PublicWish = {
  type: string
  from: string
  message: string
  date: string
  time: string
  timezone: string
  files: PublicWishFile[]
  card: { name: string | null; slug: string | null; photo: string | null } | null
}

/** Signed token from the wish text/email/push: "{id}.{16-char signature}". */
export function isWishToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}\.[A-Za-z0-9_-]{16}$/.test(token)
}

const https = (url: unknown) => (typeof url === 'string' && /^https:\/\//i.test(url) ? url : null)

/** Server-only: the delivered wish, or null (bad link, cancelled, not sent yet). */
export async function loadPublicWish(token: string): Promise<PublicWish | null> {
  if (!isWishToken(token)) return null
  try {
    const res = await fetchPublicCardResponse(`${getApiBaseUrl()}/wishes/${encodeURIComponent(token)}`)
    if (!res.ok) return null
    const body = (await res.json()) as { data?: PublicWish }
    const wish = body?.data
    if (!wish) return null
    return {
      ...wish,
      files: (wish.files || []).filter((file) => https(file.url)),
      card: wish.card ? { ...wish.card, photo: https(wish.card.photo) } : null,
    }
  } catch {
    return null
  }
}
