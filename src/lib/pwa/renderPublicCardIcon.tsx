import { isAllowedContactImageHost } from '@/app/api/save-contact-vcf/loadVcfPhoto'
import { PublicCardApiError } from '@/lib/api/myCard/publicCardApiError'
import { fetchCardForPublicIcon } from '@/lib/pwa/fetchCardForPublicIcon'
import { resolvePwaAvatarCandidates, resolvePwaDisplayName } from '@/lib/pwa/resolvePublicCardPwa'
import { createSolidPng } from '@/lib/pwa/solidPng'
import type { MyCardData } from '@interfaces/api/myCard'
import { ImageResponse } from 'next/og'
import { NextResponse } from 'next/server'

/** Short TTL so linked-card SEO / Home Screen icon edits show up without a stale owner icon. */
const ICON_CACHE_CONTROL = 'public, max-age=60, must-revalidate'
/** Short TTL so browsers retry after a public-API rate-limit window. */
const DEGRADED_ICON_CACHE_CONTROL = 'public, max-age=15, must-revalidate'

const ALLOWED_HOST_SUFFIXES = [
  'app.vbizme.com',
  'vbizme.com',
  'amazonaws.com',
  'cloudfront.net',
  'cloudinary.com',
  'nextcreavo.com',
  'digitaloceanspaces.com',
]

function extraAllowedHosts(): string[] {
  const hosts: string[] = []
  for (const raw of [process.env.NEXT_PUBLIC_APP_URL, process.env.NEXT_PUBLIC_API_URL, process.env.MEDIA_BASE_URL]) {
    const value = raw?.trim()
    if (!value) continue
    try {
      hosts.push(new URL(value).hostname.toLowerCase())
    } catch {
      /* ignore invalid env URLs */
    }
  }
  return hosts
}

function isAllowedAvatarHost(hostname: string): boolean {
  const host = hostname.toLowerCase()
  if (host === 'localhost' || host === '127.0.0.1') return true
  if (host.includes('s3.') || host.endsWith('.s3.amazonaws.com')) return true
  if (extraAllowedHosts().some((allowed) => host === allowed || host.endsWith(`.${allowed}`))) return true
  return ALLOWED_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`))
}

function isBlockedAvatarHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (host === '169.254.169.254' || host.endsWith('.169.254.169.254')) return true
  if (host === 'metadata.google.internal') return true
  return false
}

function pathLooksLikeImage(pathname: string): boolean {
  return /\.(jpe?g|png|webp|gif|svg)(\?|$)/i.test(pathname)
}

function resolveFetchUrl(avatarUrl: string, origin: string): string | null {
  if (avatarUrl.startsWith('/')) {
    return `${origin.replace(/\/$/, '')}${avatarUrl}`
  }
  try {
    const parsed = new URL(avatarUrl)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    if (isBlockedAvatarHost(parsed.hostname)) return null
    if (isAllowedAvatarHost(parsed.hostname) || pathLooksLikeImage(parsed.pathname)) {
      return parsed.toString()
    }
    // Allow public hosts so image bytes can still be sniffed after fetch.
    return parsed.toString()
  } catch {
    return null
  }
}

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'VC'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase()
}

function sniffImageContentType(buffer: Buffer): string | null {
  if (buffer.length < 12) return null
  if (buffer[0] === 0xff && buffer[1] === 0xd8) return 'image/jpeg'
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'image/png'
  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) return 'image/gif'
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp'
  return null
}

async function fetchAvatarBuffer(avatarUrl: string, origin: string): Promise<Buffer | null> {
  const fetchUrl = resolveFetchUrl(avatarUrl, origin)
  if (!fetchUrl) return null
  try {
    const response = await fetch(fetchUrl, {
      headers: { Accept: 'image/*,*/*' },
      // Never reuse a cached owner portrait when the linked card's SEO icon URL changed.
      cache: 'no-store',
    })
    if (!response.ok) return null
    const headerType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
    if (headerType.startsWith('text/html') || headerType.startsWith('video/') || headerType.startsWith('audio/')) {
      return null
    }
    const buffer = Buffer.from(await response.arrayBuffer())
    if (buffer.length < 32 || buffer.length > 8_000_000) return null
    const sniffed = sniffImageContentType(buffer)
    if (!sniffed && !headerType.startsWith('image/')) return null
    return buffer
  } catch {
    return null
  }
}

/**
 * Resize avatar with sharp — avoids next/og (Satori) which throws
 * "u2 is not iterable" / failed-to-pipe for many PNG/WebP avatars.
 */
async function resizeAvatarPng(buffer: Buffer, size: number): Promise<Buffer | null> {
  try {
    const sharp = (await import('sharp')).default
    return await sharp(buffer)
      .rotate()
      .resize(size, size, { fit: 'cover', position: 'centre' })
      .flatten({ background: '#0b0f19' })
      .png()
      .toBuffer()
  } catch {
    return null
  }
}

async function firstRenderableAvatarPng(urls: string[], origin: string, size: number): Promise<Buffer | null> {
  for (const url of urls) {
    const raw = await fetchAvatarBuffer(url, origin)
    if (!raw) continue
    const png = await resizeAvatarPng(raw, size)
    if (png) return png
  }
  return null
}

function pngResponse(buffer: Buffer, cacheControl = ICON_CACHE_CONTROL): NextResponse {
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': cacheControl,
    },
  })
}

function solidFallback(size: number, degraded = false) {
  return pngResponse(createSolidPng(size), degraded ? DEGRADED_ICON_CACHE_CONTROL : ICON_CACHE_CONTROL)
}

async function loadCardForIcon(slug: string): Promise<{ card: MyCardData | null; degraded: boolean }> {
  try {
    return { card: await fetchCardForPublicIcon(slug), degraded: false }
  } catch (error) {
    if (error instanceof PublicCardApiError) {
      console.warn('[renderPublicCardPwaIcon] using degraded icon', {
        slug,
        kind: error.kind,
        status: error.status,
        requestId: error.requestId,
      })
      return { card: null, degraded: true }
    }
    console.warn('[renderPublicCardPwaIcon] unexpected card fetch failure; using degraded icon', {
      slug,
      message: error instanceof Error ? error.message : String(error),
    })
    return { card: null, degraded: true }
  }
}

/** Materialize ImageResponse so Satori/stream failures hit our catch (pipe errors otherwise escape). */
async function initialsIconPng(initials: string, size: number): Promise<Buffer | null> {
  try {
    const response = new ImageResponse(
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#0b0f19',
          color: 'white',
          fontSize: Math.round(size * 0.38),
          fontWeight: 700,
        }}
      >
        {initials}
      </div>,
      { width: size, height: size }
    )
    return Buffer.from(await response.arrayBuffer())
  } catch {
    return null
  }
}

export async function renderPublicCardPwaIcon(slug: string, size: 192 | 512, origin: string): Promise<Response> {
  const { card, degraded } = await loadCardForIcon(slug)
  const ownerName = card?.profile?.name?.trim() || card?.profile?.company_name?.trim() || ''
  const name = resolvePwaDisplayName(ownerName, slug)
  const candidates = card ? resolvePwaAvatarCandidates(card) : []
  const cacheControl = degraded ? DEGRADED_ICON_CACHE_CONTROL : ICON_CACHE_CONTROL

  const photoPng = await firstRenderableAvatarPng(candidates, origin, size)
  if (photoPng) return pngResponse(photoPng, cacheControl)

  const initialsPng = await initialsIconPng(initialsFromName(name), size)
  if (initialsPng) return pngResponse(initialsPng, cacheControl)

  return solidFallback(size, degraded)
}

/**
 * A back-office profile photo as a square PNG Home Screen icon. The URL comes from the browser,
 * so only https images on our media hosts are fetched (never localhost or private addresses),
 * redirects are refused, and anything that is not an image is ignored.
 */
export async function renderProfilePhotoIcon(photoUrl: string, size: 192 | 512): Promise<NextResponse | null> {
  let url: URL
  try {
    url = new URL(photoUrl)
  } catch {
    return null
  }
  const host = url.hostname.toLowerCase()
  if (url.protocol !== 'https:' || host === 'localhost' || /^[\d.]+$/.test(host) || host.includes(':')) return null
  if (!isAllowedContactImageHost(host)) return null
  try {
    const response = await fetch(url, { headers: { Accept: 'image/*' }, redirect: 'error', cache: 'no-store' })
    if (!response.ok) return null
    const buffer = Buffer.from(await response.arrayBuffer())
    if (buffer.length < 32 || buffer.length > 8_000_000 || !sniffImageContentType(buffer)) return null
    const png = await resizeAvatarPng(buffer, size)
    return png ? pngResponse(png) : null
  } catch {
    return null
  }
}
