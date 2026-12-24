'use client'

import { deactivateDashboardPush } from '@/lib/notifications'
import { getOrCreateGuestId } from '@/profile-app/lib/guestId'
import {
  getReadyRegistration,
  pausePushForWorker,
  resolveVisitorPushEndpoint,
  unsubscribeFromCard,
} from '@/profile-app/lib/pushNotifications'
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

/**
 * Pause browser SW Web Push on this phone once the user switches to the native
 * vBiz Me Connects mobile app, so they never receive duplicate browser + app notifications.
 */
export async function pauseBrowserPushForMobileApp(cardSlug?: string): Promise<string | null> {
  if (typeof window === 'undefined') return null
  markMobileAppConnectedOnThisPhone()

  let endpoint: string | null = null
  try {
    endpoint = await resolveVisitorPushEndpoint(600)
  } catch {
    endpoint = null
  }

  try {
    if (cardSlug?.trim()) {
      await unsubscribeFromCard(cardSlug.trim()).catch(() => undefined)
    }
    await deactivateDashboardPush().catch(() => undefined)
    await pausePushForWorker().catch(() => undefined)
    const reg = await getReadyRegistration().catch(() => null)
    const sub = await reg?.pushManager?.getSubscription().catch(() => null)
    if (sub?.endpoint && !endpoint) {
      endpoint = sub.endpoint
    }
    await sub?.unsubscribe().catch(() => undefined)
  } catch {
    /* best effort */
  }

  return endpoint
}

/**
 * Build the deep link (`vbizme://connect?card=...&guestId=...&browserEndpoint=...`) for a public card
 * and pause this browser's Web Push subscription so the mobile app takes over cleanly.
 */
export async function openPublicCardInMobileApp(cardSlug: string): Promise<void> {
  if (typeof window === 'undefined') return
  const slug = cardSlug.trim()
  const guestId = getOrCreateGuestId()
  const browserEndpoint = await pauseBrowserPushForMobileApp(slug)

  const params = new URLSearchParams()
  if (slug) params.set('card', slug)
  if (guestId) params.set('guestId', guestId)
  if (browserEndpoint) params.set('browserEndpoint', browserEndpoint)

  const deepLink = `vbizme://connect?${params.toString()}`
  window.location.href = deepLink
}

/**
 * Mint a one-tap Back Office exchange token (`GET /api/v1/app/connect/browser`),
 * pause this phone's browser Web Push, and open the vBiz Me Connects Android app
 * so the card owner is connected permanently in one tap.
 */
export async function openBackofficeInMobileApp(): Promise<{ deepLink: string; usedExchangeToken: boolean }> {
  if (typeof window === 'undefined') {
    return { deepLink: 'vbizme://connect', usedExchangeToken: false }
  }

  const browserEndpoint = await pauseBrowserPushForMobileApp()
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
