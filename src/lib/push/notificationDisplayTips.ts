/**
 * Steps to make a notification pop up on screen (and on the lock screen), per device.
 *
 * The browser delivers the push, but the operating system decides whether it is shown as a
 * pop-up. On a Mac with the alert style set to "None", or with a Focus on, alerts only land in
 * Notification Center and the Dock badge count goes up — nothing appears on screen. No website
 * can change those settings, so the owner has to switch them on once.
 */

export type DeviceKind = 'mac' | 'windows' | 'iphone' | 'android' | 'other'
export type BrowserKind = 'chrome' | 'edge' | 'safari' | 'firefox' | 'home_screen_app' | 'other'

export function detectDevice(userAgent: string, platform = '', maxTouchPoints = 0): DeviceKind {
  if (/iPhone|iPad|iPod/i.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1)) return 'iphone'
  if (/Android/i.test(userAgent)) return 'android'
  if (/Macintosh|Mac OS X/i.test(userAgent)) return 'mac'
  if (/Windows/i.test(userAgent)) return 'windows'
  return 'other'
}

export function detectBrowser(userAgent: string, standalone = false): BrowserKind {
  if (standalone) return 'home_screen_app'
  if (/Edg\//i.test(userAgent)) return 'edge'
  if (/Firefox|FxiOS/i.test(userAgent)) return 'firefox'
  if (/Chrome|CriOS|Chromium/i.test(userAgent)) return 'chrome'
  if (/Safari/i.test(userAgent)) return 'safari'
  return 'other'
}

const APP_NAMES: Record<BrowserKind, string> = {
  chrome: 'Google Chrome',
  edge: 'Microsoft Edge',
  safari: 'Safari',
  firefox: 'Firefox',
  home_screen_app: 'vBiz Me',
  other: 'your browser',
}

export function notificationDisplayTips(device: DeviceKind, browser: BrowserKind): { title: string; steps: string[] } {
  const app = APP_NAMES[browser]
  if (device === 'mac') {
    return {
      title: 'Mac: make alerts pop up on screen and on the lock screen',
      steps: [
        `Open  → System Settings → Notifications, then click “${app}”${browser === 'home_screen_app' ? '' : ' (or “vBiz Me” if you added it to the Dock)'}.`,
        'Turn on “Allow notifications”.',
        'Set the alert style to “Alerts” (stays on screen until you dismiss it) or “Banners”. If it is “None”, alerts only go to Notification Center and the Dock badge, which is why nothing pops up.',
        'Turn on “Show notifications on lock screen”, “Show in Notification Center” and “Play sound for notifications”.',
        'Turn off Focus / Do Not Disturb (Control Center, top right), or add the app to the Focus’s allowed apps.',
        ...(browser === 'chrome' || browser === 'edge'
          ? [`Keep ${app} running (close its windows, don’t quit), so alerts can arrive while you work in other apps.`]
          : []),
      ],
    }
  }
  if (device === 'windows') {
    return {
      title: 'Windows: make alerts pop up on screen and on the lock screen',
      steps: [
        'Open Start → Settings → System → Notifications, and turn Notifications on.',
        `Click “${app}” in the list: turn it on, then turn on “Show notification banners” and “Show notifications on the lock screen”.`,
        'Turn off “Do not disturb” (and Focus) at the top of the same page.',
        ...(browser === 'chrome' || browser === 'edge'
          ? [`In ${app} → Settings → System, turn on “Continue running background apps when ${app} is closed”.`]
          : []),
      ],
    }
  }
  if (device === 'iphone') {
    return {
      title: 'iPhone/iPad: make alerts show on the lock screen and as banners',
      steps: [
        'Open vBiz Me from its Home Screen icon (not from Safari) and allow notifications.',
        'Open Settings → Notifications → vBiz Me and turn on “Allow Notifications”.',
        'Turn on Lock Screen, Notification Center and Banners. Set the banner style to “Persistent” so it stays until you swipe it away.',
        'Set “Show Previews” to “Always”, and check no Focus mode is hiding vBiz Me.',
      ],
    }
  }
  if (device === 'android') {
    return {
      title: 'Android: make alerts pop up on screen and on the lock screen',
      steps: [
        `Open Settings → Apps → ${app} → Notifications and turn them on.`,
        'Open the app.vbizme.com category and choose “Alert” (or “Pop on screen”), with sound on.',
        'Under Lock screen, choose “Show all notification content”.',
        'Turn off Do Not Disturb, and set battery use for the app to “Unrestricted”.',
      ],
    }
  }
  return {
    title: 'Make alerts pop up on screen',
    steps: [
      'Allow notifications for app.vbizme.com in your browser settings.',
      'In your device’s notification settings, allow pop-up banners and lock-screen alerts for your browser, and turn off Do Not Disturb.',
    ],
  }
}
