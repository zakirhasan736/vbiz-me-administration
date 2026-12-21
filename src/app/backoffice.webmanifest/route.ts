/**
 * Web app manifest for the back office (dashboard, CRM, corporate back office, settings).
 *
 * iPhone/iPad only allow Web Push inside a Home Screen web app, and Safari only opens a Home
 * Screen icon as an app (standalone) when the page links a manifest with display "standalone".
 *
 * `?card={slug}` names the app after the signed-in owner ("Back Office - Michaelangelo") with
 * their card photo as the icon (the back office sets this once it knows the owner). Public cards
 * keep their own per-card manifest (/vCard/{slug}/manifest.webmanifest).
 */
import { fetchMyCardBySlug } from '@/lib/api/myCard/fetchMyCardBySlug'
import { buildBackofficeManifest, type BackofficeOwnerCard } from '@/lib/pwa/backofficeManifest'
import { pwaIconCacheToken, resolvePwaAvatarUrl } from '@/lib/pwa/resolvePublicCardPwa'

const SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,119}$/i

async function ownerCard(slug: string | null): Promise<BackofficeOwnerCard | null> {
  const clean = slug?.trim() || ''
  if (!SLUG_RE.test(clean)) return null
  try {
    const card = await fetchMyCardBySlug(clean)
    const ownerName = card?.profile?.name?.trim() || card?.profile?.company_name?.trim() || ''
    if (!card || !ownerName) return null
    return { slug: clean, ownerName, iconToken: pwaIconCacheToken(resolvePwaAvatarUrl(card)) }
  } catch {
    return null
  }
}

export async function GET(request?: Request) {
  const slug = request ? new URL(request.url).searchParams.get('card') : null
  const manifest = buildBackofficeManifest(await ownerCard(slug))
  return new Response(JSON.stringify(manifest), {
    status: 200,
    headers: {
      'Content-Type': 'application/manifest+json',
      'Cache-Control': 'public, max-age=300, must-revalidate',
    },
  })
}
