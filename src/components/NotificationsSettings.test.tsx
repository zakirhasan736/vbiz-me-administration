import NotificationsSettings from '@/components/NotificationsSettings'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ browserPush: true, hasSub: true, owner: true }))
const calls = vi.hoisted(() => ({ activate: 0, deactivate: 0, unsubscribe: 0 }))

vi.mock('@/components/settings/AlertChannelSwitches', () => ({ AlertChannelSwitches: () => null }))
vi.mock('@/providers/AuthProvider', () => ({ useAuth: () => ({ user: { uid: 'user_1' } }) }))
vi.mock('@/redux/features/profiles/profiles.api', () => ({
  useGetProfilesQuery: () => ({ data: { items: [{ id: 'card_1', userId: 'user_1', companyUserId: null }] } }),
}))
vi.mock('@/lib/push/iosPushGuidance', () => ({
  readNotificationPermission: () => 'granted',
  shouldShowIosHomeScreenPushGuide: () => false,
  isIosDevice: () => false,
  isIosChrome: () => false,
  isAndroidDevice: () => false,
  isDesktopSafari: () => false,
}))
vi.mock('@/profile-app/lib/pushNotifications', () => ({
  isOwnerPushDevice: () => state.owner,
  pausePushForWorker: async () => {},
  getReadyRegistration: async () => ({
    pushManager: {
      getSubscription: async () =>
        state.hasSub
          ? {
              unsubscribe: async () => {
                calls.unsubscribe += 1
                state.hasSub = false
                return true
              },
            }
          : null,
    },
  }),
}))
vi.mock('@/lib/notifications', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/notifications')>()
  return {
    ...actual,
    getNotificationPrefs: () => ({ ...actual.getNotificationPrefs(), browserPush: state.browserPush }),
    activateDashboardPush: async () => {
      calls.activate += 1
      state.browserPush = true
      state.hasSub = true
      return 'granted' as const
    },
    deactivateDashboardPush: async () => {
      calls.deactivate += 1
      state.browserPush = false
    },
  }
})

const mounted: Array<{ root: Root; host: HTMLElement }> = []

async function render() {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => root.render(<NotificationsSettings />))
  mounted.push({ root, host })
  return host
}

const button = (host: HTMLElement, label: RegExp) =>
  Array.from(host.querySelectorAll('button')).find((b) => label.test(b.textContent || ''))

beforeEach(() => {
  Object.assign(state, { browserPush: true, hasSub: true, owner: true })
  Object.assign(calls, { activate: 0, deactivate: 0, unsubscribe: 0 })
})

afterEach(() => {
  for (const { root, host } of mounted.splice(0)) {
    act(() => root.unmount())
    host.remove()
  }
})

describe('Notifications settings screen', () => {
  it('shows Ready with a test button and a confirmed turn-off', async () => {
    const host = await render()
    expect(host.textContent).toContain('This device is ready')
    expect(button(host, /Send test alert/)).toBeDefined()
    act(() => button(host, /Turn off on this device/)!.click())
    expect(host.textContent).toContain('Turn off all vBiz Me alerts on this device?')
    expect(calls.unsubscribe).toBe(0)
    await act(async () => button(host, /^Turn off$/)!.click())
    expect(calls.deactivate).toBe(1)
    expect(calls.unsubscribe).toBe(1)
  })

  it('after turning off, offers "Turn alerts back on" (was a dead end)', async () => {
    Object.assign(state, { browserPush: false, hasSub: false })
    const host = await render()
    expect(host.textContent).toContain('Alerts are off on this device')
    await act(async () => button(host, /Turn alerts back on/)!.click())
    expect(calls.activate).toBe(1)
    expect(host.textContent).toContain('This device is ready')
  })
})
