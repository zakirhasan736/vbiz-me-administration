import { readNotificationPermission, shouldShowIosHomeScreenPushGuide } from '@/lib/push/iosPushGuidance'
import {
  assertValidVapidPublicKey,
  getReadyRegistration,
  isPushSupported,
  OWNER_PUSH_OK_KEY,
  OWNER_PUSH_PENDING_KEY,
  rememberOwnerCardSlugs,
  rememberPushForWorker,
  resolveVapidPublicKey,
  rotateServerEndpoint,
  subscriptionToPayload,
  vapidKeyToArrayBuffer,
} from '@/profile-app/lib/pushNotifications'
import { baseUrl } from '@/redux/api/api'
import { store } from '@/redux/store'

type ProfileListRow = { id?: string; slug?: string | null; userId?: string | null; companyUserId?: string | null }

const OWNER_PUSH_VAPID_KEY = 'vbiz_owner_push_vapid'

function waitForAuthToken(maxMs = 15000): Promise<string | null> {
  if (typeof window === 'undefined') return Promise.resolve(null)
  const existing = store.getState().user.token
  if (existing) return Promise.resolve(existing)

  return new Promise((resolve) => {
    const started = Date.now()
    const tick = window.setInterval(() => {
      const token = store.getState().user.token
      if (token) {
        window.clearInterval(tick)
        resolve(token)
        return
      }
      if (Date.now() - started >= maxMs) {
        window.clearInterval(tick)
        resolve(null)
      }
    }, 200)
  })
}

function profileIdsFromListResponse(json: unknown): string[] {
  if (!json || typeof json !== 'object') return []
  const root = json as {
    data?: ProfileListRow[] | { items?: ProfileListRow[] }
    items?: ProfileListRow[]
  }
  const rows = Array.isArray(root.data)
    ? root.data
    : Array.isArray(root.data?.items)
      ? root.data.items
      : Array.isArray(root.items)
        ? root.items
        : []
  const ids = directlyOwnedIds(rows, store.getState().user.user?.id)
  // Card pages on this browser then know which cards are the owner's own.
  rememberOwnerCardSlugs(rows.filter((row) => row.id && row.slug && ids.includes(row.id)).map((row) => row.slug || ''))
  return ids
}

/**
 * Owner alerts belong to each card's DIRECT owner (member when assigned, else corporate).
 * A corporate login also lists its linked member cards — skip those, so the corporate
 * device never receives push for them (the dashboard still shows their activity).
 * The server enforces the same rule; this just avoids pointless registration calls.
 */
export function directlyOwnedIds(rows: ProfileListRow[], myUserId?: string | null): string[] {
  const ids: string[] = []
  for (const row of rows) {
    if (!row.id) continue
    const directOwner = row.userId || row.companyUserId || null
    // Older API responses without ownership fields: let the server decide.
    if (!myUserId || (row.userId === undefined && row.companyUserId === undefined) || directOwner === myUserId) {
      ids.push(row.id)
    }
  }
  return ids
}

function uint8ArraysEqual(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false
  }
  return true
}

function subscriptionMatchesVapidKey(subscription: PushSubscription, vapidKeyBytes: Uint8Array) {
  const existingKey = subscription.options?.applicationServerKey
  if (!existingKey) return false
  return uint8ArraysEqual(new Uint8Array(existingKey), vapidKeyBytes)
}

export function markOwnerPushPending() {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(OWNER_PUSH_PENDING_KEY, '1')
  } catch {
    /* ignore */
  }
}

export function clearOwnerPushPending() {
  if (typeof window === 'undefined') return
  try {
    localStorage.removeItem(OWNER_PUSH_PENDING_KEY)
    localStorage.setItem(OWNER_PUSH_OK_KEY, String(Date.now()))
  } catch {
    /* ignore */
  }
}

export function isOwnerPushPending(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return localStorage.getItem(OWNER_PUSH_PENDING_KEY) === '1'
  } catch {
    return false
  }
}

function persistVapidPublicKey(publicKey: string) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(OWNER_PUSH_VAPID_KEY, publicKey)
    // SW can read this via clients / cache for pushsubscriptionchange resubscribe.
    void caches.open('vbiz-owner-push-meta').then((cache) =>
      cache.put(
        '/__vbiz_owner_vapid',
        new Response(JSON.stringify({ publicKey }), {
          headers: { 'Content-Type': 'application/json' },
        })
      )
    )
  } catch {
    /* ignore */
  }
}

/** The server answers 200 with `skipped: true` when this user is not the card's direct owner. */
async function savedOnServer(res: Response): Promise<boolean> {
  if (!res.ok) return false
  try {
    const json = (await res.json()) as { data?: { skipped?: boolean; subscribed?: boolean } }
    return json?.data?.skipped !== true && json?.data?.subscribed !== false
  } catch {
    return true
  }
}

async function postOwnerSubscribe(
  profileId: string,
  token: string,
  payload: ReturnType<typeof subscriptionToPayload>
): Promise<boolean> {
  const body = {
    profileId,
    endpoint: payload.endpoint,
    keys: payload.keys,
    browser: navigator.userAgent.includes('Firefox')
      ? 'firefox'
      : navigator.userAgent.includes('Edg')
        ? 'edge'
        : 'chrome',
    platform: /Mobile|Android|iPhone/i.test(navigator.userAgent) ? 'mobile' : 'desktop',
  }

  // Prefer same-origin proxy (reliable after first Allow with tab closed later).
  // Retry once — mobile networks often drop the first request after the permission dialog.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const proxied = await fetch('/api/owner-push/subscribe', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      })
      if (proxied.ok) return savedOnServer(proxied)
    } catch {
      /* fall through / retry */
    }
    if (attempt === 0) await new Promise((r) => setTimeout(r, 500))
  }

  const apiRoot = baseUrl.replace(/\/$/, '')
  try {
    const res = await fetch(`${apiRoot}/profiles/${encodeURIComponent(profileId)}/push/subscribe`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        endpoint: body.endpoint,
        keys: body.keys,
        audience: 'owner',
        browser: body.browser,
        platform: body.platform,
      }),
    })
    return savedOnServer(res)
  } catch {
    return false
  }
}

/**
 * Register this browser as an **owner** Web Push device for each owned card.
 * Distinct from public-card follower subscriptions (savers who allow notifications).
 * Once saved, Chrome/Firefox deliver OS push even with the backoffice tab closed.
 */
export async function registerOwnerPushForProfiles(profileIds: string[]): Promise<{ registered: number }> {
  const ids = [...new Set(profileIds.map((id) => id.trim()).filter(Boolean))]
  if (!ids.length || !isPushSupported()) return { registered: 0 }

  const token = (await waitForAuthToken()) || store.getState().user.token
  if (!token) {
    markOwnerPushPending()
    return { registered: 0 }
  }

  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
    return { registered: 0 }
  }

  markOwnerPushPending()

  try {
    const publicKey = await resolveVapidPublicKey()
    const keyBytes = assertValidVapidPublicKey(publicKey)
    persistVapidPublicKey(publicKey)

    // Wait for an active controlling worker — subscribe before ready often fails silently.
    const registration = await getReadyRegistration()
    if (!registration?.pushManager) return { registered: 0 }

    let subscription = await registration.pushManager.getSubscription()
    let replacedEndpoint: string | null = null
    // Stale follower/env key must be replaced or OS push never arrives after Allow.
    if (subscription && !subscriptionMatchesVapidKey(subscription, keyBytes)) {
      replacedEndpoint = subscription.endpoint
      await subscription.unsubscribe().catch(() => null)
      subscription = null
    }
    if (!subscription) {
      // Android Chrome can fail the first subscribe while the worker is still activating.
      // Retry once after a short pause before giving up.
      const subscribeOnce = () =>
        registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: vapidKeyToArrayBuffer(keyBytes),
        })
      try {
        subscription = await subscribeOnce()
      } catch {
        await new Promise((r) => setTimeout(r, 600))
        subscription = await subscribeOnce()
      }
    }
    // Card follows on the replaced endpoint move to the new one; the worker can now heal
    // this device itself if the browser renews the endpoint later.
    await rotateServerEndpoint(replacedEndpoint, subscription)
    await rememberPushForWorker(subscription, publicKey)

    const payload = subscriptionToPayload(subscription)
    let registered = 0

    for (const profileId of ids) {
      const ok = await postOwnerSubscribe(profileId, token, payload)
      if (ok) registered += 1
    }

    if (registered > 0) {
      clearOwnerPushPending()
    }

    return { registered }
  } catch {
    return { registered: 0 }
  }
}

/** Owned card ids for the signed-in owner (null when the list request fails). */
export async function fetchOwnedProfileIds(token: string): Promise<string[] | null> {
  const apiRoot = baseUrl.replace(/\/$/, '')
  try {
    // scope=owned: admins otherwise list every card on the platform (newest first), so their own
    // card could fall outside the page and this device was never registered for alerts.
    const res = await fetch(`${apiRoot}/profiles?scope=owned&limit=500`, {
      credentials: 'include',
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!res.ok) return null
    return profileIdsFromListResponse(await res.json())
  } catch {
    return null
  }
}

/** Load owned profile ids and register owner push for this browser. */
export async function registerOwnerPushForCurrentUser(): Promise<{ registered: number }> {
  const token = await waitForAuthToken()
  if (!token) {
    markOwnerPushPending()
    return { registered: 0 }
  }

  const ids = await fetchOwnedProfileIds(token)
  if (!ids?.length) {
    markOwnerPushPending()
    return { registered: 0 }
  }
  return registerOwnerPushForProfiles(ids)
}

export type OwnerPushTestResult =
  | { ok: true; devices: number; thisDeviceRegistered: boolean; delaySeconds: number }
  | {
      ok: false
      reason:
        'ios_home_screen' | 'unsupported' | 'permission' | 'not_signed_in' | 'no_cards' | 'not_registered' | 'error'
      message: string
    }

/**
 * Owner self-test from Settings: make sure THIS device is registered as an owner push
 * target, then ask the server to send a test alert after `delaySeconds` so the owner
 * can lock the phone / close vBiz Me and confirm lock-screen delivery.
 * Call from a click handler (permission prompts need a user gesture).
 */
export async function sendOwnerTestPush(delaySeconds = 10): Promise<OwnerPushTestResult> {
  if (shouldShowIosHomeScreenPushGuide()) {
    return {
      ok: false,
      reason: 'ios_home_screen',
      message:
        'On iPhone, alerts only work from the Home Screen app. In Safari tap Share → Add to Home Screen, open vBiz Me from that icon, sign in, then run this test again.',
    }
  }
  if (!isPushSupported()) {
    return { ok: false, reason: 'unsupported', message: 'This browser does not support push notifications.' }
  }

  let permission = readNotificationPermission()
  if (permission === 'default') {
    try {
      permission = await window.Notification.requestPermission()
    } catch {
      /* treated as not granted below */
    }
  }
  if (permission !== 'granted') {
    return {
      ok: false,
      reason: 'permission',
      message:
        'Notifications are blocked for vBiz Me on this device. Allow them in your browser or phone settings, then try again.',
    }
  }

  const token = (await waitForAuthToken(5000)) || store.getState().user.token
  if (!token) return { ok: false, reason: 'not_signed_in', message: 'Sign in again, then run the test.' }

  const ids = await fetchOwnedProfileIds(token)
  if (!ids)
    return { ok: false, reason: 'error', message: 'Could not reach vBiz Me. Check your connection and try again.' }
  if (!ids.length)
    return { ok: false, reason: 'no_cards', message: 'Create a card first — alerts are sent for your cards.' }

  const { registered } = await registerOwnerPushForProfiles(ids)
  const registration = await getReadyRegistration()
  const subscription = await registration?.pushManager?.getSubscription()
  if (!registered || !subscription) {
    return {
      ok: false,
      reason: 'not_registered',
      message: 'This device could not be registered for alerts. Refresh the page and try again.',
    }
  }

  const apiRoot = baseUrl.replace(/\/$/, '')
  try {
    let res: Response | null = null
    // The server only accepts a card this user directly owns (400 otherwise).
    for (const id of ids.slice(0, 5)) {
      res = await fetch(`${apiRoot}/profiles/${encodeURIComponent(id)}/push/test`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ endpoint: subscription.endpoint, delaySeconds }),
      })
      if (res.status !== 400) break
    }
    if (!res) return { ok: false, reason: 'no_cards', message: 'Create a card first — alerts are sent for your cards.' }
    const json = (await res.json().catch(() => null)) as {
      message?: string
      data?: { scheduled?: boolean; devices?: number; thisDeviceRegistered?: boolean; delaySeconds?: number }
    } | null
    if (!res.ok) {
      return { ok: false, reason: 'error', message: json?.message || 'Could not send the test alert.' }
    }
    const data = json?.data || {}
    if (!data.scheduled || !data.thisDeviceRegistered) {
      return {
        ok: false,
        reason: 'not_registered',
        message: 'The server does not have this device registered yet. Refresh the page and try again.',
      }
    }
    return {
      ok: true,
      devices: data.devices ?? 1,
      thisDeviceRegistered: true,
      delaySeconds: data.delaySeconds ?? delaySeconds,
    }
  } catch {
    return { ok: false, reason: 'error', message: 'Could not reach vBiz Me. Check your connection and try again.' }
  }
}
