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

function upsertHeadLink(rel: string, href: string) {
  let link = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)
  if (!link) {
    link = document.createElement('link')
    link.rel = rel
    document.head.appendChild(link)
  }
  if (link.getAttribute('href') !== href) link.setAttribute('href', href)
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
  const { data } = useGetProfilesQuery({ status: 'all', skip: 0, limit: 100 }, { skip: !user?.uid })
  const card = useMemo(() => pickOwnerCard(data?.items ?? [], user?.uid), [data?.items, user?.uid])
  // Re-apply after client navigations: page metadata can put the default manifest link back.
  const pathname = usePathname()

  useEffect(() => {
    if (!card?.slug) return
    const slug = card.slug
    upsertHeadLink('manifest', `/backoffice.webmanifest?card=${encodeURIComponent(slug)}`)
    upsertHeadLink(
      'apple-touch-icon',
      backofficeOwnerIcon({ slug, ownerName: card.name, iconToken: card.updatedAt || '0' }, 192)
    )
    upsertMeta('apple-mobile-web-app-title', backofficeShortName(card.name))
  }, [card?.slug, card?.name, card?.updatedAt, pathname])

  return null
}
