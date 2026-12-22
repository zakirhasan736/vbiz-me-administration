import { BackofficeInstallNudge, NUDGE_FIRST_DELAY_MS, NUDGE_SNOOZE_IOS_MS } from '@/components/BackofficeInstallNudge'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ ios: true, android: false, standalone: false, permission: 'default' }))

vi.mock('@/lib/push/iosPushGuidance', () => ({
  isIosDevice: () => env.ios,
  isAndroidDevice: () => env.android,
  isXiaomiDevice: () => false,
  isIosChrome: () => false,
  isDesktopSafari: () => false,
  readNotificationPermission: () => env.permission,
}))
vi.mock('@/lib/pwa/pwaInstallEnv', () => ({ isStandaloneDisplay: () => env.standalone }))
vi.mock('@/lib/pwa/installPrompt', () => ({
  canPromptInstall: () => false,
  promptInstall: async () => false,
  subscribeInstallPrompt: () => () => {},
}))

const mounted: Array<{ root: Root; host: HTMLElement }> = []
async function render() {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => root.render(<BackofficeInstallNudge />))
  mounted.push({ root, host })
  return host
}
const wait = (ms: number) => act(async () => vi.advanceTimersByTime(ms))
const dialog = (host: HTMLElement) => host.querySelector('[aria-labelledby="bo-install-title"]')

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  Object.assign(env, { ios: true, android: false, standalone: false, permission: 'default' })
})
afterEach(() => {
  for (const { root, host } of mounted.splice(0)) {
    act(() => root.unmount())
    host.remove()
  }
  vi.useRealTimers()
})

describe('BackofficeInstallNudge', () => {
  it('iPhone: banner always, pop-up after the delay, back again after the snooze', async () => {
    const host = await render()
    expect(host.querySelector('[data-testid="ios-install-banner"]')).not.toBeNull()
    expect(dialog(host)).toBeNull()
    await wait(NUDGE_FIRST_DELAY_MS + 5_000)
    expect(dialog(host)).not.toBeNull()
    act(() => (host.querySelector('[aria-label="Remind me later"]') as HTMLButtonElement).click())
    expect(dialog(host)).toBeNull()
    await wait(60_000)
    expect(dialog(host)).toBeNull()
    await wait(NUDGE_SNOOZE_IOS_MS)
    expect(dialog(host)).not.toBeNull()
  })

  it('Android: waits for the Allow answer, then shows the Chrome "Always allow" tip', async () => {
    Object.assign(env, { ios: false, android: true })
    const host = await render()
    await wait(NUDGE_FIRST_DELAY_MS + 5_000)
    expect(dialog(host)).toBeNull()
    env.permission = 'granted'
    await wait(5_000)
    expect(dialog(host)).not.toBeNull()
    expect(host.textContent).toContain('Always allow')
    expect(host.querySelector('[data-testid="ios-install-banner"]')).toBeNull()
  })

  it('never shows inside the installed app', async () => {
    env.standalone = true
    const host = await render()
    await wait(NUDGE_FIRST_DELAY_MS + 5_000)
    expect(host.textContent).toBe('')
  })
})
