'use client'

import { refreshSession } from '@/lib/auth/sessionClient'
import { APP_CONNECT_PATH } from '@/lib/auth/sessionPolicy'
import { isAndroidDevice } from '@/lib/push/iosPushGuidance'
import { getOrCreateGuestId } from '@/profile-app/lib/guestId'
import { getReadyRegistration, resolveVisitorPushEndpoint } from '@/profile-app/lib/pushNotifications'
import { baseUrl } from '@/redux/api/api'
import { updateAuthState } from '@/redux/features/auth/user.slice'
import { store } from '@/redux/store'

export const MOBILE_APP_CONNECTED_KEY = 'vbiz_mobile_app_connected_at'
const LAST_APP_CARD_KEY = 'vbiz_app_last_card'
const ANDROID_APP_ID = 'com.vbizme.connects'
export const DEFAULT_ANDROID_APK_URL =
  process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() || '/downloads/vBiz-Me-Connects-Release.apk'

function rememberAppCard(slug: string) {
  try {
    localStorage.setItem(LAST_APP_CARD_KEY, slug)
  } catch {
    /* ignore */
  }
}

/** The card this browser last chose to install / open the app for. */
export function readLastAppCard(): string | null {
  try {
    return localStorage.getItem(LAST_APP_CARD_KEY)?.trim() || null
  } catch {
    return null
  }
}

/** On Android the link names our app, so no other app can pick up the one-time token. */
function buildAppLink(params: URLSearchParams): string {
  const query = params.toString()
  return isAndroidDevice()
    ? `intent://connect?${query}#Intent;scheme=vbizme;package=${ANDROID_APP_ID};end`
    : `vbizme://connect?${query}`
}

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
 * Record a short-lived deferred handoff on the backend when a visitor taps "Install Android App (APK)"
 * on a public card page, so the freshly installed APK automatically links this card on first launch.
 */
export async function recordDeferredCardInstallHandoff(cardSlug: string): Promise<void> {
  if (typeof window === 'undefined') return
  const slug = cardSlug.trim()
  if (!slug) return
  rememberAppCard(slug)
  const guestId = getOrCreateGuestId()
  const browserEndpoint = await readBrowserPushEndpoint().catch(() => null)
  const apiRoot = baseUrl.replace(/\/$/, '')
  try {
    await fetch(`${apiRoot}/app/connect/deferred`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        cardSlug: slug,
        guestId: guestId || undefined,
        browserEndpoint: browserEndpoint || undefined,
      }),
    })
  } catch {
    /* non-blocking */
  }
}

/** Link that follows a public card in the app. PWA push stays registered. */
export async function createPublicCardAppLink(cardSlug: string): Promise<string> {
  const slug = cardSlug.trim()
  const guestId = getOrCreateGuestId()
  const browserEndpoint = await readBrowserPushEndpoint()
  const params = new URLSearchParams({ card: slug })
  if (guestId) params.set('guestId', guestId)
  if (browserEndpoint) params.set('browserEndpoint', browserEndpoint)
  return buildAppLink(params)
}

export async function openPublicCardInMobileApp(cardSlug: string): Promise<void> {
  if (typeof window === 'undefined' || !cardSlug.trim()) return
  rememberAppCard(cardSlug.trim())
  const link = await createPublicCardAppLink(cardSlug)
  markMobileAppConnectedOnThisPhone()
  window.location.href = link
}

export type BackofficeAppLink = { status: 'ready'; link: string } | { status: 'signed-out' } | { status: 'error' }

/** Mint a one-time token for the signed-in account and return the link that connects the app. */
export async function createBackofficeAppLink(): Promise<BackofficeAppLink> {
  const browserEndpoint = await readBrowserPushEndpoint()
  const url = new URL(`${baseUrl.replace(/\/$/, '')}/app/connect/browser`)
  if (browserEndpoint) url.searchParams.set('browserEndpoint', browserEndpoint)

  const request = (token?: string | null) =>
    fetch(url, {
      credentials: 'include',
      cache: 'no-store',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })

  try {
    const token = store.getState().user?.token
    let res = await request(token)
    if (res.status === 401 || res.status === 403) {
      const renewed = await refreshSession(token)
      if (!renewed.accessToken) return { status: renewed.hardExpired ? 'signed-out' : 'error' }
      store.dispatch(updateAuthState({ token: renewed.accessToken }))
      res = await request(renewed.accessToken)
    }
    if (!res.ok) return { status: 'error' }
    const json = (await res.json()) as { data?: { exchangeToken?: string } }
    const exchangeToken = json?.data?.exchangeToken
    if (!exchangeToken) return { status: 'error' }
    const params = new URLSearchParams({ token: exchangeToken })
    if (browserEndpoint) params.set('browserEndpoint', browserEndpoint)
    return { status: 'ready', link: buildAppLink(params) }
  } catch {
    return { status: 'error' }
  }
}

/** Back-office button: connect the app, or fall back to the link page, which handles login and retry. */
export async function openBackofficeInMobileApp(): Promise<void> {
  if (typeof window === 'undefined') return
  const result = await createBackofficeAppLink()
  if (result.status !== 'ready') {
    window.location.href = APP_CONNECT_PATH
    return
  }
  markMobileAppConnectedOnThisPhone()
  window.location.href = result.link
}
