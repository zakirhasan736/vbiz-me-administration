import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ standalone: true, android: true, ios: false, permission: 'granted' as string }))
vi.mock('@/lib/push/iosPushGuidance', () => ({
  isPwaStandalone: () => env.standalone,
  isAndroidDevice: () => env.android,
  isIosDevice: () => env.ios,
  isXiaomiDevice: () => true,
  readNotificationPermission: () => env.permission,
}))

const worker = vi.hoisted(() => ({ postMessage: vi.fn() }))
vi.mock('@/profile-app/lib/pushNotifications', () => ({
  findAlertRegistration: async () => ({ active: worker }),
}))

import { FloatingAlertSetupGate, floatingSetupStorageKey } from '@/components/FloatingAlertSetupGate'

const mounted: Array<() => void> = []
function render() {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  act(() => root.render(<FloatingAlertSetupGate app="backoffice" appName="Backoffice" />))
  mounted.push(() => {
    act(() => root.unmount())
    host.remove()
  })
}
const button = (label: RegExp) =>
  Array.from(document.querySelectorAll('button')).find((b) => label.test(b.textContent || ''))
const gate = () => document.querySelector('[data-testid="floating-alert-setup"]')

beforeEach(() => {
  Object.assign(env, { standalone: true, android: true, ios: false, permission: 'granted' })
  window.localStorage.clear()
})
afterEach(() => mounted.splice(0).forEach((unmount) => unmount()))

describe('FloatingAlertSetupGate', () => {
  it('opens in the installed app with the Xiaomi Floating notifications steps', () => {
    render()
    expect(gate()?.textContent).toContain('Floating notifications')
    expect(gate()?.textContent).toContain('Backoffice')
  })

  it('comes back on the next open until a test alert is confirmed, then never again', async () => {
    render()
    act(() => button(/Not now/)!.click())
    expect(gate()).toBeNull()
    mounted.splice(0).forEach((unmount) => unmount())
    render()
    expect(gate()).not.toBeNull()
    // No way to confirm before a test alert was sent.
    expect(button(/Yes, it slid/)).toBeUndefined()
    await act(async () => button(/Send test alert/)!.click())
    expect(worker.postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'VBIZ_POPUP_TEST' }))
    act(() => button(/No, it didn/)!.click())
    expect(gate()).not.toBeNull()
    await act(async () => button(/Send test alert/)!.click())
    act(() => button(/Yes, it slid/)!.click())
    expect(window.localStorage.getItem(floatingSetupStorageKey('backoffice'))).toBe('1')
    mounted.splice(0).forEach((unmount) => unmount())
    render()
    expect(gate()).toBeNull()
  })

  it('stays away in a browser tab, on desktop, or before notifications are allowed', () => {
    env.standalone = false
    render()
    expect(gate()).toBeNull()
    mounted.splice(0).forEach((unmount) => unmount())
    Object.assign(env, { standalone: true, android: false, ios: false })
    render()
    expect(gate()).toBeNull()
    mounted.splice(0).forEach((unmount) => unmount())
    Object.assign(env, { android: true, permission: 'default' })
    render()
    expect(gate()).toBeNull()
  })
})
