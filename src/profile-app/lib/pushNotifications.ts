import { buildProfilePath } from '@/lib/profileRoutes'
import {
  canShowBrowserNotificationPrompt,
  hasNotificationApi,
  IOS_CHROME_ALLOW_THEN_HOME_MESSAGE,
  IOS_PUSH_HOME_SCREEN_MESSAGE,
  isDesktopSafari,
  isIosChrome,
  isIosDevice,
  readNotificationPermission,
  shouldShowIosHomeScreenPushGuide,
} from '@/lib/push/iosPushGuidance'
import { clearNotificationDeclinedForCard, markNotificationDeclinedForCard } from '@/lib/push/notificationExperience'
import type { BackendNotificationPreferences } from '@/lib/push/preferenceMapping'
import {
  DEFAULT_BACKEND_NOTIFICATION_PREFERENCES,
  fromBackendPreferences,
  normalizeBackendPreferences,
  toBackendPreferences,
} from '@/lib/push/preferenceMapping'
import { invalidateCardPushStatus, setCachedCardPushStatus } from '@/lib/push/pushStatusCache'
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationPreferenceKey,
  type NotificationPreferences,
  type PushPreferencesUpdateResponse,
  type PushStatusResponse,
  type PushSubscriptionPayload,
  type PushSubscriptionStatusResponse,
  type UpdatePreferencesResult,
} from '@/lib/push/types'
import { getOrCreateGuestId } from '@/profile-app/lib/guestId'
import { baseUrl as publicApiBaseUrl } from '@/redux/api/publicApi'

export { DEFAULT_NOTIFICATION_PREFERENCES }
export type { NotificationPreferenceKey, NotificationPreferences, UpdatePreferencesResult }

export type FollowState = {
  following: boolean
  preferences: NotificationPreferences
  backendPreferences?: BackendNotificationPreferences
  subscribedAt?: string
}

export const SERVICE_WORKER_PATH = '/sw.js'

/** Set by the back office once this browser is registered as a card OWNER push device. */
export const OWNER_PUSH_OK_KEY = 'vbiz_owner_push_ok_at'
export const OWNER_PUSH_PENDING_KEY = 'vbiz_owner_push_pending'

/**
 * True when this browser is (or is being) registered for owner alerts. A browser has ONE
 * push subscription shared by owner alerts and card follows, so it must never be
 * unsubscribed just because the last card follow was turned off.
 */
export function isOwnerPushDevice(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return Boolean(localStorage.getItem(OWNER_PUSH_OK_KEY)) || localStorage.getItem(OWNER_PUSH_PENDING_KEY) === '1'
  } catch {
    return false
  }
}

function getPushApiBase() {
  if (typeof window !== 'undefined') {
    return '/api'
  }
  return process.env.NEXT_PUBLIC_PUSH_API_URL?.replace(/\/$/, '') || publicApiBaseUrl.replace(/\/$/, '')
}

function pushApiUrl(path: string) {
  return `${getPushApiBase()}/push${path}`
}

/** Cache the service worker reads (kept across SW updates — see MANAGED_CACHES in sw.js). */
export const PUSH_WORKER_META_CACHE = 'vbiz-owner-push-meta'

const PUSH_META_KEY = '/__vbiz_push_meta'

/** Each registration keeps its own record (same rule in sw.js: pushMetaKey). */
function pushMetaKey(scope?: string): string {
  if (!scope) return PUSH_META_KEY
  try {
    const path = new URL(scope, window.location.origin).pathname
    return path === '/' ? PUSH_META_KEY : `${PUSH_META_KEY}${path}`
  } catch {
    return PUSH_META_KEY
  }
}

/**
 * Give the service worker what it needs to heal this device on its own when the browser
 * renews the push endpoint (`pushsubscriptionchange`): the VAPID key to resubscribe, the
 * public rotate URL, and the endpoint the server currently has. No back office needed.
 */
/** Stop the service worker from recreating a push subscription after Unfollow. */
export async function pausePushForWorker(scope?: string): Promise<void> {
  if (typeof caches === 'undefined') return
  try {
    const cache = await caches.open(PUSH_WORKER_META_CACHE)
    const json = (value: unknown) =>
      new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } })
    await cache.put(pushMetaKey(scope), json({ paused: true }))
    if (pushMetaKey(scope) !== PUSH_META_KEY) return
    await cache.delete('/__vbiz_owner_vapid')
    await cache.delete('/__vbiz_owner_reregister')
  } catch {
    /* best effort */
  }
}

export async function rememberPushForWorker(
  subscription: PushSubscription,
  publicKey: string,
  scope?: string
): Promise<void> {
  if (typeof caches === 'undefined') return
  try {
    const cache = await caches.open(PUSH_WORKER_META_CACHE)
    const json = (value: unknown) =>
      new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } })
    await cache.put(
      pushMetaKey(scope),
      json({ publicKey, rotateUrl: pushApiUrl('/rotate'), endpoint: subscription.endpoint })
    )
    if (pushMetaKey(scope) !== PUSH_META_KEY) return
    // Legacy key read by older workers.
    await cache.put('/__vbiz_owner_vapid', json({ publicKey }))
  } catch {
    /* best effort */
  }
}

/**
 * Move every server row of `oldEndpoint` (owner + follower, all cards) to `subscription`.
 * Used whenever this browser's subscription is replaced (VAPID key change, renewal).
 */
export async function rotateServerEndpoint(oldEndpoint: string | null | undefined, subscription: PushSubscription) {
  const json = subscription.toJSON()
  if (!oldEndpoint || oldEndpoint === subscription.endpoint || !json.keys?.p256dh || !json.keys?.auth) return
  try {
    await fetch(pushApiUrl('/rotate'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        old_endpoint: oldEndpoint,
        endpoint: subscription.endpoint,
        keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
      }),
    })
  } catch {
    /* next back office / card visit re-registers */
  }
}

/** Public API uses `{ success, data }`; accept flat payloads too. */
function unwrapPublicPayload<T extends Record<string, unknown>>(json: unknown): T {
  if (!json || typeof json !== 'object') return {} as T
  const record = json as Record<string, unknown>
  if (record.data && typeof record.data === 'object') {
    return record.data as T
  }
  return record as T
}

function hasOtherActiveFollows(exceptCardSlug: string) {
  if (typeof window === 'undefined') return false
  const except = followStorageKey(exceptCardSlug)
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i)
    if (!key || !key.startsWith('vbiz_push_follow_') || key === except) continue
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || '') as { following?: boolean }
      if (parsed?.following) return true
    } catch {
      /* ignore */
    }
  }
  return false
}

function isBackendPreferenceRecord(
  prefs: Partial<NotificationPreferences> | Partial<BackendNotificationPreferences>
): prefs is Partial<BackendNotificationPreferences> {
  return Object.keys(prefs).some((key) => key in DEFAULT_BACKEND_NOTIFICATION_PREFERENCES)
}

/** Normalize subscribe/update payloads to the 9 backend preference keys. */
export function coerceToBackendPreferences(
  prefs?: Partial<NotificationPreferences> | Partial<BackendNotificationPreferences> | null
): BackendNotificationPreferences {
  if (!prefs || Object.keys(prefs).length === 0) {
    return { ...DEFAULT_BACKEND_NOTIFICATION_PREFERENCES }
  }
  if (isBackendPreferenceRecord(prefs)) {
    return normalizeBackendPreferences(prefs)
  }
  return toBackendPreferences(prefs as Partial<NotificationPreferences>)
}

export const NOTIFICATION_PREFERENCE_OPTIONS: Array<{ id: NotificationPreferenceKey; label: string }> = [
  { id: 'contact', label: '📞 Updated contact info' },
  { id: 'video', label: '🎬 New videos or photos' },
  { id: 'blog', label: '📝 New blog posts' },
  { id: 'services', label: '🛠️ Services section updates' },
  { id: 'company', label: '🏢 Professional updates' },
  { id: 'announcements', label: '📢 New announcements' },
]

export function isPushSupported() {
  if (typeof window === 'undefined') return false
  try {
    return 'serviceWorker' in navigator && 'PushManager' in window && hasNotificationApi()
  } catch {
    return false
  }
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  return readNotificationPermission()
}

export function followStorageKey(cardSlug: string) {
  return `vbiz_push_follow_${cardSlug.trim().toLowerCase()}`
}

export function subscriptionStorageKey() {
  return 'vbiz_push_subscription'
}

export function readFollowState(cardSlug: string): FollowState | null {
  if (typeof window === 'undefined') return null
  const trimmed = cardSlug.trim()
  if (!trimmed) return null

  const normalizedKey = followStorageKey(trimmed)
  const candidates = [normalizedKey]
  // Legacy key before slug lowercasing.
  const legacyKey = `vbiz_push_follow_${trimmed}`
  if (legacyKey !== normalizedKey) candidates.push(legacyKey)

  for (const key of candidates) {
    const raw = localStorage.getItem(key)
    if (!raw) continue
    try {
      const parsed = JSON.parse(raw) as Partial<FollowState> & {
        preferences?: NotificationPreferences | BackendNotificationPreferences
      }
      if (!parsed || typeof parsed.following !== 'boolean') continue

      const backendPreferences = parsed.backendPreferences
        ? normalizeBackendPreferences(parsed.backendPreferences)
        : parsed.preferences && isBackendPreferenceRecord(parsed.preferences)
          ? normalizeBackendPreferences(parsed.preferences)
          : parsed.preferences
            ? toBackendPreferences(parsed.preferences as NotificationPreferences)
            : { ...DEFAULT_BACKEND_NOTIFICATION_PREFERENCES }

      const preferences = fromBackendPreferences(backendPreferences)
      const state: FollowState = {
        following: parsed.following,
        preferences,
        backendPreferences,
        subscribedAt: parsed.subscribedAt,
      }

      if (key !== normalizedKey || !parsed.backendPreferences) {
        localStorage.setItem(normalizedKey, JSON.stringify(state))
        if (key !== normalizedKey) localStorage.removeItem(key)
      }
      return state
    } catch {
      /* try next */
    }
  }
  return null
}

export function writeFollowState(cardSlug: string, state: FollowState) {
  const trimmed = cardSlug.trim()
  if (!trimmed) return
  const backendPreferences = state.backendPreferences
    ? normalizeBackendPreferences(state.backendPreferences)
    : toBackendPreferences(state.preferences)
  const normalized: FollowState = {
    following: state.following,
    preferences: fromBackendPreferences(backendPreferences),
    backendPreferences,
    subscribedAt: state.subscribedAt,
  }
  localStorage.setItem(followStorageKey(trimmed), JSON.stringify(normalized))
}

export function clearFollowState(cardSlug: string) {
  const trimmed = cardSlug.trim()
  if (!trimmed) return
  localStorage.removeItem(followStorageKey(trimmed))
  localStorage.removeItem(`vbiz_push_follow_${trimmed}`)
}

export function readStoredSubscription(): PushSubscriptionPayload | null {
  if (typeof window === 'undefined') return null
  const raw = localStorage.getItem(subscriptionStorageKey())
  if (!raw) return null
  try {
    return JSON.parse(raw) as PushSubscriptionPayload
  } catch {
    return null
  }
}

export function writeStoredSubscription(subscription: PushSubscription) {
  const payload = subscriptionToPayload(subscription)
  localStorage.setItem(subscriptionStorageKey(), JSON.stringify(payload))
  return payload
}

export function clearStoredSubscription() {
  localStorage.removeItem(subscriptionStorageKey())
}

export function subscriptionToPayload(subscription: PushSubscription): PushSubscriptionPayload {
  const json = subscription.toJSON()
  return {
    endpoint: json.endpoint!,
    expirationTime: json.expirationTime ?? null,
    keys: {
      p256dh: json.keys!.p256dh!,
      auth: json.keys!.auth!,
    },
  }
}

export const urlBase64ToUint8Array = (base64String: string) => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

/** Uncompressed P-256 VAPID public keys decode to 65 bytes (0x04 || x || y). */
export function vapidKeyToArrayBuffer(keyBytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(keyBytes.byteLength)
  copy.set(keyBytes)
  return copy.buffer
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!hasNotificationApi()) return 'denied'
  const current = readNotificationPermission()
  if (current === 'unsupported') return 'denied'
  if (current !== 'default') return current

  try {
    const result = window.Notification.requestPermission()
    if (typeof result === 'string') return result
    if (result && typeof (result as Promise<NotificationPermission>).then === 'function') {
      return await result
    }
  } catch {
    /* older Safari used a callback, or iOS threw while resolving Notification */
  }

  return await new Promise((resolve) => {
    try {
      window.Notification.requestPermission((permission) => resolve(permission))
    } catch {
      const fallback = readNotificationPermission()
      resolve(fallback === 'unsupported' ? 'denied' : fallback)
    }
  })
}

/** Uncompressed P-256 VAPID public keys decode to 65 bytes (0x04 || x || y). */
export function assertValidVapidPublicKey(base64String: string): Uint8Array {
  const trimmed = base64String.trim()
  if (!trimmed) {
    throw new Error('Push public key is empty. Set NEXT_PUBLIC_VAPID_PUBLIC_KEY or configure the API.')
  }
  let keyBytes: Uint8Array
  try {
    keyBytes = urlBase64ToUint8Array(trimmed)
  } catch {
    throw new Error('Push public key is invalid. Check NEXT_PUBLIC_VAPID_PUBLIC_KEY / server VAPID_PUBLIC_KEY.')
  }
  if (keyBytes.length !== 65 || keyBytes[0] !== 0x04) {
    throw new Error(
      'Push public key has the wrong format (expected a 65-byte uncompressed VAPID key). Regenerate with web-push generate-vapid-keys.'
    )
  }
  return keyBytes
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

export function mapPushSubscribeError(error: unknown): Error {
  if (!(error instanceof Error)) {
    return new Error('Could not enable notifications.')
  }

  const name = 'name' in error ? String((error as { name?: string }).name) : ''
  const message = error.message || ''
  const lower = message.toLowerCase()

  if (
    name === 'ReferenceError' ||
    lower.includes("can't find variable: notification") ||
    lower.includes('notification is not defined')
  ) {
    if (isIosDevice() || shouldShowIosHomeScreenPushGuide()) {
      return new Error(isIosChrome() ? IOS_CHROME_ALLOW_THEN_HOME_MESSAGE : IOS_PUSH_HOME_SCREEN_MESSAGE)
    }
    return new Error('This browser cannot show the Allow prompt. Use Chrome, Edge, Firefox, or Safari 16.4+.')
  }

  if (lower.includes('home screen') || lower.includes('iphone') || lower.includes('chrome on iphone')) {
    return error
  }

  if (shouldShowIosHomeScreenPushGuide() && (name === 'AbortError' || name === 'NotSupportedError')) {
    return new Error(isIosChrome() ? IOS_CHROME_ALLOW_THEN_HOME_MESSAGE : IOS_PUSH_HOME_SCREEN_MESSAGE)
  }

  if (name === 'NotAllowedError' || lower.includes('permission')) {
    return new Error(
      'Notifications are blocked for this site. Open Settings → Notifications (or the lock icon in the address bar), allow Notifications, then try again.'
    )
  }

  if (name === 'AbortError' || lower.includes('push service') || lower.includes('registration failed')) {
    return new Error(
      'Your browser could not reach its push service. Try Chrome or Edge, turn off VPN/ad-blockers that block Google push, or in Brave enable “Use Google services for push messaging”. Then clear this site’s notification data and try again.'
    )
  }

  if (name === 'InvalidStateError' || lower.includes('service worker')) {
    return new Error('The notification service worker is not ready yet. Refresh the page and try again.')
  }

  return error
}

/** Prefer live server public key so FE/BE stay aligned; fall back to build-time env. */
export async function resolveVapidPublicKey(): Promise<string> {
  try {
    const response = await fetch(pushApiUrl('/vapid-public-key'), {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
    if (response.ok) {
      const json = unwrapPublicPayload<{ publicKey?: string; public_key?: string }>(await response.json())
      const liveKey = (json.publicKey || json.public_key || '').trim()
      if (liveKey) return liveKey
    }
  } catch {
    /* fall through to env */
  }

  const envKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '').trim()
  if (!envKey) {
    throw new Error('NEXT_PUBLIC_VAPID_PUBLIC_KEY is not configured.')
  }
  return envKey
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => {
      window.setTimeout(() => resolve(fallback), ms)
    }),
  ])
}

export async function registerServiceWorker() {
  if (!isPushSupported()) return null
  try {
    const registration = await withTimeout<ServiceWorkerRegistration | null>(
      navigator.serviceWorker.register(SERVICE_WORKER_PATH, {
        scope: '/',
        updateViaCache: 'none',
      }),
      8000,
      null
    )
    if (!registration) return null
    // Pick up a newer sw.js as soon as it is deployed (storage/blocked SW must not surface as unhandledRejection).
    void registration.update().catch(() => null)
    // Activate updated worker immediately so notification icons are not stuck on next.svg.
    if (registration.waiting) {
      registration.waiting.postMessage({ type: 'SKIP_WAITING' })
    }
    return registration
  } catch {
    return null
  }
}

async function waitUntilActive(
  registration: ServiceWorkerRegistration,
  maxMs = 8000
): Promise<ServiceWorkerRegistration | null> {
  registration.waiting?.postMessage({ type: 'SKIP_WAITING' })
  const started = Date.now()
  while (!registration.active) {
    if (Date.now() - started >= maxMs) return null
    await new Promise((resolve) => window.setTimeout(resolve, 100))
  }
  return registration
}

/**
 * The Back Office push registration (scope `/`). Not `navigator.serviceWorker.ready`: on a card
 * page that resolves to the card's own registration (see getCardRegistration).
 */
export async function getReadyRegistration() {
  const registration = await registerServiceWorker()
  return registration ? waitUntilActive(registration) : null
}

/** Slug of the public card this page shows, or '' anywhere else. */
export function currentCardSlug(): string {
  if (typeof window === 'undefined') return ''
  const match = window.location.pathname.match(/^\/(?:vcard|v)\/([^/]+)/i)
  if (!match) return ''
  try {
    return decodeURIComponent(match[1])
  } catch {
    return match[1]
  }
}

/**
 * Customer alerts for a card use their own registration (scope `/vCard/{slug}`), so they have their
 * own push address, apart from the Back Office one. Following or unfollowing a card then never
 * touches owner alerts, and Android can show them under the installed card app instead of Chrome or
 * the Back Office. iPhone and Safari already keep each Home Screen app apart, so they use the single
 * registration.
 */
export function cardHasOwnRegistration(): boolean {
  return !isIosDevice() && !isDesktopSafari()
}

async function findCardRegistration(cardSlug: string): Promise<ServiceWorkerRegistration | null> {
  if (!cardSlug.trim() || !isPushSupported() || !cardHasOwnRegistration()) return null
  try {
    const scope = new URL(buildProfilePath(cardSlug), window.location.origin).href
    const registrations = await navigator.serviceWorker.getRegistrations()
    return registrations.find((registration) => registration.scope === scope) ?? null
  } catch {
    return null
  }
}

/** Registration to follow a card with. Falls back to the shared one if the browser refuses. */
async function getCardRegistration(cardSlug: string): Promise<ServiceWorkerRegistration | null> {
  if (cardSlug.trim() && isPushSupported() && cardHasOwnRegistration()) {
    try {
      const registration = await navigator.serviceWorker.register(SERVICE_WORKER_PATH, {
        scope: buildProfilePath(cardSlug),
        updateViaCache: 'none',
      })
      const active = await waitUntilActive(registration)
      if (active) return active
    } catch {
      /* use the shared registration */
    }
  }
  return getReadyRegistration()
}

/** The registration this card's alerts arrive on (own one first, then the shared one). */
export async function findAlertRegistration(cardSlug = ''): Promise<ServiceWorkerRegistration | null> {
  const own = await findCardRegistration(cardSlug)
  if (own?.active && (await own.pushManager.getSubscription())) return own
  return getReadyRegistration()
}

const OWNER_CARD_SLUGS_KEY = 'vbiz_owner_card_slugs'

/** Saved when the Back Office registers this browser, so a card page knows it is the owner's own. */
export function rememberOwnerCardSlugs(slugs: string[]) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(OWNER_CARD_SLUGS_KEY, JSON.stringify(slugs.map((slug) => slug.trim().toLowerCase())))
  } catch {
    /* ignore */
  }
}

export function isOwnCardOnThisDevice(cardSlug: string): boolean {
  if (typeof window === 'undefined' || !isOwnerPushDevice()) return false
  try {
    const slugs = JSON.parse(localStorage.getItem(OWNER_CARD_SLUGS_KEY) || '[]') as unknown
    return Array.isArray(slugs) && slugs.includes(cardSlug.trim().toLowerCase())
  } catch {
    return false
  }
}

/** This browser's push subscription for a card. The owner's Back Office one is not a card follow. */
export async function getExistingSubscription(cardSlug = currentCardSlug()) {
  const own = await (await findCardRegistration(cardSlug))?.pushManager.getSubscription()
  if (own) return own
  if (cardSlug && isOwnCardOnThisDevice(cardSlug)) return null
  const registration = await getReadyRegistration()
  if (!registration) return null
  return registration.pushManager.getSubscription()
}

export async function resolvePushSubscriptionPayload(
  cardSlug = currentCardSlug()
): Promise<PushSubscriptionPayload | null> {
  const existing = await getExistingSubscription(cardSlug)
  if (existing) {
    return subscriptionToPayload(existing)
  }
  return null
}

export async function resolvePushEndpoint(): Promise<string | null> {
  const payload = await resolvePushSubscriptionPayload()
  return payload?.endpoint ?? null
}

/**
 * This browser's push endpoint for attaching to a visitor request (1-on-1, note) so the
 * card owner's reply can reach the visitor by push — no account needed. Null (fast) when
 * notifications aren't allowed or anything is slow; the request must never wait on it.
 */
export async function resolveVisitorPushEndpoint(maxMs = 1500): Promise<string | null> {
  try {
    if (!isPushSupported() || readNotificationPermission() !== 'granted') return null
    return await withTimeout(
      resolvePushEndpoint().catch(() => null),
      maxMs,
      null
    )
  } catch {
    return null
  }
}

function detectBrowser(): string {
  if (typeof navigator === 'undefined') return 'Unknown'
  const ua = navigator.userAgent
  if (ua.includes('CriOS')) return 'Chrome'
  if (ua.includes('FxiOS')) return 'Firefox'
  if (ua.includes('EdgiOS') || ua.includes('Edg/')) return 'Edge'
  if (ua.includes('Chrome') && !ua.includes('CriOS')) return 'Chrome'
  if (ua.includes('Firefox')) return 'Firefox'
  if (ua.includes('Safari')) return 'Safari'
  return 'Unknown'
}

function detectPlatform(): string {
  if (typeof navigator === 'undefined') return 'Unknown'
  const ua = navigator.userAgent
  if (ua.includes('Win')) return 'Windows'
  if (ua.includes('Android')) return 'Android'
  if (
    ua.includes('iPhone') ||
    ua.includes('iPad') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  ) {
    return 'iOS'
  }
  if (ua.includes('Mac')) return 'macOS'
  if (ua.includes('Linux')) return 'Linux'
  return 'Unknown'
}

export async function fetchPushStatus(
  cardSlug: string,
  options?: { endpoint?: string | null; forceRefresh?: boolean }
): Promise<PushStatusResponse> {
  let resolvedEndpoint = options?.endpoint ?? null
  if (!resolvedEndpoint && getNotificationPermission() === 'granted') {
    resolvedEndpoint = (await resolvePushSubscriptionPayload(cardSlug))?.endpoint ?? null
  }

  if (!resolvedEndpoint) {
    return {
      following: false,
      preferences: null,
      backendPreferences: null,
      permission: getNotificationPermission(),
      endpoint: null,
    }
  }

  const response = await fetch(
    pushApiUrl(
      `/subscription-status/${encodeURIComponent(cardSlug)}?endpoint=${encodeURIComponent(resolvedEndpoint)}${
        // Visitors who saved + allowed before devices were linked get linked on their next visit.
        getOrCreateGuestId() ? `&guest_id=${encodeURIComponent(getOrCreateGuestId())}` : ''
      }`
    )
  )

  if (!response.ok) {
    return {
      following: false,
      preferences: null,
      backendPreferences: null,
      permission: getNotificationPermission(),
      endpoint: resolvedEndpoint,
    }
  }

  const json = unwrapPublicPayload<PushSubscriptionStatusResponse>(await response.json())
  const backendPreferences = json.preferences ? normalizeBackendPreferences(json.preferences) : null
  const preferences = backendPreferences ? fromBackendPreferences(backendPreferences) : null
  const following = Boolean(json.subscribed)

  setCachedCardPushStatus(cardSlug, { following, preferences, backendPreferences })

  return {
    following,
    preferences,
    backendPreferences,
    permission: getNotificationPermission(),
    endpoint: resolvedEndpoint,
  }
}

export async function subscribeToCard(options: {
  cardSlug: string
  cardOwnerId?: string
  /** UI keys or backend snake_case keys — coerced to the 9 backend categories. */
  preferences?: Partial<NotificationPreferences> | Partial<BackendNotificationPreferences>
}) {
  try {
    const iosTabNeedsHomeScreen = shouldShowIosHomeScreenPushGuide()
    const pushReady = isPushSupported()

    if (!pushReady) {
      if (iosTabNeedsHomeScreen && canShowBrowserNotificationPrompt()) {
        const permission = await requestNotificationPermission()
        if (permission === 'denied') {
          throw new Error(
            'Notifications are blocked. After you Add to Home Screen and open the icon, allow notifications in Settings if needed.'
          )
        }
        throw new Error(isIosChrome() ? IOS_CHROME_ALLOW_THEN_HOME_MESSAGE : IOS_PUSH_HOME_SCREEN_MESSAGE)
      }
      if (iosTabNeedsHomeScreen) {
        throw new Error(IOS_PUSH_HOME_SCREEN_MESSAGE)
      }
      throw new Error(
        'Push notifications are not supported in this browser. Use Chrome, Edge, Firefox, or Safari 16.4+ over https.'
      )
    }

    let permission = readNotificationPermission()
    if (permission === 'unsupported') {
      if (iosTabNeedsHomeScreen) {
        throw new Error(isIosChrome() ? IOS_CHROME_ALLOW_THEN_HOME_MESSAGE : IOS_PUSH_HOME_SCREEN_MESSAGE)
      }
      throw new Error(
        'Push notifications are not supported in this browser. Use Chrome, Edge, Firefox, or Safari 16.4+ over https.'
      )
    }
    if (permission !== 'granted') {
      permission = await requestNotificationPermission()
    }

    if (permission === 'denied') {
      throw new Error(
        iosTabNeedsHomeScreen
          ? 'Notifications are blocked. After you Add to Home Screen and open the icon, allow notifications in Settings if needed.'
          : 'Notifications are blocked for this site. Tap the lock icon in your browser address bar (Safari: Settings → Websites → Notifications), allow Notifications, then try again.'
      )
    }

    if (permission !== 'granted') {
      throw new Error('Please choose "Allow" on the notification prompt to enable updates.')
    }

    const vapidPublicKey = await resolveVapidPublicKey()
    const vapidKeyBytes = assertValidVapidPublicKey(vapidPublicKey)

    const registration = await getCardRegistration(options.cardSlug)
    if (!registration?.active) {
      if (iosTabNeedsHomeScreen) {
        throw new Error(isIosChrome() ? IOS_CHROME_ALLOW_THEN_HOME_MESSAGE : IOS_PUSH_HOME_SCREEN_MESSAGE)
      }
      throw new Error('Could not register the service worker. Refresh and try again.')
    }

    let subscription: PushSubscription | null = await registration.pushManager.getSubscription()
    let replacedEndpoint: string | null = null
    if (subscription && !subscriptionMatchesVapidKey(subscription, vapidKeyBytes)) {
      replacedEndpoint = subscription.endpoint
      await subscription.unsubscribe().catch(() => null)
      clearStoredSubscription()
      subscription = null
    }

    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: vapidKeyToArrayBuffer(vapidKeyBytes),
      })
    }
    // Owner rows and other card follows on the replaced endpoint move to the new one.
    await rotateServerEndpoint(replacedEndpoint, subscription)
    await rememberPushForWorker(subscription, vapidPublicKey, registration.scope)

    const payload = writeStoredSubscription(subscription)
    const backendPreferences = coerceToBackendPreferences(options.preferences)

    const response = await fetch(pushApiUrl('/subscribe'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        profile_slug: options.cardSlug,
        endpoint: payload.endpoint,
        keys: payload.keys,
        browser: detectBrowser(),
        platform: detectPlatform(),
        preferences: backendPreferences,
        // Links this phone to the visitor's saved contact, so their wishes also arrive by push.
        ...(getOrCreateGuestId() ? { guest_id: getOrCreateGuestId() } : {}),
      }),
    })

    let responseJson: unknown = null
    try {
      responseJson = await response.json()
    } catch {
      /* ignore */
    }

    if (!response.ok) {
      const error = (responseJson && typeof responseJson === 'object' ? responseJson : {}) as {
        message?: string
        error?: string
      }
      throw new Error(error.message || error.error || 'Could not save subscription.')
    }

    const subscribePayload = unwrapPublicPayload<{
      preferences?: Partial<BackendNotificationPreferences>
    }>(responseJson)

    let savedBackendPreferences = subscribePayload.preferences
      ? normalizeBackendPreferences(subscribePayload.preferences)
      : null

    // Fallback if older servers ignore preferences on subscribe.
    if (!savedBackendPreferences) {
      try {
        const result = await updateCardBackendPreferences(options.cardSlug, backendPreferences, {
          allowResubscribe: false,
        })
        savedBackendPreferences = result.preferences
      } catch {
        savedBackendPreferences = backendPreferences
      }
    }

    await dropSharedFollow(options.cardSlug, subscription.endpoint)

    const uiPreferences = fromBackendPreferences(savedBackendPreferences)

    clearNotificationDeclinedForCard(options.cardSlug)
    writeFollowState(options.cardSlug, {
      following: true,
      preferences: uiPreferences,
      backendPreferences: savedBackendPreferences,
      subscribedAt: new Date().toISOString(),
    })
    setCachedCardPushStatus(options.cardSlug, {
      following: true,
      preferences: uiPreferences,
      backendPreferences: savedBackendPreferences,
    })

    return { subscription, preferences: uiPreferences, backendPreferences: savedBackendPreferences }
  } catch (error) {
    throw mapPushSubscribeError(error)
  }
}

/** Stop the shared push address following this card, so a card that has its own never alerts twice. */
async function dropSharedFollow(cardSlug: string, endpoint: string) {
  if (isOwnCardOnThisDevice(cardSlug)) return
  try {
    const shared = await (await getReadyRegistration())?.pushManager.getSubscription()
    if (!shared || shared.endpoint === endpoint) return
    await fetch(pushApiUrl('/unsubscribe'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ profile_slug: cardSlug, endpoint: shared.endpoint }),
    })
  } catch {
    /* best effort */
  }
}

export async function updateCardBackendPreferences(
  cardSlug: string,
  preferences: BackendNotificationPreferences,
  options?: { allowResubscribe?: boolean }
): Promise<UpdatePreferencesResult> {
  const allowResubscribe = options?.allowResubscribe !== false
  const stored = await resolvePushSubscriptionPayload(cardSlug)

  // Permission can be Allow while this browser still has no PushSubscription.
  // Create it and save these preferences instead of telling the user to enable again.
  if (!stored && allowResubscribe && getNotificationPermission() === 'granted') {
    const created = await subscribeToCard({ cardSlug, preferences })
    return {
      message: 'Your notification preferences were updated.',
      preferences: created.backendPreferences,
    }
  }

  if (!stored) {
    throw new Error('No browser push subscription found. Enable notifications first.')
  }

  const response = await fetch(pushApiUrl('/preferences'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      profile_slug: cardSlug,
      endpoint: stored.endpoint,
      preferences,
    }),
  })

  let payload: PushPreferencesUpdateResponse = {}
  try {
    payload = unwrapPublicPayload<PushPreferencesUpdateResponse>(await response.json())
  } catch {
    /* ignore parse errors */
  }

  if (
    !response.ok &&
    allowResubscribe &&
    /subscription not found/i.test(payload.message || '') &&
    getNotificationPermission() === 'granted'
  ) {
    const created = await subscribeToCard({ cardSlug, preferences })
    return {
      message: 'Your notification preferences were updated.',
      preferences: created.backendPreferences,
    }
  }

  if (!response.ok || payload.success === false) {
    throw new Error(payload.message || 'Could not update your notification preferences.')
  }

  const savedPreferences = normalizeBackendPreferences(payload.preferences ?? preferences)
  const uiPreferences = fromBackendPreferences(savedPreferences)

  writeFollowState(cardSlug, {
    following: true,
    preferences: uiPreferences,
    backendPreferences: savedPreferences,
    subscribedAt: readFollowState(cardSlug)?.subscribedAt,
  })
  setCachedCardPushStatus(cardSlug, {
    following: true,
    preferences: uiPreferences,
    backendPreferences: savedPreferences,
  })

  return {
    message: payload.message ?? 'Your notification preferences were updated.',
    preferences: savedPreferences,
  }
}

export async function updateCardPreferences(
  cardSlug: string,
  preferences: NotificationPreferences,
  options?: { backendBase?: Partial<BackendNotificationPreferences> }
): Promise<UpdatePreferencesResult> {
  return updateCardBackendPreferences(cardSlug, toBackendPreferences(preferences, options?.backendBase))
}

export async function unsubscribeFromCard(cardSlug: string) {
  const stored = (await resolvePushSubscriptionPayload(cardSlug)) ?? readStoredSubscription()
  if (!stored?.endpoint) {
    throw new Error('No browser push subscription found. Enable notifications first.')
  }

  const response = await fetch(pushApiUrl('/unsubscribe'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      profile_slug: cardSlug,
      endpoint: stored.endpoint,
    }),
  })

  let payload: { success?: boolean; message?: string } = {}
  try {
    payload = unwrapPublicPayload(await response.json())
  } catch {
    payload = {}
  }

  if (!response.ok || payload.success === false) {
    throw new Error(payload.message || 'Could not unfollow this card.')
  }

  clearFollowState(cardSlug)
  invalidateCardPushStatus(cardSlug)
  markNotificationDeclinedForCard(cardSlug)

  // A card with its own push address: turn off that one only.
  const cardRegistration = await findCardRegistration(cardSlug)
  const cardSubscription = await cardRegistration?.pushManager.getSubscription()
  if (cardRegistration && cardSubscription) {
    await pausePushForWorker(cardRegistration.scope)
    await cardSubscription.unsubscribe()
    return
  }

  // Shared push address: it stays while this browser follows another card, or receives the owner's
  // Back Office alerts. Unfollowing a card must never switch those off.
  if (hasOtherActiveFollows(cardSlug) || isOwnerPushDevice()) {
    return
  }

  // Turn this browser's notification subscription off. Allow notifications creates a new one.
  await pausePushForWorker()
  const registration = await getReadyRegistration()
  const subscription = await registration?.pushManager.getSubscription()
  if (subscription) {
    await subscription.unsubscribe()
  }
  clearStoredSubscription()
}

export async function sendTestNotification(cardSlug: string, title?: string, body?: string) {
  const stored = await resolvePushSubscriptionPayload(cardSlug)
  if (!stored?.endpoint) {
    throw new Error('No browser push subscription found. Enable notifications first.')
  }

  const response = await fetch(pushApiUrl('/test'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      profile_slug: cardSlug,
      endpoint: stored.endpoint,
      title,
      body,
    }),
  })

  if (!response.ok) {
    const error = (await response.json().catch(() => null)) as { error?: string; message?: string } | null
    throw new Error(error?.error ?? error?.message ?? 'Could not send test notification.')
  }

  return unwrapPublicPayload(await response.json())
}
