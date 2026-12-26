const CARD_PUSH_MEDIA_CACHE = 'vbiz-card-push-media-v1'
const CLIENT_MEDIA_TIMEOUT_MS = 900
/** Friendly public host shown in notification text when running on localhost. */
const PUBLIC_CARD_HOST = 'vbiz.me'

const PUSH_TYPE_TO_CATEGORY = {
  profile_update: 'company',
  contact_update: 'contact',
  contact_updates: 'contact',
  video_update: 'video',
  blog_update: 'blog',
  services_update: 'services',
  event_update: 'events',
  event_updates: 'events',
  meeting_alert: 'crm',
  viewer_return: 'crm',
  save_contact: 'crm',
  announcement_update: 'announcements',
  announcement_updates: 'announcements',
  portfolio_update: 'video',
  portfolio_updates: 'video',
  service_updates: 'services',
  theme_updates: 'company',
  news: 'blog',
  business_hours: 'company',
}

/** Fallback only when the push payload has no title/body — never replace server copy. */
const CATEGORY_ACTION = {
  contact: 'updated their contact info',
  video: 'added new photos or videos',
  blog: 'published a new post',
  services: 'updated their services',
  company: 'updated a section on their card',
  events: 'shared a new event',
  announcements: 'posted an announcement',
  crm: 'sent a back-office alert',
}

const OWNER_PUSH_TYPES = new Set([
  'meeting_alert',
  'viewer_return',
  'save_contact',
  'owner_test',
  'card_shared',
  'one_on_one_opened',
  'one_on_one_changed_by_customer',
  'business_inquiry',
  'review_submitted',
  'daily_brief',
  'wish_opened',
  'wish_reminder',
  'wish_delivery_failed',
  'birthday_greeting',
  'admin_announcement',
  'global_announcement',
  'security_new_login',
  'security_password_changed',
  'subscription_renewal',
  'payment_failed',
  'corporate_announcement',
  'card_assigned',
])

/** Back-office / app routes — must never be rewritten to `/vCard/...`. */
function isAppDeepLink(url) {
  const value = String(url || '').trim()
  if (!value) return false
  try {
    const parsed = value.startsWith('http') ? new URL(value) : new URL(value, self.location.origin)
    const path = parsed.pathname || '/'
    if (/^\/(crm|admin|dashboard|vcards|settings|notifications|events|1-on-1|wish)(\/|$)/i.test(path)) return true
    // Dashboard contact-saves deep link: `/?contacts=1` or `/?contacts=1&tab=notes`
    if (
      path === '/' &&
      (parsed.searchParams.has('contacts') || parsed.searchParams.has('tab') || parsed.searchParams.has('brief'))
    )
      return true
    return false
  } catch {
    return (
      /^\/(crm|admin|dashboard|vcards|settings|notifications)(\/|\?|#|$)/i.test(value) || /^\?contacts=/.test(value)
    )
  }
}

const PUBLIC_CARD_SEGMENT = 'vCard'
const LEGACY_PUBLIC_CARD_SEGMENT = 'v'

function isPublicCardRoot(segment) {
  const value = String(segment || '').toLowerCase()
  return value === PUBLIC_CARD_SEGMENT.toLowerCase() || value === LEGACY_PUBLIC_CARD_SEGMENT
}

function slugFromUrl(url) {
  if (!url || typeof url !== 'string') return ''
  try {
    const path = url.startsWith('http') ? new URL(url).pathname : url
    const parts = path
      .replace(/^\/+|\/+$/g, '')
      .split('/')
      .filter(Boolean)
    if (isPublicCardRoot(parts[0]) && parts[1]) return decodeURIComponent(parts[1])
    if (parts[0] && !isPublicCardRoot(parts[0])) return parts[0]
    return ''
  } catch {
    return ''
  }
}

function cardPathFromSlug(slug) {
  const trimmed = String(slug || '').trim()
  return trimmed ? `/vCard/${encodeURIComponent(trimmed)}` : '/'
}

/** Prefer `/vCard/{slug}`; rewrite legacy `/v/{slug}` and bare slug URLs. */
function normalizeCardUrl(rawUrl, slug) {
  const fallback = cardPathFromSlug(slug)
  if (!rawUrl || typeof rawUrl !== 'string') return fallback
  try {
    const absolute = rawUrl.startsWith('http')
    const parsed = absolute ? new URL(rawUrl) : new URL(rawUrl, self.location.origin)
    const parts = parsed.pathname
      .replace(/^\/+|\/+$/g, '')
      .split('/')
      .filter(Boolean)
    if (isPublicCardRoot(parts[0]) && parts[1]) {
      parsed.pathname = `/vCard/${parts.slice(1).join('/')}`
      return absolute ? parsed.href : `${parsed.pathname}${parsed.search}${parsed.hash}`
    }
    if (parts.length === 1 && parts[0]) {
      parsed.pathname = `/vCard/${parts[0]}`
      return absolute ? parsed.href : `${parsed.pathname}${parsed.search}${parsed.hash}`
    }
    return absolute ? parsed.href : rawUrl.startsWith('/') ? rawUrl : fallback
  } catch {
    return fallback
  }
}

function firstNonEmpty(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

function toAbsoluteUrl(url) {
  if (!url) return ''
  try {
    return new URL(url, self.location.origin).href
  } catch {
    return url
  }
}

function isLocalDevHost() {
  const host = self.location.hostname
  return host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0'
}

function isBadDefaultIcon(url) {
  const value = String(url || '').toLowerCase()
  return !value || value.includes('next.svg') || value.includes('vercel.svg') || value.includes('window.svg')
}

function isStaticImageUrl(url) {
  const value = String(url || '')
    .trim()
    .toLowerCase()
  if (!value || isBadDefaultIcon(value)) return false
  if (value.endsWith('.mp4') || value.endsWith('.webm') || value.includes('/video')) return false
  return true
}

function cardPushMediaCachePath(slug) {
  return `/__vbiz_push_media__/${encodeURIComponent(String(slug).trim().toLowerCase())}`
}

function cardPushMediaCacheUrl(slug) {
  return new URL(cardPushMediaCachePath(slug), self.location.origin).href
}

async function readCachedCardMedia(slug) {
  if (!slug || typeof caches === 'undefined') return null
  try {
    const cache = await caches.open(CARD_PUSH_MEDIA_CACHE)
    const response = await cache.match(cardPushMediaCacheUrl(slug))
    if (!response) return null
    return await response.json()
  } catch {
    return null
  }
}

function normalizePushPayload(raw) {
  const ownerOps = OWNER_PUSH_TYPES.has(String(raw.type || ''))
  const meetingAlert = raw.type === 'meeting_alert'
  const explicitSlug = firstNonEmpty(raw.slug, raw.profile_slug, raw.cardSlug)
  const slug = ownerOps ? explicitSlug : firstNonEmpty(explicitSlug, slugFromUrl(raw.url))
  const category = raw.category || PUSH_TYPE_TO_CATEGORY[raw.type] || 'company'
  const rawUrl = typeof raw.url === 'string' ? raw.url.trim() : ''
  const externalMeetingUrl = meetingAlert && /^https?:\/\//i.test(rawUrl) && !isAppDeepLink(rawUrl) ? rawUrl : ''
  // Keep CRM/backoffice paths + public `#tab` hashes. Never rewrite `/crm` → `/vCard/crm`.
  let url = externalMeetingUrl || rawUrl
  if (!url) {
    url = ownerOps ? '/crm' : cardPathFromSlug(slug)
  } else if (!externalMeetingUrl && !isAppDeepLink(url)) {
    url = normalizeCardUrl(url, slug)
  }

  const avatarImageUrl = firstNonEmpty(
    raw.icon,
    raw.avatarUrl,
    raw.avatarImageUrl,
    raw.logo,
    raw.company_logo,
    raw.companyLogo,
    raw.company_icon,
    raw.companyIcon,
    raw.avatar_url,
    raw.avatar_image_url,
    raw.profile_image,
    raw.profileImage,
    raw.image,
    isStaticImageUrl(raw.icon) ? raw.icon : ''
  )
  const avatarUrl = firstNonEmpty(raw.avatarUrl, raw.avatar_url, avatarImageUrl)
  const avatarVideoUrl = firstNonEmpty(raw.avatarVideoUrl, raw.avatar_video_url, raw.video)
  const icon = firstNonEmpty(raw.icon, avatarImageUrl, avatarUrl)

  return {
    title: firstNonEmpty(raw.title, raw.notification_title),
    body: firstNonEmpty(raw.body, raw.message, raw.notification_body),
    url,
    slug,
    icon,
    businessName: firstNonEmpty(raw.businessName, raw.business_name, raw.name, raw.owner_name, slug) || 'vBiz Me',
    avatarUrl,
    avatarImageUrl,
    avatarVideoUrl,
    category,
    speakLine: raw.speakLine || '',
    profileId: raw.profile_id ?? raw.profileId ?? null,
    type: raw.type || '',
    eventId: firstNonEmpty(raw.eventId, raw.event_id),
  }
}

/** Prefer exact server title/body; only invent copy when the payload is empty. */
function buildNotificationCopy(payload) {
  const name = firstNonEmpty(payload.businessName, payload.slug, 'vBiz Me')
  const action = CATEGORY_ACTION[payload.category] || 'has a new update'
  const rawTitle = firstNonEmpty(payload.title)
  const rawBody = firstNonEmpty(payload.body, payload.speakLine)
  const ownerOps = OWNER_PUSH_TYPES.has(String(payload.type || ''))
  const appLink = isAppDeepLink(payload.url)

  // Keep backend identity copy (e.g. "Services updated", "Dagmary saved your card").
  let title =
    rawTitle ||
    (payload.type === 'save_contact'
      ? `${name} · New contact activity`
      : payload.type === 'meeting_alert'
        ? `${name} · Schedule or CRM notice`
        : `${name} · Card activity`)
  if (rawTitle && !ownerOps && payload.slug) {
    const nameLower = name.toLowerCase()
    if (nameLower && !rawTitle.toLowerCase().includes(nameLower)) {
      title = `${name} · ${rawTitle}`
    }
  }

  // Never replace a specific body with generic "updated their profile".
  const detail = (rawBody || `${name} ${action}.`).replace(/\/v\/(?=[\w%-])/g, '/vCard/')

  let displayLink = ''
  let openHint = 'Tap to open'
  if (appLink) {
    displayLink = String(payload.url || '').replace(/^\//, '')
    // No raw path on the lock screen: Chrome Android's on-device spam check reads the body,
    // and link-looking text pushes owner alerts toward "Possible spam".
    openHint = 'Tap to open in vBiz Me'
  } else if (payload.slug) {
    let hash = ''
    try {
      hash = payload.url ? new URL(payload.url, self.location.origin).hash || '' : ''
    } catch {
      const idx = String(payload.url || '').indexOf('#')
      hash = idx >= 0 ? String(payload.url).slice(idx) : ''
    }
    const slugPath = `vCard/${String(payload.slug).trim()}${hash}`
    displayLink = isLocalDevHost() ? `${PUBLIC_CARD_HOST}/${slugPath}` : `${self.location.host}/${slugPath}`
    // No address on the lock screen (Chrome Android's spam check reads the body); say whose card.
    openHint = `Tap to open ${name}'s vBiz Me card`
  }

  const body = `${detail}\n${openHint}`
  return { title, body, displayLink }
}

function applyCachedMedia(payload, cached) {
  if (!cached) return payload
  // Never borrow another card’s identity (slug / businessName) from media cache.
  const payloadSlug = String(payload.slug || '')
    .trim()
    .toLowerCase()
  const cachedSlug = String(cached.slug || '')
    .trim()
    .toLowerCase()
  if (payloadSlug && cachedSlug && payloadSlug !== cachedSlug) return payload

  const cachedIcon = firstNonEmpty(cached.icon, cached.avatarImageUrl, cached.avatarUrl)
  if (!isStaticImageUrl(cachedIcon) && !cached.avatarVideoUrl) return payload

  return {
    ...payload,
    // Keep payload businessName/slug authoritative — cache only fills missing avatars.
    businessName: firstNonEmpty(payload.businessName) || payload.businessName,
    avatarImageUrl: firstNonEmpty(payload.avatarImageUrl, cached.avatarImageUrl, cachedIcon),
    avatarUrl: firstNonEmpty(payload.avatarUrl, cached.avatarUrl, cached.avatarImageUrl, cachedIcon),
    avatarVideoUrl: firstNonEmpty(payload.avatarVideoUrl, cached.avatarVideoUrl),
    icon: firstNonEmpty(payload.icon, cachedIcon),
    slug: firstNonEmpty(payload.slug) || payload.slug,
  }
}

async function requestMediaFromClients(slug) {
  const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  if (!clientsList.length) return null

  const requestId = `media-${Date.now()}-${Math.random().toString(36).slice(2)}`

  return new Promise((resolve) => {
    let settled = false

    const finish = (media) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      self.removeEventListener('message', onMessage)
      resolve(media || null)
    }

    const onMessage = (event) => {
      const data = event.data
      if (!data || data.type !== 'vbiz_push_media_response' || data.requestId !== requestId) return
      finish(data.media || null)
    }

    self.addEventListener('message', onMessage)

    for (const client of clientsList) {
      client.postMessage({
        type: 'vbiz_push_media_request',
        requestId,
        slug: slug || '',
      })
    }

    const timer = setTimeout(() => finish(null), CLIENT_MEDIA_TIMEOUT_MS)
  })
}

async function resolveCardMedia(payload) {
  let next = { ...payload }

  if (isStaticImageUrl(next.icon) || isStaticImageUrl(next.avatarImageUrl) || isStaticImageUrl(next.avatarUrl)) {
    return next
  }

  // Only the updated card’s own media — never LAST visited card (wrong owner name/avatar).
  if (next.slug) {
    next = applyCachedMedia(next, await readCachedCardMedia(next.slug))
    if (isStaticImageUrl(next.icon) || isStaticImageUrl(next.avatarImageUrl)) return next

    const fromClient = await requestMediaFromClients(next.slug)
    next = applyCachedMedia(next, fromClient)
  }

  return next
}

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

/** urlBase64 → Uint8Array for PushManager.subscribe inside the worker. */
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; i += 1) outputArray[i] = rawData.charCodeAt(i)
  return outputArray
}

const PUSH_META_CACHE = 'vbiz-owner-push-meta'

/** The Back Office worker and each card's own worker keep separate records. */
function pushMetaKey() {
  try {
    const path = new URL(self.registration.scope).pathname
    return path === '/' ? '/__vbiz_push_meta' : `/__vbiz_push_meta${path}`
  } catch {
    return '/__vbiz_push_meta'
  }
}

async function readPushMeta() {
  try {
    const cache = await caches.open(PUSH_META_CACHE)
    const key = pushMetaKey()
    const res =
      (await cache.match(key)) || (key === '/__vbiz_push_meta' ? await cache.match('/__vbiz_owner_vapid') : undefined)
    if (!res) return {}
    const json = await res.json()
    return json && typeof json === 'object' ? json : {}
  } catch {
    return {}
  }
}

async function writePushMeta(meta) {
  try {
    const cache = await caches.open(PUSH_META_CACHE)
    await cache.put(
      pushMetaKey(),
      new Response(JSON.stringify(meta), { headers: { 'Content-Type': 'application/json' } })
    )
  } catch {
    /* ignore */
  }
}

/**
 * The browser renewed this device's push endpoint. Heal it HERE, without the back office:
 * resubscribe (if the browser didn't already), then tell the server to move every card
 * row of the old endpoint to the new one. Before this, the server kept pushing to the dead
 * endpoint and the owner got nothing until they next opened the back office.
 */
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      const meta = await readPushMeta()
      // The visitor turned notifications off. Do not recreate the browser subscription.
      if (meta.paused === true) return
      const publicKey = typeof meta.publicKey === 'string' ? meta.publicKey.trim() : ''
      const oldEndpoint = event.oldSubscription?.endpoint || (typeof meta.endpoint === 'string' ? meta.endpoint : '')
      let subscription = event.newSubscription || null
      try {
        if (!subscription && self.registration?.pushManager) {
          subscription = await self.registration.pushManager.getSubscription()
        }
        if (!subscription && publicKey && self.registration?.pushManager) {
          subscription = await self.registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(publicKey),
          })
        }
      } catch {
        subscription = null
      }

      const json = subscription && typeof subscription.toJSON === 'function' ? subscription.toJSON() : null
      if (json?.endpoint && json.keys?.p256dh && json.keys?.auth && oldEndpoint && meta.rotateUrl) {
        try {
          const res = await fetch(meta.rotateUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({
              old_endpoint: oldEndpoint,
              endpoint: json.endpoint,
              keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
            }),
          })
          if (res.ok) await writePushMeta({ ...meta, endpoint: json.endpoint })
        } catch {
          /* fall back to client re-register below */
        }
      }

      // Belt and braces: any open back office / card re-registers too.
      const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of clientList) {
        client.postMessage({ type: 'vbiz_push_subscription_changed' })
      }
      try {
        const cache = await caches.open(PUSH_META_CACHE)
        await cache.put('/__vbiz_owner_reregister', new Response('1'))
      } catch {
        /* ignore */
      }
    })()
  )
})

const CARD_SHELL_CACHE = 'vbiz-public-card-shell-v6'
const CARD_DATA_CACHE = 'vbiz-public-card-data-v6'
const CARD_ASSET_CACHE = 'vbiz-public-card-assets-v6'
/** Dropped: never SW-cache `/_next/static` (stale builder UI). Old `vbiz-next-static-v*` cleared on activate. */
// PUSH_META_CACHE must survive SW updates: it holds the key + rotate URL for pushsubscriptionchange.
const MANAGED_CACHES = [CARD_SHELL_CACHE, CARD_DATA_CACHE, CARD_ASSET_CACHE, CARD_PUSH_MEDIA_CACHE, PUSH_META_CACHE]

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set(MANAGED_CACHES)
      const keys = await caches.keys()
      await Promise.all(
        keys
          .filter((key) => (key.startsWith('vbiz-') && !keep.has(key)) || key.startsWith('vbiz-next-static-'))
          .map((key) => caches.delete(key))
      )
      await self.clients.claim()
    })()
  )
})

async function bustPublicCardDataCache(slug) {
  const cache = await caches.open(CARD_DATA_CACHE)
  const requests = await cache.keys()
  const needle = String(slug || '')
    .trim()
    .toLowerCase()
  await Promise.all(
    requests.map((request) => {
      if (!needle) return cache.delete(request)
      const href = String(request.url || '').toLowerCase()
      if (href.includes(encodeURIComponent(needle)) || href.includes(needle) || href.includes('/public/')) {
        return cache.delete(request)
      }
      return Promise.resolve(false)
    })
  )
}

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting()
    return
  }
  if (event.data?.type === 'VBIZ_POPUP_TEST') {
    // Sent from the worker so it still arrives after the person leaves the app to watch for it.
    event.waitUntil(
      new Promise((resolve) => setTimeout(resolve, 6000)).then(() =>
        self.registration.showNotification('Test alert from vBiz Me', {
          body: 'Did this slide over your screen? Open the app again to answer.',
          tag: `vbiz-popup-test-${Date.now()}`,
          icon: event.data.icon || '/icon-vbizme-192.png',
          silent: false,
          vibrate: [200, 100, 200],
          data: { url: event.data.url || '/' },
        })
      )
    )
    return
  }
  if (event.data?.type === 'CACHE_PUBLIC_CARD' && Array.isArray(event.data.urls)) {
    event.waitUntil(cachePublicCardUrls(event.data.urls))
    return
  }
  if (event.data?.type === 'BUST_PUBLIC_CARD_CACHE') {
    event.waitUntil(bustPublicCardDataCache(event.data.slug))
  }
})

function isPublicCardPage(pathname) {
  const parts = String(pathname || '')
    .replace(/^\/+|\/+$/g, '')
    .split('/')
    .filter(Boolean)
  if (!isPublicCardRoot(parts[0]) || !parts[1]) return false
  if (!parts[2]) return true
  return parts[2] !== 'icon' && parts[2] !== 'manifest.webmanifest' && parts[2] !== 'wallet-art'
}

function isPublicCardMeta(pathname) {
  const lower = String(pathname || '').toLowerCase()
  return (
    (lower.startsWith('/vcard/') || lower.startsWith('/v/')) &&
    (lower.includes('/icon/') || lower.endsWith('manifest.webmanifest') || lower.includes('/wallet-art'))
  )
}

function isCacheableResponse(res) {
  return res && (res.ok || res.type === 'opaque')
}

function isBackofficePath(pathname) {
  const path = String(pathname || '').toLowerCase()
  if (path.startsWith('/vcard/') || path.startsWith('/v/')) return false
  if (path.startsWith('/_next/')) return false
  if (path.startsWith('/api/pwa/')) return false
  if (
    path.startsWith('/crm') ||
    path.startsWith('/admin') ||
    path.startsWith('/dashboard') ||
    path.startsWith('/vcards') ||
    path.startsWith('/settings') ||
    path.startsWith('/notifications')
  )
    return true
  return false
}

async function cachePublicCardUrls(urls) {
  if (!Array.isArray(urls) || !urls.length) return
  const cache = await caches.open(CARD_SHELL_CACHE)
  await Promise.all(
    urls.map(async (url) => {
      try {
        const res = await fetch(url, { credentials: 'same-origin' })
        if (isCacheableResponse(res)) await cache.put(url, res)
      } catch {
        /* ignore */
      }
    })
  )
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (isBackofficePath(url.pathname)) return

  if (isPublicCardPage(url.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CARD_SHELL_CACHE)
        const cached = await cache.match(request)
        const network = fetch(request)
          .then(async (res) => {
            if (isCacheableResponse(res)) await cache.put(request, res.clone())
            return res
          })
          .catch(() => cached)
        return cached || network
      })()
    )
    return
  }

  if (isPublicCardMeta(url.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CARD_ASSET_CACHE)
        const cached = await cache.match(request)
        const network = fetch(request)
          .then(async (res) => {
            if (isCacheableResponse(res)) await cache.put(request, res.clone())
            return res
          })
          .catch(() => cached)
        return cached || network
      })()
    )
    return
  }
})

/** Short stable hash for notification tags (djb2). */
function textHash(text) {
  let hash = 5381
  for (let i = 0; i < text.length; i += 1) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0
  return (hash >>> 0).toString(36)
}

self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      let payload = {}
      try {
        payload = event.data ? event.data.json() : {}
      } catch {
        payload = { title: 'vBiz Me', body: 'You have a new update' }
      }
      payload = normalizePushPayload(payload)
      const meetingAlert = payload.type === 'meeting_alert'
      const ownerAlert = OWNER_PUSH_TYPES.has(String(payload.type || ''))
      const tagBase = `vbiz-${payload.slug || payload.profileId || 'general'}-${payload.type || 'update'}`
      // Same event replaces itself. A different lead (different event id) stays as its own alert.
      // Owner alerts without an event id are keyed on their text: an identical copy delivered twice
      // still collapses, but a different alert (another visitor, another save) gets its own tag.
      // A shared tag let a second alert silently replace the first on iPhone/Mac Safari (which use
      // the options without `renotify`), so repeat visits, saves and wishes never showed or sounded.
      const tag = payload.eventId
        ? `${tagBase}-${payload.eventId}`
        : ownerAlert
          ? `${tagBase}-${textHash(`${payload.title || ''}|${payload.body || ''}`)}`
          : tagBase

      // Nothing before showNotification may stop it: iOS/Chrome treat a push that shows no
      // notification as abuse and can revoke the subscription.
      try {
        payload = await resolveCardMedia(payload)
      } catch {
        /* show without card media */
      }
      // Normalize public card paths only — keep `/crm?tab=…`, `/?contacts=1`, and `#services`.
      if (payload.url && !isAppDeepLink(payload.url) && !/^https?:\/\//i.test(payload.url)) {
        payload.url = normalizeCardUrl(payload.url, payload.slug || slugFromUrl(payload.url))
      } else if (!payload.url && payload.slug) {
        payload.url = cardPathFromSlug(payload.slug)
      }
      const copy = buildNotificationCopy(payload)
      const openUrl = toAbsoluteUrl(payload.url || '/')

      const richPayload = {
        title: copy.title,
        message: copy.body,
        businessName: payload.businessName,
        avatarUrl: payload.avatarUrl,
        avatarImageUrl: payload.avatarImageUrl,
        avatarVideoUrl: payload.avatarVideoUrl,
        category: payload.category,
        speakLine: payload.speakLine,
        url: openUrl,
        slug: payload.slug,
        profileId: payload.profileId,
        type: payload.type,
        displayLink: copy.displayLink,
      }

      const icon = isStaticImageUrl(payload.icon) ? payload.icon : ''
      // Always use the device's current time so the lock screen shows the phone clock.
      const now = Date.now()
      const compatibleOptions = {
        body: copy.body,
        data: richPayload,
        tag,
        // Owner / back-office alerts stay on the lock screen until dismissed.
        requireInteraction: true, // always force lock-screen visibility for every push type
        silent: false,
        timestamp: now,
        ...(icon ? { icon, badge: icon } : {}),
      }

      try {
        // `image`, `renotify`, and `actions` display on Windows and Android Chrome.
        // Safari on iPhone and Mac can reject the whole notification when those fields are present.
        await self.registration.showNotification(copy.title, {
          ...compatibleOptions,
          ...(icon ? { image: icon } : {}),
          renotify: true,
          // Android: buzz like a message alert (stronger for owner / meeting alerts).
          vibrate: [200, 100, 200, 100, 300], // strong buzz for all types
          actions: [
            { action: 'open', title: ownerAlert ? 'View details' : 'View card' },
            { action: 'dismiss', title: 'Dismiss' },
          ],
        })
      } catch {
        try {
          await self.registration.showNotification(copy.title, compatibleOptions)
        } catch {
          await self.registration.showNotification(copy.title, {
            body: copy.body,
            data: richPayload,
            tag,
            timestamp: now,
            requireInteraction: true, // always force lock-screen visibility for every push type
            silent: false,
          })
        }
      }

      // Home-screen / installed PWA icon badge (supported on Chromium; ignored elsewhere).
      try {
        const existing = await self.registration.getNotifications()
        const count = Math.max(1, existing.length)
        if (typeof self.registration.setAppBadge === 'function') {
          await self.registration.setAppBadge(count)
        } else if (typeof self.navigator?.setAppBadge === 'function') {
          await self.navigator.setAppBadge(count)
        }
      } catch {
        /* badge unsupported */
      }
    })()
  )
})

/** 'card:{slug}' for a public card page, otherwise 'backoffice'. */
function appOfPath(pathname) {
  const parts = String(pathname || '')
    .split('/')
    .filter(Boolean)
  return isPublicCardRoot(parts[0]) && parts[1] ? `card:${parts[1].toLowerCase()}` : 'backoffice'
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close()

  // Explicit action handling: 'dismiss' just closes; everything else (including body click) opens the deep link.
  if (event.action === 'dismiss') {
    return
  }

  const rawUrl = event.notification.data?.url || '/'
  const slug = event.notification.data?.slug || slugFromUrl(rawUrl)
  let targetUrl = '/'
  try {
    if (isAppDeepLink(rawUrl) || /^https?:\/\//i.test(String(rawUrl).trim())) {
      targetUrl = toAbsoluteUrl(rawUrl)
    } else {
      targetUrl = toAbsoluteUrl(normalizeCardUrl(rawUrl, slug))
    }
  } catch {
    targetUrl = self.location.origin + '/'
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        try {
          const clientUrl = new URL(client.url)
          const target = new URL(targetUrl)
          // Reuse a window of the same app only: an owner alert must not take over an open customer
          // card, and a card alert must not take over the Back Office.
          if (clientUrl.origin === target.origin && appOfPath(clientUrl.pathname) === appOfPath(target.pathname)) {
            if ('focus' in client) {
              return client.focus().then((focused) => {
                if (focused && 'navigate' in focused) {
                  return focused.navigate(targetUrl)
                }
                if (focused) {
                  focused.postMessage({ type: 'vbiz_navigate', url: targetUrl })
                }
                return focused
              })
            }
          }
        } catch {
          /* try next client */
        }
      }

      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl)
      }

      return undefined
    })
  )
})
