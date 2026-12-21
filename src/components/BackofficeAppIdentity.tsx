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
 * Names the back-office Home Screen app "Backoffice - <card name>" with the back-office profile
 * photo as the icon (the card's photo when there is none), so it is never confused with a public card app or someone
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
    const https = /^https:\/\//i.test(photo) ? photo : ''
    const slug = card?.slug || ''
    if (!slug && !https) return
    // Icon: back-office profile photo first, then the card's photo (rendered as a PNG by
    // /backoffice-icon). Name: "Backoffice - <card name>".
    const owner = { slug, ownerName: card?.name || '', photo: https, iconToken: card?.updatedAt || '0' }
    const query = new URLSearchParams()
    if (slug) query.set('card', slug)
    if (https) query.set('photo', https)
    upsertHeadLink('manifest', `/backoffice.webmanifest?${query.toString()}`)
    upsertHeadLink('apple-touch-icon', backofficeOwnerIcon(owner, 192))
    upsertMeta('apple-mobile-web-app-title', backofficeShortName(card?.name || user?.displayName))
  }, [card?.slug, card?.name, card?.updatedAt, pathname, photo, user?.displayName])

  return null
}
