import { BackofficeAppInstall } from '@/components/BackofficeAppInstall'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ standalone: false, ios: false, iosChrome: false, android: false, canInstall: false }))

vi.mock('@/lib/pwa/pwaInstallEnv', () => ({ isStandaloneDisplay: () => env.standalone }))
vi.mock('@/lib/push/iosPushGuidance', () => ({
  isIosDevice: () => env.ios,
  isIosChrome: () => env.iosChrome,
  isAndroidDevice: () => env.android,
  isDesktopSafari: () => false,
}))
vi.mock('@/lib/pwa/installPrompt', () => ({
  canPromptInstall: () => env.canInstall,
  promptInstall: async () => true,
  subscribeInstallPrompt: () => () => {},
}))

const mounted: Array<{ root: Root; host: HTMLElement }> = []
async function render(compact = false) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => root.render(<BackofficeAppInstall compact={compact} />))
  mounted.push({ root, host })
  return host
}
afterEach(() => {
  for (const { root, host } of mounted.splice(0)) {
    act(() => root.unmount())
    host.remove()
  }
  Object.assign(env, { standalone: false, ios: false, iosChrome: false, android: false, canInstall: false })
})

describe('BackofficeAppInstall', () => {
  it('iPhone: back-office Home Screen steps and the public-card warning', async () => {
    env.ios = true
    const host = await render()
    expect(host.textContent).toContain('Add the back office to your Home Screen')
    expect(host.textContent).toContain('not your public card')
    expect(host.textContent).toContain('does not get your owner alerts')
    expect(host.textContent).toContain('until the iOS App Store app is ready')
    expect(host.textContent).not.toContain('Install Android App (APK)')
  })
  it('Android: native app install, and PWA install stays available', async () => {
    Object.assign(env, { android: true, canInstall: true })
    const host = await render()
    expect(host.textContent).toContain('Install Android App (APK)')
    expect(host.querySelector('a')?.getAttribute('href')).toBe('/downloads/vBiz-Me-Connects-Release.apk')
    expect(host.textContent).toContain('Connect Phone to Back Office')
    expect(host.textContent).toContain('Install back-office app')
    expect(host.textContent).toContain('Browser and PWA notifications on this phone keep working')
  })
  it('already in the app: confirms, and hides in compact mode', async () => {
    env.standalone = true
    expect((await render()).textContent).toContain('back-office app on this device')
    expect((await render(true)).textContent).toBe('')
  })
})
