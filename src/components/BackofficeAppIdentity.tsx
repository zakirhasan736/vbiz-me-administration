'use client'

import { backofficeOwnerIcon, backofficeShortName } from '@/lib/pwa/backofficeManifest'
import { useAuth } from '@/providers/AuthProvider'
import { useGetProfilesQuery, type ApiProfile } from '@/redux/features/profiles/profiles.api'
import { usePathname } from 'next/navigation'
import { useEffect, useMemo } from 'react'

/** The owner's own card: their personal card first, then the company card they own. */
export function pickOwnerCard(items: ApiProfile[], userId?: string | null): ApiProfile | null {
  if (!userId) return null
  const owned = items.filter((row) => row.slug && row.name?.trim())
  return (
    owned.find((row) => row.userId === userId) ||
    owned.find((row) => !row.userId && row.companyUserId === userId) ||
    null
  )
}

/** Point every `<link rel=…>` of this kind at `href` (iPhone picks any apple-touch-icon it finds). */
function upsertHeadLink(rel: string, href: string) {
  const links = Array.from(document.head.querySelectorAll<HTMLLinkElement>(`link[rel="${rel}"]`))
  if (!links.length) {
    const link = document.createElement('link')
    link.rel = rel
    document.head.appendChild(link)
    links.push(link)
  }
  for (const link of links) {
    if (link.getAttribute('href') !== href) link.setAttribute('href', href)
    link.removeAttribute('sizes')
  }
}

function upsertMeta(name: string, content: string) {
  let meta = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)
  if (!meta) {
    meta = document.createElement('meta')
    meta.name = name
    document.head.appendChild(meta)
  }
  if (meta.content !== content) meta.content = content
}

/**
 * Names the back-office Home Screen app after the signed-in owner ("Back Office - Michaelangelo")
 * with their card photo as the icon, so it is never confused with a public card app or someone
 * else's back office on a shared device. Android/desktop read the manifest; iPhone reads the
 * apple-touch-icon and apple-mobile-web-app-title at the moment of Add to Home Screen.
 */
export function BackofficeAppIdentity() {
  const { user } = useAuth()
  // Only the cards this user owns. Admins otherwise list every card on the platform, so their own
  // card was often not in the first page and the app kept the vBiz Me logo.
  const owned = useGetProfilesQuery(
    { scope: 'owned', status: 'all', skip: 0, limit: 50, sortBy: 'createdAt', sortDir: 'asc' },
    { skip: !user?.uid }
  )
  // Older API without scope=owned: fall back to the normal list.
  const all = useGetProfilesQuery({ status: 'all', skip: 0, limit: 100 }, { skip: !user?.uid || !owned.isError })
  const items = owned.data?.items ?? all.data?.items
  const card = useMemo(() => pickOwnerCard(items ?? [], user?.uid), [items, user?.uid])
  const photo = user?.photoURL?.trim() || ''
  // Re-apply after client navigations: page metadata can put the default manifest link back.
  const pathname = usePathname()

  useEffect(() => {
    if (!card?.slug) {
      // No card of their own: iPhone can still use the account photo as the Home Screen icon.
      if (/^https:\/\//i.test(photo)) upsertHeadLink('apple-touch-icon', photo)
      if (user?.displayName?.trim()) upsertMeta('apple-mobile-web-app-title', backofficeShortName(user.displayName))
      return
    }
    const slug = card.slug
    upsertHeadLink('manifest', `/backoffice.webmanifest?card=${encodeURIComponent(slug)}`)
    upsertHeadLink(
      'apple-touch-icon',
      backofficeOwnerIcon({ slug, ownerName: card.name, iconToken: card.updatedAt || '0' }, 192)
    )
    upsertMeta('apple-mobile-web-app-title', backofficeShortName(card.name))
  }, [card?.slug, card?.name, card?.updatedAt, pathname, photo, user?.displayName])

  return null
}
