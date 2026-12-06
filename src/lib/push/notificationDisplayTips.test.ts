import { describe, expect, it } from 'vitest'
import { detectBrowser, detectDevice, notificationDisplayTips } from './notificationDisplayTips'

const MAC_CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36'
const MAC_SAFARI =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Safari/605.1.15'
const WIN_EDGE =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0'

describe('notificationDisplayTips', () => {
  it('detects Mac, Windows, iPhone and the browser', () => {
    expect(detectDevice(MAC_CHROME)).toBe('mac')
    expect(detectBrowser(MAC_CHROME)).toBe('chrome')
    expect(detectBrowser(MAC_SAFARI)).toBe('safari')
    expect(detectDevice(WIN_EDGE)).toBe('windows')
    expect(detectBrowser(WIN_EDGE)).toBe('edge')
    // iPad reports itself as a Mac with touch.
    expect(detectDevice(MAC_SAFARI, 'MacIntel', 5)).toBe('iphone')
    expect(detectBrowser(MAC_SAFARI, true)).toBe('home_screen_app')
  })

  it('on a Mac, points at the alert style that hides pop-ups and at Focus', () => {
    const tips = notificationDisplayTips('mac', 'chrome')
    const text = tips.steps.join(' ')
    expect(text).toContain('Google Chrome')
    expect(text).toContain('“Alerts”')
    expect(text).toContain('“None”')
    expect(text).toContain('lock screen')
    expect(text).toContain('Focus')
  })

  it('names the installed app for Home Screen / Dock web apps', () => {
    expect(notificationDisplayTips('mac', 'home_screen_app').steps[0]).toContain('“vBiz Me”')
    expect(notificationDisplayTips('iphone', 'home_screen_app').steps.join(' ')).toContain('Persistent')
  })

  it('on Windows, covers banners, lock screen and background running', () => {
    const text = notificationDisplayTips('windows', 'edge').steps.join(' ')
    expect(text).toContain('Show notification banners')
    expect(text).toContain('lock screen')
    expect(text).toContain('Continue running background apps when Microsoft Edge is closed')
  })
})
