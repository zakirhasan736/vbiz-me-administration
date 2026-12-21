import { NotificationCenter } from '@/components/NotificationCenter'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ browserPush: true }))
const calls = vi.hoisted(() => ({ activate: 0, deactivate: 0, unsubscribe: 0 }))

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {} }) }))
vi.mock('@/hooks/redux', () => ({ useAppDispatch: () => () => {} }))
vi.mock('@/providers/AuthProvider', () => ({ useAuth: () => ({ user: { uid: 'user_1' } }) }))
vi.mock('@/redux/features/profiles/profiles.api', () => ({ useGetProfilesQuery: () => ({ data: { items: [] } }) }))
vi.mock('@/lib/push/iosPushGuidance', () => ({
  readNotificationPermission: () => 'granted',
  shouldShowIosHomeScreenPushGuide: () => false,
}))
vi.mock('@/profile-app/lib/pushNotifications', () => ({
  pausePushForWorker: async () => {},
  getReadyRegistration: async () => ({
    pushManager: {
      getSubscription: async () => ({
        unsubscribe: async () => {
          calls.unsubscribe += 1
          return true
        },
      }),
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
      return 'granted' as const
    },
    deactivateDashboardPush: async () => {
      calls.deactivate += 1
      state.browserPush = false
    },
  }
})

const mounted: Array<{ root: Root; host: HTMLElement }> = []

function openBell() {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  act(() => root.render(<NotificationCenter audience="single" />))
  mounted.push({ root, host })
  act(() => (host.querySelector('button[aria-label="Notifications"]') as HTMLButtonElement).click())
  return document.body
}

const findButton = (label: RegExp) =>
  Array.from(document.body.querySelectorAll('button')).find((b) => label.test(b.textContent || ''))

beforeEach(() => {
  state.browserPush = true
  calls.activate = calls.deactivate = calls.unsubscribe = 0
})

afterEach(() => {
  for (const { root, host } of mounted.splice(0)) {
    act(() => root.unmount())
    host.remove()
  }
})

describe('Bell: alerts on/off for this device', () => {
  it('offers a way back when alerts were turned off (was a dead end)', async () => {
    state.browserPush = false
    const page = openBell()
    expect(page.textContent).toContain('Alerts are off on this device — turn back on')
    expect(findButton(/^Unsubscribe push/)).toBeUndefined()
    await act(async () => findButton(/turn back on/)!.click())
    expect(calls.activate).toBe(1)
  })

  it('asks before turning alerts off, and explains what stops', async () => {
    const page = openBell()
    expect(page.textContent).toContain('Alerts are on for this device.')
    act(() => findButton(/Turn off on this device/)!.click())
    expect(page.textContent).toContain('This stops your owner alerts and updates from cards you follow')
    expect(calls.unsubscribe).toBe(0)
    await act(async () => findButton(/^Turn off$/)!.click())
    expect(calls.deactivate).toBe(1)
    expect(calls.unsubscribe).toBe(1)
  })

  it('"Keep alerts on" cancels without touching the subscription', () => {
    openBell()
    act(() => findButton(/Turn off on this device/)!.click())
    act(() => findButton(/Keep alerts on/)!.click())
    expect(calls.unsubscribe).toBe(0)
    expect(calls.deactivate).toBe(0)
  })
})
