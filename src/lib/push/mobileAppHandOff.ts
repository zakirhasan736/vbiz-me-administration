'use client'

import { getOrCreateGuestId } from '@/profile-app/lib/guestId'
import { getReadyRegistration, resolveVisitorPushEndpoint } from '@/profile-app/lib/pushNotifications'
import { baseUrl } from '@/redux/api/api'
import { store } from '@/redux/store'

export const MOBILE_APP_CONNECTED_KEY = 'vbiz_mobile_app_connected_at'
export const DEFAULT_ANDROID_APK_URL =
  process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() || '/downloads/vBiz-Me-Connects-Release.apk'

export function isMobileAppConnectedOnThisPhone(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return Boolean(localStorage.getItem(MOBILE_APP_CONNECTED_KEY))
  } catch {
    return false
  }
}

export function markMobileAppConnectedOnThisPhone() {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(MOBILE_APP_CONNECTED_KEY, new Date().toISOString())
  } catch {
    /* ignore */
  }
}

export function clearMobileAppConnectedOnThisPhone() {
  if (typeof window === 'undefined') return
  try {
    localStorage.removeItem(MOBILE_APP_CONNECTED_KEY)
  } catch {
    /* ignore */
  }
}

/** Read this browser's current Web Push endpoint without changing the PWA subscription. */
export async function readBrowserPushEndpoint(): Promise<string | null> {
  if (typeof window === 'undefined') return null
  try {
    const visitorEndpoint = await resolveVisitorPushEndpoint(600)
    if (visitorEndpoint) return visitorEndpoint
  } catch {
    /* ignore */
  }
  try {
    const reg = await getReadyRegistration().catch(() => null)
    const sub = await reg?.pushManager?.getSubscription().catch(() => null)
    return sub?.endpoint || null
  } catch {
    return null
  }
}

/**
 * Build the deep link (`vbizme://connect?card=...&guestId=...&browserEndpoint=...`) for a public card.
 * PWA push stays registered so existing Home Screen / browser alerts keep working.
 */
export async function openPublicCardInMobileApp(cardSlug: string): Promise<void> {
  if (typeof window === 'undefined') return
  const slug = cardSlug.trim()
  const guestId = getOrCreateGuestId()
  const browserEndpoint = await readBrowserPushEndpoint()
  markMobileAppConnectedOnThisPhone()

  const params = new URLSearchParams()
  if (slug) params.set('card', slug)
  if (guestId) params.set('guestId', guestId)
  if (browserEndpoint) params.set('browserEndpoint', browserEndpoint)

  const deepLink = `vbizme://connect?${params.toString()}`
  window.location.href = deepLink
}

/**
 * Mint a one-tap Back Office exchange token (`GET /api/v1/app/connect/browser`)
 * and open the vBiz Me Connects Android app. PWA push on this phone is left as-is.
 */
export async function openBackofficeInMobileApp(): Promise<{ deepLink: string; usedExchangeToken: boolean }> {
  if (typeof window === 'undefined') {
    return { deepLink: 'vbizme://connect', usedExchangeToken: false }
  }

  const browserEndpoint = await readBrowserPushEndpoint()
  markMobileAppConnectedOnThisPhone()
  const token = store.getState().user?.token
  const apiRoot = baseUrl.replace(/\/$/, '')

  try {
    const query = browserEndpoint ? `?browserEndpoint=${encodeURIComponent(browserEndpoint)}` : ''
    const res = await fetch(`${apiRoot}/app/connect/browser${query}`, {
      method: 'GET',
      credentials: 'include',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
    if (res.ok) {
      const json = (await res.json()) as {
        data?: { exchangeToken?: string; deepLink?: string }
      }
      const exchangeToken = json?.data?.exchangeToken
      if (exchangeToken) {
        const params = new URLSearchParams({ token: exchangeToken })
        if (browserEndpoint) params.set('browserEndpoint', browserEndpoint)
        const deepLink = `vbizme://connect?${params.toString()}`
        window.location.href = deepLink
        return { deepLink, usedExchangeToken: true }
      }
    }
  } catch {
    /* fallback to direct deep link */
  }

  const params = new URLSearchParams()
  if (browserEndpoint) params.set('browserEndpoint', browserEndpoint)
  const deepLink = params.toString() ? `vbizme://connect?${params.toString()}` : 'vbizme://connect'
  window.location.href = deepLink
  return { deepLink, usedExchangeToken: false }
}
