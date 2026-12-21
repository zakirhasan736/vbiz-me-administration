'use client'

import { BackofficeAppInstall } from '@/components/BackofficeAppInstall'
import { PopOnScreenTip } from '@/components/PopOnScreenTip'
import { isAndroidDevice, isIosDevice, readNotificationPermission } from '@/lib/push/iosPushGuidance'
import { isStandaloneDisplay } from '@/lib/pwa/pwaInstallEnv'
import { Home, ShieldCheck, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

const SNOOZE_KEY = 'vbiz_bo_install_nudge_until'
/** First appearance this long after the back office opens (after the Allow pop-up has had its turn). */
export const NUDGE_FIRST_DELAY_MS = 20_000
/** iPhone: alerts are impossible until installed, so come back often. */
export const NUDGE_SNOOZE_IOS_MS = 5 * 60_000
/** Android: installing is recommended, not required. */
export const NUDGE_SNOOZE_ANDROID_MS = 24 * 60 * 60_000
const CHECK_EVERY_MS = 5_000

type Platform = 'ios' | 'android' | null

function readSnooze(): number {
  try {
    return Number(localStorage.getItem(SNOOZE_KEY)) || 0
  } catch {
    return 0
  }
}

function writeSnooze(until: number) {
  try {
    localStorage.setItem(SNOOZE_KEY, String(until))
  } catch {
    /* private mode: the pop-up just comes back next time */
  }
}

/** The "Allow notifications" pop-up gets the first turn; never stack two pop-ups. */
function allowPopupOpen(): boolean {
  return Boolean(document.querySelector('[aria-labelledby="dash-push-title"]'))
}

/** Android Chrome: how to make Chrome stop putting a spam warning in front of vBiz Me alerts. */
export function ChromeAlwaysAllowTip({ className = '' }: { className?: string }) {
  return (
    <div
      className={`rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-100 ${className}`}
    >
      <p className="flex items-center gap-1.5 text-sm font-black">
        <ShieldCheck className="h-4 w-4" /> If Chrome says &quot;Possible spam&quot;
      </p>
      <p className="mt-1 text-xs font-medium">
        Chrome checks website alerts on Android and can show a warning first. Tap the warning, then{' '}
        <strong>Show notification</strong> → <strong>Always allow</strong>. Chrome then shows every vBiz Me alert
        normally on this phone, on the lock screen and over other apps. Don&apos;t tap Unsubscribe.
      </p>
    </div>
  )
}

/**
 * Keeps asking card owners on phones to install the back office as a Home Screen app until they
 * do. iPhone: required for any alert, so a banner stays visible and the pop-up returns every few
 * minutes. Android: recommended (alerts already work in Chrome), pop-up at most once a day, with
 * the Chrome "Always allow" tip.
 */
export function BackofficeInstallNudge() {
  const [platform, setPlatform] = useState<Platform>(null)
  const [open, setOpen] = useState(false)
  const mountedAt = useRef(0)

  useEffect(() => {
    let cancelled = false
    void Promise.resolve().then(() => {
      if (cancelled || isStandaloneDisplay()) return
      setPlatform(isIosDevice() ? 'ios' : isAndroidDevice() ? 'android' : null)
    })
    const onInstalled = () => {
      setPlatform(null)
      setOpen(false)
    }
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      cancelled = true
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  useEffect(() => {
    if (!platform) return
    mountedAt.current = Date.now()
    const check = () => {
      const now = Date.now()
      if (now - mountedAt.current < NUDGE_FIRST_DELAY_MS) return
      if (now < readSnooze()) return
      if (allowPopupOpen()) return
      // Android: let the owner answer the Allow question first.
      if (platform === 'android' && readNotificationPermission() === 'default') return
      setOpen(true)
    }
    const timer = window.setInterval(check, CHECK_EVERY_MS)
    return () => window.clearInterval(timer)
  }, [platform])

  if (!platform) return null

  const snooze = () => {
    writeSnooze(Date.now() + (platform === 'ios' ? NUDGE_SNOOZE_IOS_MS : NUDGE_SNOOZE_ANDROID_MS))
    setOpen(false)
  }

  return (
    <>
      {platform === 'ios' ? (
        <button
          type="button"
          data-testid="ios-install-banner"
          onClick={() => setOpen(true)}
          className="fixed inset-x-3 bottom-3 z-400 flex items-center gap-2 rounded-2xl bg-amber-500 px-4 py-3 text-left text-sm font-black text-white shadow-xl"
        >
          <Home className="h-5 w-5 shrink-0" />
          <span className="flex-1">Alerts are off on this iPhone. Add the Back Office to your Home Screen.</span>
          <span className="rounded-lg bg-white/20 px-2 py-1 text-xs">How</span>
        </button>
      ) : null}

      {open ? (
        <div className="fixed inset-0 z-500 flex items-end justify-center bg-slate-950/50 p-4 sm:items-center">
          <div
            role="dialog"
            aria-labelledby="bo-install-title"
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-white/10 dark:bg-[#0d1222]"
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <h2 id="bo-install-title" className="text-lg font-black text-slate-900 dark:text-white">
                {platform === 'ios' ? 'Turn on alerts: add the Back Office' : 'Get alerts like WhatsApp and SMS'}
              </h2>
              <button
                type="button"
                onClick={snooze}
                aria-label="Remind me later"
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-3 text-sm font-medium text-slate-600 dark:text-slate-300">
              {platform === 'ios'
                ? 'On iPhone, new contacts, 1-on-1 requests, wishes and visitor alerts only reach your lock screen from the Back Office Home Screen app.'
                : 'Install the Back Office app so new contacts, 1-on-1 requests, wishes and visitor alerts pop up on your lock screen and over other apps.'}
            </p>
            <BackofficeAppInstall />
            {platform === 'android' ? (
              <>
                <ChromeAlwaysAllowTip className="mt-3" />
                <PopOnScreenTip platform="android" className="mt-3" />
              </>
            ) : null}
            <button
              type="button"
              onClick={snooze}
              className="mt-4 w-full rounded-xl px-4 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5"
            >
              Remind me later
            </button>
          </div>
        </div>
      ) : null}
    </>
  )
}
