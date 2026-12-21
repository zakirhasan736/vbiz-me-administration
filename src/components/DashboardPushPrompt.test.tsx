import { DashboardPushPrompt } from '@/components/DashboardPushPrompt'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ ios: true, asked: 0 }))

vi.mock('@/lib/push/iosPushGuidance', () => ({
  isIosDevice: () => env.ios,
  readNotificationPermission: () => 'default',
  shouldShowIosHomeScreenPushGuide: () => false, // opened from the Home Screen icon
}))
vi.mock('@/lib/push/registerOwnerPush', () => ({
  isOwnerPushPending: () => false,
  markOwnerPushPending: () => {},
  registerOwnerPushForCurrentUser: async () => ({ registered: 1 }),
}))
vi.mock('@/lib/pwa/installPrompt', () => ({
  canPromptInstall: () => false,
  promptInstall: async () => false,
  subscribeInstallPrompt: () => () => {},
}))
vi.mock('@/lib/notifications', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/notifications')>()
  return {
    ...actual,
    dashboardPushPromptSeenThisSession: () => false,
    getNotificationPrefs: () => ({ ...actual.getNotificationPrefs(), browserPush: true }),
    ensureNotificationPermission: async () => {
      env.asked += 1
      return 'default' as const
    },
  }
})

const mounted: Array<{ root: Root; host: HTMLElement }> = []
async function render() {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => root.render(<DashboardPushPrompt />))
  await act(async () => {
    vi.advanceTimersByTime(500)
  })
  mounted.push({ root, host })
  return host
}

beforeEach(() => {
  vi.useFakeTimers()
  Object.assign(env, { ios: true, asked: 0 })
  vi.stubGlobal('caches', { open: async () => ({ match: async () => undefined, delete: async () => true }) })
})
afterEach(() => {
  for (const { root, host } of mounted.splice(0)) {
    act(() => root.unmount())
    host.remove()
  }
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('DashboardPushPrompt permission timing', () => {
  it('iPhone Home Screen app: shows Allow and asks only when tapped', async () => {
    const host = await render()
    expect(host.textContent).toContain('Allow notifications')
    expect(env.asked).toBe(0)
    const allow = Array.from(host.querySelectorAll('button')).find((b) => b.textContent === 'Allow notifications')!
    await act(async () => allow.click())
    expect(env.asked).toBe(1)
  })

  it('Android / desktop: may ask right away', async () => {
    env.ios = false
    await render()
    expect(env.asked).toBe(1)
  })
})
