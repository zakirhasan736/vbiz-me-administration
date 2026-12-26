'use client'

import { useAppDispatch } from '@/hooks/redux'
import type { NavBarLinksData } from '@/interfaces/navbarLinks.interface'
import { mapNavBarLinks } from '@/lib/api/navbar/mapNavBarLinks'
import { DEFAULT_PROFILE_SECTION } from '@/lib/profileRoutes'
import {
  encodePublicCardTabHash,
  parsePublicCardItemHash,
  parsePublicCardTabHash,
  resolveTabIdFromHash,
} from '@/lib/publicCardTabHash'
import {
  applyNavLabelOverrides,
  getNavItemById,
  LOCKED_NAV_ITEM_IDS,
  mergeCustomNavItems,
  NAV_BAR_NAV_ITEMS,
  selectEnabledNavItems,
  type NavBarNavItem,
} from '@/lib/vcardNavbar'
import { useProfileDisplay } from '@/profile-app/lib/profileDisplayContext'
import { preloadProfileSections } from '@/profile-app/sections/preloadProfileSections'
import type { ProfileTemplateVariant } from '@/profile-app/sections/sectionRegistry'
import { useGetNavBarLinksQuery } from '@/redux/api'
import { navBarLinksApi } from '@/redux/features/navbar/navbar.api'
import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

function writePublicCardTabHash(tabId: string) {
  if (typeof window === 'undefined') return
  const nextHash = encodePublicCardTabHash(tabId)
  const url = new URL(window.location.href)
  const current = url.hash || ''
  if (current === nextHash || (!nextHash && !current)) return
  const item = (url.hash || '').replace(/^#/, '').split('/')[1]
  if (nextHash) url.hash = item ? `${nextHash}/${item}` : nextHash
  else url.hash = ''
  // replaceState keeps history clean while making the shareable URL update on every tab click.
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
}

type ProfileNavigationContextValue = {
  navItems: NavBarNavItem[]
  visibleTabs: NavBarNavItem[]
  activeSectionId: string
  goToSection: (tabId: string) => void
  getNavItem: (tabId: string) => NavBarNavItem | undefined
  isNavLoading: boolean
}

const ProfileNavigationContext = createContext<ProfileNavigationContextValue | null>(null)

function resolveActiveSection(sectionId: string, visibleTabs: NavBarNavItem[]): string {
  if (visibleTabs.length === 0) return sectionId
  return visibleTabs.some((t) => t.id === sectionId) ? sectionId : visibleTabs[0].id
}

type Props = {
  children: ReactNode
  sectionId?: string
  onSectionChange?: (sectionId: string) => void
  /** Server-prefetched `/post-types?profile_id=` — backend returns owner-selected tabs. */
  initialNavBarLinks?: NavBarLinksData | null
}

/**
 * Client-side section nav.
 * Public cards sync the active tab into `location.hash` (`#services`) for share/copy/push deep-links.
 * Embedded editor preview does not touch the URL.
 */
export function ProfileNavigationProvider({
  children,
  sectionId = DEFAULT_PROFILE_SECTION,
  onSectionChange,
  initialNavBarLinks = null,
}: Props) {
  const dispatch = useAppDispatch()
  const {
    settings: displaySettings,
    cardOwnerId,
    customTabs,
    tabLabelOverrides,
    design,
    embedded,
  } = useProfileDisplay()
  const profileId = cardOwnerId?.trim() ?? ''
  const template = (design?.profileTemplate as ProfileTemplateVariant | undefined) ?? 'v3'

  const hasPrefetchedNavLinks = Boolean(initialNavBarLinks)

  useLayoutEffect(() => {
    if (!initialNavBarLinks || !profileId) return
    dispatch(navBarLinksApi.util.upsertQueryData('getNavBarLinks', profileId, initialNavBarLinks))
  }, [dispatch, initialNavBarLinks, profileId])

  const {
    data: navBarLinksFromQuery,
    isLoading: isNavLinksLoading,
    isError: isNavError,
  } = useGetNavBarLinksQuery(profileId, {
    skip: !profileId || hasPrefetchedNavLinks || embedded,
  })

  const navBarLinks = initialNavBarLinks ?? navBarLinksFromQuery

  const apiNavItems = useMemo(() => {
    if (isNavError || !navBarLinks) return []
    return mapNavBarLinks(navBarLinks)
  }, [navBarLinks, isNavError])

  const navItems = useMemo(() => {
    const apiById = new Map(apiNavItems.map((item) => [item.id, item]))
    const catalogItems = mergeCustomNavItems(NAV_BAR_NAV_ITEMS, customTabs)
    const mergedCatalogItems = catalogItems.map((item) => {
      const apiItem = apiById.get(item.id)
      return apiItem ? { ...item, apiSectionName: apiItem.apiSectionName ?? item.apiSectionName } : item
    })
    const catalogIds = new Set(mergedCatalogItems.map((item) => item.id))
    const apiOnlyItems = apiNavItems.filter((item) => !catalogIds.has(item.id))
    return applyNavLabelOverrides([...mergedCatalogItems, ...apiOnlyItems], tabLabelOverrides)
  }, [apiNavItems, customTabs, tabLabelOverrides])

  const visibleTabs = useMemo(() => {
    if (!displaySettings.globalEnabled) return []
    if (embedded) return selectEnabledNavItems(navItems, displaySettings)
    if (Array.isArray(displaySettings.editorNavOrder) && displaySettings.editorNavOrder.length) {
      return selectEnabledNavItems(navItems, displaySettings)
    }
    if (apiNavItems.length) {
      const byId = new Map(navItems.map((item) => [item.id, item]))
      return apiNavItems.map((item) => byId.get(item.id) ?? item)
    }
    return selectEnabledNavItems(navItems, displaySettings).filter((item) => LOCKED_NAV_ITEM_IDS.has(item.id))
  }, [apiNavItems, displaySettings, embedded, navItems])

  const isNavLoading = embedded || hasPrefetchedNavLinks ? false : isNavLinksLoading

  // Warm every reachable section chunk so tab switches never suspend.
  useEffect(() => {
    if (!visibleTabs.length) return
    preloadProfileSections(
      visibleTabs.map((tab) => tab.profileContent ?? 'empty'),
      template
    )
  }, [visibleTabs, template])

  const getNavItem = useCallback((tabId: string) => getNavItemById(tabId, navItems), [navItems])

  const [localSectionId, setLocalSectionId] = useState<string | null>(null)
  const [prevSectionId, setPrevSectionId] = useState(sectionId)
  // Preserve `#aboutme` (etc.) until visible tabs load — otherwise default Home overwrites the hash.
  const pendingHashRef = useRef<string | null>(
    typeof window !== 'undefined' && !embedded ? parsePublicCardTabHash(window.location.hash) : null
  )
  const hashReadyRef = useRef(Boolean(embedded || (typeof window !== 'undefined' && !window.location.hash)))

  if (sectionId !== prevSectionId) {
    setPrevSectionId(sectionId)
    setLocalSectionId(null)
  }

  // Public deep-link: open the tab named in `#services` / `#aboutme` on first paint / hashchange.
  useLayoutEffect(() => {
    if (embedded || typeof window === 'undefined') return
    const applyHash = () => {
      const hashId = parsePublicCardTabHash(window.location.hash) || pendingHashRef.current
      if (!hashId) {
        pendingHashRef.current = null
        hashReadyRef.current = true
        return
      }
      if (!visibleTabs.length) {
        pendingHashRef.current = hashId
        return
      }
      const matched = resolveTabIdFromHash(hashId, visibleTabs)
      hashReadyRef.current = true
      pendingHashRef.current = null
      if (!matched) return
      setLocalSectionId(matched)
      onSectionChange?.(matched)
      const itemId = parsePublicCardItemHash(window.location.hash)
      if (itemId) {
        window.setTimeout(() => {
          document.getElementById(itemId)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }, 400)
      }
    }
    applyHash()
    window.addEventListener('hashchange', applyHash)
    return () => window.removeEventListener('hashchange', applyHash)
  }, [embedded, onSectionChange, visibleTabs])

  const activeSectionId = resolveActiveSection(localSectionId ?? sectionId, visibleTabs)

  // Keep the address bar hash aligned with the active public tab for copy/share.
  useEffect(() => {
    if (embedded) return
    // Wait until deep-link hash is applied (or confirmed unmatched) before writing.
    if (pendingHashRef.current && !hashReadyRef.current) return
    writePublicCardTabHash(activeSectionId)
  }, [activeSectionId, embedded, visibleTabs.length])

  const goToSection = useCallback(
    (tabId: string) => {
      const nextId = resolveActiveSection(tabId, visibleTabs)
      const apply = () => {
        setLocalSectionId(nextId)
        onSectionChange?.(nextId)
        if (!embedded) writePublicCardTabHash(nextId)
      }
      // Public cards can wait a frame for the next chunk. The editor phone must follow instantly.
      if (embedded) apply()
      else startTransition(apply)
    },
    [embedded, onSectionChange, visibleTabs]
  )

  const value = useMemo<ProfileNavigationContextValue>(
    () => ({
      navItems,
      visibleTabs,
      activeSectionId,
      goToSection,
      getNavItem,
      isNavLoading,
    }),
    [navItems, visibleTabs, activeSectionId, goToSection, getNavItem, isNavLoading]
  )

  return <ProfileNavigationContext.Provider value={value}>{children}</ProfileNavigationContext.Provider>
}

export function useProfileNavigation(): ProfileNavigationContextValue {
  const ctx = useContext(ProfileNavigationContext)
  if (!ctx) {
    throw new Error('useProfileNavigation must be used within ProfileNavigationProvider')
  }
  return ctx
}
