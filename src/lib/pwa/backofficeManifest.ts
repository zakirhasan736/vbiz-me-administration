/** The signed-in owner's card the back-office app is named after. */
export type BackofficeOwnerCard = {
  slug: string
  ownerName: string
  /** Back-office profile photo (account avatar). Preferred icon; the card photo is the fallback. */
  photo?: string | null
  /** Cache-buster for the owner's photo, so a new photo replaces the old Home Screen icon. */
  iconToken?: string
}

const BRAND = 'vBiz Me'

/** "Backoffice - Michaelangelo": the name saved under the Home Screen icon (card name). */
export function backofficeShortName(cardName?: string | null): string {
  const name = cardName?.trim()
  return name ? `Backoffice - ${name}`.slice(0, 40) : `${BRAND} Backoffice`
}

/** Install dialogs and the app switcher use the same name. */
export function backofficeAppName(cardName?: string | null): string {
  return backofficeShortName(cardName)
}

/** Only real https photo URLs are passed on; the icon route checks the host again. */
function cleanPhoto(photo?: string | null): string {
  const value = photo?.trim() || ''
  return /^https:\/\//i.test(value) && value.length <= 600 ? value : ''
}

/**
 * Same-origin PNG icon: back-office profile photo first, then the card's photo, then the vBiz Me
 * logo (rendered by /backoffice-icon/{size}).
 */
export function backofficeOwnerIcon(card: BackofficeOwnerCard, size: 192 | 512): string {
  const params = new URLSearchParams()
  if (card.slug) params.set('card', card.slug)
  const photo = cleanPhoto(card.photo)
  if (photo) params.set('photo', photo)
  params.set('v', card.iconToken || '0')
  return `/backoffice-icon/${size}?${params.toString()}`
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
    description: owner?.ownerName
      ? `${owner.ownerName} Backoffice on vBiz Me: alerts for new contacts, return visits, meetings and wishes.`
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
