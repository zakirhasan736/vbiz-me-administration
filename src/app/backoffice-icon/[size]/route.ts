/**
 * Back-office Home Screen icon: the owner's back-office profile photo first, then their card's
 * photo, then the vBiz Me logo. Used by the back-office manifest (Android/desktop) and the
 * apple-touch-icon (iPhone).
 */
import { renderProfilePhotoIcon, renderPublicCardPwaIcon } from '@/lib/pwa/renderPublicCardIcon'
import { NextResponse, type NextRequest } from 'next/server'

const SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,119}$/i

export async function GET(request: NextRequest, context: { params: Promise<{ size: string }> }) {
  const { size: rawSize } = await context.params
  const size: 192 | 512 = rawSize === '512' ? 512 : 192
  const photo = request.nextUrl.searchParams.get('photo')?.trim() || ''
  const card = request.nextUrl.searchParams.get('card')?.trim() || ''

  if (photo) {
    const icon = await renderProfilePhotoIcon(photo, size)
    if (icon) return icon
  }
  if (SLUG_RE.test(card)) return renderPublicCardPwaIcon(card, size, request.nextUrl.origin)
  return NextResponse.redirect(new URL(size === 512 ? '/icon-vbizme-512.png' : '/icon-vbizme-192.png', request.url))
}
