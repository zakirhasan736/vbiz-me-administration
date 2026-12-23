import {
  OWNER_PUSH_OK_KEY,
  getExistingSubscription,
  rememberOwnerCardSlugs,
  subscribeToCard,
  unsubscribeFromCard,
} from '@/profile-app/lib/pushNotifications'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const KEY = `BA${'A'.repeat(85)}`

type FakeSub = { endpoint: string; unsubscribe: ReturnType<typeof vi.fn>; toJSON: () => unknown }

/** A browser that keeps one push subscription per service worker scope, like Chrome. */
function fakeBrowser(rootEndpoint: string | null) {
  const registrations = new Map<string, { scope: string; sub: FakeSub | null }>()
  const makeSub = (scope: string, endpoint: string): FakeSub => ({
    endpoint,
    unsubscribe: vi.fn(async () => {
      registrations.get(scope)!.sub = null
      return true
    }),
    toJSON: () => ({ endpoint, keys: { p256dh: 'p', auth: 'a' } }),
  })
  const view = (scope: string) => ({
    scope,
    active: {},
    update: async () => undefined,
    pushManager: {
      getSubscription: async () => registrations.get(scope)!.sub,
      subscribe: async () =>
        (registrations.get(scope)!.sub = makeSub(scope, `https://push/${new URL(scope).pathname}`)),
    },
  })
  const register = async (_path: string, options: { scope: string }) => {
    const scope = new URL(options.scope, window.location.origin).href
    if (!registrations.has(scope)) registrations.set(scope, { scope, sub: null })
    return view(scope)
  }
  const root = new URL('/', window.location.origin).href
  registrations.set(root, { scope: root, sub: null })
  if (rootEndpoint) registrations.get(root)!.sub = makeSub(root, rootEndpoint)
  Object.defineProperty(window.navigator, 'serviceWorker', {
    configurable: true,
    value: { register, getRegistrations: async () => [...registrations.keys()].map(view) },
  })
  vi.stubGlobal('PushManager', function PushManager() {})
  vi.stubGlobal(
    'Notification',
    Object.assign(function Notification() {}, { permission: 'granted' })
  )
  const calls: { path: string; body: Record<string, unknown> }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: { body?: string }) => {
      if (init?.body) calls.push({ path: url, body: JSON.parse(init.body) })
      return new Response(JSON.stringify({ data: { publicKey: KEY } }), { status: 200 })
    })
  )
  return { calls, rootSub: () => registrations.get(root)!.sub }
}

describe('customer card alerts are separate from Back Office alerts', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it('follows and unfollows a card without touching the owner alerts on the same phone', async () => {
    const browser = fakeBrowser('https://push/backoffice')
    localStorage.setItem(OWNER_PUSH_OK_KEY, '1')
    rememberOwnerCardSlugs(['My-Card'])

    // Back Office alerts alone do not count as following the owner's own card.
    expect(await getExistingSubscription('my-card')).toBeNull()

    await subscribeToCard({ cardSlug: 'my-card' })
    expect(browser.calls.find((call) => call.path.endsWith('/subscribe'))?.body.endpoint).toBe(
      'https://push//vCard/my-card'
    )
    // The owner's own Back Office row is never switched off.
    expect(browser.calls.some((call) => call.path.endsWith('/unsubscribe'))).toBe(false)

    await unsubscribeFromCard('my-card')
    expect(await getExistingSubscription('my-card')).toBeNull()
    expect(browser.rootSub()?.endpoint).toBe('https://push/backoffice')
  })

  it('a customer who follows again on the new address stops getting copies on the old one', async () => {
    const browser = fakeBrowser('https://push/shared')
    await subscribeToCard({ cardSlug: 'some-card' })
    expect(browser.calls.find((call) => call.path.endsWith('/unsubscribe'))?.body).toEqual({
      profile_slug: 'some-card',
      endpoint: 'https://push/shared',
    })
  })

  it('a customer who already follows keeps the existing address', async () => {
    fakeBrowser('https://push/shared')
    expect((await getExistingSubscription('some-card'))?.endpoint).toBe('https://push/shared')
  })
})
