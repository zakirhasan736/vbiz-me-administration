import { buildProfilePath } from '@/lib/profileRoutes'

/** The signed-in owner's card the back-office app is named after. */
export type BackofficeOwnerCard = {
  slug: string
  ownerName: string
  /** Cache-buster for the owner's photo, so a new photo replaces the old Home Screen icon. */
  iconToken?: string
}

const BRAND = 'vBiz Me'

/** "Back Office - Michaelangelo" (short label under the Home Screen icon). */
export function backofficeShortName(ownerName?: string | null): string {
  const name = ownerName?.trim()
  return name ? `Back Office - ${name}`.slice(0, 30) : `${BRAND} Back Office`
}

/** "vBiz Me Back Office - Michaelangelo" (install dialogs, app switcher). */
export function backofficeAppName(ownerName?: string | null): string {
  const name = ownerName?.trim()
  return name ? `${BRAND} Back Office - ${name}`.slice(0, 60) : `${BRAND} Back Office`
}

/** Same-origin card photo icon (rendered as PNG by /vCard/{slug}/icon/{size}). */
export function backofficeOwnerIcon(card: BackofficeOwnerCard, size: 192 | 512): string {
  return `${buildProfilePath(card.slug)}/icon/${size}?v=${encodeURIComponent(card.iconToken || '0')}`
}

/**
 * Back-office web app manifest. `id` and `start_url` never change, so an installed back office
 * stays the same app; only its name and icon follow the owner. Without an owner card it falls
 * back to the vBiz Me logo.
 */
export function buildBackofficeManifest(owner?: BackofficeOwnerCard | null) {
  const icons = owner
    ? [
        { src: backofficeOwnerIcon(owner, 192), sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: backofficeOwnerIcon(owner, 512), sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: backofficeOwnerIcon(owner, 192), sizes: '192x192', type: 'image/png', purpose: 'maskable' },
        { src: backofficeOwnerIcon(owner, 512), sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ]
    : [
        { src: '/icon-vbizme-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/icon-vbizme-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png', purpose: 'any' },
      ]
  const name = backofficeAppName(owner?.ownerName)
  return {
    // Distinct from public card apps (/vCard/{slug}/), which customers install.
    id: '/',
    name,
    short_name: backofficeShortName(owner?.ownerName),
    description: owner
      ? `${owner.ownerName}'s vBiz Me back office: alerts for new contacts, return visits, meetings and wishes.`
      : 'Your vBiz Me back office: alerts for new contacts, return visits, meetings and wishes.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui', 'browser'],
    orientation: 'portrait',
    background_color: '#0b0f19',
    theme_color: '#0b0f19',
    icons,
  }
}
